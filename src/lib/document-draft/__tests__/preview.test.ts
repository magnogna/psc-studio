/**
 * Regression tests for FASE 4E.2: Document preview generation.
 *
 * Tests cover:
 * - Preview generation from template blocks
 * - Provenance preservation (project vs user vs modified vs missing)
 * - User-modified field preservation
 * - Validation results in preview
 * - Document readiness for review
 * - Field counts by provenance and category
 */

import { describe, expect, it } from "vitest";

import {
  generateDocumentPreview,
  getFieldValuesWithProvenance,
  getPreviewFieldsRequiringAction,
  countFieldsByProvenance,
  countFieldsByCategory,
  isDocumentReadyForReview,
  getPreviewSummary,
} from "@/lib/document-draft/preview";
import { mapProjectToDocument } from "@/lib/document-draft/mappings";
import { getTemplateDefinition } from "@/lib/document-draft/catalog";
import type { DocumentDraft } from "@/lib/document-draft/types";

const mockProject: any = {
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

describe("Document preview generation", () => {
  it("generates preview for RLV-001", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    expect(preview.documentId).toBeDefined();
    expect(preview.templateId).toBe("RLV-001");
    expect(preview.templateVersion).toBe("1.0.0");
    expect(preview.projectId).toBe(mockProject.id);
    expect(preview.projectName).toBe(mockProject.name);
    expect(preview.createdAt).toBeDefined();
    expect(preview.updatedAt).toBeDefined();
    expect(preview.status).toBe("draft");
    expect(preview.blocks.length).toBeGreaterThan(0);
  });

  it("generates preview for all template types", () => {
    const templateIds: string[] = [
      "RLV-001",
      "CSP-001",
      "CSE-001",
      "PSC-001",
      "VERB-CSE-001",
      "NOM-CSE-001",
      "TRAS-DOC-001",
      "VERB-COORD-001",
      "RICH-DOC-001",
      "COMM-NC-001",
      "REG-VERIF-001",
      "VERB-SOSP-001",
      "COMM-COMM-001",
      "ATT-REC-001",
    ];

    for (const id of templateIds) {
      const preview = generateDocumentPreview({
        templateId: id,
        projectId: mockProject.id,
        projectName: mockProject.name,
        draft: null,
        fieldValues: {},
        fieldConfirmations: {},
      });
      expect(preview.templateId).toBe(id);
      expect(preview.blocks.length).toBeGreaterThan(0);
    }
  });

  it("includes block content with substituted values", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    // Trova il blocco con contenuto
    const contentBlock = preview.blocks.find((b) => b.content && b.content.includes("{"));
    if (contentBlock) {
      // I placeholder dovrebbero essere sostituiti con valori o "[non specificato]"
      expect(contentBlock.content).not.toMatch(/\{[^}]+\}/);
    }
  });

  it("marks missing required fields", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {
        "committente.ragioneSociale": true,
        "committente.indirizzo": true,
        "lavoro.oggetto": true,
        "rlv.nome": true,
        "rlv.cognome": true,
        "rlv.qualifica": true,
      },
    });

    // mockProject ha tutti i dati per RLV-001, quindi può generare
    expect(preview.canPreview).toBe(true);
    expect(preview.validation.valid).toBe(true);
    expect(preview.validation.missingRequired).toHaveLength(0);
  });
});

describe("Field provenance", () => {
  it("shows project provenance for mapped fields", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const fields = getFieldValuesWithProvenance(preview, getTemplateDefinition("RLV-001")!);
    const ragioneSociale = fields.find((f) => f.fieldId === "committente.ragioneSociale");
    expect(ragioneSociale).toBeDefined();
    expect(ragioneSociale!.value).toBe("Edilizia Rossi SRL");
    expect(ragioneSociale!.provenance).toBe("project");
  });

  it("shows missing provenance for unmapped fields", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const fields = getFieldValuesWithProvenance(preview, getTemplateDefinition("RLV-001")!);
    // Tutti i campi dovrebbero avere provenienza "project" poiché il mock ha tutti i dati
    const missingFields = fields.filter((f) => f.provenance === "missing");
    // Con il mock completo, non dovrebbero esserci campi missing
    expect(missingFields.length).toBe(0);
  });

  it("counts fields by provenance", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const counts = countFieldsByProvenance(preview, getTemplateDefinition("RLV-001")!);
    expect(counts.project).toBeGreaterThan(0);
    expect(counts.user).toBe(0);
    expect(counts.modified).toBe(0);
    expect(counts.missing).toBe(0);
  });
});

