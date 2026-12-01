/**
 * Servizio unificato per gli archivi JSON condivisi di PSC Studio.
 *
 * Coordina:
 * - caricamento manifest
 * - caricamento e validazione archivi
 * - cache IndexedDB separata dai dati personali
 * - gestione offline (usa cache se rete non disponibile)
 * - aggiornamento manuale di singoli archivi o di tutti
 * - importazione di elementi in progetti (copia locale indipendente)
 *
 * Non modifica mai i progetti direttamente. I cataloghi condivisi sono fonti
 * di riferimento di sola lettura per l'applicazione.
 */

import type {
  ArchiveManifest,
  ArchiveManifestEntry,
  ArchiveData,
  ArchiveLoadResult,
  CatalogStatus,
  ImportedItem,
  ArchiveUpdateResult,
  ArchiveServiceOptions,
} from "./types";
import {
  loadManifest,
  resolveManifestUrl,
  resolveArchiveUrl,
} from "./manifest-loader";
import {
  loadArchiveSafe,
  loadAllArchives,
} from "./archive-loader";
import { validateArchiveData, isArchivePublished } from "./archive-validator";
import {
  getCachedManifest,
  setCachedManifest,
  getCachedArchive,
  setCachedArchive,
} from "./archive-cache";
import type { ArchiveCacheEntry } from "./types";

const DEFAULT_OPTIONS: ArchiveServiceOptions = {
  baseUrl: typeof import.meta !== "undefined" && import.meta.env
    ? (import.meta.env.BASE_URL as string | undefined) || "/"
    : "/",
  maxArchiveSizeBytes: 5 * 1024 * 1024, // 5 MB
  timeoutMs: 30000, // 30 secondi
};

/**
 * Servizio archivi condivisi.
 */
export class ArchiveService {
  private options: ArchiveServiceOptions;

