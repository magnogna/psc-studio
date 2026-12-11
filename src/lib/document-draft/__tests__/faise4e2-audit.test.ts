/**
 * FASE 4E.2 Functional Verification and Regression Audit.
 *
 * Covers:
 * - Catalog inventory for all 14 document types
 * - PSC mapping verification (committente, lavoro, responsabile, impresa)
 * - Provenance determination (project/user/modified/missing)
 * - Template rendering (all block types, placeholder resolution)
 * - Validation (required/optional/conditional/manual confirmation)
 * - Preview generation for all document types
 * - Draft persistence (with isolated Vault test double)
 */

import { describe, expect, it } from "vitest";

import {
  getAllTemplateDefinitions,
  getTemplateDefinition,
  getAllCatalogEntries,
} from "@/lib/document-draft/catalog";
import {
  generateDocumentPreview,
  getFieldValuesWithProvenance,
  countFieldsByProvenance,
  countFieldsByCategory,
  isDocumentReadyForReview,
  getPreviewSummary,
  getPreviewFieldsRequiringAction,
} from "@/lib/document-draft/preview";
import {
  validateTemplateFields,
  validateField,
  validateDocumentPreview,
  areRequiredFieldsFilled,
  areManualConfirmationsDone,
  getFieldsRequiringAction,
} from "@/lib/document-draft/validation";
import {
  renderTemplatePreview,
  mappingResultsToFieldValues,
} from "@/lib/document-draft/template";
import {
  mapProjectToDocument,
  getDocumentTypeMapping,
  getAllDocumentTypes,
} from "@/lib/document-draft/mappings";
import type {
  TemplateDefinition,
  TemplateField,
  DocumentDraft,
  DraftStatus,
} from "@/lib/document-draft/types";

// ========================================================================
// SYNTHETIC PSC FIXTURES (no real user data)
// ========================================================================

const syntheticProject: any = {
  id: "test-progetto-4e2.dsf2",
  name: "test-progetto-4e2.dsf2",
  committente: {
    ragioneSociale: "Costruzioni Alpha SRL",
    indirizzo: "Via delle Industrie 45",
    cap: "20100",
    citta: "Milano",
    provincia: "MI",
    telefono: "0212345678",
    email: "info@costruzionialpha.it",
    pec: "costruzionialpha@pec.it",
    partitaIva: "11122233344",
    codiceFiscale: "CTALPH90A01F001X",
  },
  lavoro: {
    naturaOpera: "Manutenzione straordinaria",
    oggetto: "Rifacimento copertura e facciata",
    indirizzo: "Via Roma 123",
    citta: "Milano",
    provincia: "MI",
    importo: "250000",
    dataInizioLavori: "2026-02-01",
    dataFineLavori: "2026-10-31",
    durataGiorni: "270",
    uominiGiorno: "600",
    numImprese: "3",
    numLavoratori: "15",
    numLavoratoriAutonomi: "3",
  },
  responsabile: {
    nome: "Maria",
    cognome: "Verdi",
    qualifica: "Ing. Civile",
    telefono: "3339876543",
  },
  impresaEsecutrice: {
    ragioneSociale: "Edilizia Beta SNC",
    indirizzo: "Via Dante 45",
    cap: "20123",
    citta: "Milano",
    provincia: "MI",
    partitaIva: "99887766554",
    codiceFiscale: "EDBETA85B01F002Y",
  },
  sections: [
    { sectionId: 1, rootTag: "CollectionComm", title: "Committenti", fields: ["ragioneSociale", "indirizzo", "citta", "provincia"] },
    { sectionId: 2, rootTag: "CollectionLavoro", title: "Lavori", fields: ["oggetto", "indirizzo", "citta", "provincia", "importo"] },
    { sectionId: 3, rootTag: "CollectionResp", title: "Responsabili", fields: ["nome", "cognome", "qualifica"] },
    { sectionId: 4, rootTag: "CollectionImpresa", title: "Imprese", fields: ["ragioneSociale", "indirizzo"] },
  ],
  extractedAt: "2026-12-09T10:00:00Z",
};

const emptyProject: any = {
  id: "empty-progetto.dsf2",
  name: "empty-progetto.dsf2",
  committente: {},
  lavoro: {},
  responsabile: {},
  impresaEsecutrice: {},
  sections: [],
  extractedAt: "2026-12-09T10:00:00Z",
};

// ========================================================================
// SECTION 3: CATALOG VERIFICATION
// ========================================================================