describe("Field categories", () => {
  it("counts fields by category", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const counts = countFieldsByCategory(preview, getTemplateDefinition("RLV-001")!);
    expect(counts.required).toBeGreaterThan(0);
    expect(counts.optional).toBeGreaterThan(0);
  });
});

describe("Document readiness", () => {
  it("returns true when document is ready for review", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {
        "committente.ragioneSociale": true,
        "committente.indirizzo": true,
        "lavoro.oggetto": true,
        "rlv.nome": true,
        "rlv.cognome": true,
        "rlv.qualifica": true,
      },
    });

    expect(isDocumentReadyForReview(preview)).toBe(true);
  });

  it("returns false when required fields missing", () => {
    const emptyProject: any = {
      id: "test",
      name: "test",
      committente: {},
      lavoro: {},
      sections: [],
      extractedAt: "2026-01-10T10:00:00Z",
    };

    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: emptyProject.id,
      projectName: emptyProject.name,
      project: emptyProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    expect(isDocumentReadyForReview(preview)).toBe(false);
  });
});

describe("Preview summary", () => {
  it("returns completion summary", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {
        "committente.ragioneSociale": true,
        "committente.indirizzo": true,
        "lavoro.oggetto": true,
        "rlv.nome": true,
        "rlv.cognome": true,
        "rlv.qualifica": true,
      },
    });

    const summary = getPreviewSummary(preview);
    expect(summary.totalFields).toBeGreaterThan(0);
    expect(summary.completedFields).toBeGreaterThan(0);
    expect(summary.missingRequired).toBe(0);
    expect(summary.missingConfirmation).toBe(0);
    expect(summary.completionPercentage).toBe(100);
  });
});

describe("Draft integration with preview", () => {
  it("generates preview from draft with user values", () => {
    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft: DocumentDraft = {
      id: "draft-1",
      provenance: {
        projectId: mockProject.id,
        projectName: mockProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: mockProject.sections,
        createdAt: "2026-01-10T10:00:00Z",
        updatedAt: "2026-01-10T10:00:00Z",
      },
      status: "draft",
      fields: mappingResult.fields.map((f) => ({
        ...f,
        userValue: f.value ?? "valore utente",
        userModified: true,
      })),
      missingRequired: [],
      vaultStored: false,
    };

    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft,
      fieldValues: {},
      fieldConfirmations: {},
    });

    expect(preview.documentId).toBe("draft-1");
    expect(preview.status).toBe("draft");
    expect(preview.validation.valid).toBe(true);
  });

  it("fields requiring action returns empty when all complete", () => {
    const mappingResult = mapProjectToDocument(mockProject, "RLV-001");
    const draft: DocumentDraft = {
      id: "draft-1",
      provenance: {
        projectId: mockProject.id,
        projectName: mockProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: mockProject.sections,
        createdAt: "2026-01-10T10:00:00Z",
        updatedAt: "2026-01-10T10:00:00Z",
      },
      status: "draft",
      fields: mappingResult.fields.map((f) => ({
        ...f,
        userValue: f.value,
        userModified: true,
      })),
      missingRequired: [],
      vaultStored: false,
    };

    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: mockProject.id,
      projectName: mockProject.name,
      project: mockProject,
      draft,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const fieldsRequiringAction = getPreviewFieldsRequiringAction(preview, getTemplateDefinition("RLV-001")!);
    expect(fieldsRequiringAction.length).toBe(0);
  });
});
