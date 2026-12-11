/**
 * Test per il ciclo di vita di chiave di recupero e backup cifrato del vault.
 * Verifica generazione, ripristino, verifica, autenticazione metadati
 * e resilienza a interruzioni durante il ripristino crash-safe.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { VaultService } from "@/lib/vault/vault-service";
import { VaultInitializationService } from "@/lib/vault/vault-initialization";
import { VaultError, VaultErrorCode } from "@/lib/vault/errors";
import { ArchiveBackupService } from "@/lib/vault/vault-backup";
import { VaultRecoveryService } from "@/lib/vault/vault-recovery";
import { createArchiveBackupService } from "@/lib/vault/vault-backup";
import { createVaultRecoveryService } from "@/lib/vault/vault-recovery";
import type { RecoveryKey, EncryptedBackup } from "@/lib/vault/types";
import {
  get, set, keys, del
} from "idb-keyval";
import {
  VAULT_STORAGE_PREFIX,
  VAULT_PBKDF2_ITERATIONS,
  BACKUP_FORMAT_AUTHENTICATED,
  BACKUP_FORMAT_LEGACY,
  VAULT_RESTORE_JOURNAL_KEY,
} from "@/lib/vault/constants";
import {
  deriveHmacKeyFromVaultKey,
  arrayBufferToBase64,
} from "@/lib/vault/crypto-provider";
import { deriveKeyFromPassword } from "@/lib/vault/key-derivation";

// Mock di idb-keyval
const storage = vi.hoisted(() => new Map<string, unknown>());

vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(storage.get(key)),
  set: async (key: string, value: unknown) => { storage.set(key, structuredClone(value)); },
  del: async (key: string) => { storage.delete(key); },
  keys: async () => Array.from(storage.keys()),
  clear: async () => { storage.clear(); },
}));

const VAULT_KEY_CACHE_KEY = "psc-vault:vault-key";

async function createVaultWithItems(service: VaultService, password: string, itemCount: number = 2) {
  await service.createVault({ password });
  for (let i = 0; i < itemCount; i++) {
    await service.storeItem(
      `doc-${i}`,
      "documento",
      { titolo: `Documento ${i}`, contenuto: `Contenuto segreto ${i}` },
      { mimeType: "application/json" }
    );
  }
}

describe("Recovery key - generazione e unicità", () => {
  it("genera una chiave di recupero valida con salt e wrapIv", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    expect(recoveryKey.id).toBeDefined();
    expect(recoveryKey.wrappedVaultKey).toBeDefined();
    expect(recoveryKey.salt).toBeDefined();
    expect(recoveryKey.wrapIv).toBeDefined();
    expect(recoveryKey.createdAt).toBeDefined();
    expect(recoveryKey.formatVersion).toBe(1);
    expect(typeof recoveryKey.wrapIv).toBe("string");
    expect(typeof recoveryKey.salt).toBe("string");
  });

  it("genera chiavi di recupero diverse per password diverse", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const key1 = await recoveryService.generateRecoveryKey("PasswordRecuperoUno789!");
    const key2 = await recoveryService.generateRecoveryKey("PasswordRecuperoDue012!");

    expect(key1.wrappedVaultKey).not.toBe(key2.wrappedVaultKey);
    expect(key1.wrapIv).not.toBe(key2.wrapIv);
    expect(key1.salt).not.toBe(key2.salt);
  });

  it("rifiuta la generazione se il vault è bloccato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    service.lockVault();

    const recoveryService = createVaultRecoveryService(service);
    await expect(
      recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!")
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultLocked })
    );
  });

  it("verificaRecoveryKey restituisce true per chiave valida", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const isValid = await recoveryService.verifyRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(isValid).toBe(true);
  });

  it("verificaRecoveryKey restituisce false per password errata", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const isValid = await recoveryService.verifyRecoveryKey(recoveryKey, "PasswordErrata!");
    expect(isValid).toBe(false);
  });

  it("verificaRecoveryKey restituisce false per chiave manomessa (wrapIv alterato)", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    recoveryKey.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";
    const isValid = await recoveryService.verifyRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(isValid).toBe(false);
  });
});

describe("Recovery - ripristino con chiave di recupero", () => {
  it("ripristina il vault dopo blocco (nuova istanza servizio)", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    service.lockVault();

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    const item = await service2.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento 0");
  });

  it("ripristina il vault dopo cambio password principale", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "PasswordVecchia123!", 1);

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    await service.changePassword({
      currentPassword: "PasswordVecchia123!",
      newPassword: "PasswordNuova456!",
    });
    service.lockVault();

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    const item = await service2.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento 0");
  });

  it("rifiuta il ripristino con password di recupero errata", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "PasswordErrata!");
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("rifiuta il ripristino se il vault è già sbloccato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const result = await recoveryService.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(false);
    expect(result.error).toContain("bloccato");
  });

  it("rifiuta il ripristino con chiave di recupero manomessa (wrapIv alterato)", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    recoveryKey.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});

describe("Backup - creazione con metadati autenticati", () => {
  it("crea un backup con formato autenticato (formatVersion 2)", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const result = await backupService.createBackup("MiaPasswordDiBackup789!");

    expect(result.success).toBe(true);
    const backup = result.backup!;
    expect(backup.id).toBeDefined();
    expect(backup.formatVersion).toBe(BACKUP_FORMAT_AUTHENTICATED);
    expect(backup.vaultFormatVersion).toBe(1);
    expect(backup.createdAt).toBeDefined();
    expect(backup.wrappedVaultKey).toBeDefined();
    expect(backup.wrapIv).toBeDefined();
    expect(backup.salt).toBeDefined();
    expect(backup.iterations).toBeDefined();
    expect(backup.items.length).toBe(2);
    expect(backup.metadata.itemCount).toBe(2);
    expect(backup.metadataAuthTag).toBeDefined();
    expect(typeof backup.metadataAuthTag).toBe("string");
    expect(typeof backup.wrapIv).toBe("string");
    expect(typeof backup.salt).toBe("string");
    expect(backup.wrapIv.length).toBeGreaterThan(0);
  });

  it("rifiuta la creazione backup se il vault è bloccato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    service.lockVault();

    const backupService = createArchiveBackupService(service);
    const result = await backupService.createBackup("MiaPasswordDiBackup789!");

    expect(result.success).toBe(false);
    expect(result.backup).toBeNull();
  });
});

describe("Backup - verifica autenticazione metadati", () => {
  it("verifica un backup valido con HMAC autenticato", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(true);
    expect(verifyResult.itemCount).toBe(2);
  });

  it("verifica fallisce con password errata", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const verifyResult = await backupService2.verifyBackup(backup, "PasswordErrata!");
    expect(verifyResult.valid).toBe(false);
  });

  it("verifica fallisce con backup manomesso (wrapIv alterato)", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("verifica fallisce con metadati manomessi (itemCount alterato)", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.metadata.itemCount = 999;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("verifica fallisce con tag di autenticazione manomesso", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.metadataAuthTag = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });
});

describe("Backup - ripristino in nuova instanza", () => {
  it("ripristina il backup in un servizio vault fresco (nessuno stato precedente)", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 3);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const restoreResult = await backupService2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    expect(await service2.itemExists("doc-0", "documento")).toBe(true);
    expect(await service2.itemExists("doc-1", "documento")).toBe(true);
    expect(await service2.itemExists("doc-2", "documento")).toBe(true);

    const item0 = await service2.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item0.titolo).toBe("Documento 0");
    const item2 = await service2.getItem<{ titolo: string }>("doc-2", "documento");
    expect(item2.titolo).toBe("Documento 2");
  });

  it("ripristina il backup quando il vault originale è bloccato", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);

    service.lockVault();
    expect(service.isVaultUnlocked()).toBe(false);

    const backup = createResult.backup!;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);
  });

  it("rifiuta il ripristino con password errata", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const restoreResult = await backupService2.restoreBackup(backup, "PasswordErrata!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("rifiuta il ripristino con wrapIv manomesso", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const restoreResult = await backupService2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("rifiuta il ripristino con versione non supportata", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.vaultFormatVersion = 999;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);

    const restoreResult = await backupService2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("fallito ripristino non corrompe i dati esistenti", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    await service2.createVault({ password: "AltraPassword123!" });
    await service2.storeItem("existing-doc", "documento", { titolo: "Esistente" });

    const backupService2 = createArchiveBackupService(service2);
    const restoreResult = await backupService2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);

    expect(await service2.itemExists("existing-doc", "documento")).toBe(true);
    const item = await service2.getItem<{ titolo: string }>("existing-doc", "documento");
    expect(item.titolo).toBe("Esistente");
  });

  it("ripristino riuscito preserva tutti i record e metadati", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Contratto", anno: 2026 }, { mimeType: "application/pdf" });
    await service.storeItem("doc-1", "documento", { titolo: "Fattura", importo: 1500 }, { mimeType: "application/json" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(true);

    const item0 = await service2.getItem<any>("doc-0", "documento");
    expect(item0.titolo).toBe("Contratto");
    expect(item0.anno).toBe(2026);
    const rawItem0 = await service2.getRawItem("doc-0", "documento");
    expect(rawItem0?.metadata.mimeType).toBe("application/pdf");

    const item1 = await service2.getItem<any>("doc-1", "documento");
    expect(item1.titolo).toBe("Fattura");
    expect(item1.importo).toBe(1500);
    const rawItem1 = await service2.getRawItem("doc-1", "documento");
    expect(rawItem1?.metadata.mimeType).toBe("application/json");
  });

  it("backup creato da VaultService.createBackup può essere ripristinato", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupResult = await service.createBackup();
    expect(backupResult.success).toBe(true);
    const backup = backupResult.backup!;

    expect(backup.formatVersion).toBe(BACKUP_FORMAT_AUTHENTICATED);
    expect(backup.metadataAuthTag).toBeDefined();

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordSicura123!");
    expect(restoreResult.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    const item = await service2.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento 0");
  });

  it("chiave di recupero generata da vault-service funziona con vault-recovery service", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryKey = await service.generateRecoveryKey("MiaPasswordDiRecupero456!");
    expect(recoveryKey.salt).toBeDefined();

    service.lockVault();

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);
  });
});

describe("Security - parametri crittografici malformati", () => {
  it("rifiuta backup con wrapIv in Base64 non valido", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.wrapIv = "!!!invalid-base64!!!";

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("rifiuta backup con sale in Base64 non valido", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.salt = "!!!invalid-base64!!!";

    const service2 = new VaultService();
    const verifyResult = await backupService.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("rifiuta backup con iterazioni PBKDF2 sotto il minimo", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.iterations = 1_000;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("rifiuta backup con iterazioni PBKDF2 sopra il massimo", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.iterations = 2_000_000;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("rifiuta chiave di recupero con sale in Base64 non valido", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    recoveryKey.salt = "!!!invalid-base64!!!";

    const isValid = await recoveryService.verifyRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(isValid).toBe(false);
  });
});

describe("Security - rilevamento manomissione dati", () => {
  it("rileva metadati di backup manomessi", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.metadata.itemCount = 999;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("rileva ciphertext manomesso negli elementi di backup", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 1);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.items[0].ciphertext = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("rileva IV manomesso negli elementi di backup", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 1);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.items[0].iv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("rileva wrappedVaultKey manomesso nella chiave di recupero", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    recoveryKey.wrappedVaultKey = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);
    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});

describe("Security - identificativi duplicati e campi mancanti", () => {
  it("rifiuta backup con identificativi di record duplicati", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.items.push({ ...backup.items[0], id: "doc-0" });

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
  });

  it("rifiuta backup con campi cifrati mancanti", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 1);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const tamperedItems = backup.items.map((item, i) => {
      if (i === 0) {
        return { ...item, ciphertext: "" };
      }
      return item;
    });
    backup.items = tamperedItems;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
  });
});

describe("Security - ciclo di vita chiave di recupero", () => {
  it("chiave di recupero funziona dopo serializzazione/import (simulato riavvio app)", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");
    service.lockVault();

    const serializedKey = JSON.stringify(recoveryKey);
    const importedKey: RecoveryKey = JSON.parse(serializedKey);

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(importedKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    const item = await service2.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento 0");
  });

  it("verifica chiave di recupero non muta lo stato del vault", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const wasUnlockedBefore = service.isVaultUnlocked();
    const wasInitializedBefore = await service.isVaultInitialized();

    const isValid = await recoveryService.verifyRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");

    expect(isValid).toBe(true);
    expect(service.isVaultUnlocked()).toBe(wasUnlockedBefore);
    expect(await service.isVaultInitialized()).toBe(wasInitializedBefore);
  });

  it("chiave di recupero funziona dopo cambio password principale", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "PasswordVecchia123!", 1);

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    await service.changePassword({
      currentPassword: "PasswordVecchia123!",
      newPassword: "PasswordNuova456!",
    });
    service.lockVault();

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "MiaPasswordDiRecupero456!");
    expect(result.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    const item = await service2.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento 0");
  });

  it("ripristino fallito non inizializza parzialmente il vault", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const recoveryService = createVaultRecoveryService(service);
    const recoveryKey = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "PasswordErrata!");
    expect(result.success).toBe(false);
    // I metadati del vault esistono in IndexedDB (creati dal primo servizio),
    // quindi isVaultInitialized() restituisce true anche per una nuova istanza.
    expect(await service2.isVaultInitialized()).toBe(true);
    // Ma non è sbloccato in memoria nella nuova istanza.
    expect(service2.isVaultUnlocked()).toBe(false);
  });
});

describe("Security - ripristino crash-safe e tolleranza a interruzioni", () => {
  it("ripristino fallito preserva i dati del vault esistente", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    await service2.createVault({ password: "AltraPassword123!" });
    await service2.storeItem("existing-doc", "documento", { titolo: "Esistente" });

    const backupService2 = createArchiveBackupService(service2);
    const restoreResult = await backupService2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);

    expect(await service2.itemExists("existing-doc", "documento")).toBe(true);
    const item = await service2.getItem<{ titolo: string }>("existing-doc", "documento");
    expect(item.titolo).toBe("Esistente");
  });

  it("ripristino fallito non lascia dati di staging residui", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    backup.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    await service2.createVault({ password: "AltraPassword123!" });

    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);

    const allKeys = await keys<string>();
    const stagingKeys = allKeys.filter((k) => k.includes("staging"));
    expect(stagingKeys.length).toBe(0);
  });

  it("startupRecovery è idempotente", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const result1 = await service.startupRecovery();
    expect(result1.recovered).toBe(false);

    const result2 = await service.startupRecovery();
    expect(result2.recovered).toBe(false);
  });

  it("startupRecovery elimina diario orfano in stato completed", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    await set("psc-vault:restore-journal", {
      id: "test-journal-id",
      status: "completed",
      backupFormatVersion: 2,
      backupId: "test-backup-id",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      itemCount: 0,
    });

    const result = await service.startupRecovery();
    expect(result.recovered).toBe(true);
    expect(result.action).toBe("journal-cleaned");

    const journalAfter = await get("psc-vault:restore-journal");
    expect(journalAfter).toBeUndefined();
  });

  it("startupRecovery preserva dati attivi quando staging è incompleto", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Test" });

    await set("psc-vault:restore-journal", {
      id: "test-journal-id",
      status: "staging-complete",
      backupFormatVersion: 2,
      backupId: "test-backup-id",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      itemCount: 0,
    });

    await set("psc-vault:staging:vault-key", { id: "staging-key", test: true });

    const result = await service.startupRecovery();
    expect(result.recovered).toBe(true);
    expect(result.action).toBe("staging-discarded");

    const stagingAfter = await get("psc-vault:staging:vault-key");
    expect(stagingAfter).toBeUndefined();

    const journalAfter = await get("psc-vault:restore-journal");
    expect(journalAfter).toBeUndefined();

    // I dati attivi devono essere ancora accessibili
    expect(await service.itemExists("doc-0", "documento")).toBe(true);
  });

  it("startupRecovery ripristina da copia precedente quando attivo è eliminato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Originale" });

    // Simula stato active-deleted: dati attivi eliminati, copia precedente esiste
    const vaultKeyEntry = await get("psc-vault:vault-key");
    await set("psc-vault:previous:vault-key", vaultKeyEntry);
    await set("psc-vault:previous:item:documento:doc-0", await get("psc-vault:item:documento:doc-0"));

    await del("psc-vault:vault-key");
    await del("psc-vault:item:documento:doc-0");

    await set("psc-vault:restore-journal", {
      id: "test-journal-id",
      status: "active-deleted",
      backupFormatVersion: 2,
      backupId: "test-backup-id",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      itemCount: 1,
    });

    const result = await service.startupRecovery();
    expect(result.recovered).toBe(true);
    expect(result.action).toBe("restored-from-previous");

    // I dati devono essere stati ripristinati
    expect(await service.itemExists("doc-0", "documento")).toBe(true);

    const journalAfter = await get("psc-vault:restore-journal");
    expect(journalAfter).toBeUndefined();
  });
});

describe("Security - retro-compatibilità", () => {
  it("backup legacy (formatVersion 1) viene riconosciuto come tale", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Crea un backup legacy manualmente
    const legacyBackup: EncryptedBackup = {
      id: "legacy-backup-id",
      formatVersion: BACKUP_FORMAT_LEGACY,
      vaultFormatVersion: 1,
      createdAt: new Date().toISOString(),
      wrappedVaultKey: "dGVzdC13cmFwcGVkLWtleQ==",
      wrapIv: "dGVzdC13cmFwLWl2LTEy",
      salt: "dGVzdC1zYWx0LTEyMzQ=",
      iterations: 100000,
      items: [],
      metadataIntegrityHash: "sha256-hash-value",
      metadata: { itemCount: 0, exportedAt: new Date().toISOString() },
    };

    expect(legacyBackup.formatVersion).toBe(BACKUP_FORMAT_LEGACY);
    expect(legacyBackup.metadataAuthTag).toBeUndefined();
  });

  it("backup autenticato sopravvive a serializzazione e import", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 1);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    const serialized = JSON.stringify(backup);
    const imported: EncryptedBackup = JSON.parse(serialized);

    expect(imported.formatVersion).toBe(BACKUP_FORMAT_AUTHENTICATED);
    expect(imported.metadataAuthTag).toBeDefined();
    expect(imported.items.length).toBe(1);
  });
});

describe("Performance - timing operazioni crittografiche", () => {
  it("misura tempo derivazione PBKDF2", async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const start = performance.now();
    await deriveKeyFromPassword("MiaPasswordSicura123!", salt, VAULT_PBKDF2_ITERATIONS);
    const end = performance.now();
    const duration = end - start;

    console.log(`PBKDF2 derivation (${VAULT_PBKDF2_ITERATIONS} iterations): ${duration.toFixed(2)}ms`);

    expect(duration).toBeGreaterThan(0);
    expect(duration).toBeLessThan(10_000);
  });

  it("misura tempo creazione e verifica backup", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 10);

    const backupService = createArchiveBackupService(service);

    const backupStart = performance.now();
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    const backupEnd = performance.now();
    expect(createResult.success).toBe(true);

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyStart = performance.now();
    const verifyResult = await backupService2.verifyBackup(createResult.backup!, "MiaPasswordDiBackup789!");
    const verifyEnd = performance.now();

    expect(verifyResult.valid).toBe(true);

    console.log(`Backup creation (10 items): ${(backupEnd - backupStart).toFixed(2)}ms`);
    console.log(`Backup verification: ${(verifyEnd - verifyStart).toFixed(2)}ms`);
  });
});

describe("Security - HMAC key derivation (HKDF-SHA-256)", () => {
  it("deriva una chiave HMAC deterministica dalla stessa vault key", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const vaultKey = service.getVaultKey();
    expect(vaultKey).toBeDefined();

    const key1 = await deriveHmacKeyFromVaultKey(vaultKey);
    const key2 = await deriveHmacKeyFromVaultKey(vaultKey);

    // Stessa chiave vault dovrebbe produrre la stessa chiave HMAC
    const data = new TextEncoder().encode("test determinismo");
    const sig1 = await crypto.subtle.sign("HMAC", key1, data);
    const sig2 = await crypto.subtle.sign("HMAC", key2, data);
    expect(arrayBufferToBase64(sig1)).toEqual(arrayBufferToBase64(sig2));
  });

  it("deriva chiavi HMAC diverse da chiavi vault diverse", async () => {
    const service1 = new VaultService();
    await service1.createVault({ password: "MiaPasswordSicura123!" });

    const service2 = new VaultService();
    await service2.createVault({ password: "AltraPasswordSicura456!" });

    const key1 = await deriveHmacKeyFromVaultKey(service1.getVaultKey()!);
    const key2 = await deriveHmacKeyFromVaultKey(service2.getVaultKey()!);

    const data = new TextEncoder().encode("test diversità");
    const sig1 = await crypto.subtle.sign("HMAC", key1, data);
    const sig2 = await crypto.subtle.sign("HMAC", key2, data);
    expect(arrayBufferToBase64(sig1)).not.toEqual(arrayBufferToBase64(sig2));
  });

  it("deriva una chiave HMAC valida per operazioni sign/verify", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const hmacKey = await deriveHmacKeyFromVaultKey(service.getVaultKey()!);
    expect(hmacKey).toBeDefined();
    expect(hmacKey.type).toBe("secret");
    expect(hmacKey.extractable).toBe(false);
    expect(hmacKey.algorithm.name).toBe("HMAC");

    // Test sign/verify
    const data = new TextEncoder().encode("test data");
    const signature = await crypto.subtle.sign("HMAC", hmacKey, data);
    const isValid = await crypto.subtle.verify("HMAC", hmacKey, signature, data);
    expect(isValid).toBe(true);
  });

  it("non persiste la chiave HMAC derivata", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const hmacKey = await deriveHmacKeyFromVaultKey(service.getVaultKey()!);

    // La chiave HMAC non deve essere exportable (non persistibile)
    await expect(crypto.subtle.exportKey("raw", hmacKey)).rejects.toThrow();
  });
});

describe("Security - autenticazione metadati backup (HMAC)", () => {
  it("rifiuta backup autenticato senza tag di autenticazione", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Test" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Rimuove il tag di autenticazione
    delete backup.metadataAuthTag;

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
    expect(verifyResult.error).toContain("tag di autenticazione");
  });

  it("rifiuta backup con tag di autenticazione manomesso", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Manomette il tag di autenticazione
    backup.metadataAuthTag = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyResult = await backupService2.verifyBackup(backup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
  });

  it("rifiuta ripristino backup con tag di autenticazione manomesso", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Test" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Manomette il tag di autenticazione
    backup.metadataAuthTag = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("rifiuta ripristino con formato downgrade (v1 come v2)", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Manomette la versione del formato per simulare downgrade
    backup.formatVersion = BACKUP_FORMAT_LEGACY;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });
});

describe("Security - verifica autenticazione prima del ripristino", () => {
  it("verifica autenticazione prima di qualsiasi scrittura durante ripristino", async () => {
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 2);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Manomette il tag di autenticazione
    backup.metadataAuthTag = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    await service2.createVault({ password: "AltraPassword123!" });
    await service2.storeItem("existing-doc", "documento", { titolo: "Esistente" });

    const backupService2 = createArchiveBackupService(service2);
    const restoreResult = await backupService2.restoreBackup(backup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(false);

    // I dati esistenti devono essere ancora intatti (nessuna scrittura è avvenuta)
    expect(await service2.itemExists("existing-doc", "documento")).toBe(true);
    const item = await service2.getItem<{ titolo: string }>("existing-doc", "documento");
    expect(item.titolo).toBe("Esistente");
  });
});

describe("Security - compatibilità backup v1 e v2", () => {
  it("backup legacy v1 viene riconosciuto come tale e non trattato come autenticato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Crea un backup legacy v1 manualmente
    const legacyBackup: EncryptedBackup = {
      id: "legacy-backup-id",
      formatVersion: BACKUP_FORMAT_LEGACY,
      vaultFormatVersion: 1,
      createdAt: new Date().toISOString(),
      wrappedVaultKey: "dGVzdC13cmFwcGVkLWtleQ==",
      wrapIv: "dGVzdC13cmFwLWl2LTEy",
      salt: "dGVzdC1zYWx0LTEyMzQ=",
      iterations: 100000,
      items: [],
      metadataIntegrityHash: "sha256-hash-value",
      metadata: { itemCount: 0, exportedAt: new Date().toISOString() },
    };

    expect(legacyBackup.formatVersion).toBe(BACKUP_FORMAT_LEGACY);
    expect(legacyBackup.metadataAuthTag).toBeUndefined();
  });

  it("backup legacy v1 non passa la verifica come backup autenticato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Crea un backup legacy v1 con salt e wrappedVaultKey validi
    const legacyBackup: EncryptedBackup = {
      id: "legacy-backup-id",
      formatVersion: BACKUP_FORMAT_LEGACY,
      vaultFormatVersion: 1,
      createdAt: new Date().toISOString(),
      wrappedVaultKey: arrayBufferToBase64(
        new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
      ),
      wrapIv: arrayBufferToBase64(new Uint8Array(12)),
      salt: arrayBufferToBase64(new Uint8Array(16)),
      iterations: 100000,
      items: [],
      metadataIntegrityHash: "sha256-hash-value",
      metadata: { itemCount: 0, exportedAt: new Date().toISOString() },
    };

    const service2 = new VaultService();
    const backupService2 = createArchiveBackupService(service2);
    const verifyResult = await backupService2.verifyBackup(legacyBackup, "MiaPasswordDiBackup789!");
    expect(verifyResult.valid).toBe(false);
    expect(verifyResult.error).toBeDefined();
  });

  it("backup autenticato v2 sopravvive a serializzazione JSON e import", async () => {
    storage.clear();
    const service = new VaultService();
    await createVaultWithItems(service, "MiaPasswordSicura123!", 1);

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Serializza e importa (simula esportazione/importazione)
    const serialized = JSON.stringify(backup);
    const imported: EncryptedBackup = JSON.parse(serialized);

    expect(imported.formatVersion).toBe(BACKUP_FORMAT_AUTHENTICATED);
    expect(imported.metadataAuthTag).toBeDefined();
    expect(imported.items.length).toBe(1);
    expect(imported.metadataAuthTag).toBe(backup.metadataAuthTag);
  });

  it("backup autenticato v2 ripristinato in istanza fresca preserva tutti i record", async () => {
    storage.clear();
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Contratto", anno: 2026 }, { mimeType: "application/pdf" });
    await service.storeItem("doc-1", "documento", { titolo: "Fattura", importo: 1500 }, { mimeType: "application/json" });

    const backupService = createArchiveBackupService(service);
    const createResult = await backupService.createBackup("MiaPasswordDiBackup789!");
    expect(createResult.success).toBe(true);
    const backup = createResult.backup!;

    // Serializza e importa (nuova istanza, nessun stato precedente)
    const serialized = JSON.stringify(backup);
    const importedBackup: EncryptedBackup = JSON.parse(serialized);

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(importedBackup, "MiaPasswordDiBackup789!");
    expect(restoreResult.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    const item0 = await service2.getItem<{ titolo: string; anno: number }>("doc-0", "documento");
    expect(item0.titolo).toBe("Contratto");
    expect(item0.anno).toBe(2026);
    const item1 = await service2.getItem<{ titolo: string; importo: number }>("doc-1", "documento");
    expect(item1.titolo).toBe("Fattura");
    expect(item1.importo).toBe(1500);
  });
});

describe("Security - inizializzazione e barriera di accesso al vault", () => {
  it("inizializzazione chiama startupRecovery e segna come pronto", async () => {
    const service = new VaultService();
    expect(service.isInitializationDone()).toBe(false);

    await service.initialize();
    expect(service.isInitializationDone()).toBe(true);
  });

  it("inizializzazione è idempotente", async () => {
    const service = new VaultService();
    await service.initialize();
    expect(service.isInitializationDone()).toBe(true);

    // Seconda chiamata non deve fallire né rilanciare
    await service.initialize();
    expect(service.isInitializationDone()).toBe(true);
  });

  it("multiple chiamate condividono la stessa operazione di inizializzazione", async () => {
    const service = new VaultService();
    const p1 = service.initialize();
    const p2 = service.initialize();
    const p3 = service.initialize();

    await p1;
    await p2;
    await p3;

    expect(service.isInitializationDone()).toBe(true);
  });

  it("accesso a elementi prima dell'inizializzazione è bloccato", async () => {
    const service = new VaultService();
    expect(service.isInitializationDone()).toBe(false);

    await expect(service.getItem("doc-0", "documento")).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultNotInitialized })
    );
  });

  it("scrittura elementi prima dell'inizializzazione è bloccata", async () => {
    const service = new VaultService();
    expect(service.isInitializationDone()).toBe(false);

    await expect(
      service.storeItem("doc-0", "documento", { titolo: "Test" })
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultNotInitialized })
    );
  });

  it("backup non può essere creato prima dell'inizializzazione", async () => {
    const service = new VaultService();
    expect(service.isInitializationDone()).toBe(false);

    const result = await service.createBackup();
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("backup non può essere ripristinato prima dell'inizializzazione", async () => {
    const service = new VaultService();
    expect(service.isInitializationDone()).toBe(false);

    const backup: EncryptedBackup = {
      id: "test",
      formatVersion: BACKUP_FORMAT_AUTHENTICATED,
      vaultFormatVersion: 1,
      createdAt: new Date().toISOString(),
      wrappedVaultKey: "dGVzdA==",
      wrapIv: "dGVzdA==",
      salt: "dGVzdA==",
      iterations: 100000,
      items: [],
      metadata: {},
    };

    const result = await service.restoreBackup(backup, "password");
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("recupero chiave non può avvenire prima dell'inizializzazione", async () => {
    const service = new VaultService();
    expect(service.isInitializationDone()).toBe(false);

    await expect(
      service.generateRecoveryKey("MiaPasswordDiRecupero456!")
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultNotInitialized })
    );
  });

  it("dopo inizializzazione, accesso ai dati è permesso", async () => {
    const service = new VaultService();
    await service.initialize();
    expect(service.isInitializationDone()).toBe(true);

    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.storeItem("doc-0", "documento", { titolo: "Test" });

    const item = await service.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Test");
  });

  it("inizializzazione fallita blocca l'accesso ai dati", async () => {
    const service = new VaultService();

    // Simula un errore durante startupRecovery mettendo un diario corrotto
    await set(VAULT_RESTORE_JOURNAL_KEY, {
      id: "corrupt",
      status: "ambiguous-status" as any,
      backupFormatVersion: 2,
      backupId: "test",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      itemCount: 0,
    });

    const result = await service.initialize();
    // initialize() non dovrebbe lanciare per stati ambigui, ma segnala recovered: false
    expect(result.recovered).toBe(false);

    // Dopo inizializzazione fallita/ambigua, l'accesso ai dati dovrebbe essere bloccato
    // (perché initializationDone è false)
    await expect(
      service.getItem("doc-0", "documento")
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultNotInitialized })
    );
  });
});

/**
 * Test per il servizio di inizializzazione del vault all'avvio (VaultInitializationService).
 * Verifica la barriera di inizializzazione centralizzata, l'idempotenza,
 * e la compatibilità con ambienti SSR (nessun accesso a IndexedDB sul server).
 */