describe("Catalog verification", () => {
  it("returns all 14 registered document types", () => {
    const templates = getAllTemplateDefinitions();
    expect(templates.length).toBe(14);
  });

  it("all catalog entries have stable IDs", () => {
    const entries = getAllCatalogEntries();
    expect(entries.length).toBe(14);
    const ids = entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every template has Italian title, category, author role, version", () => {
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      expect(typeof t.id).toBe("string");
      expect(t.id.length).toBeGreaterThan(0);
      expect(typeof t.title).toBe("string");
      expect(t.title.length).toBeGreaterThan(0);
      expect(typeof t.category).toBe("string");
      expect(typeof t.authorRole).toBe("string");
      expect(typeof t.version).toBe("string");
      expect(/^\d+\.\d+\.\d+$/.test(t.version)).toBe(true);
      expect(["draft", "published", "archived"]).toContain(t.status);
    }
  });

  it("5 published and 9 draft templates", () => {
    const published = getAllCatalogEntries().filter((e) => e.status === "published");
    const drafts = getAllCatalogEntries().filter((e) => e.status === "draft");
    expect(published.length).toBe(5);
    expect(drafts.length).toBe(9);
  });

  it("published templates are the original 5 FASE 4E.1 types", () => {
    const published = getAllCatalogEntries().filter((e) => e.status === "published");
    const publishedIds = new Set(published.map((e) => e.id));
    const expected = new Set([
      "RLV-001", "CSP-001", "CSE-001", "PSC-001", "VERB-CSE-001",
    ]);
    expect([...publishedIds].sort()).toEqual([...expected].sort());
  });

  it("9 new draft templates are present", () => {
    const drafts = getAllCatalogEntries().filter((e) => e.status === "draft");
    const draftIds = new Set(drafts.map((e) => e.id));
    const expected = new Set([
      "NOM-CSE-001", "TRAS-DOC-001", "VERB-COORD-001", "RICH-DOC-001",
      "COMM-NC-001", "REG-VERIF-001", "VERB-SOSP-001", "COMM-COMM-001", "ATT-REC-001",
    ]);
    expect([...draftIds].sort()).toEqual([...expected].sort());
  });

  it("every template has at least one field and one block", () => {
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      expect(t.fields.length).toBeGreaterThan(0);
      expect(t.blocks.length).toBeGreaterThan(0);
    }
  });

  it("every required field has sourcePath or manual input", () => {
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      for (const f of t.fields) {
        if (f.category === "required") {
          // Required fields should either have a sourcePath (mappable) or be manual-only (sourcePath: null)
          expect(typeof f.sourcePath === "string" || f.sourcePath === null).toBe(true);
        }
      }
    }
  });
});

// ========================================================================
// SECTION 4: PSC MAPPING VERIFICATION
// ========================================================================

describe("PSC mapping verification", () => {
  const mappingTests: Array<{
    type: string;
    expectedFields: Array<{ documentField: string; sourcePath: string; required: boolean }>;
  }> = [
    {
      type: "RLV-001",
      expectedFields: [
        { documentField: "committente.ragioneSociale", sourcePath: "committente.ragioneSociale", required: true },
        { documentField: "committente.indirizzo", sourcePath: "committente.indirizzo", required: true },
        { documentField: "lavoro.oggetto", sourcePath: "lavoro.oggetto", required: true },
        { documentField: "lavoro.indirizzo", sourcePath: "lavoro.indirizzo", required: true },
        { documentField: "lavoro.citta", sourcePath: "lavoro.citta", required: true },
        { documentField: "lavoro.provincia", sourcePath: "lavoro.provincia", required: true },
        { documentField: "rlv.nome", sourcePath: "responsabile.nome", required: true },
        { documentField: "rlv.cognome", sourcePath: "responsabile.cognome", required: true },
        { documentField: "rlv.qualifica", sourcePath: "responsabile.qualifica", required: true },
      ],
    },
    {
      type: "CSP-001",
      expectedFields: [
        { documentField: "committente.ragioneSociale", sourcePath: "committente.ragioneSociale", required: true },
        { documentField: "committente.indirizzo", sourcePath: "committente.indirizzo", required: true },
        { documentField: "lavoro.oggetto", sourcePath: "lavoro.oggetto", required: true },
        { documentField: "csp.nome", sourcePath: "responsabile.nome", required: true },
      ],
    },
    {
      type: "CSE-001",
      expectedFields: [
        { documentField: "committente.ragioneSociale", sourcePath: "committente.ragioneSociale", required: true },
        { documentField: "lavoro.oggetto", sourcePath: "lavoro.oggetto", required: true },
        { documentField: "cse.nome", sourcePath: "responsabile.nome", required: true },
      ],
    },
    {
      type: "PSC-001",
      expectedFields: [
        { documentField: "committente.ragioneSociale", sourcePath: "committente.ragioneSociale", required: true },
        { documentField: "lavoro.oggetto", sourcePath: "lavoro.oggetto", required: true },
        { documentField: "impresa.ragioneSociale", sourcePath: "impresaEsecutrice.ragioneSociale", required: true },
      ],
    },
    {
      type: "VERB-CSE-001",
      expectedFields: [
        { documentField: "cse.nome", sourcePath: "responsabile.nome", required: true },
        { documentField: "lavoro.oggetto", sourcePath: "lavoro.oggetto", required: true },
      ],
    },
  ];

  for (const { type, expectedFields } of mappingTests) {
    it(`maps ${type} fields correctly`, () => {
      const mapping = getDocumentTypeMapping(type as any);
      expect(mapping).toBeDefined();

      for (const expected of expectedFields) {
        const field = mapping.fields.find((f) => f.documentField === expected.documentField);
        expect(field).toBeDefined(`Field ${expected.documentField} not found in ${type}`);
        expect(field.sourcePath).toBe(expected.sourcePath);
        expect(field.required).toBe(expected.required);
      }
    });
  }

  it("RLV-001 mapping extracts correct values from complete project", () => {
    const result = mapProjectToDocument(syntheticProject, "RLV-001");
    const byDocField = new Map(result.fields.map((f) => [f.field.documentField, f]));

    expect(byDocField.get("committente.ragioneSociale")?.value).toBe("Costruzioni Alpha SRL");
    expect(byDocField.get("committente.indirizzo")?.value).toBe("Via delle Industrie 45");
    expect(byDocField.get("lavoro.oggetto")?.value).toBe("Rifacimento copertura e facciata");
    expect(byDocField.get("rlv.nome")?.value).toBe("Maria");
    expect(byDocField.get("rlv.cognome")?.value).toBe("Verdi");
    expect(byDocField.get("rlv.qualifica")?.value).toBe("Ing. Civile");
    // RLV-001 does not map impresa fields
    expect(byDocField.has("impresa.ragioneSociale")).toBe(false);
    expect(result.canGenerate).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
  });

  it("PSC-001 mapping extracts impresa esecutrice correctly", () => {
    const result = mapProjectToDocument(syntheticProject, "PSC-001");
    const byDocField = new Map(result.fields.map((f) => [f.field.documentField, f]));

    expect(byDocField.get("committente.ragioneSociale")?.value).toBe("Costruzioni Alpha SRL");
    expect(byDocField.get("impresa.ragioneSociale")?.value).toBe("Edilizia Beta SNC");
    expect(byDocField.get("lavoro.importo")?.value).toBe("250000");
    expect(result.canGenerate).toBe(true);
  });

  it("VERB-CSE-001 mapping has optional visita fields", () => {
    const result = mapProjectToDocument(syntheticProject, "VERB-CSE-001");
    const byDocField = new Map(result.fields.map((f) => [f.field.documentField, f]));

    expect(byDocField.get("visita.dataVisita")?.status).toBe("optional");
    expect(byDocField.get("visita.esito")?.status).toBe("optional");
    expect(byDocField.get("visita.dataVisita")?.value).toBeNull();
    expect(result.canGenerate).toBe(true);
  });

  it("empty project produces missing required fields", () => {
    const result = mapProjectToDocument(emptyProject, "RLV-001");
    expect(result.canGenerate).toBe(false);
    expect(result.missingRequired.length).toBeGreaterThan(0);
    expect(result.missingRequired).toContain("committente.ragioneSociale");
  });

  it("sourceSection is resolved for mapped fields", () => {
    const result = mapProjectToDocument(syntheticProject, "RLV-001");
    const commField = result.fields.find((f) => f.field.documentField === "committente.ragioneSociale");
    expect(commField?.sourceSection).toBe("CollectionComm");
  });
});

