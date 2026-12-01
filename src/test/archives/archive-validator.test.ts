import { describe, it, expect } from "vitest";
import {
  validateManifest,
  validateFullManifest,
  validateArchiveData,
  isArchivePublished,
  validateArchivePaths,
  validateUniqueArchiveIds,
  manifestSchema,
  archiveRecordSchema,
  workPhaseSchema,
  hazardSchema,
} from "@/lib/archives/archive-validator";
import { ManifestError, ValidationError } from "@/lib/archives/archive-errors";

describe("archive-validator - manifest", () => {
  const validManifest = {
    schema_version: "1.0.0",
    catalog_version: "1.0.0",
    updated_at: "2026-12-01T00:00:00Z",
    archives: [
      {
        id: "fasi-lavorative",
        name: "Fasi lavorative",
        path: "fasi-lavorative/edilizia.json",
        version: "1.0.0",
        sha256: "a".repeat(64),
        records: 2,
        schema_version: "1.0.0",
      },
    ],
  };

  it("accetta un manifest valido", () => {
    const result = validateManifest(validManifest);
    expect(result.schema_version).toBe("1.0.0");
    expect(result.archives.length).toBe(1);
  });

  it("rifiuta JSON non oggetto", () => {
    expect(() => validateManifest(null)).toThrow(ManifestError);
    expect(() => validateManifest([])).toThrow(ManifestError);
    expect(() => validateManifest("string")).toThrow(ManifestError);
  });

  it("rifiuta manifest con campi mancanti", () => {
    const incomplete = { schema_version: "1.0.0" };
    expect(() => validateManifest(incomplete)).toThrow(ManifestError);
  });

  it("rifiuta ID archivio duplicati", () => {
    const dup = {
      ...validManifest,
      archives: [
        { ...validManifest.archives[0], id: "dup" },
        { ...validManifest.archives[0], id: "dup" },
      ],
    };
    expect(() => validateFullManifest(dup)).toThrow(ManifestError);
  });

  it("rifiuta percorsi di archivio non sicuri", () => {
    const badPath = {
      ...validManifest,
      archives: [
        { ...validManifest.archives[0], path: "../../etc/passwd" },
      ],
    };
    expect(() => validateFullManifest(badPath)).toThrow(ManifestError);
  });

  it("accetta percorsi relativi sicuri", () => {
    const goodPath = {
      ...validManifest,
      archives: [
        { ...validManifest.archives[0], path: "fasi-lavorative/edilizia.json" },
      ],
    };
    expect(() => validateFullManifest(goodPath)).not.toThrow();
  });

  it("verifica copertura schemi per ogni archivio", () => {
    const unknown = {
      ...validManifest,
      archives: [
        { ...validManifest.archives[0], id: "archivio-sconosciuto" },
      ],
    };
    expect(() => validateFullManifest(unknown)).toThrow(ManifestError);
  });
});

describe("archive-validator - schemi entità", () => {
  it("valida un record di fase lavorativa corretto", () => {
    const record = {
      id: "11111111-1111-1111-1111-111111111111",
      code: "F001",
      name: "Fase edile",
      description: "Descrizione",
      category: "edilizia",
      version: "1.0.0",
      provenance: "catalogo",
      updatedAt: "2026-12-01T00:00:00Z",
      phaseType: "edilizia",
    };
    const result = workPhaseSchema.safeParse(record);
    expect(result.success).toBe(true);
  });

  it("rifiuta fase lavorativa senza phaseType", () => {
    const record = {
      id: "11111111-1111-1111-1111-111111111111",
      code: "F001",
      name: "Fase",
      category: "edilizia",
      version: "1.0.0",
      provenance: "catalogo",
      updatedAt: "2026-12-01T00:00:00Z",
    };
    const result = workPhaseSchema.safeParse(record);
    expect(result.success).toBe(false);
  });

  it("valida un rischio con probabilita e entita nella scala 1-4", () => {
    const record = {
      id: "33333333-3333-3333-3333-333333333333",
      code: "R001",
      name: "Caduta dall'alto",
      category: "rischio",
      version: "1.0.0",
      provenance: "catalogo",
      updatedAt: "2026-12-01T00:00:00Z",
      probability: 3,
      severity: 4,
      riskLevel: 12,
    };
    const result = hazardSchema.safeParse(record);
    expect(result.success).toBe(true);
  });

  it("rifiuta rischio con probabilita fuori scala", () => {
    const record = {
      id: "33333333-3333-3333-3333-333333333333",
      code: "R001",
      name: "Rischio",
      category: "rischio",
      version: "1.0.0",
      provenance: "catalogo",
      updatedAt: "2026-12-01T00:00:00Z",
      probability: 5,
    };
    const result = hazardSchema.safeParse(record);
    expect(result.success).toBe(false);
  });

  it("valida record con campi opzionali nulli", () => {
    const record = {
      id: "44444444-4444-4444-4444-444444444444",
      code: "M001",
      name: "Materiale",
      description: null,
      category: "materiale",
      version: "1.0.0",
      provenance: "catalogo",
      updatedAt: "2026-12-01T00:00:00Z",
    };
    const result = archiveRecordSchema.safeParse(record);
    expect(result.success).toBe(true);
  });
});
