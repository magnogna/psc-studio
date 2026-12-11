/**
 * Regression tests for FASE 4E.2: Field validation.
 *
 * Tests cover:
 * - Required fields
 * - Optional fields
 * - Conditional fields
 * - Manual confirmation
 * - Validation failures
 * - Field requiring action
 */

import { describe, expect, it } from "vitest";

import {
  validateField,
  validateTemplateFields,
  validateDocumentPreview,
  areRequiredFieldsFilled,
  areManualConfirmationsDone,
  getFieldsRequiringAction,
  getFieldId,
} from "@/lib/document-draft/validation";
import { getTemplateDefinition } from "@/lib/document-draft/catalog";
import type { TemplateField } from "@/lib/document-draft/types";

describe("Field validation", () => {
  it("validates required field with value", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo obbligatorio",
      type: "text",
      category: "required",
      sourcePath: "test.path",
      manualConfirmation: false,
    };

    const result = validateField(field, "valore presente");
    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("fails required field without value", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo obbligatorio",
      type: "text",
      category: "required",
      sourcePath: "test.path",
      manualConfirmation: false,
    };

    const result = validateField(field, "");
    expect(result.valid).toBe(false);
    expect(result.error).toContain("obbligatorio");
  });

  it("passes optional field without value", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo opzionale",
      type: "text",
      category: "optional",
      sourcePath: null,
      manualConfirmation: false,
    };

    const result = validateField(field, "");
    expect(result.valid).toBe(true);
  });

  it("passes optional field with value", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo opzionale",
      type: "text",
      category: "optional",
      sourcePath: null,
      manualConfirmation: false,
    };

    const result = validateField(field, "valore");
    expect(result.valid).toBe(true);
  });

  it("validates minLength constraint", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo con lunghezza minima",
      type: "text",
      category: "required",
      sourcePath: null,
      manualConfirmation: false,
      validation: { minLength: 10 },
    };

    const result = validateField(field, "breve");
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Minimo 10 caratteri");
  });

  it("validates maxLength constraint", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo con lunghezza massima",
      type: "text",
      category: "required",
      sourcePath: null,
      manualConfirmation: false,
      validation: { maxLength: 5 },
    };

    const result = validateField(field, "questo è troppo lungo");
    expect(result.valid).toBe(false);
    expect(result.error).toContain("Massimo 5 caratteri");
  });

  it("validates pattern constraint", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo con pattern",
      type: "text",
      category: "required",
      sourcePath: null,
      manualConfirmation: false,
      validation: { pattern: "^[A-Z]+$" },
    };

    const result = validateField(field, "lowercase");
    expect(result.valid).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("passes pattern constraint with valid value", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Campo con pattern",
      type: "text",
      category: "required",
      sourcePath: null,
      manualConfirmation: false,
      validation: { pattern: "^[A-Z]+$" },
    };

    const result = validateField(field, "UPPERCASE");
    expect(result.valid).toBe(true);
  });
});

describe("Template field validation", () => {
  it("validates all required fields", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Edilizia Rossi SRL",
      "committente.indirizzo": "Via Roma 123",
      "committente.citta": "Milano",
      "committente.provincia": "MI",
      "lavoro.oggetto": "Rifacimento copertura",
      "lavoro.indirizzo": "Via Roma 123",
      "lavoro.citta": "Milano",
      "lavoro.provincia": "MI",
      "rlv.nome": "Luca",
      "rlv.cognome": "Bianchi",
      "rlv.qualifica": "Geometra",
    };
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": true,
      "committente.indirizzo": true,
      "committente.citta": true,
      "committente.provincia": true,
      "lavoro.oggetto": true,
      "rlv.nome": true,
      "rlv.cognome": true,
      "rlv.qualifica": true,
    };

    // Debug: check each required field
    console.error("DEBUG fieldValues keys:", Object.keys(fieldValues));
    for (const field of template!.fields) {
      if (field.category === "required") {
        const fieldId = getFieldId(field);
        const value = fieldValues[fieldId];
        console.error(`  field.id="${field.id}", getFieldId="${fieldId}", value="${value}", missing=${value == null || value === ""}`);
      }
    }

    const result = validateTemplateFields(template!, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(true);
    expect(result.missingRequired).toHaveLength(0);
    expect(result.missingConfirmation).toHaveLength(0);
  });

  it("detects missing required fields", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "",
      "committente.indirizzo": "Via Roma 123",
    };
    const fieldConfirmations: Record<string, boolean> = {};

    const result = validateTemplateFields(template!, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(false);
    expect(result.missingRequired.length).toBeGreaterThan(0);
    expect(result.missingRequired).toContain("committente.ragioneSociale");
  });

  it("detects missing manual confirmations", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Edilizia Rossi SRL",
    };
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": false,
    };

    const result = validateTemplateFields(template!, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(false);
    expect(result.missingConfirmation.length).toBeGreaterThan(0);
    expect(result.missingConfirmation).toContain("committente.ragioneSociale");
  });

  it("validates document preview", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const project: any = {
      id: "test",
      name: "test",
      committente: { ragioneSociale: "Edilizia Rossi SRL" },
      lavoro: { oggetto: "Rifacimento copertura" },
      sections: [],
    };

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Edilizia Rossi SRL",
      "lavoro.oggetto": "Rifacimento copertura",
    };
    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": true,
    };

    const result = validateDocumentPreview(template!, project, fieldValues, fieldConfirmations);
    expect(result.valid).toBe(false); // Altri campi obbligatori mancano
    expect(result.missingRequired.length).toBeGreaterThan(0);
  });
});