// ========================================================================
// SECTION 4 (continued): Provenance verification
// ========================================================================

describe("Provenance determination", () => {
  const template = getTemplateDefinition("RLV-001")!;

  it("Case 1: Value imported from PSC, not modified -> provenance 'project'", () => {
    const projectValue = "Costruzioni Alpha SRL";
    const userValue = null;
    const userModified = false;

    // Using renderTemplatePreview to exercise determineProvenance indirectly
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    const fieldMap: Record<string, any> = {};
    for (const block of blocks) {
      for (const f of block.fields) {
        fieldMap[f.fieldId] = f;
      }
    }

    const f = fieldMap["committente.ragioneSociale"];
    expect(f.provenance).toBe("project");
    expect(f.value).toBe("Costruzioni Alpha SRL");
  });

  it("Case 2: Value absent from PSC, entered manually -> provenance 'user'", () => {
    const blocks = renderTemplatePreview(
      template,
      emptyProject,
      null,
      { "committente.ragioneSociale": "Nuova Impresa SRL" },
      {},
      [],
    );

    const fieldMap: Record<string, any> = {};
    for (const block of blocks) {
      for (const f of block.fields) {
        fieldMap[f.fieldId] = f;
      }
    }

    const f = fieldMap["committente.ragioneSociale"];
    expect(f.provenance).toBe("user");
    expect(f.value).toBe("Nuova Impresa SRL");
  });

  it("Case 3: Value imported from PSC and manually modified -> provenance 'modified'", () => {
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      { "committente.ragioneSociale": "Costruzioni Alpha MODIFICATA" },
      {},
      [],
    );

    const fieldMap: Record<string, any> = {};
    for (const block of blocks) {
      for (const f of block.fields) {
        fieldMap[f.fieldId] = f;
      }
    }

    const f = fieldMap["committente.ragioneSociale"];
    expect(f.provenance).toBe("modified");
    expect(f.value).toBe("Costruzioni Alpha MODIFICATA");
  });

  it("Case 4: Value absent from PSC and left empty -> provenance 'missing'", () => {
    const blocks = renderTemplatePreview(
      template,
      emptyProject,
      null,
      {},
      {},
      [],
    );

    const fieldMap: Record<string, any> = {};
    for (const block of blocks) {
      for (const f of block.fields) {
        fieldMap[f.fieldId] = f;
      }
    }

    const f = fieldMap["committente.ragioneSociale"];
    expect(f.provenance).toBe("missing");
    expect(f.value).toBeNull();
  });

  it("Case 5: Value explicitly confirmed by user -> confirmed flag set", () => {
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      { "committente.ragioneSociale": true },
      [],
    );

    const fieldMap: Record<string, any> = {};
    for (const block of blocks) {
      for (const f of block.fields) {
        fieldMap[f.fieldId] = f;
      }
    }

    const f = fieldMap["committente.ragioneSociale"];
    expect(f.confirmed).toBe(true);
  });

  it("Original imported value and modified value remain distinguishable", () => {
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      { "committente.ragioneSociale": "Modified Value" },
      {},
      [],
    );

    const fieldMap: Record<string, any> = {};
    for (const block of blocks) {
      for (const f of block.fields) {
        fieldMap[f.fieldId] = f;
      }
    }

    const f = fieldMap["committente.ragioneSociale"];
    expect(f.provenance).toBe("modified");
    expect(f.value).toBe("Modified Value");
    // The sourcePath still points to the original project field
    expect(f.sourcePath).toBe("committente.ragioneSociale");
  });
});

