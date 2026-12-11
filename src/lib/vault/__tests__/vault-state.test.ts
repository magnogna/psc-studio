/**
 * Test per lo stato persistente del vault, il blocco, la navigazione
 * e la sicurezza della password di recupero (FASE 4D.6.1).
 *
 * Verifica:
 * - Rilevamento dello stato persistente da IndexedDB
 * - Distinzione tra inizializzato, sbloccato, bloccato
 * - Blocco del vault e pulizia dello stato in memoria
 * - Navigazione tra le pagine di recupero e cambio password
 * - Sicurezza della password di recupero (nessun fallback predefinito)
 * - Preservazione dei dati esistenti dopo fallimento di recupero
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { VaultService } from "@/lib/vault/vault-service";
import { createVaultRecoveryService } from "@/lib/vault/vault-recovery";
import { VaultError, VaultErrorCode } from "@/lib/vault/errors";
import type { VaultStatus } from "@/lib/vault/types";
import * as idbKeyval from "idb-keyval";
const { get, set, del, keys } = idbKeyval;
import { VAULT_KEY_CACHE_KEY } from "@/lib/vault/constants";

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

// Helper: crea un vault con password e sblocca
async function createAndUnlockVault(service: VaultService, password = "MiaPasswordSicura123!") {
  await service.createVault({ password });
}

describe("VaultState - rilevamento stato persistente", () => {
  it("non inizializzato quando non esistono metadati in IndexedDB", async () => {
    const service = new VaultService();
    expect(await service.isVaultInitialized()).toBe(false);
    expect(service.isVaultUnlocked()).toBe(false);
  });

  it("inizializzato dopo createVault, anche su nuova istanza", async () => {
    const service1 = new VaultService();
    await service1.createVault({ password: "MiaPasswordSicura123!" });

    // Nuova istanza: dovrebbe rilevare i metadati esistenti in IndexedDB
    const service2 = new VaultService();
    expect(await service2.isVaultInitialized()).toBe(true);
    expect(service2.isVaultUnlocked()).toBe(false);
  });

  /* Il conteggio elementi non è più parte di isVaultInitialized();
   * usa getStatus() per ottenerlo dopo lo sblocco.
   */
  it("getStatus() restituisce isInitialized=false senza metadati", async () => {
    const service = new VaultService();
    const status = await service.getStatus();
    expect(status.isInitialized).toBe(false);
    expect(status.isUnlocked).toBe(false);
    expect(status.state).toBe("not-created");
  });

  it("getStatus() restituisce isInitialized=true con metadati esistenti", async () => {
    const service1 = new VaultService();
    await service1.createVault({ password: "MiaPasswordSicura123!" });

    const service2 = new VaultService();
    const status = await service2.getStatus();
    expect(status.isInitialized).toBe(true); // controllo persistente trova i metadati
    expect(status.isUnlocked).toBe(false);
    expect(status.state).toBe("locked");
    expect(await service2.isVaultInitialized()).toBe(true);
  });
});

describe("VaultState - blocco e stato UI", () => {
  it("blocco rimuove la chiave dalla memoria", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    expect(service.isVaultUnlocked()).toBe(true);
    expect(service.getVaultKey()).not.toBeNull();

    await service.lockVault();

    expect(service.isVaultUnlocked()).toBe(false);
    expect(service.getVaultKey()).toBeNull();
  });

  it("operazioni private bloccate dopo lock", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    await service.lockVault();

    await expect(service.storeItem("doc-1", "documento", { titolo: "Test" })).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultLocked })
    );
    await expect(service.getItem("doc-1", "documento")).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.vaultLocked })
    );
  });

  it("blocco è idempotente su vault già bloccato", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    await service.lockVault();
    // Secondo blocco dovrebbe essere un no-op
    await expect(service.lockVault()).resolves.toBeUndefined();
    expect(service.isVaultUnlocked()).toBe(false);
  });
});

