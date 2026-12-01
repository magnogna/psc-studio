/**
 * Caricamento del manifest centrale da URL relativo compatibile con Codeberg Pages.
 * Utilizza import.meta.env.BASE_URL per costruire l'URL assoluto.
 * Nessun URL assoluto hardcoded.
 */

import type { ArchiveManifest } from "./types";
import { validateFullManifest } from "./archive-validator";
import { ManifestError } from "./archive-errors";

/**
 * Risolve l'URL del manifest partendo dal base path dell'applicazione.
 * Se BASE_URL non è definito (es. test), usa "/".
 */
export function resolveManifestUrl(baseUrl: string): string {
  const base = baseUrl || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}data/manifest.json`;
}

/**
 * Risolve l'URL di un archivio a partire dal suo percorso relativo nel manifest.
 * Previene directory traversal: il percorso deve essere relativo e sicuro.
 */
export function resolveArchiveUrl(baseUrl: string, archivePath: string): string {
  const base = baseUrl || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  // archivePath è già validato come relativo e sicuro dal validatore
  return `${normalizedBase}data/${archivePath}`;
}

/**
 * Scarica e valida il manifest.
 * - Gestisce errori HTTP e di rete.
 * - Valida la struttura, gli ID univoci, i percorsi sicuri, la copertura schemi.
 * - Non considera valido un manifest solo perché sintatticamente corretto.
 */
export async function loadManifest(baseUrl: string): Promise<ArchiveManifest> {
  const url = resolveManifestUrl(baseUrl);

  let response: Response;
  try {
    response = await fetch(url);
  } catch (err) {
    throw new ManifestError(
      `Impossibile raggiungere il manifest: ${err instanceof Error ? err.message : String(err)}`,
      "manifest-network"
    );
  }

  if (!response.ok) {
    throw new ManifestError(
      `Errore HTTP nel caricamento del manifest: ${response.status} ${response.statusText}`,
      "manifest-http"
    );
  }

  let raw: unknown;
  try {
    raw = await response.json();
  } catch (err) {
    throw new ManifestError(
      `Il manifest non è un JSON valido: ${err instanceof Error ? err.message : String(err)}`,
      "manifest-json"
    );
  }

  try {
    return validateFullManifest(raw);
  } catch (err) {
    if (err instanceof ManifestError) throw err;
    throw new ManifestError(
      `Validazione manifest fallita: ${err instanceof Error ? err.message : String(err)}`,
      "manifest-validation"
    );
  }
}