  constructor(options: Partial<ArchiveServiceOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  // -------------------------------------------------------------------------
  // Stato del catalogo
  // -------------------------------------------------------------------------

  /**
   * Restituisce lo stato completo del catalogo: manifest, archivi caricati,
   * timestamp ultimo aggiornamento e modalità offline.
   */
  async getCatalogStatus(): Promise<CatalogStatus> {
    let manifest: ArchiveManifest | null = null;
    let offline = false;

    // 1. Tenta di caricare il manifest dalla rete
    try {
      manifest = await loadManifest(this.options.baseUrl);
      // Memorizza nella cache per uso offline futuro
      await setCachedManifest(manifest);
    } catch {
      // 2. Se la rete fallisce, usa la cache
      manifest = await getCachedManifest();
      offline = true;
    }

    const archives: Record<string, ArchiveLoadResult> = {};

    if (manifest) {
      // 3. Carica gli archivi pubblicati
      try {
        const loaded = await loadAllArchives(manifest, {
          baseUrl: this.options.baseUrl,
          timeoutMs: this.options.timeoutMs,
          maxArchiveSizeBytes: this.options.maxArchiveSizeBytes,
        });

        for (const [archiveId, result] of Object.entries(loaded)) {
          if (result.status === "available" && result.data) {
            // Memorizza in cache
            const entry: ArchiveCacheEntry = {
              archiveId: result.data.archiveId,
              version: result.data.version,
              catalogVersion: manifest.catalog_version,
              sha256:
                manifest.archives.find((a) => a.id === archiveId)?.sha256 ?? "",
              downloadedAt: new Date().toISOString(),
              recordCount: result.data.recordCount,
              content: result.data,
            };
            await setCachedArchive(entry);
            archives[archiveId] = result;
          } else if (
            result.status === "not-available" ||
            result.status === "integrity-error" ||
            result.status === "validation-error"
          ) {
            // 4. Se il download fallisce, usa la cache se disponibile
            const cached = await getCachedArchive(archiveId);
            if (cached) {
              archives[archiveId] = {
                status: "available",
                archiveId,
                data: cached.content,
              };
            } else {
              archives[archiveId] = result;
            }
          } else {
            archives[archiveId] = result;
          }
        }
      } catch {
        // Se il caricamento globale fallisce, prova la cache per ogni archivio
        for (const entry of manifest.archives) {
          if (!isArchivePublished(entry)) {
            archives[entry.id] = {
              status: "not-published",
              archiveId: entry.id,
              error: "Archivio non pubblicato.",
            };
            continue;
          }
          const cached = await getCachedArchive(entry.id);
          if (cached) {
            archives[entry.id] = {
              status: "available",
              archiveId: entry.id,
              data: cached.content,
            };
          } else {
            archives[entry.id] = {
              status: "not-available",
              archiveId: entry.id,
              error: "Archivio non disponibile offline e rete non raggiungibile.",
            };
          }
        }
      }
    }

    return {
      manifest,
      archives,
      lastUpdated: manifest ? manifest.updated_at : null,
      offline,
    };
  }

  // -------------------------------------------------------------------------
  // Elenco archivi
  // -------------------------------------------------------------------------

  /**
   * Restituisce l'elenco degli archivi dichiarati nel manifest,
   * con indicazione se sono pubblicati o meno.
   */
  async getArchiveList(): Promise<ArchiveManifestEntry[]> {
    let manifest: ArchiveManifest | null = null;
    try {
      manifest = await loadManifest(this.options.baseUrl);
      await setCachedManifest(manifest);
    } catch {
      manifest = await getCachedManifest();
    }
    if (!manifest) return [];
    return manifest.archives;
  }

  /**
   * Restituisce un singolo archivio già caricato, dalla cache o dalla rete.
   * Restituisce null se non disponibile.
   */
  async getArchive(archiveId: string): Promise<ArchiveData | null> {
    // Prova prima la cache (più veloce, disponibile offline)
    const cached = await getCachedArchive(archiveId);
    if (cached) {
      return cached.content;
    }

    // Poi prova la rete
    let manifest: ArchiveManifest | null = null;
    try {
      manifest = await loadManifest(this.options.baseUrl);
      await setCachedManifest(manifest);
    } catch {
      manifest = await getCachedManifest();
    }

    if (!manifest) return null;

    const entry = manifest.archives.find((a) => a.id === archiveId);
    if (!entry) return null;

    if (!isArchivePublished(entry)) return null;

    try {
      const result = await loadArchiveSafe(entry, {
        baseUrl: this.options.baseUrl,
        timeoutMs: this.options.timeoutMs,
        maxArchiveSizeBytes: this.options.maxArchiveSizeBytes,
      });
      if (result.status === "available" && result.data) {
        const cacheEntry: ArchiveCacheEntry = {
          archiveId: result.data.archiveId,
          version: result.data.version,
          catalogVersion: manifest.catalog_version,
          sha256: entry.sha256,
          downloadedAt: new Date().toISOString(),
          recordCount: result.data.recordCount,
          content: result.data,
        };
        await setCachedArchive(cacheEntry);
        return result.data;
      }
    } catch {
      // Ignora, restituisce null
    }

    return null;
  }

  // -------------------------------------------------------------------------
  // Aggiornamenti
  // -------------------------------------------------------------------------

  /**
   * Verifica quali archivi hanno aggiornamenti disponibili rispetto alla cache.
   * Confronta versione e SHA-256 del manifest con quelli in cache.
   */
  async checkUpdates(): Promise<{
    available: string[];
    notPublished: string[];
    upToDate: string[];
  }> {
    let manifest: ArchiveManifest | null = null;
    try {
      manifest = await loadManifest(this.options.baseUrl);
      await setCachedManifest(manifest);
    } catch {
      manifest = await getCachedManifest();
    }

    const available: string[] = [];
    const notPublished: string[] = [];
    const upToDate: string[] = [];

    if (!manifest) return { available, notPublished, upToDate };

    for (const entry of manifest.archives) {
      if (!isArchivePublished(entry)) {
        notPublished.push(entry.id);
        continue;
      }

      const cached = await getCachedArchive(entry.id);
      if (!cached) {
        available.push(entry.id);
      } else if (cached.version !== entry.version || cached.sha256 !== entry.sha256) {
        available.push(entry.id);
      } else {
        upToDate.push(entry.id);
      }
    }

    return { available, notPublished, upToDate };
  }

  /**
   * Aggiorna un singolo archivio se è disponibile una versione più recente.
   * Non sovrascrive la versione precedente se il nuovo download fallisce.
   */
  async updateArchive(archiveId: string): Promise<ArchiveUpdateResult> {
    let manifest: ArchiveManifest | null = null;
    try {
      manifest = await loadManifest(this.options.baseUrl);
      await setCachedManifest(manifest);
    } catch {
      manifest = await getCachedManifest();
    }

    if (!manifest) {
      return {
        archiveId,
        previousVersion: null,
        newVersion: null,
        status: "not-available",
        updated: false,
        error: "Impossibile raggiungere il manifest.",
      };
    }

    const entry = manifest.archives.find((a) => a.id === archiveId);
    if (!entry) {
      return {
        archiveId,
        previousVersion: null,
        newVersion: null,
        status: "not-available",
        updated: false,
        error: `Archivio "${archiveId}" non trovato nel manifest.`,
      };
    }

    if (!isArchivePublished(entry)) {
      return {
        archiveId,
        previousVersion: null,
        newVersion: null,
        status: "not-published",
        updated: false,
        error: `Archivio "${archiveId}" non pubblicato.`,
      };
    }

    const cached = await getCachedArchive(archiveId);
    const previousVersion = cached ? cached.version : null;

    try {
      const result = await loadArchiveSafe(entry, {
        baseUrl: this.options.baseUrl,
        timeoutMs: this.options.timeoutMs,
        maxArchiveSizeBytes: this.options.maxArchiveSizeBytes,
      });

      if (result.status === "available" && result.data) {
        const cacheEntry: import("./types").ArchiveCacheEntry = {
          archiveId: result.data.archiveId,
          version: result.data.version,
          catalogVersion: manifest.catalog_version,
          sha256: entry.sha256,
          downloadedAt: new Date().toISOString(),
          recordCount: result.data.recordCount,
          content: result.data,
        };
        await setCachedArchive(cacheEntry);
        return {
          archiveId,
          previousVersion,
          newVersion: result.data.version,
          status: "available",
          updated: true,
        };
      }

      return {
        archiveId,
        previousVersion,
        newVersion: previousVersion,
        status: result.status,
        updated: false,
        error: result.error,
      };
    } catch (err) {
      // Non sovrascrivere la cache precedente in caso di errore
      return {
        archiveId,
        previousVersion,
        newVersion: previousVersion,
        status: "not-available",
        updated: false,
        error: err instanceof Error ? err.message : "Aggiornamento fallito.",
      };
    }
  }

  /**
   * Aggiorna tutti gli archivi pubblicati.
   * Ogni archivio viene aggiornato indipendentemente.
   */
  async updateAllArchives(): Promise<ArchiveUpdateResult[]> {
    let manifest: ArchiveManifest | null = null;
    try {
      manifest = await loadManifest(this.options.baseUrl);
      await setCachedManifest(manifest);
    } catch {
      manifest = await getCachedManifest();
    }

    if (!manifest) {
      return [];
    }

    const results: ArchiveUpdateResult[] = [];
    for (const entry of manifest.archives) {
      if (!isArchivePublished(entry)) {
        results.push({
          archiveId: entry.id,
          previousVersion: null,
          newVersion: null,
          status: "not-published",
          updated: false,
          error: "Archivio non pubblicato.",
        });
        continue;
      }
      results.push(await this.updateArchive(entry.id));
    }
    return results;
  }

  // -------------------------------------------------------------------------
  // Importazione in progetto (copia locale indipendente)
  // -------------------------------------------------------------------------

  /**
   * Crea un oggetto di importazione per un elemento di un archivio condiviso.
   * L'oggetto restituito è una copia locale indipendente: contiene un nuovo
   * localId, il sourceId dell'originale, la versione del catalogo, la data
   * di importazione e una copia dei dati.
   *
   * Non modifica il catalogo condiviso né i dati del progetto chiamante.
   * Il chiamante è responsabile di memorizzare l'oggetto nel proprio storage.
   */
  async importItem(
    archiveId: string,
    sourceId: string,
    localId: string,
    source: string = this.options.baseUrl
  ): Promise<ImportedItem> {
    const data = await this.getArchive(archiveId);
    if (!data) {
      throw new Error(`Archivio "${archiveId}" non disponibile per l'importazione.`);
    }

    const record = data.records.find((r) => r.id === sourceId);
    if (!record) {
      throw new Error(`Elemento "${sourceId}" non trovato nell'archivio "${archiveId}".`);
    }

    return {
      localId,
      sourceId,
      catalogVersion: data.version,
      importedAt: new Date().toISOString(),
      source,
      data: { ...record },
    };
  }

  // -------------------------------------------------------------------------
  // Utilità
  // -------------------------------------------------------------------------

  /**
   * Restituisce l'URL base configurato per il servizio.
   */
  getBaseUrl(): string {
    return this.options.baseUrl;
  }

  /**
   * Restituisce l'URL completo di un archivio dato il suo percorso relativo.
   */
  getArchiveUrl(archivePath: string): string {
    return resolveArchiveUrl(this.options.baseUrl, archivePath);
  }

  /**
   * Restituisce l'URL del manifest.
   */
  getManifestUrl(): string {
    return resolveManifestUrl(this.options.baseUrl);
  }
}

/**
 * Istanza predefinita del servizio con le opzioni dell'applicazione.
 * Può essere importata direttamente o sostituita con un'istanza personalizzata.
 */
export const archiveService = new ArchiveService();