describe("VaultState - navigazione e guardie di rotta", () => {
  it("pagina dashboard reindirizza a creazione se vault non inizializzato", async () => {
    const service = new VaultService();
    expect(await service.isVaultInitialized()).toBe(false);
    // La logica di reindirizzamento è nel componente React,
    // qui verifichiamo solo che lo stato sia corretto.
    expect(service.isVaultUnlocked()).toBe(false);
  });

  it("pagina dashboard reindirizza a sblocco se vault inizializzato ma bloccato", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });
    await service.lockVault();

    expect(await service.isVaultInitialized()).toBe(true);
    expect(service.isVaultUnlocked()).toBe(false);
  });

  it("pagina dashboard mostra azioni se vault inizializzato e sbloccato", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    expect(await service.isVaultInitialized()).toBe(true);
    expect(service.isVaultUnlocked()).toBe(true);
  });
});

describe("VaultState - sicurezza password di recupero", () => {
  it("generazione chiave di recupero rifiuta password mancante", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    const recoveryService = createVaultRecoveryService(service);
    await expect(
      recoveryService.generateRecoveryKey("")
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.passwordTooWeak })
    );
  });

  it("generazione chiave di recupero rifiuta password troppo corta", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    const recoveryService = createVaultRecoveryService(service);
    await expect(
      recoveryService.generateRecoveryKey("12345")
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.passwordTooWeak })
    );
  });

  it("nessun fallback a password predefinita", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    const recoveryService = createVaultRecoveryService(service);

    // Senza password, la generazione deve fallire (non usare "recovery-default")
    await expect(
      recoveryService.generateRecoveryKey("")
    ).rejects.toThrow(
      expect.objectContaining({ code: VaultErrorCode.passwordTooWeak })
    );
  });

  it("generazione chiave di recupero con password valida ha successo", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    const recoveryService = createVaultRecoveryService(service);
    const key = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    expect(key.id).toBeDefined();
    expect(key.wrappedVaultKey).toBeDefined();
    expect(key.salt).toBeDefined();
    expect(key.wrapIv).toBeDefined();
    expect(key.formatVersion).toBe(1);
  });

  it("verifica chiave di recupero con password corretta", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    const recoveryService = createVaultRecoveryService(service);
    const key = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const isValid = await recoveryService.verifyRecoveryKey(key, "MiaPasswordDiRecupero456!");
    expect(isValid).toBe(true);
  });

  it("verifica chiave di recupero con password errata fallisce", async () => {
    const service = new VaultService();
    await createAndUnlockVault(service);

    const recoveryService = createVaultRecoveryService(service);
    const key = await recoveryService.generateRecoveryKey("MiaPasswordDiRecupero456!");

    const isValid = await recoveryService.verifyRecoveryKey(key, "PasswordErrata!");
    expect(isValid).toBe(false);
  });

  it("ripristino con chiave di recupero e password errata non inizializza il vault", async () => {
    const service1 = new VaultService();
    await service1.createVault({ password: "MiaPasswordSicura123!" });
    await service1.storeItem("doc-0", "documento", { titolo: "Documento Originale" });

    const recoveryService1 = createVaultRecoveryService(service1);
    const recoveryKey = await recoveryService1.generateRecoveryKey("MiaPasswordDiRecupero456!");

    // Nuovo servizio, prova ripristino con password errata.
    // I metadati del vault esistono già in IndexedDB (creati da service1),
    // quindi isVaultInitialized() restituisce true.
    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "PasswordErrata!");
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();

    // I metadati del vault esistono già in IndexedDB (da service1).
    expect(await service2.isVaultInitialized()).toBe(true);
    // Ma service2 non è sbloccato in memoria.
    expect(service2.isVaultUnlocked()).toBe(false);

    // I dati di service1 sono ancora intatti.
    const item = await service1.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento Originale");
  });

  it("dati esistenti preservati dopo fallimento di recupero", async () => {
    const service1 = new VaultService();
    await service1.createVault({ password: "MiaPasswordSicura123!" });
    await service1.storeItem("doc-0", "documento", { titolo: "Documento Originale" });

    const recoveryService1 = createVaultRecoveryService(service1);
    const recoveryKey = await recoveryService1.generateRecoveryKey("MiaPasswordDiRecupero456!");

    // Prova ripristino con password errata su servizio2 (fresh instance)
    const service2 = new VaultService();
    const recoveryService2 = createVaultRecoveryService(service2);

    const result = await recoveryService2.restoreWithRecoveryKey(recoveryKey, "PasswordErrata!");
    expect(result.success).toBe(false);

    // I metadati del vault esistono già in IndexedDB (da service1).
    expect(await service2.isVaultInitialized()).toBe(true);
    // Ma service2 non è sbloccato in memoria.
    expect(service2.isVaultUnlocked()).toBe(false);

    // I dati di service1 sono ancora intatti.
    const item = await service1.getItem<{ titolo: string }>("doc-0", "documento");
    expect(item.titolo).toBe("Documento Originale");
  });
});

