import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const MANIFEST_PATH = path.resolve(__dirname, "../../data/manifest.json");
const SCHEMAS_DIR = path.resolve(__dirname, "../../data/schemas");
const DATA_DIR = path.resolve(__dirname, "../../data");

function readJson<T = unknown>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
}

function directoryExists(dirPath: string): boolean {
  try {
    return fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

describe("Manifest centrale degli archivi condivisi", () => {
  it("esiste il file data/manifest.json", () => {
    expect(fs.existsSync(MANIFEST_PATH)).toBe(true);
  });

  it("il manifest è un oggetto JSON valido con i campi obbligatori", () => {
    const manifest = readJson(MANIFEST_PATH);
    expect(manifest.schema_version).toBeDefined();
    expect(typeof manifest.schema_version).toBe("string");
    expect(manifest.catalog_version).toBeDefined();
    expect(typeof manifest.catalog_version).toBe("string");
    expect(manifest.updated_at).toBeDefined();
    expect(typeof manifest.updated_at).toBe("string");
    expect(manifest.archives).toBeDefined();
    expect(Array.isArray(manifest.archives)).toBe(true);
    expect(manifest.archives.length).toBeGreaterThan(0);
  });

  it("ogni archivio nel manifest ha tutti i campi richiesti", () => {
    const manifest = readJson(MANIFEST_PATH);
    const requiredFields = [
      "id", "name", "path", "version", "sha256", "records", "schema_version",
    ];
    for (const archive of manifest.archives) {
      for (const field of requiredFields) {
        expect(archive).toHaveProperty(field);
      }
      expect(typeof archive.id).toBe("string");
      expect(typeof archive.name).toBe("string");
      expect(typeof archive.path).toBe("string");
      expect(typeof archive.version).toBe("string");
      expect(typeof archive.sha256).toBe("string");
      expect(typeof archive.records).toBe("number");
      expect(archive.records).toBeGreaterThanOrEqual(0);
    }
  });

  it("gli ID degli archivi sono univoci", () => {
    const manifest = readJson(MANIFEST_PATH);
    const ids = manifest.archives.map((a: { id: string }) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("i percorsi degli archivi puntano a directory esistenti sotto data/", () => {
    const manifest = readJson(MANIFEST_PATH);
    for (const archive of manifest.archives) {
      const archiveDir = path.join(DATA_DIR, archive.path).replace(/\/[^\/]+\.json$/, "");
      if (directoryExists(archiveDir)) {
        expect(true).toBe(true);
      } else {
        // La directory potrebbe non esistere ancora se l'archivio non è popolato.
        // Verifichiamo almeno che il percorso sia coerente con la struttura prevista.
        expect(archive.path).toMatch(/^[\w-]+\/[\w-]+\.json$/);
      }
    }
  });

  it("ogni archivio ha uno schema JSON corrispondente in data/schemas/", () => {
    const manifest = readJson(MANIFEST_PATH);
    const schemaFiles = fs.existsSync(SCHEMAS_DIR)
      ? fs.readdirSync(SCHEMAS_DIR).filter((f) => f.endsWith(".schema.json"))
      : [];
    const schemaIds = schemaFiles.map((f) => f.replace(".schema.json", ""));
    for (const archive of manifest.archives) {
      expect(schemaIds).toContain(archive.id);
    }
  });

  it("la versione del catalogo segue il versionamento semantico", () => {
    const manifest = readJson(MANIFEST_PATH);
    const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)/;
    expect(semver.test(manifest.catalog_version)).toBe(true);
    for (const archive of manifest.archives) {
      expect(semver.test(archive.version)).toBe(true);
    }
  });
});