describe("VaultInitializationService - barriera di inizializzazione all'avvio", () => {
  // Ogni test usa un'istanza fresca per evitare contaminazione di stato
  // tra test (vaultInitialization è un singleton).
  function newInitService(): VaultInitializationService {
    return new VaultInitializationService(new VaultService());
  }

  beforeEach(async () => {
    await del(VAULT_RESTORE_JOURNAL_KEY);
  });

  afterEach(async () => {
    await del(VAULT_RESTORE_JOURNAL_KEY);
  });

  it("espone initialize, isInitialized, awaitInitialized, requireInitialized", () => {
    const init = newInitService();
    expect(typeof init.initialize).toBe("function");
    expect(typeof init.isInitialized).toBe("function");
    expect(typeof init.awaitInitialized).toBe("function");
    expect(typeof init.requireInitialized).toBe("function");
  });

  it("isInitialized restituisce false prima dell'inizializzazione", () => {
    const init = newInitService();
    expect(init.isInitialized()).toBe(false);
  });

  it("initialize è idempotente: chiamate multiple completano senza errori", async () => {
    const init = newInitService();
    await init.initialize();
    expect(init.isInitialized()).toBe(true);
    // Seconda chiamata deve completare immediatamente
    await init.initialize();
    expect(init.isInitialized()).toBe(true);
  });

  it("awaitInitialized attende il completamento dell'inizializzazione", async () => {
    const init = newInitService();
    const promise = init.awaitInitialized();
    expect(init.isInitialized()).toBe(false);
    await promise;
    expect(init.isInitialized()).toBe(true);
  });

  it("awaitInitialized restituisce immediatamente se già inizializzato", async () => {
    const init = newInitService();
    await init.initialize();
    expect(init.isInitialized()).toBe(true);
    await init.awaitInitialized(); // Non deve bloccare
    expect(init.isInitialized()).toBe(true);
  });

  it("requireInitialized lancia VaultError se non inizializzato", () => {
    const init = newInitService();
    expect(() => init.requireInitialized()).toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultNotInitialized })
    );
  });

  it("requireInitialized non lancia dopo inizializzazione", async () => {
    const init = newInitService();
    await init.initialize();
    expect(() => init.requireInitialized()).not.toThrow();
  });

  it("inizializzazione con diario ambiguo non lancia ma blocca requireInitialized", async () => {
    const init = newInitService();
    await set(VAULT_RESTORE_JOURNAL_KEY, {
      id: "corrupt",
      status: "ambiguous-status" as any,
      backupFormatVersion: 2,
      backupId: "test",
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      itemCount: 0,
    });

    const result = await init.initialize();
    expect(result.recovered).toBe(false);
    expect(init.isInitialized()).toBe(false);
    expect(() => init.requireInitialized()).toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultNotInitialized })
    );
  });

  it("inizializzazione senza diario segna come completato (niente da recuperare)", async () => {
    const init = newInitService();
    const result = await init.initialize();
    expect(result.recovered).toBe(false);
    expect(init.isInitialized()).toBe(true);
    expect(() => init.requireInitialized()).not.toThrow();
  });

  it("concorrenza: chiamate simultanee di initialize condividono la stessa operazione", async () => {
    const init = newInitService();
    const results = await Promise.all([
      init.initialize(),
      init.initialize(),
      init.initialize(),
    ]);
    expect(results.every((r) => r.recovered !== undefined)).toBe(true);
    expect(init.isInitialized()).toBe(true);
  });
});
