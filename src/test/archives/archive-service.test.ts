import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { ArchiveService } from "@/lib/archives/archive-service";
import type { ArchiveManifest, ArchiveData } from "@/lib/archives/types";

// Mock di idb-keyval con Map in memoria (pattern usato nei test esistenti del progetto)
const storage = vi.hoisted(() => new Map<string, unknown>());

vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(storage.get(key)),
  set: async (key: string, value: unknown) => { storage.set(key, structuredClone(value)); },
  del: async (key: string) => { storage.delete(key); },
  keys: async () => Array.from(storage.keys()),
  clear: async () => { storage.clear(); },
  update: async (key: string, change: (value: unknown) => unknown) => {
    storage.set(key, structuredClone(change(structuredClone(storage.get(key)))));
  },
}));

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  storage.clear();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  storage.clear();
});

function mockFetchResponse(text: string, ok: boolean = true): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    statusText: ok ? "OK" : "Error",
    text: vi.fn().mockResolvedValue(text),
    json: vi.fn().mockImplementation(() => {
      try {
        return Promise.resolve(JSON.parse(text));
      } catch {
        return Promise.reject(new Error("Unexpected token"));
      }
    }),
  } as Response);
}

function mockFetchError(message: string): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error(message));
}

function mockSHA256(matched: boolean): void {
  const byte = matched ? 0xaa : 0x00;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = byte;
  if (globalThis.crypto && globalThis.crypto.subtle) {
    vi.spyOn(globalThis.crypto.subtle, "digest").mockResolvedValue(bytes) as any;
  }
}

const sampleManifest: ArchiveManifest = {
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
    {
      id: "rischi",
      name: "Rischi",
      path: "rischi/generali.json",
      version: "1.0.0",
      sha256: "b".repeat(64),
      records: 3,
      schema_version: "1.0.0",
    },
    {
      id: "normativa",
      name: "Normativa",
      path: "normativa/italia.json",
      version: "1.0.0",
      sha256: "",
      records: 0,
      schema_version: "1.0.0",
    },
  ],
};

const sampleArchiveData: ArchiveData = {
  archiveId: "fasi-lavorative",
  archiveName: "Fasi lavorative",
  version: "1.0.0",
  recordCount: 1,
  updatedAt: "2026-12-01T00:00:00Z",
  schemaVersion: "1.0.0",
  records: [
    {
      id: "11111111-1111-1111-1111-111111111111",
      code: "F001",
      name: "Fase A",
      description: "Descrizione sintetica",
      category: "edilizia",
      version: "1.0.0",
      provenance: "catalogo",
      updatedAt: "2026-12-01T00:00:00Z",
      phaseType: "edilizia",
    },
  ],
};

describe("ArchiveService - base URL", () => {
  it("usa import.meta.env.BASE_URL se disponibile", () => {
    const service = new ArchiveService();
    expect(service.getBaseUrl()).toBe("/");
  });

  it("accetta base URL personalizzato", () => {
    const service = new ArchiveService({ baseUrl: "https://example.com/app/" });
    expect(service.getBaseUrl()).toBe("https://example.com/app/");
    expect(service.getManifestUrl()).toBe("https://example.com/app/data/manifest.json");
    expect(service.getArchiveUrl("fasi-lavorative/edilizia.json")).toBe("https://example.com/app/data/fasi-lavorative/edilizia.json");
  });
});

describe("ArchiveService - getCatalogStatus", () => {
  it("carica manifest e archivi dalla rete", async () => {
    mockSHA256(true);
    // Chiamate sequenziali: manifest, fasi-lavorative, rischi
    (globalThis.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: true, status: 200, statusText: "OK",
        json: vi.fn().mockResolvedValue(sampleManifest),
        text: vi.fn().mockResolvedValue(JSON.stringify(sampleManifest)),
      } as Response)
      .mockResolvedValueOnce({
        ok: true, status: 200, statusText: "OK",
        text: vi.fn().mockResolvedValue(JSON.stringify(sampleArchiveData)),
        json: vi.fn().mockResolvedValue(sampleArchiveData),
      } as Response)
      .mockResolvedValueOnce({
        ok: true, status: 200, statusText: "OK",
        text: vi.fn().mockResolvedValue(JSON.stringify({ ...sampleArchiveData, archiveId: "rischi", recordCount: 3, records: [] })),
        json: vi.fn().mockResolvedValue({ ...sampleArchiveData, archiveId: "rischi", recordCount: 3, records: [] }),
      } as Response);

    const service = new ArchiveService({ baseUrl: "/" });
    const status = await service.getCatalogStatus();

    expect(status.manifest).not.toBeNull();
    expect(status.manifest?.catalog_version).toBe("1.0.0");
    expect(status.offline).toBe(false);
  });

  it("usa la cache quando la rete non è disponibile", async () => {
    mockFetchError("Network down");

    const service = new ArchiveService({ baseUrl: "/" });
    const status = await service.getCatalogStatus();

    expect(status.offline).toBe(true);
    expect(status.manifest).toBeNull();
  });
});

