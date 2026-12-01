import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { loadArchive, loadArchiveSafe, loadAllArchives } from "@/lib/archives/archive-loader";
import type { ArchiveManifestEntry, ArchiveLoaderOptions } from "@/lib/archives/types";
import {
  IntegrityError,
  NetworkError,
  NotPublishedError,
} from "@/lib/archives/archive-errors";

const BASE_URL = "http://localhost/";

const options: ArchiveLoaderOptions = {
  baseUrl: BASE_URL,
  timeoutMs: 5000,
  maxArchiveSizeBytes: 5 * 1024 * 1024,
};

const publishedEntry: ArchiveManifestEntry = {
  id: "fasi-lavorative",
  name: "Fasi lavorative",
  path: "fasi-lavorative/edilizia.json",
  version: "1.0.0",
  sha256: "a".repeat(64),
  records: 2,
  schema_version: "1.0.0",
};

const notPublishedEntry: ArchiveManifestEntry = {
  id: "normativa",
  name: "Normativa",
  path: "normativa/italia.json",
  version: "1.0.0",
  sha256: "",
  records: 0,
  schema_version: "1.0.0",
};

const validArchiveContent = {
  archiveId: "fasi-lavorative",
  archiveName: "Fasi lavorative",
  version: "1.0.0",
  recordCount: 2,
  updatedAt: "2026-12-01T00:00:00Z",
  schemaVersion: "1.0.0",
  records: [
    {
      id: "11111111-1111-1111-1111-111111111111",
      code: "F001",
      name: "Fase dimostrativa",
      description: "Descrizione sintetica",
      category: "edilizia",
      version: "1.0.0",
      provenance: "catalogo condiviso",
      updatedAt: "2026-12-01T00:00:00Z",
      phaseType: "edilizia",
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      code: "F002",
      name: "Seconda fase",
      category: "edilizia",
      version: "1.0.0",
      provenance: "catalogo condiviso",
      updatedAt: "2026-12-01T00:00:00Z",
      phaseType: "edilizia",
    },
  ],
};

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetchResponse(text: string, ok: boolean = true, status: number = 200): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok,
    status,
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

function mockAbortError(): void {
  const err = new Error("The operation was aborted") as Error & { name: string };
  err.name = "AbortError";
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(err);
}

function mockSHA256(matched: boolean): void {
  const byte = matched ? 0xaa : 0x00;
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = byte;
  if (globalThis.crypto && globalThis.crypto.subtle) {
    vi.spyOn(globalThis.crypto.subtle, "digest").mockResolvedValue(bytes) as any;
  }
}

describe("archive-loader - archivi pubblicati", () => {
  it("scarica e valida correttamente un archivio con SHA-256 corrispondente", async () => {
    const content = JSON.stringify(validArchiveContent);
    mockFetchResponse(content);
    mockSHA256(true);

    const result = await loadArchive(publishedEntry, options);

    expect(result.status).toBe("available");
    expect(result.archiveId).toBe("fasi-lavorative");
    expect(result.data?.recordCount).toBe(2);
    expect(result.data?.records.length).toBe(2);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining("fasi-lavorative/edilizia.json"),
      expect.anything()
    );
  });

  it("restituisce integrity-error quando SHA-256 non corrisponde", async () => {
    const content = JSON.stringify(validArchiveContent);
    mockFetchResponse(content);
    mockSHA256(false);

    const result = await loadArchive(publishedEntry, options);

    expect(result.status).toBe("integrity-error");
    expect(result.archiveId).toBe("fasi-lavorative");
    expect(result.error).toContain("SHA-256");
  });

  it("restituisce validation-error per JSON non valido", async () => {
    mockFetchResponse("{ non valido", true, 200);
    mockSHA256(true);

    const result = await loadArchive(publishedEntry, options);

    expect(result.status).toBe("validation-error");
    expect(result.error).toContain("JSON");
  });

  it("restituisce validation-error per archivio non conforme allo schema", async () => {
    const invalidContent = JSON.stringify({
      archiveId: "fasi-lavorative",
      archiveName: "Fasi",
      version: "1.0.0",
      recordCount: 1,
      updatedAt: "2026-12-01T00:00:00Z",
      schemaVersion: "1.0.0",
      records: [
        { id: "non-uuid", code: "", name: "", category: "", version: "", provenance: "", updatedAt: "" },
      ],
    });
    mockFetchResponse(invalidContent);
    mockSHA256(true);

    const result = await loadArchive(publishedEntry, options);

    expect(result.status).toBe("validation-error");
  });

  it("restituisce validation-error quando numero record non corrisponde", async () => {
    const content = JSON.stringify({
      ...validArchiveContent,
      recordCount: 5,
    });
    mockFetchResponse(content);
    mockSHA256(true);

    const result = await loadArchive(publishedEntry, options);

    expect(result.status).toBe("validation-error");
    expect(result.error).toContain("Conteggio record");
  });

  it("gestisce errori di rete", async () => {
    mockFetchError("DNS failure");

    const result = await loadArchiveSafe(publishedEntry, options);

    expect(result.status).toBe("not-available");
    expect(result.error).toContain("DNS failure");
  });

  it("gestisce timeout", async () => {
    mockAbortError();

    const result = await loadArchiveSafe(publishedEntry, { ...options, timeoutMs: 100 });

    expect(result.status).toBe("not-available");
    expect(result.error).toContain("Timeout");
  });

  it("non scarica archivi non pubblicati", async () => {
    const result = await loadArchive(notPublishedEntry, options);

    expect(result.status).toBe("not-published");
    expect(result.error).toContain("non pubblicato");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe("archive-loader - caricamento multiplo", () => {
  it("carica tutti gli archivi pubblicati e segnala quelli non pubblicati", async () => {
    const content = JSON.stringify(validArchiveContent);
    mockFetchResponse(content);
    mockSHA256(true);

    const manifest = {
      archives: [publishedEntry, notPublishedEntry],
    } as any;

    const results = await loadAllArchives(manifest, options);

    expect(results["fasi-lavorative"].status).toBe("available");
    expect(results["normativa"].status).toBe("not-published");
  });

  it("non lascia che un fallimento blocchi gli altri archivi", async () => {
    mockSHA256(true);
    const rischiContent = {
      ...validArchiveContent,
      archiveId: "rischi",
      archiveName: "Rischi",
      recordCount: 1,
      records: [
        {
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
        },
      ],
    };
    (globalThis.fetch as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(new Error("Fail first") as any)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        statusText: "OK",
        text: vi.fn().mockResolvedValue(JSON.stringify(rischiContent)),
        json: vi.fn().mockResolvedValue(rischiContent),
      } as Response);

    const manifest = {
      archives: [
        { ...publishedEntry, id: "archivio-a", path: "a/a.json" },
        { ...publishedEntry, id: "rischi", path: "rischi/generali.json" },
      ],
    } as any;

    const results = await loadAllArchives(manifest, options);

    expect(results["archivio-a"].status).toBe("not-available");
    expect(results["rischi"].status).toBe("available");
  });
});

describe("archive-loader - percorsi e base URL", () => {
  it("costruisce l'URL corretto a partire dal base path", async () => {
    const content = JSON.stringify(validArchiveContent);
    mockFetchResponse(content);
    mockSHA256(true);

    await loadArchive(publishedEntry, { ...options, baseUrl: "https://example.com/app/" });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://example.com/app/data/fasi-lavorative/edilizia.json",
      expect.anything()
    );
  });
});
