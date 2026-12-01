import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SCHEMAS_DIR = path.resolve(__dirname, "../../data/schemas");

function listSchemaFiles(): string[] {
  if (!fs.existsSync(SCHEMAS_DIR)) return [];
  return fs
    .readdirSync(SCHEMAS_DIR)
    .filter((f) => f.endsWith(".schema.json"))
    .sort();
}

function readJson<T = unknown>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
}

describe("JSON Schema degli archivi condivisi", () => {
  const files = listSchemaFiles();

  it("esiste almeno un file di schema nella directory data/schemas", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("il schema %s è un documento JSON Schema valido", (file) => {
    const filePath = path.join(SCHEMAS_DIR, file);
    const schema = readJson(filePath);

    expect(schema).toBeDefined();
    expect(typeof schema).toBe("object");
    expect(schema.$schema).toBeDefined();
    expect(String(schema.$schema)).toContain("json-schema.org");
    expect(schema.$id).toBeDefined();
    expect(typeof schema.$id).toBe("string");
    expect(schema.title).toBeDefined();
    expect(typeof schema.title).toBe("string");
    expect(schema.type).toBe("object");
    expect(schema.required).toBeDefined();
    expect(Array.isArray(schema.required)).toBe(true);
    expect(schema.properties).toBeDefined();
    expect(typeof schema.properties).toBe("object");
  });

  it("esiste lo schema comune common.schema.json", () => {
    expect(files).toContain("common.schema.json");
  });

  it("ogni schema specifico include i campi comuni tramite allOf su common.schema.json", () => {
    const specificSchemas = files.filter(
      (f) => f !== "common.schema.json" && f !== "archive.schema.json"
    );
    for (const file of specificSchemas) {
      const schema = readJson(path.join(SCHEMAS_DIR, file));
      const allOf = schema.allOf ?? [];
      const refsCommon = allOf.some(
        (ref: unknown) =>
          typeof ref === "object" &&
          ref !== null &&
          "$ref" in ref &&
          String((ref as { $ref: unknown }).$ref).includes("common.schema.json")
      );
      expect(refsCommon).toBe(true);
    }
  });

  it("gli schemi specifici contengono i campi obbligatori del modello canonico", () => {
    const specificSchemas = files.filter(
      (f) => f !== "common.schema.json" && f !== "archive.schema.json"
    );
    const canonicalFields = [
      "id", "code", "name", "category", "version", "provenance", "updatedAt",
    ];
    for (const file of specificSchemas) {
      const schema = readJson(path.join(SCHEMAS_DIR, file));
      const props = Object.keys(schema.properties ?? {});
      for (const field of canonicalFields) {
        expect(props).toContain(field);
      }
    }
  });

  it("gli ID UUID nei schemi usano il formato uuid", () => {
    for (const file of files) {
      const schema = readJson(path.join(SCHEMAS_DIR, file));
      const props = schema.properties ?? {};
      for (const [name, prop] of Object.entries(props)) {
        const p = prop as { format?: unknown };
        if (p.format === "uuid") {
          expect(name).toMatch(/id|Id|ID/);
        }
      }
    }
  });

  it("esiste lo schema archive.schema.json", () => {
    expect(files).toContain("archive.schema.json");
  });
});