describe("ArchiveService - checkUpdates", () => {
  it("identifica archivi da aggiornare, aggiornati e non pubblicati", async () => {
    mockSHA256(true);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true, status: 200, statusText: "OK",
      json: vi.fn().mockResolvedValue(sampleManifest),
      text: vi.fn().mockResolvedValue(JSON.stringify(sampleManifest)),
    } as Response);

    const service = new ArchiveService({ baseUrl: "/" });

    // Non c'è cache, quindi tutti gli archivi pubblicati sono "available"
    const result = await service.checkUpdates();
    expect(result.available).toContain("fasi-lavorative");
    expect(result.available).toContain("rischi");
    expect(result.notPublished).toContain("normativa");
  });
});

describe("ArchiveService - importItem", () => {
  it("importa correttamente un elemento disponibile con copia indipendente", async () => {
    mockSHA256(true);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => {
      const urlStr = String(url);
      if (urlStr.includes("manifest")) {
        return {
          ok: true, status: 200, statusText: "OK",
          json: async () => sampleManifest,
          text: async () => JSON.stringify(sampleManifest),
        } as Response;
      }
      return {
        ok: true, status: 200, statusText: "OK",
        json: async () => sampleArchiveData,
        text: async () => JSON.stringify(sampleArchiveData),
      } as Response;
    });

    const service = new ArchiveService({ baseUrl: "/" });
    const imported = await service.importItem(
      "fasi-lavorative",
      "11111111-1111-1111-1111-111111111111",
      "local-123",
      "https://example.com/"
    );

    // 1. localId assegnato
    expect(imported.localId).toBe("local-123");
    // 2. sourceId conservato
    expect(imported.sourceId).toBe("11111111-1111-1111-1111-111111111111");
    // 3. catalogVersion conservata
    expect(imported.catalogVersion).toBe("1.0.0");
    // 4. importedAt valorizzata
    expect(imported.importedAt).toBeDefined();
    expect(new Date(imported.importedAt).getTime()).toBeGreaterThan(0);
    // 5. provenienza conservata
    expect(imported.source).toBe("https://example.com/");
    // 6. dati dell'elemento
    expect(imported.data.name).toBe("Fase A");
    // 7. copia indipendente (non stesso riferimento)
    expect(imported.data).not.toBe(sampleArchiveData.records[0]);
    // 8. la copia può essere modificata senza alterare l'originale
    imported.data.name = "Fase modificata";
    expect(sampleArchiveData.records[0].name).toBe("Fase A");
    expect(imported.data.name).toBe("Fase modificata");
  });

  it("gestisce elemento inesistente nell'archivio", async () => {
    mockSHA256(true);
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => {
      const urlStr = String(url);
      if (urlStr.includes("manifest")) {
        return {
          ok: true, status: 200, statusText: "OK",
          json: async () => sampleManifest,
          text: async () => JSON.stringify(sampleManifest),
        } as Response;
      }
      return {
        ok: true, status: 200, statusText: "OK",
        json: async () => sampleArchiveData,
        text: async () => JSON.stringify(sampleArchiveData),
      } as Response;
    });

    const service = new ArchiveService({ baseUrl: "/" });
    await expect(service.importItem("fasi-lavorative", "inesistente", "local-1")).rejects.toThrow("non trovato");
  });

  it("gestisce archivio non disponibile", async () => {
    mockFetchError("Network down");

    const service = new ArchiveService({ baseUrl: "/" });
    await expect(service.importItem("fasi-lavorative", "x", "local-1")).rejects.toThrow();
  });
});
