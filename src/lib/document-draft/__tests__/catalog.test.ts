/**
 * Regression tests for FASE 4E.2: Document catalog integrity.
 *
 * Tests cover:
 * - Catalog integrity (unique IDs, valid structure)
 * - Template versioning
 * - All existing document types
 * - New document definitions
 * - Catalog entries (field counts, required fields)
 */

import { describe, expect, it } from "vitest";

import {
  getAllTemplateDefinitions,
  getTemplateDefinition,
  getAllCatalogEntries,
  getCatalogEntriesByCategory,
  getCatalogEntriesByStatus,
  getCatalogCategories,
  getCatalogAuthorRoles,
  TEMPLATE_DEFINITIONS,
} from "@/lib/document-draft";
import type { TemplateDefinition } from "@/lib/document-draft/types";

describe("Document catalog integrity", () => {
  it("returns all template definitions", () => {
    const templates = getAllTemplateDefinitions();
    expect(templates.length).toBeGreaterThanOrEqual(5);
  });

  it("has unique template IDs", () => {
    const templates = getAllTemplateDefinitions();
    const ids = templates.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has valid template structure", () => {
    const templates = getAllTemplateDefinitions();
    for (const template of templates) {
      expect(template.id).toBeDefined();
      expect(template.title).toBeDefined();
      expect(template.authorRole).toBeDefined();
      expect(template.category).toBeDefined();
      expect(template.purpose).toBeDefined();
      expect(template.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(["draft", "published", "archived"]).toContain(template.status);
      expect(template.fields.length).toBeGreaterThan(0);
      expect(template.blocks.length).toBeGreaterThan(0);
    }
  });

  it("has unique template IDs in catalog entries", () => {
    const entries = getAllCatalogEntries();
    const ids = entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("catalog entries match template definitions", () => {
    const templates = getAllTemplateDefinitions();
    const entries = getAllCatalogEntries();
    expect(entries.length).toBe(templates.length);

    for (const entry of entries) {
      const template = getTemplateDefinition(entry.id);
      expect(template).toBeDefined();
      expect(template!.title).toBe(entry.title);
      expect(template!.version).toBe(entry.version);
      expect(template!.fields.length).toBe(entry.fieldCount);
    }
  });
});

describe("Catalog entries by category", () => {
  it("returns entries filtered by category", () => {
    const categories = getCatalogCategories();
    expect(categories.length).toBeGreaterThan(0);

    for (const category of categories) {
      const entries = getCatalogEntriesByCategory(category);
      expect(entries.length).toBeGreaterThan(0);
      for (const entry of entries) {
        expect(entry.category).toBe(category);
      }
    }
  });

  it("returns entries filtered by status", () => {
    const statuses: ("draft" | "published" | "archived")[] = [
      "draft",
      "published",
      "archived",
    ];

    for (const status of statuses) {
      const entries = getCatalogEntriesByStatus(status);
      for (const entry of entries) {
        expect(entry.status).toBe(status);
      }
    }
  });
});

describe("Catalog author roles", () => {
  it("returns unique author roles", () => {
    const roles = getCatalogAuthorRoles();
    expect(roles.length).toBeGreaterThan(0);
    expect(new Set(roles).size).toBe(roles.length);
  });
});

describe("Existing document types preserved", () => {
  const existingTypes: string[] = [
    "RLV-001",
    "CSP-001",
    "CSE-001",
    "PSC-001",
    "VERB-CSE-001",
  ];

  it.each(existingTypes)("template %s exists", (id) => {
    const template = getTemplateDefinition(id);
    expect(template).toBeDefined();
    expect(template!.id).toBe(id);
  });

  it("RLV-001 has correct metadata", () => {
    const template = getTemplateDefinition("RLV-001");
    expect(template).toBeDefined();
    expect(template!.title).toBe("Incarico RLV (Responsabile dei Lavori)");
    expect(template!.authorRole).toBe("Committente");
    expect(template!.category).toBe("Nomine e incarichi");
    expect(template!.status).toBe("published");
  });

  it("CSP-001 has correct metadata", () => {
    const template = getTemplateDefinition("CSP-001");
    expect(template).toBeDefined();
    expect(template!.title).toBe("Designazione CSP");
    expect(template!.authorRole).toBe("Committente");
    expect(template!.category).toBe("Nomine e incarichi");
  });

  it("CSE-001 has correct metadata", () => {
    const template = getTemplateDefinition("CSE-001");
    expect(template).toBeDefined();
    expect(template!.title).toBe("Designazione CSE");
    expect(template!.authorRole).toBe("Committente");
    expect(template!.category).toBe("Nomine e incarichi");
  });

  it("PSC-001 has correct metadata", () => {
    const template = getTemplateDefinition("PSC-001");
    expect(template).toBeDefined();
    expect(template!.title).toBe("Trasmissione PSC all'impresa esecutrice");
    expect(template!.authorRole).toBe("Committente");
    expect(template!.category).toBe("Piani della sicurezza");
  });

  it("VERB-CSE-001 has correct metadata", () => {
    const template = getTemplateDefinition("VERB-CSE-001");
    expect(template).toBeDefined();
    expect(template!.title).toBe("Verbale di visita [CONFORME]");
    expect(template!.authorRole).toBe("Coordinatore Esecuzione");
    expect(template!.category).toBe("Vigilanza");
  });
});

describe("New document types", () => {
  const newTypes: string[] = [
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

  it.each(newTypes)("new template %s exists", (id) => {
    const template = getTemplateDefinition(id);
    expect(template).toBeDefined();
    expect(template!.id).toBe(id);
    expect(template!.title).toBeDefined();
    expect(template!.purpose).toBeDefined();
    expect(template!.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("new templates have valid structure", () => {
    for (const id of newTypes) {
      const template = getTemplateDefinition(id);
      expect(template).toBeDefined();
      expect(template!.fields.length).toBeGreaterThan(0);
      expect(template!.blocks.length).toBeGreaterThan(0);
    }
  });
});

describe("Template versioning", () => {
  it("all templates have semantic versioning", () => {
    const templates = getAllTemplateDefinitions();
    for (const template of templates) {
      expect(template.version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it("existing templates have version 1.0.0", () => {
    const existingTypes: string[] = [
      "RLV-001",
      "CSP-001",
      "CSE-001",
      "PSC-001",
      "VERB-CSE-001",
    ];
    for (const id of existingTypes) {
      const template = getTemplateDefinition(id);
      expect(template!.version).toBe("1.0.0");
    }
  });
});

describe("Catalog field counts", () => {
  it("entry field counts match template field counts", () => {
    const entries = getAllCatalogEntries();
    for (const entry of entries) {
      const template = getTemplateDefinition(entry.id);
      expect(template!.fields.length).toBe(entry.fieldCount);
    }
  });

  it("entry required field counts match template required fields", () => {
    const entries = getAllCatalogEntries();
    for (const entry of entries) {
      const template = getTemplateDefinition(entry.id);
      const requiredCount = template.fields.filter(
        (f) => f.category === "required",
      ).length;
      expect(requiredCount).toBe(entry.requiredFieldCount);
    }
  });
});

describe("Catalog categories", () => {
  it("returns non-empty categories", () => {
    const categories = getCatalogCategories();
    expect(categories.length).toBeGreaterThan(0);
    expect(categories).toContain("Nomine e incarichi");
    expect(categories).toContain("Piani della sicurezza");
    expect(categories).toContain("Vigilanza");
  });

  it("returns unique author roles", () => {
    const roles = getCatalogAuthorRoles();
    expect(roles.length).toBeGreaterThan(0);
    expect(roles).toContain("Committente");
    expect(roles).toContain("CSE");
    expect(roles).toContain("Coordinatore Esecuzione");
  });
});

describe("Template definition export", () => {
  it("TEMPLATE_DEFINITIONS export matches getAllTemplateDefinitions", () => {
    const fromExport = Object.values(TEMPLATE_DEFINITIONS);
    const fromFunction = getAllTemplateDefinitions();
    expect(fromExport.length).toBe(fromFunction.length);
    for (const t of fromExport) {
      const found = fromFunction.find((f) => f.id === t.id);
      expect(found).toBeDefined();
    }
  });
});
