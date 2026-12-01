/**
 * Caricamento di singoli archivi JSON condivisi.
 *
 * Flusso per ogni archivio:
 * 1. Legge metadati dal manifest.
 * 2. Verifica che l'archivio sia pubblicato (records > 0 e sha256 valido).
 * 3. Scarica il file JSON.
 * 4. Calcola SHA-256 sul contenuto esatto scaricato.
 * 5. Confronta l'hash con quello del manifest.
 * 6. Esegue il parsing JSON.
 * 7. Valida la struttura rispetto allo schema specifico.
 * 8. Verifica che il numero di record corrisponda.
 * 9. Accetta e memorizza soltanto dopo il superamento di tutti i controlli.
 *
 * Se un controllo fallisce, l'archivio precedente in cache non viene toccato.
 */

import type {
  ArchiveManifestEntry,
  ArchiveData,
  ArchiveLoadResult,
} from "./types";
import {
  verifySHA256,
  isValidSHA256,
} from "./archive-integrity";
import { validateArchiveData, isArchivePublished } from "./archive-validator";
import {
  IntegrityError,
  ValidationError,
  NetworkError,
  NotPublishedError,
} from "./archive-errors";
import { resolveArchiveUrl } from "./manifest-loader";

interface ArchiveLoaderOptions {
  baseUrl: string;
  timeoutMs: number;
  maxArchiveSizeBytes: number;
}

/**
 * Carica e valida un singolo archivio.
 * Restituisce un ArchiveLoadResult con lo status dettagliato.
 */
export async function loadArchive(
  entry: ArchiveManifestEntry,
  options: ArchiveLoaderOptions
): Promise<ArchiveLoadResult> {
  const { baseUrl, timeoutMs, maxArchiveSizeBytes } = options;

  // 1. Verifica che l'archivio sia pubblicato
  if (!isArchivePublished(entry)) {
    return {
      status: "not-published",
      archiveId: entry.id,
      error: `Archivio "${entry.id}" non pubblicato (records: ${entry.records}, sha256 vuoto o mancante).`,
    };
  }

  // 2. Verifica che l'hash del manifest sia valido
  if (!isValidSHA256(entry.sha256)) {
    return {
      status: "integrity-error",
      archiveId: entry.id,
      error: `Hash SHA-256 non valido nel manifest per "${entry.id}".`,
    };
  }

  // 3. Scarica il file JSON
  const url = resolveArchiveUrl(baseUrl, entry.path);
  let response: Response;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      response = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new NetworkError(
        `Timeout nello scaricamento dell'archivio "${entry.id}" dopo ${timeoutMs}ms`,
        entry.id
      );
    }
    throw new NetworkError(
      `Impossibile scaricare l'archivio "${entry.id}": ${err instanceof Error ? err.message : String(err)}`,
      entry.id
    );
  }

  if (!response.ok) {
    throw new NetworkError(
      `Errore HTTP nello scaricamento di "${entry.id}": ${response.status} ${response.statusText}`,
      entry.id
    );
  }

  // 4. Legge il contenuto originale come testo
  let content: string;
  try {
    content = await response.text();
  } catch (err) {
    throw new NetworkError(
      `Impossibile leggere il contenuto di "${entry.id}": ${err instanceof Error ? err.message : String(err)}`,
      entry.id
    );
  }

  // 5. Limite di dimensione
  const contentSize = new TextEncoder().encode(content).length;
  if (contentSize > maxArchiveSizeBytes) {
    return {
      status: "validation-error",
      archiveId: entry.id,
      error: `Archivio "${entry.id}" troppo grande: ${contentSize} byte (limite ${maxArchiveSizeBytes}).`,
    };
  }

  // 6. Calcola SHA-256 sul contenuto esatto scaricato
  let hashResult: { sha256: string; matched: boolean };
  try {
    hashResult = await verifySHA256(content, entry.sha256);
  } catch (err) {
    return {
      status: "integrity-error",
      archiveId: entry.id,
      error: `Impossibile calcolare l'hash SHA-256 per "${entry.id}": ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!hashResult.matched) {
    return {
      status: "integrity-error",
      archiveId: entry.id,
      error: `Hash SHA-256 non corrispondente per "${entry.id}". Atteso: ${entry.sha256}, calcolato: ${hashResult.sha256}.`,
    };
  }

  // 7. Parsing JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (err) {
    return {
      status: "validation-error",
      archiveId: entry.id,
      error: `Contenuto JSON non valido per "${entry.id}": ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // 8. Validazione contro lo schema specifico
  let data: ArchiveData;
  try {
    data = validateArchiveData(entry.id, parsed);
  } catch (err) {
    if (err instanceof ValidationError) {
      return {
        status: "validation-error",
        archiveId: entry.id,
        error: err.message,
      };
    }
    return {
      status: "validation-error",
      archiveId: entry.id,
      error: `Validazione archivio "${entry.id}" fallita: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // 9. Accettato: tutti i controlli superati
  return {
    status: "available",
    archiveId: entry.id,
    data,
  };
}

/**
 * Carica tutti gli archivi pubblicati dal manifest, in sequenza.
 * Ogni archivio viene elaborato indipendentemente: un fallimento non blocca gli altri.
 * Restituisce una mappa archiveId -> ArchiveLoadResult.
 */
export async function loadAllArchives(
  manifest: ArchiveManifest,
  options: ArchiveLoaderOptions
): Promise<Record<string, ArchiveLoadResult>> {
  const results: Record<string, ArchiveLoadResult> = {};

  // Elabora gli archivi pubblicati in sequenza per evitare richieste duplicate
  // e sovraccarico di rete. Gli archivi non pubblicati vengono segnati come not-published.
  for (const entry of manifest.archives) {
    if (!isArchivePublished(entry)) {
      results[entry.id] = {
        status: "not-published",
        archiveId: entry.id,
        error: `Archivio "${entry.id}" non pubblicato.`,
      };
      continue;
    }

    try {
      results[entry.id] = await loadArchive(entry, options);
    } catch (err) {
      if (err instanceof NetworkError) {
        results[entry.id] = {
          status: "not-available",
          archiveId: entry.id,
          error: err.message,
        };
      } else if (err instanceof IntegrityError) {
        results[entry.id] = {
          status: "integrity-error",
          archiveId: entry.id,
          error: err.message,
        };
      } else {
        results[entry.id] = {
          status: "validation-error",
          archiveId: entry.id,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  }

  return results;
}

/**
 * Carica un singolo archivio con gestione degli errori catturati.
 * Non lancia eccezioni: restituisce sempre un ArchiveLoadResult.
 */
export async function loadArchiveSafe(
  entry: ArchiveManifestEntry,
  options: ArchiveLoaderOptions
): Promise<ArchiveLoadResult> {
  try {
    return await loadArchive(entry, options);
  } catch (err) {
    if (err instanceof NetworkError) {
      return {
        status: "not-available",
        archiveId: entry.id,
        error: err.message,
      };
    }
    if (err instanceof IntegrityError) {
      return {
        status: "integrity-error",
        archiveId: entry.id,
        error: err.message,
      };
    }
    if (err instanceof ValidationError) {
      return {
        status: "validation-error",
        archiveId: entry.id,
        error: err.message,
      };
    }
    return {
      status: "validation-error",
      archiveId: entry.id,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