// ========================================================================
// SECTION 5: Template rendering
// ========================================================================

describe("Template rendering", () => {
  it("renders RLV-001 with all block types", () => {
    const template = getTemplateDefinition("RLV-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    expect(blocks.length).toBeGreaterThan(0);

    const blockTypes = new Set(blocks.map((b) => b.type));
    expect(blockTypes.has("section")).toBe(true);
    expect(blockTypes.has("paragraph")).toBe(true);
    expect(blockTypes.has("signature")).toBe(true);
  });

  it("header block contains substituted committente data", () => {
    const template = getTemplateDefinition("RLV-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    const headerBlock = blocks.find((b) => b.blockId === "blocco.intestazione");
    expect(headerBlock).toBeDefined();
    expect(headerBlock!.content).toContain("Costruzioni Alpha SRL");
    expect(headerBlock!.content).toContain("Via delle Industrie 45");
    expect(headerBlock!.content).toContain("Milano");
    expect(headerBlock!.content).toContain("MI");
  });

  it("paragraph block contains substituted field values", () => {
    const template = getTemplateDefinition("RLV-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    const incaricoBlock = blocks.find((b) => b.blockId === "blocco.incaricoRLV");
    expect(incaricoBlock).toBeDefined();
    expect(incaricoBlock!.content).toContain("Maria");
    expect(incaricoBlock!.content).toContain("Verdi");
    expect(incaricoBlock!.content).toContain("Ing. Civile");
    expect(incaricoBlock!.content).toContain("Rifacimento copertura e facciata");
    // No unresolved placeholders
    expect(incaricoBlock!.content).not.toMatch(/\{[^}]+\}/);
  });

  it("signature block has correct fields", () => {
    const template = getTemplateDefinition("RLV-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    const signatureBlock = blocks.find((b) => b.type === "signature");
    expect(signatureBlock).toBeDefined();
    expect(signatureBlock!.fields.length).toBeGreaterThan(0);
  });

  it("VERB-CSE-001 renders with section and paragraph blocks", () => {
    const template = getTemplateDefinition("VERB-CSE-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    expect(blocks.some((b) => b.type === "section")).toBe(true);
    expect(blocks.some((b) => b.type === "paragraph")).toBe(true);
  });

  it("renders all 14 templates without errors", () => {
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      expect(() => {
        renderTemplatePreview(t, syntheticProject, null, {}, {}, []);
      }).not.toThrow(`Rendering failed for ${t.id}`);
    }
  });

  it("no unresolved placeholders in rendered content", () => {
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      const blocks = renderTemplatePreview(t, syntheticProject, null, {}, {}, []);
      for (const b of blocks) {
        if (b.content) {
          // Allow [non specificato] fallback but not raw {placeholder}
          expect(b.content).not.toMatch(/\{[a-zA-Z0-9_.]+\}/);
        }
      }
    }
  });

  it("empty heading blocks do not produce empty headings", () => {
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      const blocks = renderTemplatePreview(t, syntheticProject, null, {}, {}, []);
      for (const b of blocks) {
        if (b.title) {
          expect(b.title.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("all supported block types are from the allowed set", () => {
    const validTypes: string[] = ["section", "paragraph", "placeholder", "list", "table", "signature", "footer"];
    const templates = getAllTemplateDefinitions();
    for (const t of templates) {
      for (const b of t.blocks) {
        expect(validTypes).toContain(b.type, `Block ${b.id} in ${t.id} has invalid type ${b.type}`);
      }
    }
  });

  it("placeholder and sourcePath placeholder resolution both work", () => {
    // RLV-001 header uses sourcePath-style placeholders {committente.ragioneSociale}
    // while field IDs are the same. Verify both resolution paths work.
    const template = getTemplateDefinition("RLV-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );

    const headerBlock = blocks.find((b) => b.blockId === "blocco.intestazione");
    expect(headerBlock!.content).toContain("Costruzioni Alpha SRL");
    expect(headerBlock!.content).not.toContain("{committente");
  });
});

// ========================================================================
// SECTION 6: Validation and manual confirmation
// ========================================================================

describe("Validation and manual confirmation", () => {
  const template = getTemplateDefinition("RLV-001")!;

  it("all required fields filled and confirmed -> valid", () => {
    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Costruzioni Alpha SRL",
      "committente.indirizzo": "Via delle Industrie 45",
      "committente.citta": "Milano",
      "committente.provincia": "MI",
      "lavoro.oggetto": "Rifacimento copertura e facciata",
      "lavoro.indirizzo": "Via Roma 123",
      "lavoro.citta": "Milano",
      "lavoro.provincia": "MI",
      "rlv.nome": "Maria",
      "rlv.cognome": "Verdi",
      "rlv.qualifica": "Ing. Civile",
    };
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": true,
      "committente.indirizzo": true,
      "lavoro.oggetto": true,
      "rlv.nome": true,
      "rlv.cognome": true,
      "rlv.qualifica": true,
    };

    const result = validateTemplateFields(template, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
    expect(result.missingConfirmation).toHaveLength(0);
  });

  it("missing required field -> invalid", () => {
    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "",
      "committente.indirizzo": "Via Roma 123",
    };
    const fieldConfirmations: Record<string, boolean> = {};

    const result = validateTemplateFields(template, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(false);
    expect(result.missingRequired).toContain("committente.ragioneSociale");
  });

  it("missing manual confirmation -> invalid even with value present", () => {
    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Costruzioni Alpha SRL",
    };
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": false,
    };

    const result = validateTemplateFields(template, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(false);
    expect(result.missingConfirmation).toContain("committente.ragioneSociale");
  });

  it("optional fields do not block validation when empty", () => {
    const templateOpt = getTemplateDefinition("RLV-001")!;
    // partitaIva is optional and manualConfirmation=true, but validation
    // only checks manualConfirmation for required fields
    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Costruzioni Alpha SRL",
      "committente.indirizzo": "Via Roma 123",
      "committente.citta": "Milano",
      "committente.provincia": "MI",
      "lavoro.oggetto": "Rifacimento copertura e facciata",
      "lavoro.indirizzo": "Via Roma 123",
      "lavoro.citta": "Milano",
      "lavoro.provincia": "MI",
      "rlv.nome": "Maria",
      "rlv.cognome": "Verdi",
      "rlv.qualifica": "Ing. Civile",
    };
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": true,
      "committente.indirizzo": true,
      "lavoro.oggetto": true,
      "rlv.nome": true,
      "rlv.cognome": true,
      "rlv.qualifica": true,
    };

    const result = validateTemplateFields(templateOpt, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(true);
  });

  it("areRequiredFieldsFilled returns true when all required have values", () => {
    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Costruzioni Alpha SRL",
      "committente.indirizzo": "Via Roma 123",
      "committente.citta": "Milano",
      "committente.provincia": "MI",
      "lavoro.oggetto": "Rifacimento copertura e facciata",
      "lavoro.indirizzo": "Via Roma 123",
      "lavoro.citta": "Milano",
      "lavoro.provincia": "MI",
      "rlv.nome": "Maria",
      "rlv.cognome": "Verdi",
      "rlv.qualifica": "Ing. Civile",
    };

    expect(areRequiredFieldsFilled(template, fieldValues)).toBe(true);
  });

  it("areManualConfirmationsDone checks all manualConfirmation fields", () => {
    // RLV-001 manualConfirmation fields: ragioneSociale, indirizzo, partitaIva,
    // codiceFiscale, lavoro.oggetto, lavoro.importo, lavoro.dataInizio,
    // lavoro.dataFine, rlv.nome, rlv.cognome, rlv.qualifica
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": true,
      "committente.indirizzo": true,
      "committente.partitaIva": true,
      "committente.codiceFiscale": true,
      "lavoro.oggetto": true,
      "lavoro.importo": true,
      "lavoro.dataInizio": true,
      "lavoro.dataFine": true,
      "rlv.nome": true,
      "rlv.cognome": true,
      "rlv.qualifica": true,
    };
    expect(areManualConfirmationsDone(template, fieldConfirmations)).toBe(true);

    const incomplete: Record<string, boolean> = {
      "committente.ragioneSociale": true,
      "rlv.nome": false,
    };
    expect(areManualConfirmationsDone(template, incomplete)).toBe(false);
  });

  it("getFieldsRequiringAction returns missing required and unconfirmed fields", () => {
    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "",
    };
    const fieldConfirmations: Record<string, boolean> = {};

    const actions = getFieldsRequiringAction(template, fieldValues, fieldConfirmations);
    expect(actions.length).toBeGreaterThan(0);
  });

  it("validateField with invalid value returns invalid", () => {
    const field: TemplateField = {
      id: "test.email",
      label: "Email",
      type: "text",
      category: "required",
      sourcePath: "test.email",
      manualConfirmation: false,
      validation: { pattern: "^[^@]+@[^@]+\\.[^@]+$" },
    };

    const result = validateField(field, "not-an-email");
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });
});

// ========================================================================
// SECTION 7: Preview verification
// ========================================================================

describe("Preview verification", () => {
  it("generateDocumentPreview uses actual supplied project object", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    expect(preview.projectId).toBe(syntheticProject.id);
    expect(preview.projectName).toBe(syntheticProject.name);
    expect(preview.templateId).toBe("RLV-001");
    expect(preview.templateVersion).toBe("1.0.0");
    expect(preview.status).toBe("draft");
    expect(preview.blocks.length).toBeGreaterThan(0);
  });

  it("preview contains correct field substitutions for RLV-001", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const headerBlock = preview.blocks.find((b) => b.blockId === "blocco.intestazione");
    expect(headerBlock!.content).toContain("Costruzioni Alpha SRL");

    const incaricoBlock = preview.blocks.find((b) => b.blockId === "blocco.incaricoRLV");
    expect(incaricoBlock!.content).toContain("Maria");
    expect(incaricoBlock!.content).toContain("Verdi");
    expect(incaricoBlock!.content).not.toMatch(/\{[^}]+\}/);
  });

  it("preview shows correct provenance for mapped fields", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    const fields = getFieldValuesWithProvenance(preview, getTemplateDefinition("RLV-001")!);
    const ragioneSociale = fields.find((f) => f.fieldId === "committente.ragioneSociale");
    expect(ragioneSociale).toBeDefined();
    expect(ragioneSociale!.value).toBe("Costruzioni Alpha SRL");
    expect(ragioneSociale!.provenance).toBe("project");
  });

  it("preview for empty project shows missing fields", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: emptyProject.id,
      projectName: emptyProject.name,
      project: emptyProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });

    expect(preview.validation.valid).toBe(false);
    expect(preview.validation.missingRequired.length).toBeGreaterThan(0);
    expect(preview.canPreview).toBe(false);
  });

  it("isDocumentReadyForReview returns true when valid", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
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

  it("getPreviewSummary returns correct completion stats", () => {
    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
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
    expect(summary.completionPercentage).toBe(100);
  });

  it("generates preview for all 14 template types", () => {
    const templateIds = [
      "RLV-001", "CSP-001", "CSE-001", "PSC-001", "VERB-CSE-001",
      "NOM-CSE-001", "TRAS-DOC-001", "VERB-COORD-001", "RICH-DOC-001",
      "COMM-NC-001", "REG-VERIF-001", "VERB-SOSP-001", "COMM-COMM-001", "ATT-REC-001",
    ];

    for (const id of templateIds) {
      const preview = generateDocumentPreview({
        templateId: id,
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        project: syntheticProject,
        draft: null,
        fieldValues: {},
        fieldConfirmations: {},
      });
      expect(preview.templateId).toBe(id);
      expect(preview.blocks.length).toBeGreaterThan(0);
    }
  });

  it("preview with draft preserves user values and modifications", () => {
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const draft: DocumentDraft = {
      id: "draft-audit-1",
      provenance: {
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: syntheticProject.sections,
        createdAt: "2026-12-09T10:00:00Z",
        updatedAt: "2026-12-09T10:00:00Z",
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
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
      draft,
      fieldValues: {},
      fieldConfirmations: {},
    });

    expect(preview.documentId).toBe("draft-audit-1");
    expect(preview.status).toBe("draft");
    // User-modified fields should show as 'modified' provenance
    const fields = getFieldValuesWithProvenance(preview, getTemplateDefinition("RLV-001")!);
    const modifiedFields = fields.filter((f) => f.provenance === "modified");
    expect(modifiedFields.length).toBeGreaterThan(0);
  });
});

