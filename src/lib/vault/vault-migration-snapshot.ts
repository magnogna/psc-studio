/**
 * Snapshot pre-migrazione (FASE 4D.3).
 *
 * Prima di migrare qualsiasi record, viene creato uno snapshot completo
 * e verificato di tutti i dati sorgente classificati. Lo snapshot è
 * cifrato usando il servizio del vault e conservato in IndexedDB per
 * permettere il rollback e il recupero.
 *
 * Lo snapshot non viene mai caricato su servizi esterni.
 */

import { get, set, del, keys } from "idb-keyval";
import { VaultService } from "./vault-service";
import { VAULT_STORAGE_PREFIX } from "./constants";
import type { InventoryRecord, DataClassification } from "./vault-migration-inventory";
import { MigrationError, MigrationErrorCode } from "./vault-migration-errors";

/**
 * Chiave IndexedDB per lo snapshot di migrazione.
 */
export const MIGRATION_SNAPSHOT_PREFIX = `${VAULT_STORAGE_PREFIX}:migration-snapshot`;

/**
 * Versione del formato dello snapshot.
 */
export const MIGRATION_SNAPSHOT_FORMAT_VERSION = 1;

/**
 * Metadati dello snapshot.
 */
export interface MigrationSnapshotMetadata {
  id: string;
  formatVersion: number;
  sourceDatabase: string;
  createdAt: string;
  totalKeys: number;
  migratedKeys: string[];
  excludedKeys: string[];
  itemCountByClassification: Record<DataClassification, number>;
  totalSizeBytes: number;
  integrityDigest: string; // SHA-256 hex dello snapshot completo
  vaultItemId: string; // ID dell'elemento cifrato nel vault
}

/**
 * Snapshot completo di migrazione (contenuto cifrato).
 */
export interface MigrationSnapshot {
  metadata: MigrationSnapshotMetadata;
  records: Array<{ key: string; value: unknown }>;
}

/**
 * Tipo di elemento usato per lo snapshot nel vault.
 */
const SNAPSHOT_ITEM_TYPE = "migration-snapshot";

/**
 * Calcola un digest SHA-256 di un valore.
 */
