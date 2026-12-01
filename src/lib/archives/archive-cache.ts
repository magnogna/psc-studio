/**
 * Cache dedicata agli archivi JSON condivisi.
 * Utilizza IndexedDB tramite idb-keyval (già presente nel progetto).
 * La cache è fisicamente e logicamente separata dai dati personali dei progetti.
 *
 * Chiavi utilizzate:
 *   psc-archives-manifest         -> manifest centrale (ultima copia valida)
 *   psc-archives-cache:{archiveId}-> contenuto cache di un archivio specifico
 */

import { get, set, del, keys, clear } from "idb-keyval";
import type {
  ArchiveManifest,
  ArchiveCacheEntry,
} from "./types";

const CACHE_PREFIX = "psc-archives-cache";
const MANIFEST_CACHE_KEY = "psc-archives-manifest";

function cacheKeyForArchive(archiveId: string): string {
  return `${CACHE_PREFIX}:${archiveId}`;
}

/**
 * Legge l'ultima copia valida del manifest dalla cache.
 * Restituisce null se non presente.
 */
export async function getCachedManifest(): Promise<ArchiveManifest | null> {
  try {
    const value = await get<ArchiveManifest>(MANIFEST_CACHE_KEY);
    return value ?? null;
  } catch {
    return null;
  }
}

/**
 * Memorizza una copia valida del manifest nella cache.
 * Sovrascrive qualsiasi copia precedente (il manifest è un singolo oggetto).
 */
export async function setCachedManifest(manifest: ArchiveManifest): Promise<void> {
  await set(MANIFEST_CACHE_KEY, manifest);
}

/**
 * Legge l'ultima copia valida di un archivio dalla cache.
 * Restituisce null se non presente.
 */
export async function getCachedArchive(
  archiveId: string
): Promise<ArchiveCacheEntry | null> {
  try {
    const value = await get<ArchiveCacheEntry>(cacheKeyForArchive(archiveId));
    return value ?? null;
  } catch {
    return null;
  }
}

/**
 * Memorizza una copia validata di un archivio nella cache.
 * Non sovrascrive se l'archivio esiste già con una versione più recente
 * (gestito dal servizio chiamante).
 */
export async function setCachedArchive(
  entry: ArchiveCacheEntry
): Promise<void> {
  await set(cacheKeyForArchive(entry.archiveId), entry);
}

/**
 * Rimuove un singolo archivio dalla cache.
 */
export async function removeCachedArchive(archiveId: string): Promise<void> {
  await del(cacheKeyForArchive(archiveId));
}

/**
 * Elenca gli ID di archivio attualmente presenti in cache.
 */
export async function listCachedArchiveIds(): Promise<string[]> {
  try {
    const allKeys = await keys<string>();
    const prefix = `${CACHE_PREFIX}:`;
    return allKeys
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length));
  } catch {
    return [];
  }
}

/**
 * Rimuove tutti gli archivi dalla cache (manutenzione, non uso ordinario).
 */
export async function clearArchiveCache(): Promise<void> {
  try {
    const ids = await listCachedArchiveIds();
    for (const id of ids) {
      await del(cacheKeyForArchive(id));
    }
  } catch {
    // Ignora errori di pulizia
  }
}

/**
 * Verifica se la cache contiene una copia valida per l'archivio specificato.
 */
export async function hasCachedArchive(archiveId: string): Promise<boolean> {
  const entry = await getCachedArchive(archiveId);
  return entry !== null;
}