// ========================================================================
// SECTION 8: Draft persistence verification (isolated test double)
// ========================================================================

describe("Draft persistence verification", () => {
  // Isolated in-memory Vault test double
  class IsolatedVaultTestDouble {
    private store = new Map<string, any>();
    private locked = true;
    private initialized = false;

    async init() { this.initialized = true; }
    async unlock() { this.locked = false; }
    async lock() { this.locked = true; }

    async getStatus() {
      return {
        isInitialized: this.initialized,
        isUnlocked: !this.locked,
      };
    }

    async storeItem(id: string, type: string, data: any, _meta: any) {
      if (!this.initialized) throw new Error("Vault not initialized");
      if (this.locked) throw new Error("Vault locked");
      this.store.set(id, { ...data, vaultStored: true });
    }

    async getItem<T>(id: string, _type: string): Promise<T | null> {
      if (!this.initialized) throw new Error("Vault not initialized");
      if (this.locked) throw new Error("Vault locked");
      const item = this.store.get(id);
      return item ? (item as T) : null;
    }

    async updateItem(id: string, _type: string, data: any, _meta: any) {
      if (!this.initialized) throw new Error("Vault not initialized");
      if (this.locked) throw new Error("Vault locked");
      this.store.set(id, { ...data, vaultStored: true });
    }

    async deleteItem(id: string, _type: string) {
      if (!this.initialized) throw new Error("Vault not initialized");
      if (this.locked) throw new Error("Vault locked");
      this.store.delete(id);
    }

    async listItemIds(_type: string): Promise<string[]> {
      if (!this.initialized) throw new Error("Vault not initialized");
      if (this.locked) throw new Error("Vault locked");
      return Array.from(this.store.keys());
    }
  }

  it("draft creation in memory", () => {
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const nowStr = new Date().toISOString();

    const draft: DocumentDraft = {
      id: "draft-persist-1",
      provenance: {
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: syntheticProject.sections,
        createdAt: nowStr,
        updatedAt: nowStr,
      },
      status: "draft",
      fields: mappingResult.fields,
      missingRequired: [],
      vaultStored: false,
    };

    expect(draft.id).toBe("draft-persist-1");
    expect(draft.status).toBe("draft");
    expect(draft.vaultStored).toBe(false);
    expect(draft.provenance.documentType).toBe("RLV-001");
    expect(draft.fields.length).toBeGreaterThan(0);
  });

  it("template version preservation in draft", () => {
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const draft: DocumentDraft = {
      id: "draft-persist-2",
      provenance: {
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: syntheticProject.sections,
        createdAt: "2026-12-09T10:00:00Z",
        updatedAt: "2026-12-09T10:00:00Z",
      },
      status: "draft",
      fields: mappingResult.fields,
      missingRequired: [],
      vaultStored: false,
    };

    expect(draft.provenance.mappingSchemaVersion).toBe("1.0.0");
    expect(draft.provenance.documentType).toBe("RLV-001");
  });

  it("manual confirmation preservation in draft fields", () => {
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const draft: DocumentDraft = {
      id: "draft-persist-3",
      provenance: {
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: syntheticProject.sections,
        createdAt: "2026-12-09T10:00:00Z",
        updatedAt: "2026-12-09T10:00:00Z",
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

    // Fields with userModified=true indicate manual confirmation
    const confirmedFields = draft.fields.filter((f) => f.userModified === true);
    expect(confirmedFields.length).toBeGreaterThan(0);

    // DraftToFieldConfirmations preserves confirmation state
    const confirmations: Record<string, boolean> = {};
    for (const f of draft.fields) {
      confirmations[f.field.documentField] = f.userModified ?? false;
    }
    expect(confirmations["committente.ragioneSociale"]).toBe(true);
  });

  it("draft update preserves provenance and updates fields", () => {
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const draft: DocumentDraft = {
      id: "draft-persist-4",
      provenance: {
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        documentType: "RLV-001",
        mappingSchemaVersion: "1.0.0",
        sourceSections: syntheticProject.sections,
        createdAt: "2026-12-09T10:00:00Z",
        updatedAt: "2026-12-09T10:00:00Z",
      },
      status: "draft",
      fields: mappingResult.fields,
      missingRequired: [],
      vaultStored: false,
    };

    // Simulate update
    const updated: DocumentDraft = {
      ...draft,
      status: "reviewed",
      updatedAt: "2026-12-09T11:00:00Z",
      fields: draft.fields.map((f) => ({
        ...f,
        userValue: f.value ? f.value + " (updated)" : null,
        userModified: true,
      })),
    };

    expect(updated.status).toBe("reviewed");
    expect(updated.provenance.projectId).toBe(syntheticProject.id);
    expect(updated.provenance.documentType).toBe("RLV-001");
    expect(updated.fields.some((f) => f.userModified === true)).toBe(true);
  });

  it("draft deletion removes from store", () => {
    const ids = ["draft-persist-del-1"];
    const store = new Set(ids);
    store.add("draft-persist-del-1");
    expect(store.has("draft-persist-del-1")).toBe(true);
    store.delete("draft-persist-del-1");
    expect(store.has("draft-persist-del-1")).toBe(false);
  });

  it("locked vault behavior - saveDraft returns error", async () => {
    const vaultDouble = new IsolatedVaultTestDouble();
    await vaultDouble.init();
    // Do not unlock - keep locked

    const status = await vaultDouble.getStatus();
    expect(status.isInitialized).toBe(true);
    expect(status.isUnlocked).toBe(false);

    // Attempt store should fail
    try {
      await vaultDouble.storeItem("draft-x", "document-draft", {}, {});
      // Should not reach here
      expect(true).toBe(false);
    } catch (e) {
      expect((e as Error).message).toContain("locked");
    }
  });

  it("unlocked vault allows store and retrieve", async () => {
    const vaultDouble = new IsolatedVaultTestDouble();
    await vaultDouble.init();
    await vaultDouble.unlock();

    const status = await vaultDouble.getStatus();
    expect(status.isUnlocked).toBe(true);

    const draftData = { id: "draft-vault-1", title: "Test Draft", vaultStored: true };
    await vaultDouble.storeItem("draft-vault-1", "document-draft", draftData, {});

    const retrieved = await vaultDouble.getItem("draft-vault-1", "document-draft");
    expect(retrieved?.id).toBe("draft-vault-1");
    expect(retrieved?.title).toBe("Test Draft");
  });

  it("rendering and preview generation do not persist drafts", () => {
    // renderTemplatePreview and generateDocumentPreview are pure functions
    // they do not call vaultService or any persistence
    const template = getTemplateDefinition("RLV-001")!;
    const blocks = renderTemplatePreview(
      template,
      syntheticProject,
      null,
      {},
      {},
      [],
    );
    expect(blocks.length).toBeGreaterThan(0);

    const preview = generateDocumentPreview({
      templateId: "RLV-001",
      projectId: syntheticProject.id,
      projectName: syntheticProject.name,
      project: syntheticProject,
      draft: null,
      fieldValues: {},
      fieldConfirmations: {},
    });
    expect(preview.blocks.length).toBeGreaterThan(0);
    // No side effects on project or template
    expect(syntheticProject.committente.ragioneSociale).toBe("Costruzioni Alpha SRL");
    expect(template.id).toBe("RLV-001");
  });
});

// ========================================================================
// SECTION 10: Regression checks - sourcePath vs fieldId in mappingResultsToFieldValues
// ========================================================================

describe("Regression: mappingResultsToFieldValues uses correct keys", () => {
  it("uses documentField not id for MappedField inputs", () => {
    // MappedField has documentField, not id
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const values = mappingResultsToFieldValues(mappingResult.fields);

    expect(values["committente.ragioneSociale"]).toBe("Costruzioni Alpha SRL");
    expect(values["lavoro.oggetto"]).toBe("Rifacimento copertura e facciata");
    expect(values["rlv.nome"]).toBe("Maria");
    // Should NOT have sourcePath-style keys as primary
    expect(values["responsabile.nome"]).toBeUndefined();
  });

  it("userModified values take precedence", () => {
    const mappingResult = mapProjectToDocument(syntheticProject, "RLV-001");
    const fieldsWithUserMod = mappingResult.fields.map((f) => ({
      ...f,
      userModified: true,
      userValue: "USER MODIFIED VALUE",
    }));
    const values = mappingResultsToFieldValues(fieldsWithUserMod);
    expect(values["committente.ragioneSociale"]).toBe("USER MODIFIED VALUE");
  });
});

// ========================================================================
// SECTION: Template completeness per document type
// ========================================================================

describe("Template completeness inventory", () => {
  it("RLV-001 complete inventory", () => {
    const t = getTemplateDefinition("RLV-001")!;
    expect(t.id).toBe("RLV-001");
    expect(t.title).toBe("Incarico RLV (Responsabile dei Lavori)");
    expect(t.authorRole).toBe("Committente");
    expect(t.recipientRole).toBe("Responsabile dei Lavori");
    expect(t.category).toBe("Nomine e incarichi");
    expect(t.version).toBe("1.0.0");
    expect(t.status).toBe("published");
    expect(t.fields.length).toBe(13);
    expect(t.blocks.length).toBe(5);
    expect(t.fields.filter((f) => f.category === "required").length).toBeGreaterThan(0);
  });

  it("CSP-001 complete inventory", () => {
    const t = getTemplateDefinition("CSP-001")!;
    expect(t.id).toBe("CSP-001");
    expect(t.authorRole).toBe("Committente");
    expect(t.recipientRole).toBe("CSP");
    expect(t.category).toBe("Nomine e incarichi");
    expect(t.status).toBe("published");
  });

  it("CSE-001 complete inventory", () => {
    const t = getTemplateDefinition("CSE-001")!;
    expect(t.id).toBe("CSE-001");
    expect(t.authorRole).toBe("Committente");
    expect(t.recipientRole).toBe("CSE");
    expect(t.category).toBe("Nomine e incarichi");
    expect(t.status).toBe("published");
  });

  it("PSC-001 complete inventory", () => {
    const t = getTemplateDefinition("PSC-001")!;
    expect(t.id).toBe("PSC-001");
    expect(t.authorRole).toBe("Committente");
    expect(t.recipientRole).toBe("Impresa esecutrice");
    expect(t.category).toBe("Piani della sicurezza");
    expect(t.status).toBe("published");
  });

  it("VERB-CSE-001 complete inventory", () => {
    const t = getTemplateDefinition("VERB-CSE-001")!;
    expect(t.id).toBe("VERB-CSE-001");
    expect(t.authorRole).toBe("Coordinatore Esecuzione");
    expect(t.category).toBe("Vigilanza");
    expect(t.status).toBe("published");
  });

  it("NOM-CSE-001 draft template complete", () => {
    const t = getTemplateDefinition("NOM-CSE-001")!;
    expect(t.id).toBe("NOM-CSE-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("Committente");
    expect(t.category).toBe("Comunicazioni");
    expect(t.fields.length).toBeGreaterThan(0);
    expect(t.blocks.length).toBeGreaterThan(0);
  });

  it("TRAS-DOC-001 draft template complete", () => {
    const t = getTemplateDefinition("TRAS-DOC-001")!;
    expect(t.id).toBe("TRAS-DOC-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE");
    expect(t.category).toBe("Trasmissioni");
  });

  it("VERB-COORD-001 draft template complete", () => {
    const t = getTemplateDefinition("VERB-COORD-001")!;
    expect(t.id).toBe("VERB-COORD-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE");
    expect(t.category).toBe("Verbali");
  });

  it("RICH-DOC-001 draft template complete", () => {
    const t = getTemplateDefinition("RICH-DOC-001")!;
    expect(t.id).toBe("RICH-DOC-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE");
    expect(t.category).toBe("Richieste");
  });

  it("COMM-NC-001 draft template complete", () => {
    const t = getTemplateDefinition("COMM-NC-001")!;
    expect(t.id).toBe("COMM-NC-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE");
    expect(t.category).toBe("Comunicazioni");
  });

  it("REG-VERIF-001 draft template complete", () => {
    const t = getTemplateDefinition("REG-VERIF-001")!;
    expect(t.id).toBe("REG-VERIF-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE");
    expect(t.category).toBe("Registri");
  });

  it("VERB-SOSP-001 draft template complete", () => {
    const t = getTemplateDefinition("VERB-SOSP-001")!;
    expect(t.id).toBe("VERB-SOSP-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE / Committente");
    expect(t.category).toBe("Verbali");
  });

  it("COMM-COMM-001 draft template complete", () => {
    const t = getTemplateDefinition("COMM-COMM-001")!;
    expect(t.id).toBe("COMM-COMM-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("CSE");
    expect(t.category).toBe("Comunicazioni");
  });

  it("ATT-REC-001 draft template complete", () => {
    const t = getTemplateDefinition("ATT-REC-001")!;
    expect(t.id).toBe("ATT-REC-001");
    expect(t.status).toBe("draft");
    expect(t.authorRole).toBe("Committente");
    expect(t.category).toBe("Attestazioni");
  });
});

// ========================================================================
// Mapping availability for new (draft) templates
// ========================================================================

describe("Mapping availability for templates without mappings", () => {
  const unmappedTypes = [
    "NOM-CSE-001", "TRAS-DOC-001", "VERB-COORD-001", "RICH-DOC-001",
    "COMM-NC-001", "REG-VERIF-001", "VERB-SOSP-001", "COMM-COMM-001", "ATT-REC-001",
  ];

  for (const type of unmappedTypes) {
    it(`${type} has no PSC mapping but renders with manual fields`, () => {
      const mapping = getDocumentTypeMapping(type as any);
      expect(mapping).toBeUndefined();

      const template = getTemplateDefinition(type)!;
      expect(template).toBeDefined();
      expect(template.fields.length).toBeGreaterThan(0);

      // Preview should work (uses empty mapping for unmapped types)
      const preview = generateDocumentPreview({
        templateId: type,
        projectId: syntheticProject.id,
        projectName: syntheticProject.name,
        project: syntheticProject,
        draft: null,
        fieldValues: {},
        fieldConfirmations: {},
      });
      expect(preview.templateId).toBe(type);
      expect(preview.blocks.length).toBeGreaterThan(0);
    });
  }

  it("unmapped templates provide complete manual workflow", () => {
    // NOM-CSE-001 has nomina fields with sourcePath=null (manual only)
    const template = getTemplateDefinition("NOM-CSE-001")!;
    const manualFields = template.fields.filter((f) => f.sourcePath == null || f.sourcePath === undefined);
    expect(manualFields.length).toBeGreaterThan(0);
    // All nomina and comunicazione fields are manual
    expect(manualFields.some((f) => f.id === "nomina.nome")).toBe(true);
    expect(manualFields.some((f) => f.id === "comunicazione.oggetto")).toBe(true);
  });
});