async function digestValue(value: unknown): Promise<string> {
  const encoder = new TextEncoder();
  const data = typeof value === "string"
    ? encoder.encode(value)
    : encoder.encode(JSON.stringify(value));
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Calcola il digest di integrità dell'intero snapshot.
 */
async function computeSnapshotDigest(
  records: Array<{ key: string; value: unknown }>
): Promise<string> {
  const sorted = [...records].sort((a, b) => a.key.localeCompare(b.key));
  const parts = await Promise.all(
    sorted.map(async ({ key, value }) => {
      const valueDigest = await digestValue(value);
      return `${key}:${valueDigest}`;
    })
  );
  const combined = parts.join("|");
  return digestValue(combined);
}

/**
 * Crea uno snapshot cifrato di tutti i dati sorgente classificati per la migrazione.
 *
 * Lo snapshot include:
 * - Tutte le chiavi migrattibili con i loro valori originali
 * - Metadati completi per il rollback e la verifica
 *
 * I dati sono cifrati individualmente nel vault usando storeItem.
 *
 * @param vaultService - Servizio vault sbloccato.
 * @param records - Record da includere nello snapshot.
 * @returns Metadati dello snapshot creato.
 */
export async function createSnapshot(
  vaultService: VaultService,
  records: InventoryRecord[]
): Promise<MigrationSnapshotMetadata> {
  if (!vaultService.isVaultUnlocked() || !vaultService.getVaultKey()) {
    throw new MigrationError({
      code: MigrationErrorCode.migrationVaultNotUnlocked,
      message: "Il vault deve essere sbloccato per creare lo snapshot.",
      recoverable: true,
    });
  }

  const migrateKeys = records.filter((r) => r.shouldMigrate).map((r) => r.key);
  const snapshotRecords: Array<{ key: string; value: unknown }> = [];

  // Legge tutti i valori sorgente
  for (const key of migrateKeys) {
    const value = await get(key);
    snapshotRecords.push({ key, value });
  }

  // Calcola il digest di integrità
  const integrityDigest = await computeSnapshotDigest(snapshotRecords);

  // Conta per classificazione
  const itemCountByClassification: Record<DataClassification, number> = {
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

  let totalSizeBytes = 0;
  for (const record of records) {
    itemCountByClassification[record.classification] += record.itemCount;
    totalSizeBytes += record.sizeBytes;
  }

  const snapshotId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Cifra lo snapshot come elemento del vault
  // Usiamo storeItem per cifrare e memorizzare i dati sorgente
  const snapshotPayload: MigrationSnapshot = {
    metadata: {
      id: snapshotId,
      formatVersion: MIGRATION_SNAPSHOT_FORMAT_VERSION,
      sourceDatabase: "indexeddb",
      createdAt: now,
      totalKeys: migrateKeys.length,
      migratedKeys: migrateKeys,
      excludedKeys: records.filter((r) => !r.shouldMigrate).map((r) => r.key),
      itemCountByClassification,
      totalSizeBytes,
      integrityDigest,
      vaultItemId: snapshotId, // Sarà aggiornato dopo storeItem
    },
    records: snapshotRecords,
  };

  // Cifra e memorizza nello vault come elemento tipo "migration-snapshot"
  await vaultService.storeItem(snapshotId, SNAPSHOT_ITEM_TYPE, snapshotPayload, {
    originalType: "migration-snapshot",
    migratedFrom: "IndexedDB",
    createdAt: now,
  });

  const metadata: MigrationSnapshotMetadata = {
    ...snapshotPayload.metadata,
    vaultItemId: snapshotId,
  };

  return metadata;
}

/**
 * Carica uno snapshot di migrazione da IndexedDB (tramite il vault).
 */
export async function loadSnapshot(
  vaultService: VaultService,
  snapshotId: string
): Promise<MigrationSnapshot | null> {
  try {
    const stored = await vaultService.getItem<MigrationSnapshot>(snapshotId, SNAPSHOT_ITEM_TYPE);
    if (!stored) return null;

    // Valida il formato
    if (stored.metadata.formatVersion !== MIGRATION_SNAPSHOT_FORMAT_VERSION) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationSnapshotCorrupted,
        message: `Versione dello snapshot non supportata: ${stored.metadata.formatVersion}.`,
        recoverable: false,
      });
    }

    return stored;
  } catch (error) {
    if (error instanceof MigrationError) throw error;
    if (error instanceof Error && error.message.includes("non è stato trovato")) {
      return null;
    }
    throw new MigrationError({
      code: MigrationErrorCode.migrationSnapshotCorrupted,
      message: "Impossibile caricare lo snapshot di migrazione.",
      cause: error,
    });
  }
}

/**
 * Elenca tutti gli snapshot di migrazione disponibili nel vault.
 * Legge gli elementi di tipo "migration-snapshot" e restituisce solo i metadati.
 */
export async function listSnapshots(
  vaultService: VaultService
): Promise<MigrationSnapshotMetadata[]> {
  const allKeys = await keys<string>();
  const prefix = `${VAULT_STORAGE_PREFIX}:item:${SNAPSHOT_ITEM_TYPE}:`;
  const snapshots: MigrationSnapshotMetadata[] = [];

  for (const key of allKeys) {
    if (key.startsWith(prefix)) {
      const itemId = key.substring(prefix.length);
      try {
        const stored = await vaultService.getItem<MigrationSnapshot>(itemId, SNAPSHOT_ITEM_TYPE);
        if (stored?.metadata) {
          snapshots.push(stored.metadata);
        }
      } catch {
        // Ignora singoli snapshot illeggibili
      }
    }
  }

  // Ordina per data di creazione (più recente prima)
  return snapshots.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Elimina uno snapshot di migrazione dal vault.
 */
export async function deleteSnapshot(
  vaultService: VaultService,
  snapshotId: string
): Promise<void> {
  try {
    await vaultService.deleteItem(snapshotId, SNAPSHOT_ITEM_TYPE);
  } catch {
    // Ignora errori di eliminazione
  }
}

/**
 * Verifica l'integrità di uno snapshot: decifra i dati e confronta il digest.
 */
export async function verifySnapshotIntegrity(
  vaultService: VaultService,
  snapshot: MigrationSnapshot
): Promise<boolean> {
  try {
    const digest = await computeSnapshotDigest(snapshot.records);
    return digest === snapshot.metadata.integrityDigest;
  } catch {
    return false;
  }
}
