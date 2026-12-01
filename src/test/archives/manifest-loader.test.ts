/**
 * Test per il caricamento e la validazione del manifest centrale.
 * Mock di fetch per simulare risposte di rete senza dipendere da servizi remoti.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { loadManifest } from "@/lib/archives/manifest-loader";
import { validateFullManifest } from "@/lib/archives/archive-validator";
import { ManifestError } from "@/lib/archives/archive-errors";

const BASE_URL = "http://localhost/";

// Mock globale di fetch
const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(response: { ok: boolean; status: number; statusText: string; json: unknown }): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    json: vi.fn().mockResolvedValue(response.json),
    text: vi.fn().mockResolvedValue(JSON.stringify(response.json)),
  } as Response);
}

function mockFetchError(message: string): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error(message));
}

describe("manifest-loader - caricamento manifest", () => {
  it("carica e valida correttamente un manifest valido", async () => {
    const manifest = {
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
          records: 0,
          schema_version: "1.0.0",
        },
      ],
    };
    mockFetch({ ok: true, status: 200, statusText: "OK", json: manifest });

    const result = await loadManifest(BASE_URL);

    expect(result.schema_version).toBe("1.0.0");
    expect(result.catalog_version).toBe("1.0.0");
    expect(result.archives.length).toBe(1);
    expect(result.archives[0].id).toBe("fasi-lavorative");
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("gestisce errori di rete", async () => {
    mockFetchError("Network failure");

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
    await expect(loadManifest(BASE_URL)).rejects.toMatchObject({
      code: "manifest-network",
    });
  });

  it("gestisce risposte HTTP non OK", async () => {
    mockFetch({ ok: false, status: 404, statusText: "Not Found", json: {} });

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
    await expect(loadManifest(BASE_URL)).rejects.toMatchObject({
      code: "manifest-http",
    });
  });

  it("rifiuta JSON non valido", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: vi.fn().mockRejectedValue(new Error("Unexpected token")),
    } as Response);

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
  });

  it("rifiuta manifest con campi obbligatori mancanti", async () => {
    mockFetch({ ok: true, status: 200, statusText: "OK", json: { schema_version: "1.0.0" } });

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
  });

  it("rifiuta manifest con ID archivio duplicati", async () => {
    const manifest = {
      schema_version: "1.0.0",
      catalog_version: "1.0.0",
      updated_at: "2026-12-01T00:00:00Z",
      archives: [
        { id: "fasi-lavorative", name: "Fasi", path: "fasi-lavorative/a.json", version: "1.0.0", sha256: "a".repeat(64), records: 0, schema_version: "1.0.0" },
        { id: "fasi-lavorative", name: "Fasi dup", path: "fasi-lavorative/b.json", version: "1.0.0", sha256: "b".repeat(64), records: 0, schema_version: "1.0.0" },
      ],
    };
    mockFetch({ ok: true, status: 200, statusText: "OK", json: manifest });

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
  });

  it("rifiuta percorsi di archivio con directory traversal", async () => {
    const manifest = {
      schema_version: "1.0.0",
      catalog_version: "1.0.0",
      updated_at: "2026-12-01T00:00:00Z",
      archives: [
        { id: "fasi-lavorative", name: "Fasi", path: "../../etc/passwd", version: "1.0.0", sha256: "a".repeat(64), records: 0, schema_version: "1.0.0" },
      ],
    };
    mockFetch({ ok: true, status: 200, statusText: "OK", json: manifest });

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
  });

  it("rifiuta percorsi di archivio assoluti", async () => {
    const manifest = {
      schema_version: "1.0.0",
      catalog_version: "1.0.0",
      updated_at: "2026-12-01T00:00:00Z",
      archives: [
        { id: "fasi-lavorative", name: "Fasi", path: "/etc/passwd", version: "1.0.0", sha256: "a".repeat(64), records: 0, schema_version: "1.0.0" },
      ],
    };
    mockFetch({ ok: true, status: 200, statusText: "OK", json: manifest });

    await expect(loadManifest(BASE_URL)).rejects.toBeInstanceOf(ManifestError);
  });
});

describe("validateFullManifest - validazione struttura", () => {
  it("accetta un manifest valido con più archivi", () => {
    const manifest = {
      schema_version: "1.0.0",
      catalog_version: "1.0.0",
      updated_at: "2026-12-01T00:00:00Z",
      archives: [
        { id: "fasi-lavorative", name: "Fasi", path: "fasi-lavorative/a.json", version: "1.0.0", sha256: "a".repeat(64), records: 5, schema_version: "1.0.0" },
        { id: "rischi", name: "Rischi", path: "rischi/b.json", version: "1.0.0", sha256: "b".repeat(64), records: 3, schema_version: "1.0.0" },
      ],
    };

    const result = validateFullManifest(manifest);
    expect(result.archives.length).toBe(2);
  });

  it("rifiuta manifest non oggetto", () => {
    expect(() => validateFullManifest(null)).toThrow(ManifestError);
    expect(() => validateFullManifest("string")).toThrow(ManifestError);
    expect(() => validateFullManifest([1, 2, 3])).toThrow(ManifestError);
  });

  it("rifiuta manifest con archivi vuoti", () => {
    const manifest = {
      schema_version: "1.0.0",
      catalog_version: "1.0.0",
      updated_at: "2026-12-01T00:00:00Z",
      archives: [],
    };

    expect(() => validateFullManifest(manifest)).toThrow(ManifestError);
  });
});