describe("Required fields check", () => {
  it("returns true when all required fields filled", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "Edilizia Rossi SRL",
      "committente.indirizzo": "Via Roma 123",
      "committente.citta": "Milano",
      "committente.provincia": "MI",
      "lavoro.oggetto": "Rifacimento copertura",
      "lavoro.indirizzo": "Via Roma 123",
      "lavoro.citta": "Milano",
      "lavoro.provincia": "MI",
      "rlv.nome": "Luca",
      "rlv.cognome": "Bianchi",
      "rlv.qualifica": "Geometra",
    };

    // Debug: list all required fields and their values
    console.error("DEBUG: Checking all required fields:");
    for (const field of template!.fields) {
      if (field.category === "required") {
        const fieldId = getFieldId(field);
        const value = fieldValues[fieldId];
        const isMissing = value == null || value === "";
        console.error(`  ${fieldId}: value="${value}", missing=${isMissing}`);
      }
    }

    expect(areRequiredFieldsFilled(template!, fieldValues)).toBe(true);
  });

  it("returns false when required field missing", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "",
      "committente.indirizzo": "Via Roma 123",
    };

    expect(areRequiredFieldsFilled(template!, fieldValues)).toBe(false);
  });
});

describe("Manual confirmations check", () => {
  it("returns true when all confirmations done", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    // Tutti i campi con manualConfirmation=true devono essere confermati
    const fieldConfirmations: Record<string, boolean> = {};
    for (const field of template!.fields) {
      if (field.manualConfirmation) {
        fieldConfirmations[getFieldId(field)] = true;
      }
    }

    expect(areManualConfirmationsDone(template!, fieldConfirmations)).toBe(true);
  });

  it("returns false when confirmation missing", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldConfirmations: Record<string, boolean> = {
      "committente.ragioneSociale": false,
    };

    expect(areManualConfirmationsDone(template!, fieldConfirmations)).toBe(false);
  });
});

describe("Fields requiring action", () => {
  it("returns fields requiring action", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {
      "committente.ragioneSociale": "",
    };
    const fieldConfirmations: Record<string, boolean> = {};

    const fields = getFieldsRequiringAction(template!, fieldValues, fieldConfirmations);
    expect(fields.length).toBeGreaterThan(0);
    expect(fields.some((f) => f.id === "committente.ragioneSociale")).toBe(true);
  });

  it("returns empty array when all fields complete", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();

    const fieldValues: Record<string, string> = {};
    const fieldConfirmations: Record<string, boolean> = {};

    // Tutti i campi obbligatori devono avere un valore
    for (const field of template.fields) {
      if (field.category === "required") {
        fieldValues[field.id] = "valore";
      }
      if (field.manualConfirmation) {
        fieldConfirmations[field.id] = true;
      }
    }

    const fields = getFieldsRequiringAction(template!, fieldValues, fieldConfirmations);
    expect(fields.length).toBe(0);
  });
});

describe("Field validation result structure", () => {
  it("returns valid field result structure", () => {
    const field: TemplateField = {
      id: "test.field",
      label: "Testo",
      type: "text",
      category: "required",
      sourcePath: null,
      manualConfirmation: false,
    };

    const validResult = validateField(field, "valore");
    expect(validResult.fieldId).toBe("test.field");
    expect(validResult.valid).toBe(true);

    const invalidResult = validateField(field, "");
    expect(invalidResult.fieldId).toBe("test.field");
    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.error).toBeDefined();
  });
});
