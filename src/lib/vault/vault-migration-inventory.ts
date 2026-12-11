/**
 * Inventario e classificazione dei dati IndexedDB per la migrazione (FASE 4D.3).
 *
 * Classifica ogni chiave IndexedDB in categorie documentate e determina
 * quali record devono essere migrati nel vault cifrato e quali devono
 * rimanere fuori (archivi pubblici, cache temporanee, record sconosciuti).
 */

import { get, keys } from "idb-keyval";
import { VAULT_STORAGE_PREFIX } from "./constants";

/**
 * Prefisso per le chiavi di cache archivi pubblici (NON migrate).
 */
const PUBLIC_ARCHIVE_CACHE_PREFIX = "psc-archives-cache:";
const PUBLIC_ARCHIVE_MANIFEST_KEY = "psc-archives-manifest";

/**
 * Chiavi legacy note da IndexedDB da valutare per la migrazione.
 */
const LEGACY_STORAGE_KEYS = [
  "certus-archive",
  "certus-archive-files",
  "dsf2-draft",
];

/**
 * Categorie di classificazione dei dati.
 */
export type DataClassification =
  | "private-project-data"
  | "personal-professional-info"
  | "document-revision"
  | "attachment-binary"
  | "user-custom-archive"
  | "imported-catalog-copy"
  | "openrouter-credentials"
  | "public-archive-cache"
  | "temporary-cache"
  | "unknown";

/**
 * Record inventariato con classificazione e metadati.
 */
export interface InventoryRecord {
  key: string;
  classification: DataClassification;
  shouldMigrate: boolean;
  sizeBytes: number;
  valueType: string;
  itemCount: number;
  reason: string;
}

/**
 * Risultato dell'inventario completo.
 */
export interface InventoryResult {
  totalKeys: number;
  records: InventoryRecord[];
  migrateKeys: string[];
  excludeKeys: string[];
  estimatedItems: number;
  byClassification: Record<DataClassification, number>;
}

/**
 * Stima la dimensione in byte di un valore IndexedDB.
 */
function estimateSize(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "string") return value.length * 2; // UTF-16
  if (typeof value === "number") return 8;
  if (typeof value === "boolean") return 4;
  if (Array.isArray(value)) {
    return value.reduce((acc, item) => acc + estimateSize(item), 0);
  }
  if (typeof value === "object") {
    try {
      return new TextEncoder().encode(JSON.stringify(value)).length;
    } catch {
      return 0;
    }
  }
  return 0;
}

/**
 * Conta gli elementi in un valore IndexedDB.
 */
function countItems(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (Array.isArray(value)) return value.length;
  if (typeof value === "object") return Object.keys(value).length;
  return 1;
}

/**
 * Classifica una chiave IndexedDB e determina se deve essere migrata.
 */
function classifyKey(key: string, value: unknown): InventoryRecord {
  const sizeBytes = estimateSize(value);
  const itemCount = countItems(value);
  const valueType = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;

  // Cache archivi pubblici - NON migrare
  if (key.startsWith(PUBLIC_ARCHIVE_CACHE_PREFIX) || key === PUBLIC_ARCHIVE_MANIFEST_KEY) {
    return {
      key,
      classification: "public-archive-cache",
      shouldMigrate: false,
      sizeBytes,
      valueType,
      itemCount,
      reason: "Cache di archivi JSON pubblici: rimane accessibile senza vault.",
    };
  }

  // Chiavi vault già cifrate - NON migrare (già nel vault)
  if (key.startsWith(`${VAULT_STORAGE_PREFIX}:`)) {
    return {
      key,
      classification: "temporary-cache",
      shouldMigrate: false,
      sizeBytes,
      valueType,
      itemCount,
      reason: "Chiave già nel namespace del vault cifrato.",
    };
  }

  // Chiavi legacy note
  if (key === "certus-archive") {
    return {
      key,
      classification: "user-custom-archive",
      shouldMigrate: true,
      sizeBytes,
      valueType,
      itemCount,
      reason: "Archivio personale creato dall'utente (imprese, persone, fasi).",
    };
  }

  if (key === "certus-archive-files") {
    return {
      key,
      classification: "attachment-binary",
      shouldMigrate: true,
      sizeBytes,
      valueType,
      itemCount,
      reason: "File dell'archivio con contenuto binario (raw).",
    };
  }

  if (key === "dsf2-draft") {
    return {
      key,
      classification: "document-revision",
      shouldMigrate: true,
      sizeBytes,
      valueType,
      itemCount,
      reason: "Bozza del documento .dsf2 con modifiche non salvate.",
    };
  }

  // Chiavi sconosciute: preservate e classificate come sconosciute (NON migrate di default)
  return {
    key,
    classification: "unknown",
    shouldMigrate: false,
    sizeBytes,
    valueType,
    itemCount,
    reason: "Chiave non classificata: preservata, non migrata senza consenso esplicito.",
  };
}

/**
 * Esegue l'inventario completo di IndexedDB.
 * Legge tutte le chiavi, le classifica e determina cosa migrare.
 */
export async function inventory(): Promise<InventoryResult> {
  const allKeys = await keys<string>();
  const records: InventoryRecord[] = [];
  const migrateKeys: string[] = [];
  const excludeKeys: string[] = [];
  const byClassification: Record<DataClassification, number> = {
    "private-project-data": 0,
    "personal-professional-info": 0,
    "document-revision": 0,
    "attachment-binary": 0,
    "user-custom-archive": 0,
    "imported-catalog-copy": 0,
    "openrouter-credentials": 0,
    "public-archive-cache": 0,
    "temporary-cache": 0,
    "unknown": 0,
  };

  let estimatedItems = 0;

  for (const key of allKeys) {
    const value = await get(key);
    const record = classifyKey(key, value);
    records.push(record);
    byClassification[record.classification]++;

    if (record.shouldMigrate) {
      migrateKeys.push(key);
      estimatedItems += record.itemCount;
    } else {
      excludeKeys.push(key);
    }
  }

  return {
    totalKeys: allKeys.length,
    records,
    migrateKeys,
    excludeKeys,
    estimatedItems,
    byClassification,
  };
}

/**
 * Restituisce un riepilogo leggibile dell'inventario per l'UI.
 */
export function inventorySummary(result: InventoryResult): {
  totalRecords: number;
  migratableRecords: number;
  excludedRecords: number;
  estimatedItems: number;
  classifications: Array<{ classification: DataClassification; count: number; shouldMigrate: boolean }>;
} {
  const classifications = Object.entries(result.byClassification)
    .filter(([, count]) => count > 0)
    .map(([classification, count]) => ({
      classification: classification as DataClassification,
      count,
      shouldMigrate: result.records.some((r) => r.classification === classification && r.shouldMigrate),
    }));

  return {
    totalRecords: result.totalKeys,
    migratableRecords: result.migrateKeys.length,
    excludedRecords: result.excludeKeys.length,
    estimatedItems: result.estimatedItems,
    classifications,
  };
}
