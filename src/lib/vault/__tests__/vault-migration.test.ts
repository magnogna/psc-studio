/**
 * Test per il servizio di migrazione sicura del vault (FASE 4D.3).
 *
 * Verifica: inventario, snapshot, migrazione record-by-record,
 * verifica integrità, rollback, finalizzazione, integrazione
 * con barriera di inizializzazione e indipendenza archivi pubblici.
 *
 * Usa IndexedDB mock tramite Map in memoria (pattern esistente nel progetto).
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  VaultService,
  vaultService,
} from "@/lib/vault/vault-service";
import { vaultInitialization } from "@/lib/vault/vault-initialization";
import {
  VaultMigrationService,
  vaultMigration,
  type MigrationStatus,
  type MigrationPlan,
} from "@/lib/vault/vault-migration";
import {
  VaultError,
  VaultErrorCode,
} from "@/lib/vault/errors";
import {
  MigrationError,
  MigrationErrorCode,
} from "@/lib/vault/vault-migration-errors";
import {
  MIGRATION_JOURNAL_KEY,
  type MigrationJournalEntry,
  type MigrationJournalStatus,
  createJournalEntry,
  loadMigrationJournal,
  saveMigrationJournal,
  deleteMigrationJournal,
  transitionJournalStatus,
  isValidTransition,
} from "@/lib/vault/vault-migration-journal";
import {
  inventory,
  type InventoryRecord,
  type DataClassification,
  inventorySummary,
} from "@/lib/vault/vault-migration-inventory";
import {
  MIGRATION_SNAPSHOT_PREFIX,
  type MigrationSnapshot,
  type MigrationSnapshotMetadata,
  createSnapshot,
  loadSnapshot,
  listSnapshots,
  deleteSnapshot,
  verifySnapshotIntegrity,
} from "@/lib/vault/vault-migration-snapshot";
import {
  verifyRecord,
  verifyMigrationRecords,
  verifyRecordPresence,
  type RecordVerificationResult,
  type MigrationVerificationResult,
} from "@/lib/vault/vault-migration-validator";
import { get, set, keys, del } from "idb-keyval";
import {
  VAULT_STORAGE_PREFIX,
  VAULT_KEY_CACHE_KEY,
  VAULT_RESTORE_JOURNAL_KEY,
} from "@/lib/vault/constants";

// Mock di idb-keyval
const storage = vi.hoisted(() => new Map<string, unknown>());

vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(storage.get(key)),
  set: async (key: string, value: unknown) => {
    storage.set(key, structuredClone(value));
  },
  del: async (key: string) => {
    storage.delete(key);
  },
  keys: async () => Array.from(storage.keys()),
  clear: async () => {
    storage.clear();
  },
}));

// Inizializza la barriera di inizializzazione del vault prima di ogni test
// (simula l'avvio dell'applicazione)
beforeEach(async () => {
  await vaultInitialization.initialize();
});

// Helper: crea un vault con password e sblocca
async function createUnlockedVault(password = "MiaPasswordSicura123!") {
  const service = new VaultService();
  await service.createVault({ password });
  return service;
}

// Helper: popola IndexedDB con dati legacy
async function seedLegacyData() {
  await set("certus-archive", [
    { id: "1", kind: "impresa", name: "Edilizia Rossi", fields: { piva: "01234567890" }, createdAt: Date.now() },
    { id: "2", kind: "persona", name: "Mario Bianchi", fields: { cf: "BNIMRA80A01H501Z" }, createdAt: Date.now() },
  ]);
  await set("certus-archive-files", [
    { id: "f1", name: "planimetria.pdf", raw: new Uint8Array([1, 2, 3, 4]), addedAt: Date.now() },
  ]);
  await set("dsf2-draft", {
    name: "progetto.dsf2",
    raw: new Uint8Array([10, 20, 30]),
    changes: { "1": "<xml>modifica</xml>" },
    at: Date.now(),
  });
  // Chiave pubblica (non deve essere migrata)
  await set("psc-archives-cache:archive-1", { id: "archive-1", data: "public" });
  await set("psc-archives-manifest", { version: 1, entries: [] });
  // Chiave sconosciuta (preservata, non migrata)
  await set("unknown-key-123", { data: "sconosciuto" });
}

// Helper: pulisce tutto lo storage
async function clearAllStorage() {
  const allKeys = await keys<string>();
  for (const key of allKeys) {
    await del(key);
  }
}

describe("Migration inventory", () => {
  beforeEach(async () => {
    await clearAllStorage();
  });

  afterEach(async () => {
    await clearAllStorage();
  });

  it("scopre tutti i noti storici legacy", async () => {
    await seedLegacyData();

    const result = await inventory();
    const migrateKeys = result.migrateKeys;

    expect(migrateKeys).toContain("certus-archive");
    expect(migrateKeys).toContain("certus-archive-files");
    expect(migrateKeys).toContain("dsf2-draft");
    expect(result.totalKeys).toBe(6); // 3 legacy + 2 public + 1 unknown
  });

  it("esclude gli archivi pubblici dalla migrazione", async () => {
    await seedLegacyData();

    const result = await inventory();
    const publicKeys = result.excludeKeys;

    expect(publicKeys).toContain("psc-archives-cache:archive-1");
    expect(publicKeys).toContain("psc-archives-manifest");
    expect(result.migrateKeys).not.toContain("psc-archives-cache:archive-1");
    expect(result.migrateKeys).not.toContain("psc-archives-manifest");
  });

  it("preserva le chiavi sconosciute senza classificarle come migrattibili", async () => {
    await seedLegacyData();

    const result = await inventory();
    const unknownRecord = result.records.find((r) => r.key === "unknown-key-123");

    expect(unknownRecord).toBeDefined();
    expect(unknownRecord!.classification).toBe("unknown");
    expect(unknownRecord!.shouldMigrate).toBe(false);
  });

  it("identifica gli allegati binari", async () => {
    await seedLegacyData();

    const result = await inventory();
    const filesRecord = result.records.find((r) => r.key === "certus-archive-files");

    expect(filesRecord).toBeDefined();
    expect(filesRecord!.classification).toBe("attachment-binary");
    expect(filesRecord!.shouldMigrate).toBe(true);
    expect(filesRecord!.itemCount).toBe(1);
  });

  it("l'inventario non modifica i dati esistenti", async () => {
    await seedLegacyData();

    const before = await get("certus-archive");
    await inventory();
    const after = await get("certus-archive");

    expect(after).toEqual(before);
  });

  it("inventorySummary restituisce conteggi corretti", async () => {
    await seedLegacyData();

    const result = await inventory();
    const summary = inventorySummary(result);

    expect(summary.totalRecords).toBe(6);
    expect(summary.migratableRecords).toBe(3);
    expect(summary.excludedRecords).toBe(3);
  });
});

describe("Migration journal", () => {
  beforeEach(async () => {
    await clearAllStorage();
    await del(MIGRATION_JOURNAL_KEY);
  });

  afterEach(async () => {
    await clearAllStorage();
    await del(MIGRATION_JOURNAL_KEY);
  });

  it("crea e carica un'entrata di diario", async () => {
    const entry = createJournalEntry(
      "mig-1",
      "indexeddb",
      "indexeddb",
      "psc-vault:item:migrated-record:"
    );

    await saveMigrationJournal(entry);
    const loaded = await loadMigrationJournal();

    expect(loaded).toBeDefined();
    expect(loaded!.id).toBe("mig-1");
    expect(loaded!.status).toBe("not-started");
    expect(loaded!.formatVersion).toBe(1);
  });

  it("transizioni di stato valide", () => {
    expect(isValidTransition("not-started", "inventory-complete")).toBe(true);
    expect(isValidTransition("inventory-complete", "snapshot-created")).toBe(true);
    expect(isValidTransition("snapshot-created", "awaiting-confirmation")).toBe(true);
    expect(isValidTransition("awaiting-confirmation", "migrating")).toBe(true);
    expect(isValidTransition("migrating", "paused")).toBe(true);
    expect(isValidTransition("paused", "migrating")).toBe(true);
    expect(isValidTransition("migrating", "verification-pending")).toBe(true);
    expect(isValidTransition("verification-pending", "verified")).toBe(true);
    expect(isValidTransition("verified", "awaiting-finalization")).toBe(true);
    expect(isValidTransition("awaiting-finalization", "finalized")).toBe(true);
    expect(isValidTransition("finalized", "not-started")).toBe(false); // terminale
    expect(isValidTransition("not-started", "migrating")).toBe(false); // salto stati
  });

  it("elimina il diario", async () => {
    const entry = createJournalEntry("mig-1", "indexeddb", "indexeddb", "psc-vault:");
    await saveMigrationJournal(entry);
    await deleteMigrationJournal();
    const loaded = await loadMigrationJournal();
    expect(loaded).toBeNull();
  });
});

describe("Migration snapshot", () => {
  beforeEach(async () => {
    await clearAllStorage();
  });

  afterEach(async () => {
    await clearAllStorage();
  });

  it("crea uno snapshot cifrato e verificabile", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const result = await inventory();
    const migrateRecords = result.records.filter((r) => r.shouldMigrate);

    const metadata = await createSnapshot(vault, migrateRecords);

    expect(metadata.id).toBeDefined();
    expect(metadata.formatVersion).toBe(1);
    expect(metadata.totalKeys).toBe(3);
    expect(metadata.integrityDigest).toBeDefined();
    expect(metadata.vaultItemId).toBeDefined();
  });

  it("carica uno snapshot esistente", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const result = await inventory();
    const migrateRecords = result.records.filter((r) => r.shouldMigrate);
    const metadata = await createSnapshot(vault, migrateRecords);

    const loaded = await loadSnapshot(vault, metadata.id);

    expect(loaded).toBeDefined();
    expect(loaded!.metadata.id).toBe(metadata.id);
    expect(loaded!.records.length).toBe(3);
  });

  it("verifica l'integrità dello snapshot", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const result = await inventory();
    const migrateRecords = result.records.filter((r) => r.shouldMigrate);
    const metadata = await createSnapshot(vault, migrateRecords);

    const loaded = await loadSnapshot(vault, metadata.id)!;
    const isValid = await verifySnapshotIntegrity(vault, loaded);

    expect(isValid).toBe(true);
  });

  it("elenca gli snapshot disponibili", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const result = await inventory();
    const migrateRecords = result.records.filter((r) => r.shouldMigrate);
    await createSnapshot(vault, migrateRecords);

    const snapshots = await listSnapshots(vault);
    expect(snapshots.length).toBeGreaterThan(0);
  });

  it("elimina uno snapshot", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const result = await inventory();
    const migrateRecords = result.records.filter((r) => r.shouldMigrate);
    const metadata = await createSnapshot(vault, migrateRecords);

    await deleteSnapshot(vault, metadata.id);
    const loaded = await loadSnapshot(vault, metadata.id);
    expect(loaded).toBeNull();
  });

  it("rieiusta a creare snapshot se il vault è bloccato", async () => {
    const vault = new VaultService();
    await vault.createVault({ password: "MiaPasswordSicura123!" });
    await vault.lockVault();

    await seedLegacyData();
    const result = await inventory();
    const migrateRecords = result.records.filter((r) => r.shouldMigrate);

    await expect(createSnapshot(vault, migrateRecords)).rejects.toThrow(
      expect.objectContaining({ code: MigrationErrorCode.migrationVaultNotUnlocked })
    );
  });
});

describe("Migration validator", () => {
  beforeEach(async () => {
    await clearAllStorage();
  });

  afterEach(async () => {
    await clearAllStorage();
  });

  it("verifica un record migrato correttamente", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    // Migra un record manualmente
    const archiveData = [
      { id: "1", kind: "impresa", name: "Test", fields: {}, createdAt: Date.now() },
    ];
    await vault.storeItem("certus-archive", "archive", archiveData, { originalKey: "certus-archive" });

    const result = await verifyRecord(vault, "certus-archive", archiveData, "archive");

    expect(result.sourceReadable).toBe(true);
    expect(result.destinationReadable).toBe(true);
    expect(result.contentMatch).toBe(true);
    expect(result.digestMatch).toBe(true);
    expect(result.verified).toBe(true);
  });

  it("fallisce la verifica se il record non è nel vault", async () => {
    const vault = await createUnlockedVault();

    const result = await verifyRecord(vault, "chiave-inesistente", { data: "test" }, "archive");

    expect(result.destinationReadable).toBe(false);
    expect(result.verified).toBe(false);
  });

  it("verificaMigrationRecords verifica molti record", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const records = [
      { key: "certus-archive", value: [{ id: "1", kind: "impresa", name: "Test", fields: {}, createdAt: Date.now() }], type: "archive" as const },
    ];

    // Migra prima
    await vault.storeItem("certus-archive", "archive", records[0].value, { originalKey: "certus-archive" });

    const result = await verifyMigrationRecords(vault, records);

    expect(result.totalItems).toBe(1);
    expect(result.verifiedItems).toBe(1);
    expect(result.allVerified).toBe(true);
  });

  it("verifyRecordPresence identifica record mancanti", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    // Non migra nulla
    const result = await verifyRecordPresence(vault, ["certus-archive"], "archive");

    expect(result.present).toEqual([]);
    expect(result.missing).toEqual(["certus-archive"]);
  });
});

describe("VaultMigrationService - stato e barriera", () => {
  beforeEach(async () => {
    await clearAllStorage();
    vaultMigration.reset();
  });

  afterEach(async () => {
    await clearAllStorage();
    vaultMigration.reset();
  });

  it("non permette operazioni se il vault è bloccato", async () => {
    const service = new VaultMigrationService();
    // Il vault non è sbloccato: requireUnlocked deve fallire
    await expect(service.createSnapshot()).rejects.toThrow(
      expect.objectContaining({ code: MigrationErrorCode.migrationVaultLocked })
    );
  });

  it("getStatus restituisce stato iniziale quando non c'è diario", () => {
    const service = new VaultMigrationService();
    const status = service.getStatus();

    expect(status.status).toBe("not-started");
    expect(status.canStart).toBe(true);
    expect(status.canResume).toBe(false);
    expect(status.canRollback).toBe(false);
    expect(status.canFinalize).toBe(false);
  });
});

describe("VaultMigrationService - migrazione completa", () => {
  beforeEach(async () => {
    await clearAllStorage();
    vaultMigration.reset();
  });

  afterEach(async () => {
    await clearAllStorage();
    vaultMigration.reset();
  });

  it("esegue migrazione inventario -> snapshot -> migrazione -> verifica -> finalizzazione", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const service = new VaultMigrationService(vault);

    // 1. Inventario
    const plan = await service.inventory();
    expect(plan.migrateKeys.length).toBe(3);

    // 2. Snapshot
    const snapshot = await service.createSnapshot();
    expect(snapshot.totalKeys).toBe(3);

    // 3. La migrazione richiede consenso utente (stato awaiting-confirmation)
    const status = service.getStatus();
    expect(status.canStart).toBe(false); // serve conferma

    // Simula conferma utente
    await service.confirmUserConsent();

    // 4. Migrazione
    const result = await service.migrate();
    expect(result.success).toBe(true);
    expect(result.migratedItems).toBe(3);

    // 5. Verifica
    const verification = await service.verify();
    expect(result.allVerified ?? verification.allVerified).toBe(true);

    // 6. Finalizzazione richiede conferma esplicita
    await expect(service.finalize(false)).rejects.toThrow(
      expect.objectContaining({ code: MigrationErrorCode.migrationUserConfirmationRequired })
    );

    // 7. Finalizzazione con conferma
    const final = await service.finalize(true);
    expect(final.success).toBe(true);

    // 8. I dati originali sono ancora presenti (non eliminati automaticamente)
    const originalArchive = await get("certus-archive");
    expect(originalArchive).toBeDefined();
  });

  it("la migrazione è idempotente: non duplica record", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const service = new VaultMigrationService(vault);
    await service.inventory();
    await service.createSnapshot();
    await service.confirmUserConsent();

    const result1 = await service.migrate();
    expect(result1.success).toBe(true);
    expect(result1.migratedItems).toBe(3);

    // Secondo tentativo: tutti i record sono già completati
    // La migrazione è in stato verification-pending, migrate() deve gestirlo
    // come no-op (nessun record da migrare)
    const result2 = await service.migrate();
    expect(result2.success).toBe(true);
    expect(result2.migratedItems).toBe(3); // stessi 3, nessun duplicato
  });

  it("i dati originali non vengono eliminati dopo la migrazione", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const service = new VaultMigrationService(vault);
    await service.inventory();
    await service.createSnapshot();
    await service.confirmUserConsent();
    await service.migrate();
    await service.verify();
    await service.finalize(true);

    // Verifica che i dati originali esistano ancora
    const archive = await get("certus-archive");
    const files = await get("certus-archive-files");
    const draft = await get("dsf2-draft");

    expect(archive).toBeDefined();
    expect(files).toBeDefined();
    expect(draft).toBeDefined();
  });

  it("gli archivi pubblici rimangono accessibili dopo la migrazione", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const service = new VaultMigrationService(vault);
    await service.inventory();
    await service.createSnapshot();
    await service.confirmUserConsent();
    await service.migrate();
    await service.verify();
    await service.finalize(true);

    // I dati pubblici sono ancora lì
    const publicCache = await get("psc-archives-cache:archive-1");
    const manifest = await get("psc-archives-manifest");

    expect(publicCache).toBeDefined();
    expect(manifest).toBeDefined();
  });
});

describe("VaultMigrationService - rollback", () => {
  beforeEach(async () => {
    await clearAllStorage();
    vaultMigration.reset();
  });

  afterEach(async () => {
    await clearAllStorage();
    vaultMigration.reset();
  });

  it("rollback parziale rimuove solo i record migrati", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const service = new VaultMigrationService(vault);
    await service.inventory();
    await service.createSnapshot();
    await service.confirmUserConsent();

    const result = await service.migrate();
    expect(result.success).toBe(true);

    const rollback = await service.rollback();
    expect(rollback.success).toBe(true);
    expect(rollback.removedItems).toBe(3);

    const allKeys = await keys<string>();
    const migratedKeys = allKeys.filter((k) => k.includes("migrated-record"));
    expect(migratedKeys.length).toBe(0);
  });

  it("il rollback preserva i dati originali", async () => {
    const vault = await createUnlockedVault();
    await seedLegacyData();

    const service = new VaultMigrationService(vault);
    await service.inventory();
    await service.createSnapshot();
    await service.confirmUserConsent();
    await service.migrate();

    const rollback = await service.rollback();
    expect(rollback.success).toBe(true);

    const archive = await get("certus-archive");
    const files = await get("certus-archive-files");
    const draft = await get("dsf2-draft");

    expect(archive).toBeDefined();
    expect(files).toBeDefined();
    expect(draft).toBeDefined();
  });
});
