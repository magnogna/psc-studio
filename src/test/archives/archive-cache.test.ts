/**
 * Test per la cache IndexedDB degli archivi condivisi.
 * Mock di idb-keyval con una Map in memoria, seguendo le convenzioni esistenti nel progetto.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import type { ArchiveManifest, ArchiveCacheEntry } from "@/lib/archives/types";
import {
  getCachedManifest,
  setCachedManifest,
  getCachedArchive,
  setCachedArchive,
  removeCachedArchive,
  listCachedArchiveIds,
  clearArchiveCache,
  hasCachedArchive,
} from "@/lib/archives/archive-cache";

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

beforeEach(() => storage.clear());
afterEach(() => storage.clear());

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
  ],
};

const sampleCacheEntry: ArchiveCacheEntry = {
  archiveId: "fasi-lavorative",
  version: "1.0.0",
  catalogVersion: "1.0.0",
  sha256: "a".repeat(64),
  downloadedAt: "2026-12-01T00:00:00Z",
  recordCount: 2,
  content: {
    archiveId: "fasi-lavorative",
    archiveName: "Fasi lavorative",
    version: "1.0.0",
    recordCount: 2,
    updatedAt: "2026-12-01T00:00:00Z",
    schemaVersion: "1.0.0",
    records: [],
  },
};

describe("archive-cache - manifest cache", () => {
  it("memorizza e legge un manifest", async () => {
    await setCachedManifest(sampleManifest);
    const cached = await getCachedManifest();
    expect(cached).toEqual(sampleManifest);
  });

  it("restituisce null se nessun manifest in cache", async () => {
    const cached = await getCachedManifest();
    expect(cached).toBeNull();
  });

  it("sovrascrive il manifest precedente", async () => {
    await setCachedManifest(sampleManifest);
    const updated = { ...sampleManifest, catalog_version: "2.0.0" };
    await setCachedManifest(updated);
    const cached = await getCachedManifest();
    expect(cached?.catalog_version).toBe("2.0.0");
  });
});

describe("archive-cache - archivio cache", () => {
  it("memorizza e legge un archivio in cache", async () => {
    await setCachedArchive(sampleCacheEntry);
    const cached = await getCachedArchive("fasi-lavorative");
    expect(cached).toEqual(sampleCacheEntry);
  });

  it("restituisce null se archivio non in cache", async () => {
    const cached = await getCachedArchive("inesistente");
    expect(cached).toBeNull();
  });

  it("verifica presenza archivio in cache", async () => {
    expect(await hasCachedArchive("fasi-lavorative")).toBe(false);
    await setCachedArchive(sampleCacheEntry);
    expect(await hasCachedArchive("fasi-lavorative")).toBe(true);
  });

  it("elenca gli ID archivio in cache", async () => {
    await setCachedArchive(sampleCacheEntry);
    const entry2: ArchiveCacheEntry = {
      ...sampleCacheEntry,
      archiveId: "rischi",
      content: { ...sampleCacheEntry.content, archiveId: "rischi" },
    };
    await setCachedArchive(entry2);
    const ids = await listCachedArchiveIds();
    expect(ids.sort()).toEqual(["fasi-lavorative", "rischi"]);
  });

  it("rimuove un singolo archivio dalla cache", async () => {
    await setCachedArchive(sampleCacheEntry);
    await removeCachedArchive("fasi-lavorative");
    const cached = await getCachedArchive("fasi-lavorative");
    expect(cached).toBeNull();
  });

  it("svuota tutta la cache archivi", async () => {
    await setCachedArchive(sampleCacheEntry);
    await clearArchiveCache();
    expect(await hasCachedArchive("fasi-lavorative")).toBe(false);
  });
});

describe("archive-cache - separazione dai dati progetti", () => {
  it("usa chiavi con prefisso psc-archives, distinte da certus-archive", async () => {
    // Le chiavi della cache archivi usano "psc-archives-cache:{id}" e "psc-archives-manifest"
    // Non interferiscono con "certus-archive" (dati personali) né con "certus-archive-files" (DSF2)
    await setCachedManifest(sampleManifest);
    await setCachedArchive(sampleCacheEntry);

    const manifestKey = await getCachedManifest();
    const archiveKey = await getCachedArchive("fasi-lavorative");

    expect(manifestKey).not.toBeNull();
    expect(archiveKey).not.toBeNull();

    // Verifica che le chiavi non collidano con chiavi esistenti del progetto
    expect(storage.has("certus-archive")).toBe(false);
    expect(storage.has("certus-archive-files")).toBe(false);
    expect(storage.has("psc-archives-manifest")).toBe(true);
    expect(storage.has("psc-archives-cache:fasi-lavorative")).toBe(true);
  });
});
