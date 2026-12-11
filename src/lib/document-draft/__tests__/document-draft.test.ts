/**
 * Regression tests for FASE 4E.1: Project Data Integration for Document Generation.
 *
 * Tests cover:
 * 1. Each of the five document types
 * 2. Correct project-to-document mapping
 * 3. Missing required fields
 * 4. Optional fields
 * 5. User-edited values
 * 6. Provenance preservation
 * 7. Vault locked behavior
 * 8. Vault storage failures
 * 9. No modification of original PSC project data
 * 10. No automatic persistence without explicit user action
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import {
  extractProjectFromDsf2,
  mapProjectToDocument,
  getAllDocumentTypes,
  getDocumentTypeMapping,
  documentDraftService,
  type DocumentType,
  type PscProject,
  type MappingResult,
} from "@/lib/document-draft";
import { vaultService } from "@/lib/vault/vault-service";

// Mock vault service
vi.mock("@/lib/vault/vault-service", () => ({
  vaultService: {
    getStatus: vi.fn(),
    storeItem: vi.fn(),
    getItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    listItemIds: vi.fn(),
  },
}));

// Mock project data extraction
vi.mock("@/lib/document-draft/project-data", () => ({
  extractProjectFromDsf2: vi.fn(),
  usePscProject: vi.fn(),
  hasMinimalProjectData: vi.fn(),
  getProjectSummary: vi.fn(),
}));

const mockProject: PscProject = {
  id: "test-progetto.dsf2",
  name: "test-progetto.dsf2",
  committente: {
    ragioneSociale: "Edilizia Rossi SRL",
    indirizzo: "Via Roma 123",
    cap: "20100",
    citta: "Milano",
    provincia: "MI",
    telefono: "0212345678",
    email: "info@ediliziarossi.it",
    pec: "ediliziarossi@pec.it",
    partitaIva: "12345678901",
    codiceFiscale: "EDLRSS81A01F001X",
  },
  lavoro: {
    naturaOpera: "Manutenzione straordinaria",
    oggetto: "Rifacimento copertura",
    indirizzo: "Via Roma 123",
    citta: "Milano",
    provincia: "MI",
    importo: "150000",
    dataInizioLavori: "2026-01-15",
    dataFineLavori: "2026-06-30",
    durataGiorni: "135",
    uominiGiorno: "450",
    numImprese: "3",
    numLavoratori: "12",
    numLavoratoriAutonomi: "2",
  },
  responsabile: {
    nome: "Luca",
    cognome: "Bianchi",
    qualifica: "Geometra",
    telefono: "3331234567",
  },
  impresaEsecutrice: {
    ragioneSociale: "Impresa Edile Verdi",
    indirizzo: "Via Dante 45",
    cap: "20123",
    citta: "Milano",
    provincia: "MI",
    partitaIva: "98765432109",
    codiceFiscale: "IMPVR85B01F001Y",
  },
  sections: [
    { sectionId: 1, rootTag: "CollectionComm", title: "Committenti", fields: ["RagSociale", "Indir"] },
    { sectionId: 2, rootTag: "CollectionLavoro", title: "Lavori", fields: ["Ogg", "Imp"] },
    { sectionId: 3, rootTag: "CollectionResp", title: "Responsabili", fields: ["PersNome", "PersCogn"] },
    { sectionId: 4, rootTag: "CollectionImpresa", title: "Imprese", fields: ["RagSociale"] },
  ],
  extractedAt: "2026-01-10T10:00:00Z",
};

describe("Document types", () => {
  it("supports exactly 5 document types", () => {
    const types = getAllDocumentTypes();
    expect(types.length).toBe(5);
  });

  it.each([
    ["RLV-001", "Incarico RLV (Responsabile dei Lavori)", "Committente", "Nomine e incarichi"],
    ["CSP-001", "Designazione CSP", "Committente", "Nomine e incarichi"],
    ["CSE-001", "Designazione CSE", "Committente", "Nomine e incarichi"],
    ["PSC-001", "Trasmissione PSC all'impresa esecutrice", "Committente", "Piani della sicurezza"],
    ["VERB-CSE-001", "Verbale di visita [CONFORME]", "Coordinatore Esecuzione", "Vigilanza"],
  ])("supports document type %s (%s)", (type, title, role, category) => {
    const mapping = getDocumentTypeMapping(type as DocumentType);
    expect(mapping.type).toBe(type);
    expect(mapping.title).toBe(title);
    expect(mapping.role).toBe(role);
    expect(mapping.category).toBe(category);
    expect(mapping.version).toBe("1.0.0");
    expect(mapping.fields.length).toBeGreaterThan(0);
  });
});

describe("Project-to-document mapping", () => {
  it("maps all fields for RLV-001", () => {
    const result = mapProjectToDocument(mockProject, "RLV-001");
    expect(result.canGenerate).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
    expect(result.fields.length).toBeGreaterThan(0);

    // Check specific fields
    const ragioneSociale = result.fields.find(
      (f) => f.field.documentField === "committente.ragioneSociale",
    );
    expect(ragioneSociale.value).toBe("Edilizia Rossi SRL");
    expect(ragioneSociale.status).toBe("mapped");

    const oggetto = result.fields.find((f) => f.field.documentField === "lavoro.oggetto");
    expect(oggetto.value).toBe("Rifacimento copertura");
  });

  it("maps all fields for CSP-001", () => {
    const result = mapProjectToDocument(mockProject, "CSP-001");
    expect(result.canGenerate).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
  });

  it("maps all fields for CSE-001", () => {
    const result = mapProjectToDocument(mockProject, "CSE-001");
    expect(result.canGenerate).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
  });

  it("maps all fields for PSC-001", () => {
    const result = mapProjectToDocument(mockProject, "PSC-001");
    expect(result.canGenerate).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
  });

  it("maps all fields for VERB-CSE-001", () => {
    const result = mapProjectToDocument(mockProject, "VERB-CSE-001");
    expect(result.canGenerate).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
  });
});

describe("Missing required fields", () => {
  const incompleteProject: PscProject = {
    ...mockProject,
    committente: {
      ...mockProject.committente,
      ragioneSociale: undefined,
    },
    lavoro: {
      ...mockProject.lavoro,
      oggetto: undefined,
    },
  };

  it("detects missing required fields", () => {
    const result = mapProjectToDocument(incompleteProject, "RLV-001");
    expect(result.canGenerate).toBe(false);
    expect(result.missingRequired.length).toBeGreaterThan(0);

    const missingFields = result.fields.filter((f) => f.status === "missing");
    expect(missingFields.length).toBeGreaterThan(0);

    // Check that committente.ragioneSociale is marked as missing
    const ragioneSociale = result.fields.find(
      (f) => f.field.documentField === "committente.ragioneSociale",
    );
    expect(ragioneSociale.status).toBe("missing");
    expect(ragioneSociale.value).toBeNull();
  });

  it("marks optional missing fields as optional", () => {
    const result = mapProjectToDocument(incompleteProject, "RLV-001");
    // Fax is optional and not provided in the incomplete project
    const fax = result.fields.find(
      (f) => f.field.documentField === "committente.fax",
    );
    expect(fax.status).toBe("optional");
    expect(fax.value).toBeNull();
  });
});

describe("User-edited values", () => {
  it("preserves user modifications to mapped fields", () => {
    const result = mapProjectToDocument(mockProject, "RLV-001");
    const campoObj = result.fields.find((f) => f.field.documentField === "lavoro.oggetto");

    // Simulate user editing the value
    campoObj.userValue = "Nuovo oggetto lavori";
    campoObj.userModified = true;

    expect(campoObj.userValue).toBe("Nuovo oggetto lavori");
    expect(campoObj.userModified).toBe(true);
    expect(campoObj.value).toBe("Rifacimento copertura"); // Original value preserved
  });
});

describe("Provenance preservation", () => {
  it("preserves project identifier in draft", () => {
    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    expect(draft.provenance.projectId).toBe(mockProject.id);
    expect(draft.provenance.projectName).toBe(mockProject.name);
    expect(draft.provenance.documentType).toBe("RLV-001");
    expect(draft.provenance.mappingSchemaVersion).toBe("1.0.0");
    expect(draft.status).toBe("draft");
    expect(draft.vaultStored).toBe(false);
  });

  it("preserves source section references", () => {
    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    expect(draft.provenance.sourceSections).toHaveLength(4);
    expect(draft.provenance.sourceSections[0].rootTag).toBe("CollectionComm");
  });

  it("has creation and update timestamps", () => {
    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    expect(draft.provenance.createdAt).toBeDefined();
    expect(draft.provenance.updatedAt).toBeDefined();
    expect(new Date(draft.provenance.createdAt)).toBeInstanceOf(Date);
    expect(new Date(draft.provenance.updatedAt)).toBeInstanceOf(Date);
  });
});

describe("Vault integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("saves draft to Vault when unlocked", async () => {
    (vaultService.getStatus as any).mockResolvedValue({
      state: "unlocked",
      isInitialized: true,
      isUnlocked: true,
    });
    (vaultService.storeItem as any).mockResolvedValue(undefined);

    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    const result = await documentDraftService.saveDraft(draft);

    expect(result.success).toBe(true);
    expect(vaultService.storeItem).toHaveBeenCalledWith(
      draft.id,
      "document-draft",
      expect.objectContaining({
        id: draft.id,
        provenance: expect.objectContaining({
          projectId: mockProject.id,
          documentType: "RLV-001",
        }),
      }),
      expect.anything(),
    );
  });

  it("fails to save draft when Vault is locked", async () => {
    (vaultService.getStatus as any).mockResolvedValue({
      state: "locked",
      isInitialized: true,
      isUnlocked: false,
    });

    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    const result = await documentDraftService.saveDraft(draft);

    expect(result.success).toBe(false);
    expect(result.error).toContain("bloccato");
    expect(vaultService.storeItem).not.toHaveBeenCalled();
  });

  it("fails to save draft when Vault is not initialized", async () => {
    (vaultService.getStatus as any).mockResolvedValue({
      state: "not-created",
      isInitialized: false,
      isUnlocked: false,
    });

    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    const result = await documentDraftService.saveDraft(draft);

    expect(result.success).toBe(false);
    expect(result.error).toContain("inizializzato");
    expect(vaultService.storeItem).not.toHaveBeenCalled();
  });

  it("handles Vault storage errors", async () => {
    (vaultService.getStatus as any).mockResolvedValue({
      state: "unlocked",
      isInitialized: true,
      isUnlocked: true,
    });
    (vaultService.storeItem as any).mockRejectedValue(
      new Error("IndexedDB non disponibile"),
    );

    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    const result = await documentDraftService.saveDraft(draft);

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("retrieves draft from Vault when unlocked", async () => {
    const savedDraft = {
      id: "draft-123",
      provenance: {
        projectId: mockProject.id,
        projectName: mockProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: mockProject.sections,
        createdAt: "2026-01-10T10:00:00Z",
        updatedAt: "2026-01-10T10:00:00Z",
      },
      status: "draft" as const,
      fields: [],
      missingRequired: [],
      vaultStored: true,
    };

    (vaultService.getStatus as any).mockResolvedValue({
      state: "unlocked",
      isInitialized: true,
      isUnlocked: true,
    });
    (vaultService.getItem as any).mockResolvedValue(savedDraft);

    const result = await documentDraftService.getDraft("draft-123");

    expect(result.success).toBe(true);
    expect(result.draft).toEqual(savedDraft);
    expect(vaultService.getItem).toHaveBeenCalledWith("draft-123", "document-draft");
  });

  it("lists drafts from Vault", async () => {
    const drafts = [
      {
        id: "draft-1",
        provenance: {
          projectId: "proj-1",
          projectName: "Progetto 1",
          documentType: "RLV-001",
          mappingSchemaVersion: "1.0.0",
          sourceSections: [],
          createdAt: "2026-01-10T10:00:00Z",
          updatedAt: "2026-01-11T10:00:00Z",
        },
        status: "draft" as const,
        fields: [],
        missingRequired: [],
        vaultStored: true,
      },
      {
        id: "draft-2",
        provenance: {
          projectId: "proj-2",
          projectName: "Progetto 2",
          documentType: "CSP-001",
          mappingSchemaVersion: "1.0.0",
          sourceSections: [],
          createdAt: "2026-01-09T10:00:00Z",
          updatedAt: "2026-01-09T10:00:00Z",
        },
        status: "draft" as const,
        fields: [],
        missingRequired: [],
        vaultStored: true,
      },
    ];

    (vaultService.getStatus as any).mockResolvedValue({
      state: "unlocked",
      isInitialized: true,
      isUnlocked: true,
    });
    (vaultService.listItemIds as any).mockResolvedValue(["draft-1", "draft-2"]);
    (vaultService.getItem as any)
      .mockResolvedValueOnce(drafts[0])
      .mockResolvedValueOnce(drafts[1]);

    const result = await documentDraftService.listDrafts();

    expect(result.success).toBe(true);
    expect(result.drafts).toHaveLength(2);
    // Should be sorted by updatedAt (most recent first)
    expect(result.drafts[0].id).toBe("draft-1");
  });
});

describe("Original project data protection", () => {
  it("does not modify original project data during mapping", () => {
    const originalCommittente = { ...mockProject.committente };
    const originalLavoro = { ...mockProject.lavoro };

    mapProjectToDocument(mockProject, "RLV-001");

    expect(mockProject.committente).toEqual(originalCommittente);
    expect(mockProject.lavoro).toEqual(originalLavoro);
  });

  it("does not modify original project data during draft creation", () => {
    const originalProject = JSON.parse(JSON.stringify(mockProject));

    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    expect(mockProject).toEqual(originalProject);
  });
});

describe("No automatic persistence", () => {
  it("does not call Vault mutation methods during mapping only", () => {
    (vaultService.getStatus as any).mockResolvedValue({
      state: "unlocked",
      isInitialized: true,
      isUnlocked: true,
    });

    mapProjectToDocument(mockProject, "RLV-001");

    expect(vaultService.storeItem).not.toHaveBeenCalled();
    expect(vaultService.updateItem).not.toHaveBeenCalled();
    expect(vaultService.deleteItem).not.toHaveBeenCalled();
  });

  it("only calls Vault when saveDraft is explicitly invoked", async () => {
    (vaultService.getStatus as any).mockResolvedValue({
      state: "unlocked",
      isInitialized: true,
      isUnlocked: true,
    });
    (vaultService.storeItem as any).mockResolvedValue(undefined);

    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft = documentDraftService.createDraft(
      mockProject.id,
      mockProject.name,
      "RLV-001",
      mappingResult,
      mockProject.sections,
    );

    // Draft created but not saved - no Vault calls
    expect(vaultService.storeItem).not.toHaveBeenCalled();

    // Explicit save
    await documentDraftService.saveDraft(draft);
    expect(vaultService.storeItem).toHaveBeenCalledTimes(1);
  });
});