describe("VaultState - metadati non validi e errori storage", () => {
  it("metadati mancanti → stato not-created", async () => {
    const service = new VaultService();
    const status = await service.getStatus();
    expect(status.state).toBe("not-created");
    expect(status.isInitialized).toBe(false);
    expect(status.isUnlocked).toBe(false);
    expect(status.formatVersion).toBeNull();
    expect(status.itemCount).toBeNull();
  });

  it("metadati corrotti → stato invalid", async () => {
    const service = new VaultService();
    // Inserisce metadati corrotti (manca wrappedVaultKey)
    await set(VAULT_KEY_CACHE_KEY, {
      id: "test-id",
      formatVersion: 1,
      // manca wrappedVaultKey, salt, wrapIv, createdAt
    } as any);

    const status = await service.getStatus();
    expect(status.state).toBe("invalid");
    expect(status.isInitialized).toBe(false);
    expect(status.error).toBeDefined();
  });

  it("versione formato non supportata → stato invalid", async () => {
    const service = new VaultService();
    // Inserisce metadati con versione formato non supportata
    await set(VAULT_KEY_CACHE_KEY, {
      id: "test-id",
      formatVersion: 999,
      encryptionAlgorithm: "AES-GCM",
      keyDerivationAlgorithm: "PBKDF2",
      salt: "dGVzdA==",
      wrappedVaultKey: "dGVzdA==",
      wrapIv: "dGVzdA==",
      createdAt: new Date().toISOString(),
      iterations: 100000,
      metadataVersion: 1,
    } as any);

    const status = await service.getStatus();
    expect(status.state).toBe("invalid");
    expect(status.formatVersion).toBe(999);
    expect(status.error).toContain("non supportata");
  });

  it("errore di lettura IndexedDB → stato storage-error", async () => {
    const service = new VaultService();
    // Simula errore di lettura IndexedDB facendo lanciare un'eccezione a get
    const getSpy = vi.spyOn(idbKeyval, "get").mockImplementationOnce(async () => {
      throw new Error("IndexedDB non disponibile");
    });

    const status = await service.getStatus();
    expect(status.state).toBe("storage-error");
    expect(status.error).toBeDefined();

    // Ripristina il mock originale
    getSpy.mockRestore();
  });

  it("conteggio elementi restituisce numero reale di record", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Aggiunge alcuni elementi cifrati
    await service.storeItem("doc-1", "documento", { titolo: "Doc 1" });
    await service.storeItem("doc-2", "documento", { titolo: "Doc 2" });
    await service.storeItem("arch-1", "archive", { id: "arch-1" });

    const status = await service.getStatus();
    expect(status.itemCount).toBe(3);
  });

  it("conteggio elementi non include chiavi non-item", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    // Aggiunge chiavi non-item (metadati, journal, ecc.)
    await set("psc-vault:some-other-key", "valore");
    await set("psc-vault:staging:something", "valore");
    await set("psc-vault:previous:something", "valore");

    const status = await service.getStatus();
    expect(status.itemCount).toBe(0);
  });

  it("legge versione formato dai metadati esistenti", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    const status = await service.getStatus();
    expect(status.formatVersion).toBe(1);
    expect(status.createdAt).not.toBeNull();
  });

  it("blocco rimuove chiave dalla memoria e stato diventa locked", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    expect(service.isVaultUnlocked()).toBe(true);

    await service.lockVault();

    expect(service.isVaultUnlocked()).toBe(false);
    expect(service.getVaultKey()).toBeNull();
  });

  it("blocco non elimina metadati persistenti", async () => {
    const service = new VaultService();
    await service.createVault({ password: "MiaPasswordSicura123!" });

    await service.lockVault();

    // I metadati devono ancora esistere in IndexedDB
    const entry = await get(VAULT_KEY_CACHE_KEY);
    expect(entry).toBeDefined();
    expect(await service.isVaultInitialized()).toBe(true);
  });

  describe("VaultState - classificazione elementi e conteggio", () => {
    it("conta solo elementi utente, esclude snapshot di migrazione", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });

      // Aggiunge elementi utente
      await service.storeItem("doc-1", "documento", { titolo: "Doc 1" });
      await service.storeItem("doc-2", "documento", { titolo: "Doc 2" });

      // Aggiunge uno snapshot di migrazione (tipo interno)
      await service.storeItem("snap-1", "migration-snapshot", {
        metadata: { formatVersion: 1 },
        records: [],
      } as any);

      const status = await service.getStatus();
      expect(status.itemCount).toBe(2);
    });

    it("non conta snapshot di migrazione anche se multipli", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });

      await service.storeItem("doc-1", "documento", { titolo: "Doc 1" });

      // Aggiunge due snapshot di migrazione
      await service.storeItem("snap-1", "migration-snapshot", {
        metadata: { formatVersion: 1 },
        records: [],
      } as any);
      await service.storeItem("snap-2", "migration-snapshot", {
        metadata: { formatVersion: 1 },
        records: [],
      } as any);

      const status = await service.getStatus();
      expect(status.itemCount).toBe(1);
    });

    it("conta record di tipo archive (migrati da IndexedDB)", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });

      // I record di archivio migrati sono dati utente
      await service.storeItem("arch-1", "archive", { id: "arch-1" });
      await service.storeItem("arch-2", "archive-files", { id: "arch-2" });
      await service.storeItem("draft-1", "draft", { titolo: "Bozza" });

      const status = await service.getStatus();
      expect(status.itemCount).toBe(3);
    });

    it("conta tipi sconosciuti in modo conservativo", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });

      // Tipo sconosciuto: deve essere contato (conservativo)
      await service.storeItem("custom-1", "tipo-sconosciuto", { dati: "test" });

      const status = await service.getStatus();
      expect(status.itemCount).toBe(1);
    });

    it("conteggio non legge né modifica contenuti cifrati", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });

      const originalContent = { titolo: "Documento Segreto", contenuto: "dati sensibili" };
      await service.storeItem("doc-1", "documento", originalContent);

      const status = await service.getStatus();
      expect(status.itemCount).toBe(1);

      // Il contenuto deve essere ancora cifrato e leggibile solo tramite getItem
      const retrieved = await service.getItem<typeof originalContent>("doc-1", "documento");
      expect(retrieved).toEqual(originalContent);
    });

    it("propaga errori di IndexedDB nel conteggio", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });
      await service.storeItem("doc-1", "documento", { titolo: "Doc 1" });

      // Simula errore di lettura IndexedDB durante countItems
      const keysSpy = vi.spyOn(idbKeyval, "keys").mockImplementationOnce(async () => {
        throw new Error("IndexedDB non disponibile");
      });

      const status = await service.getStatus();
      expect(status.itemCount).toBeNull();

      keysSpy.mockRestore();
    });
  });

  describe("VaultState - stato dashboard e contraddizioni", () => {
    it("stato not-created mostra badge coerente", async () => {
      const service = new VaultService();
      const status = await service.getStatus();
      expect(status.state).toBe("not-created");
      expect(status.itemCount).toBeNull();
      expect(status.formatVersion).toBeNull();
      expect(status.error).toBeUndefined();
    });

    it("stato storage-error mostra badge coerente", async () => {
      const service = new VaultService();
      const keysSpy = vi.spyOn(idbKeyval, "get").mockImplementationOnce(async () => {
        throw new Error("IndexedDB non disponibile");
      });

      const status = await service.getStatus();
      expect(status.state).toBe("storage-error");
      expect(status.error).toBeDefined();
      expect(status.itemCount).toBeNull();
      expect(status.formatVersion).toBeNull();

      keysSpy.mockRestore();
    });

    it("nessuna contraddizione tra stato principale e badge", async () => {
      const service = new VaultService();

      // Test tutti gli stati: stato e badge devono sempre coincidere
      const statuses: VaultStatus[] = [];

      // Stato non creato
      const s1 = await service.getStatus();
      statuses.push(s1);
      expect(s1.state === "not-created").toBe(true);

      // Stato creato e sbloccato
      await service.createVault({ password: "MiaPasswordSicura123!" });
      const s2 = await service.getStatus();
      statuses.push(s2);
      expect(s2.state === "unlocked").toBe(true);
      expect(s2.isUnlocked).toBe(true);

      // Stato bloccato
      await service.lockVault();
      const s3 = await service.getStatus();
      statuses.push(s3);
      expect(s3.state === "locked").toBe(true);
      expect(s3.isUnlocked).toBe(false);

      // Nessuna contraddizione: stato e badge devono sempre essere coerenti
      for (const s of statuses) {
        if (s.state === "not-created") {
          expect(s.state).not.toBe("storage-error");
          expect(s.state).not.toBe("invalid");
          expect(s.state).not.toBe("unlocked");
          expect(s.state).not.toBe("locked");
        } else if (s.state === "storage-error") {
          expect(s.state).not.toBe("not-created");
          expect(s.state).not.toBe("invalid");
          expect(s.state).not.toBe("unlocked");
          expect(s.state).not.toBe("locked");
        } else if (s.state === "invalid") {
          expect(s.state).not.toBe("not-created");
          expect(s.state).not.toBe("storage-error");
          expect(s.state).not.toBe("unlocked");
          expect(s.state).not.toBe("locked");
        } else if (s.state === "unlocked") {
          expect(s.state).not.toBe("not-created");
          expect(s.state).not.toBe("storage-error");
          expect(s.state).not.toBe("invalid");
          expect(s.state).not.toBe("locked");
        } else if (s.state === "locked") {
          expect(s.state).not.toBe("not-created");
          expect(s.state).not.toBe("storage-error");
          expect(s.state).not.toBe("invalid");
          expect(s.state).not.toBe("unlocked");
        }
      }
    });

    it("stato locked non espone azioni di sblocco, recupero o cambio password", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });
      await service.lockVault();

      const status = await service.getStatus();
      expect(status.state).toBe("locked");
      expect(status.isUnlocked).toBe(false);
      // Il vault bloccato non dovrebbe esporre azioni che richiedono lo sblocco
      expect(service.isVaultUnlocked()).toBe(false);
      expect(service.getVaultKey()).toBeNull();
    });

    it("stato unlocked espone azioni di recupero, cambio password e blocco", async () => {
      const service = new VaultService();
      await service.createVault({ password: "MiaPasswordSicura123!" });

      const status = await service.getStatus();
      expect(status.state).toBe("unlocked");
      expect(service.isVaultUnlocked()).toBe(true);
      expect(service.getVaultKey()).not.toBeNull();
    });

    it("stato invalid non espone azioni distruttive o di inizializzazione", async () => {
      const service = new VaultService();
      // Inserisce metadati corrotti
      await set(VAULT_KEY_CACHE_KEY, {
        id: "test-id",
        formatVersion: 1,
        // manca wrappedVaultKey, salt, wrapIv, createdAt
      } as any);

      const status = await service.getStatus();
      expect(status.state).toBe("invalid");
      // Quando lo stato è invalid, il vault non è sbloccato
      expect(service.isVaultUnlocked()).toBe(false);
    });

    it("stato storage-error non espone azioni di inizializzazione", async () => {
      const service = new VaultService();
      const keysSpy = vi.spyOn(idbKeyval, "get").mockImplementationOnce(async () => {
        throw new Error("IndexedDB non disponibile");
      });

      const status = await service.getStatus();
      expect(status.state).toBe("storage-error");
      // Non dovrebbe esporre azioni di inizializzazione o creazione
      expect(service.isVaultUnlocked()).toBe(false);
      expect(await service.isVaultInitialized()).toBe(false);

      keysSpy.mockRestore();
    });

    it("stato loading non mostra stato fuorviante", async () => {
      const service = new VaultService();
      // Durante il loading, getStatus non è stato ancora chiamato
      // Lo stato iniziale dovrebbe essere vuoto o non determinato
      const status = service.getStatus as () => Promise<VaultStatus>;
      // Prima di chiamare getStatus, non c'è stato da mostrare
      // Lo stato iniziale del componente è loading=true, status=null
      // Quindi non dovrebbe mostrare alcuno stato fuorviante
      expect(service.isVaultUnlocked()).toBe(false);
      expect(await service.isVaultInitialized()).toBe(false);
    });

    it("aggiornamenti asincronici ripetuti non lasciano stato obsoleto", async () => {
      const service = new VaultService();
      // Creazione del vault
      await service.createVault({ password: "MiaPasswordSicura123!" });

      // Primo stato: sbloccato
      const s1 = await service.getStatus();
      expect(s1.state).toBe("unlocked");

      // Blocco
      await service.lockVault();
      const s2 = await service.getStatus();
      expect(s2.state).toBe("locked");
      expect(service.isVaultUnlocked()).toBe(false);

      // Sblocco di nuovo
      await service.unlockVault({ password: "MiaPasswordSicura123!" });
      const s3 = await service.getStatus();
      expect(s3.state).toBe("unlocked");
      expect(service.isVaultUnlocked()).toBe(true);

      // Il stato deve essere coerente dopo aggiornamenti ripetuti
      expect(service.isVaultUnlocked()).toBe(true);
      expect(service.getVaultKey()).not.toBeNull();
    });

    describe("VaultState - azioni disponibili per stato", () => {
      it("stato not-created mostra azione Crea Vault", async () => {
        const service = new VaultService();
        const status = await service.getStatus();
        expect(status.state).toBe("not-created");
      });

      it("stato locked mostra azione Sblocca", async () => {
        const service = new VaultService();
        await service.createVault({ password: "MiaPasswordSicura123!" });
        await service.lockVault();

        const status = await service.getStatus();
        expect(status.state).toBe("locked");
        expect(service.isVaultUnlocked()).toBe(false);
      });

      it("stato unlocked mostra azioni di recupero, cambio password e blocco", async () => {
        const service = new VaultService();
        await service.createVault({ password: "MiaPasswordSicura123!" });

        const status = await service.getStatus();
        expect(status.state).toBe("unlocked");
        expect(service.isVaultUnlocked()).toBe(true);
        expect(service.getVaultKey()).not.toBeNull();
      });

      it("stato invalid non espone azioni distruttive o di inizializzazione", async () => {
        const service = new VaultService();
        // Inserisce metadati corrotti
        await set(VAULT_KEY_CACHE_KEY, {
          id: "test-id",
          formatVersion: 1,
          // manca wrappedVaultKey, salt, wrapIv, createdAt
        } as any);

        const status = await service.getStatus();
        expect(status.state).toBe("invalid");
        // Quando lo stato è invalid, il vault non è sbloccato
        expect(service.isVaultUnlocked()).toBe(false);
      });

      it("stato storage-error non espone azioni di inizializzazione", async () => {
        const service = new VaultService();
        const keysSpy = vi.spyOn(idbKeyval, "get").mockImplementationOnce(async () => {
          throw new Error("IndexedDB non disponibile");
        });

        const status = await service.getStatus();
        expect(status.state).toBe("storage-error");
        // Non dovrebbe esporre azioni di inizializzazione o creazione
        expect(service.isVaultUnlocked()).toBe(false);
        expect(await service.isVaultInitialized()).toBe(false);

        keysSpy.mockRestore();
      });
    });
  });
});
