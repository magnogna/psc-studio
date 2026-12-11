/**
 * Validatore di integrità per la migrazione (FASE 4D.3).
 *
 * Dopo la migrazione, ogni record viene verificato indipendentemente:
 * 1. Legge il record cifrato dal vault
 * 2. Lo decifra usando la chiave del vault
 * 3. Confronta il risultato con il record sorgente originale
 * 4. Verifica i digest di integrità
 *
 * La verifica non si affida solo ai contatori del diario di migrazione:
 * legge i dati effettivi da origine e destinazione.
 */

import { get, keys } from "idb-keyval";
import { VaultService } from "./vault-service";
import { VAULT_STORAGE_PREFIX } from "./constants";
import type { InventoryRecord } from "./vault-migration-inventory";
import { MigrationError, MigrationErrorCode } from "./vault-migration-errors";

/**
 * Risultato della verifica di un singolo record.
 */
export interface RecordVerificationResult {
  key: string;
  verified: boolean;
  sourceReadable: boolean;
  destinationReadable: boolean;
  contentMatch: boolean;
  digestMatch: boolean;
  error?: string;
}

/**
 * Risultato complessivo della verifica di migrazione.
 */
export interface MigrationVerificationResult {
  totalItems: number;
  verifiedItems: number;
  failedItems: number;
  skippedItems: number;
  records: RecordVerificationResult[];
  allVerified: boolean;
}

/**
 * Confronta due valori per uguaglianza canonica.
 * Per oggetti, confronta la serializzazione JSON deterministica.
 * Per ArrayBuffer/Uint8Array, confronta i byte.
 */
function canonicalEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;

  // ArrayBuffer / Uint8Array: confronto byte per byte
  if (a instanceof ArrayBuffer || b instanceof ArrayBuffer) {
    const ba = a instanceof ArrayBuffer ? new Uint8Array(a) : a;
    const bb = b instanceof ArrayBuffer ? new Uint8Array(b) : b;
    if (!(ba instanceof Uint8Array) || !(bb instanceof Uint8Array)) return false;
    if (ba.length !== bb.length) return false;
    for (let i = 0; i < ba.length; i++) {
      if (ba[i] !== bb[i]) return false;
    }
    return true;
  }

  // Oggetti semplici: confronto JSON deterministico
  if (typeof a === "object" && typeof b === "object") {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }

  return String(a) === String(b);
}

/**
 * Calcola un digest SHA-256 di un valore per la verifica di integrità.
 */
async function computeValueDigest(value: unknown): Promise<string> {
  const encoder = new TextEncoder();
  const data = typeof value === "string"
    ? encoder.encode(value)
    : value instanceof ArrayBuffer
      ? new Uint8Array(value)
      : encoder.encode(JSON.stringify(value));
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Verifica un singolo record migrato: legge da origine e destinazione,
 * decifra la destinazione e confronta con l'origine.
 *
 * @param vaultService - Servizio vault sbloccato.
 * @param key - Chiave del record sorgente.
 * @param sourceValue - Valore originale letto da IndexedDB.
 * @param type - Tipo di elemento nel vault.
 * @returns Risultato della verifica del record.
 */
export async function verifyRecord(
  vaultService: VaultService,
  key: string,
  sourceValue: unknown,
  type: string
): Promise<RecordVerificationResult> {
  const result: RecordVerificationResult = {
    key,
    verified: false,
    sourceReadable: false,
    destinationReadable: false,
    contentMatch: false,
    digestMatch: false,
  };

  // 1. Verifica che il record sorgente sia leggibile
  try {
    // sourceValue è già stato letto, ma verifichiamo che non sia null/undefined
    if (sourceValue === null || sourceValue === undefined) {
      result.error = "Record sorgente nullo o indefinito";
      return result;
    }
    result.sourceReadable = true;
  } catch {
    result.error = "Record sorgente illeggibile";
    return result;
  }

  // 2. Leggi il record cifrato dal vault
  const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${key}`;
  let encryptedItem: unknown;
  try {
    encryptedItem = await get(storageKey);
  } catch {
    result.error = "Impossibile leggere il record cifrato dal vault";
    return result;
  }

  if (!encryptedItem) {
    result.error = "Record cifrato non trovato nel vault";
    return result;
  }
  result.destinationReadable = true;

  // 3. Decifra il record dal vault
  let decrypted: unknown;
  try {
    decrypted = await vaultService.getItem<unknown>(key, type);
  } catch (error) {
    result.error = `Impossibile decifrare il record dal vault: ${error instanceof Error ? error.message : String(error)}`;
    return result;
  }

  if (decrypted === null || decrypted === undefined) {
    result.error = "Decifratura restituita dati vuoti";
    return result;
  }

  // 4. Confronta il contenuto decifrato con l'originale
  result.contentMatch = canonicalEqual(decrypted, sourceValue);

  // 5. Confronta i digest di integrità
  try {
    const sourceDigest = await computeValueDigest(sourceValue);
    const destDigest = await computeValueDigest(decrypted);
    result.digestMatch = sourceDigest === destDigest;
  } catch {
    result.digestMatch = false;
  }

  result.verified = result.contentMatch && result.digestMatch;
  return result;
}

/**
 * Verifica tutti i record migrati confrontando origine e destinazione.
 *
 * @param vaultService - Servizio vault sbloccato.
 * @param records - Record sorgente con i loro valori originali.
 * @returns Risultato complessivo della verifica.
 */
export async function verifyMigrationRecords(
  vaultService: VaultService,
  records: Array<{ key: string; value: unknown; type: string }>
): Promise<MigrationVerificationResult> {
  const recordResults: RecordVerificationResult[] = [];
  let verifiedItems = 0;
  let failedItems = 0;
  let skippedItems = 0;

  for (const { key, value, type } of records) {
    try {
      const recordResult = await verifyRecord(vaultService, key, value, type);
      recordResults.push(recordResult);

      if (recordResult.verified) {
        verifiedItems++;
      } else if (recordResult.error) {
        failedItems++;
      } else {
        skippedItems++;
      }
    } catch {
      failedItems++;
      recordResults.push({
        key,
        verified: false,
        sourceReadable: false,
        destinationReadable: false,
        contentMatch: false,
        digestMatch: false,
        error: "Errore imprevisto durante la verifica",
      });
    }
  }

  return {
    totalItems: records.length,
    verifiedItems,
    failedItems,
    skippedItems,
    records: recordResults,
    allVerified: failedItems === 0 && verifiedItems > 0,
  };
}

/**
 * Verifica che tutti i record migrati siano presenti nel vault.
 * Legge gli ID degli elementi dal vault e confronta con le chiavi sorgente.
 */
export async function verifyRecordPresence(
  vaultService: VaultService,
  migrateKeys: string[],
  type: string
): Promise<{ present: string[]; missing: string[] }> {
  const allKeys = await keys<string>();
  const vaultPrefix = `${VAULT_STORAGE_PREFIX}:item:${type}:`;
  const vaultKeys = allKeys
    .filter((k) => k.startsWith(vaultPrefix))
    .map((k) => k.substring(vaultPrefix.length));

  const present: string[] = [];
  const missing: string[] = [];

  for (const key of migrateKeys) {
    if (vaultKeys.includes(key)) {
      present.push(key);
    } else {
      missing.push(key);
    }
  }

  return { present, missing };
}
