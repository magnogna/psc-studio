/**
 * Test per il servizio vault (VaultService) di PSC Studio.
 * Verifica creazione, sblocco, blocco, cambio password e cifratura/decrittografia
 * degli elementi nel vault.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { VaultService } from "@/lib/vault/vault-service";
import { VaultError, VaultErrorCode } from "@/lib/vault/errors";
import {
  get, set, keys, del
} from "idb-keyval";
import { VAULT_STORAGE_PREFIX } from "@/lib/vault/constants";

// Mock di idb-keyval
const storage = vi.hoisted(() => new Map<string, unknown>());

vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(storage.get(key)),
  set: async (key: string, value: unknown) => { storage.set(key, structuredClone(value)); },
  del: async (key: string) => { storage.delete(key); },
  keys: async () => Array.from(storage.keys()),
  clear: async () => { storage.clear(); },
}));

const originalCrypto = globalThis.crypto;

beforeEach(() => {
  vi.restoreAllMocks();
  storage.clear();
});

afterEach(() => {
  storage.clear();
});

describe("VaultService - creazione e sblocco", () => {
  it("crea un nuovo vault con password valida", async () => {
    const service = new VaultService();
    const status = await service.createVault({ password: "MiaPasswordSicura123!" });
    
    expect(await service.isVaultInitialized()).toBe(true);
    expect(service.isVaultUnlocked()).toBe(true);
    expect(status.isInitialized).toBe(true);
    expect(status.isUnlocked).toBe(true);
    expect(status.createdAt).toBeDefined();
  });

  it("rifiuta di creare un vault se già esistente", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    
    await expect(service.createVault({ password: "AltraPassword123!" })).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultAlreadyInitialized })
    );
  });

  it("rifiuta password troppo debole", async () => {
    const service = new VaultService();
    await expect(service.createVault({ password: "123" })).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.passwordTooWeak })
    );
  });

  it("sblocca un vault esistente con password corretta", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    
    // Simula riapertura: il vault dovrebbe essere bloccato
    service.lockVault();
    expect(service.isVaultUnlocked()).toBe(false);
    
    // Sblocca
    const status = await service.unlockVault({ password: "MiaPasswordSicura123!" });
    expect(status.success).toBe(true);
    expect(service.isVaultUnlocked()).toBe(true);
  });

  it("rifiuta password errata allo sblocco", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    service.lockVault();
    
    await expect(service.unlockVault({ password: "PasswordErrata!" })).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.passwordIncorrect })
    );
  });

  it("blocca il vault e impedisce l'accesso ai dati", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    
    service.lockVault();
    expect(service.isVaultUnlocked()).toBe(false);
  });
});

describe("VaultService - operazioni su elementi cifrati", () => {
  let service: VaultService;

  beforeEach(async () => {
    service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
  });

  it("memorizza e recupera un elemento cifrato", async () => {
    const testData = { nome: "Mario Rossi", ruolo: "Committente" };
    
    const item = await service.encryptionService.encrypt(testData, {
      originalSize: 50,
      mimeType: "application/json",
    });
    
    // Memorizza in IndexedDB simulato
    const storageKey = `${VAULT_STORAGE_PREFIX}:item:documento:test-1`;
    await set(storageKey, item);
    
    // Recupera e decifra
    const stored = (await get(storageKey)) as any;
    const decrypted = await service.encryptionService.decrypt({
      iv: stored.iv,
      ciphertext: stored.ciphertext,
      metadata: stored.metadata,
    });
    
    expect(decrypted.nome).toBe("Mario Rossi");
    expect(decrypted.ruolo).toBe("Committente");
  });

  it("non permette operazioni quando il vault è bloccato", async () => {
    service.lockVault();
    
    await expect(
      service.encryptionService.encrypt({ test: "data" })
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultLocked })
    );
  });
});

describe("VaultService - sicurezza IV (cifratura wrapping)", () => {
  it("persiste un IV casuale unico per ogni operazione di wrapping", async () => {
    const service1 = new VaultService();
    await service1.createVault({ password: "MiaPasswordSicura123!" });

    const keyEntry1 = (await get("psc-vault:vault-key")) as any;
    const iv1 = keyEntry1.wrapIv;

    const service2 = new VaultService();
    await service2.createVault({ password: "AltraPasswordSicura456!" });

    const keyEntry2 = (await get("psc-vault:vault-key")) as any;
    const iv2 = keyEntry2.wrapIv;

    expect(iv1).toBeDefined();
    expect(iv2).toBeDefined();
    expect(typeof iv1).toBe("string");
    expect(typeof iv2).toBe("string");
    // Due creazioni distinte devono produrre IV diversi (con probabilità sostanzialmente 1)
    expect(iv1).not.toBe(iv2);
  });

  it("usa l'IV persistito per lo sblocco (non ne genera uno nuovo)", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const keyEntry = (await get("psc-vault:vault-key")) as any;
    const persistedWrapIv = keyEntry.wrapIv;

    // Sblocca: deve riuscire usando l'IV salvato
    service.lockVault();
    const status = await service.unlockVault({ password: "MiaPasswordSicura123!" });
    expect(status.success).toBe(true);

    // Verifica che l'IV memorizzato sia quello originale (non modificato)
    const entryAfterUnlock = (await get("psc-vault:vault-key")) as any;
    expect(entryAfterUnlock.wrapIv).toBe(persistedWrapIv);
  });

  it("rifiuta lo sblocco se l'IV persistito è stato manomesso", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Manomette l'IV memorizzato
    const keyEntry = (await get("psc-vault:vault-key")) as any;
    keyEntry.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA=="; // IV errato
    await set("psc-vault:vault-key", keyEntry);

    service.lockVault();

    // Lo sblocco deve fallire perché l'IV non corrisponde a quello usato nel wrapping
    await expect(service.unlockVault({ password: "MiaPasswordSicura123!" })).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.passwordIncorrect })
    );
  });

  it("genera un nuovo IV quando si cambia la password", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const keyEntryBefore = (await get("psc-vault:vault-key")) as any;
    const ivBefore = keyEntryBefore.wrapIv;

    await service.changePassword({ currentPassword: "MiaPasswordSicura123!", newPassword: "NuovaPasswordSicura789!" });

    const keyEntryAfter = (await get("psc-vault:vault-key")) as any;
    expect(keyEntryAfter.wrapIv).toBeDefined();
    expect(keyEntryAfter.wrapIv).not.toBe(ivBefore);

    // Il nuovo sblocco con la nuova password deve funzionare
    service.lockVault();
    const status = await service.unlockVault({ password: "NuovaPasswordSicura789!" });
    expect(status.success).toBe(true);
  });

  it("backup e ripristino preservano l'IV di wrapping", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Aggiungi un elemento
    await service.storeItem("doc-1", "documento", { titolo: "Contratto" });

    const backupResult = await service.createBackup();
    expect(backupResult.success).toBe(true);
    expect(backupResult.backup).toBeDefined();

    const backup = backupResult.backup!;
    // Il backup deve contenere l'IV di wrapping
    expect(backup.wrapIv).toBeDefined();
    expect(typeof backup.wrapIv).toBe("string");
    expect(backup.wrapIv.length).toBeGreaterThan(0);

    // Ripristina in un nuovo servizio
    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordSicura123!");
    expect(restoreResult.success).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(true);

    // Verifica che i dati siano recuperabili
    const item = await service2.getItem<{ titolo: string }>("doc-1", "documento");
    expect(item.titolo).toBe("Contratto");
  });

  it("fallisce il ripristino backup se l'IV è errato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupResult = await service.createBackup();
    expect(backupResult.success).toBe(true);

    const backup = backupResult.backup!;
    // Manomette l'IV nel backup
    backup.wrapIv = "AAAAAAAAAAAAAAAAAAAAAA==";

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "MiaPasswordSicura123!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });

  it("fallisce il ripristino backup con password errata", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const backupResult = await service.createBackup();
    expect(backupResult.success).toBe(true);

    const backup = backupResult.backup!;

    const service2 = new VaultService();
    const restoreResult = await service2.restoreBackup(backup, "PasswordErrata!");
    expect(restoreResult.success).toBe(false);
    expect(restoreResult.error).toBeDefined();
  });
});
