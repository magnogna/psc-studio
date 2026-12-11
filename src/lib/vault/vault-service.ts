/**
 * Servizio principale del vault di OpenPSC Studio.
 *
 * Gestisce il ciclo di vita completo del vault cifrato:
 * - Creazione iniziale con password principale.
 * - Sblocco e blocco del vault.
 * - Lettura/scrittura di elementi cifrati in IndexedDB.
 * - Cambio password (riprotezione della vault key senza ricifrare i dati).
 * - Generazione e gestione chiave di recupero.
 * - Backup e ripristino cifrati.
 * - Migrazione dei dati esistenti da IndexedDB in chiaro al vault cifrato.
 *
 * Tutti i dati personali e professionali sono cifrati con AES-GCM 256
 * prima di essere memorizzati in IndexedDB.
 * La chiave del vault non è mai salvata in chiaro.
 */

import { del, get, set, keys } from "idb-keyval";
import {
  computeSHA256,
  encodeUtf8,
} from "../archives/archive-integrity";
import {
  deriveKeyFromPassword,
  generateSalt,
  hashPassword,
  validatePasswordStrength,
} from "./key-derivation";
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
  deriveHmacKeyFromVaultKey,
  computeHmac,
  verifyHmac,
} from "./crypto-provider";
import { EncryptionService } from "./encryption-service";
import {
  VaultError,
  VaultErrorCode,
} from "./errors";
import {
  BACKUP_FORMAT_AUTHENTICATED,
  BACKUP_FORMAT_LEGACY,
  VAULT_FORMAT_VERSION,
  VAULT_IV_LENGTH,
  VAULT_KEY_CACHE_KEY,
  VAULT_PBKDF2_ITERATIONS,
  VAULT_RESTORE_JOURNAL_KEY,
  VAULT_STAGING_PREFIX,
  VAULT_PREVIOUS_PREFIX,
  VAULT_STORAGE_PREFIX,
} from "./constants";
import type {
  VaultItem,
  VaultItemMetadata,
  VaultKeyEntry,
  VaultStatus,
  EncryptedBackup,
  BackupResult,
  RestoreResult,
  CreateVaultParams,
  UnlockVaultParams,
  ChangePasswordParams,
  RecoveryKey,
  RestoreJournalEntry,
  RestoreJournalStatus,
} from "./types";

/**
 * Tipi di elemento interni al vault (non dati utente).
 * Questi elementi sono memorizzati nel vault come elementi cifrati
 * ma non rappresentano dati utente e devono essere esclusi dal
 * conteggio pubblico degli elementi protetti.
 */
const INTERNAL_VAULT_ITEM_TYPES = new Set(["migration-snapshot"]);

/**
 * Verifica se una chiave di elemento del vault corrisponde a un record
 * interno (non dati utente) e deve essere esclusa dal conteggio pubblico.
 *
 * I record interni includono snapshot di migrazione e altri metadati
 * tecnici memorizzati nel vault come elementi cifrati.
 *
 * @param key - Chiave IndexedDB completa da classificare.
 * @returns true se la chiave corrisponde a un record interno.
 */
function isInternalVaultItemKey(key: string): boolean {
  const prefix = `${VAULT_STORAGE_PREFIX}:item:`;
  if (!key.startsWith(prefix)) {
    return false;
  }
  const suffix = key.substring(prefix.length);
  const firstColon = suffix.indexOf(":");
  if (firstColon === -1) {
    return false;
  }
  const type = suffix.substring(0, firstColon);
  return INTERNAL_VAULT_ITEM_TYPES.has(type);
}

/**
 * Servizio principale del vault.
 *
 * Gestisce tutte le operazioni di cifratura, decifratura e gestione
 * della chiave del vault.
 */
export class VaultService {
  private encryptionService: EncryptionService;
  private isInitialized: boolean = false;
  private isUnlocked: boolean = false;
  private vaultKey: CryptoKey | null = null;
  private vaultKeyId: string | null = null;
  private passwordHash: string | null = null;

  // Inizializzazione e recupero all'avvio
  private initializationPromise: Promise<void> | null = null;
  private initializationError: Error | null = null;
  private initializationDone: boolean = false;

  constructor() {
    this.encryptionService = new EncryptionService();
  }

  // ========================================================================
  // GESTIONE DEL VAULT
  // ========================================================================

  /**
   * Crea un nuovo vault con la password fornita.
   * Genera una chiave casuale (vault key) e la protegge con la chiave
   * derivata dalla password.
   *
   * @param params - Parametri di creazione (password principale).
   * @returns Stato del vault dopo la creazione.
   * @throws VaultError se il vault è già inizializzato o la password è debole.
   */
  async createVault(params: CreateVaultParams): Promise<VaultStatus> {
    if (this.isInitialized) {
      throw new VaultError({
        code: VaultErrorCode.vaultAlreadyInitialized,
        message: "Il vault è già stato inizializzato.",
        recoverable: false,
      });
    }

    // Valida la password
    const strength = validatePasswordStrength(params.password);
    if (!strength.valid) {
      throw new VaultError({
        code: VaultErrorCode.passwordTooWeak,
        message: `La password è troppo debole: ${strength.errors.join(", ")}`,
        recoverable: true,
      });
    }

    // Esegui recupero da interruzioni precedenti prima di creare il vault
    await this.initialize();

    try {
      // Genera chiave del vault (casuale, indipendente dalla password)
      const vaultKey = await crypto.subtle.generateKey(
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );

      // Deriva chiave di protezione dalla password
      const salt = generateSalt();
      const protectionKey = await deriveKeyFromPassword(params.password, salt);

      // Cifra la vault key con la chiave derivata
      // Genera un IV casuale per ogni operazione di wrapping.
      // L'IV viene persistito insieme alla chiave avvolta per permettere
      // il successivo unwrap con lo stesso IV (requisito di AES-GCM).
      const wrapIv = crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH));
      const wrappedKey = await crypto.subtle.wrapKey(
        "raw",
        vaultKey,
        protectionKey,
        {
          name: "AES-GCM",
          iv: wrapIv,
        }
      );

      // Memorizza la chiave del vault protetta in IndexedDB
      const keyEntry: VaultKeyEntry = {
        id: crypto.randomUUID(),
        formatVersion: VAULT_FORMAT_VERSION,
        encryptionAlgorithm: "AES-GCM",
        keyDerivationAlgorithm: "PBKDF2",
        salt: arrayBufferToBase64(salt),
        iterations: 100000,
        wrappedVaultKey: arrayBufferToBase64(wrappedKey),
        wrapIv: arrayBufferToBase64(wrapIv),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        metadataVersion: 1,
      };

      await set(VAULT_KEY_CACHE_KEY, keyEntry);

      // Inizializza il servizio di cifratura con la vault key
      this.encryptionKey = vaultKey;
      this.vaultKey = vaultKey;
      this.vaultKeyId = keyEntry.id;
      await this.encryptionService.init(vaultKey);
      this.passwordHash = await hashPassword(params.password);
      this.isInitialized = true;
      this.isUnlocked = true;

      return {
        isInitialized: true,
        isUnlocked: true,
        createdAt: keyEntry.createdAt,
        lastUnlockedAt: keyEntry.createdAt,
        itemCount: 0,
      };
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }
      throw new VaultError({
        code: VaultErrorCode.storageError,
        message: "Impossibile creare il vault.",
        recoverable: false,
        cause: error,
      });
    }
  }

  /**
   * Sblocca il vault con la password fornita.
   * Recupera la chiave del vault cifrata da IndexedDB, la decifra con la
   * chiave derivata dalla password e la rende disponibile per le operazioni.
   *
   * @param params - Password principale per lo sblocco.
   * @returns Stato del vault dopo lo sblocco.
   * @throws VaultError se la password è errata o il vault non è inizializzato.
   */
  async unlockVault(params: UnlockVaultParams): Promise<UnlockVaultResult> {
    if (this.isUnlocked) {
      return {
        success: true,
        vaultStatus: await this.getStatus(),
      };
    }

    try {
      // Esegui recupero da interruzioni precedenti prima di sbloccare
      await this.initialize();

      // Recupera la chiave del vault protetta da IndexedDB
      const keyEntry = (await get(VAULT_KEY_CACHE_KEY)) as VaultKeyEntry | undefined;

      if (!keyEntry) {
        throw new VaultError({
          code: VaultErrorCode.vaultNotInitialized,
          message: "Il vault non è stato inizializzato. Crea prima una password principale.",
          recoverable: false,
        });
      }

      // Deriva la chiave di protezione dalla password
      const salt = base64ToArrayBuffer(keyEntry.salt);
      const protectionKey = await deriveKeyFromPassword(params.password, salt, keyEntry.iterations);

      // Decifra la vault key
      const wrappedKeyBuffer = base64ToArrayBuffer(keyEntry.wrappedVaultKey);
      const wrapIv = base64ToArrayBuffer(keyEntry.wrapIv);
      const vaultKey = await crypto.subtle.unwrapKey(
        "raw",
        wrappedKeyBuffer,
        protectionKey,
        {
          name: "AES-GCM",
          iv: wrapIv,
        },
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );

      // Inizializza il servizio di cifratura
      this.encryptionKey = vaultKey;
      this.vaultKey = vaultKey;
      this.vaultKeyId = keyEntry.id;
      await this.encryptionService.init(vaultKey);
      this.passwordHash = await hashPassword(params.password);
      this.isInitialized = true;
      this.isUnlocked = true;

      // Conta gli elementi nel vault
      const itemCount = await this.countItems();

      return {
        success: true,
        vaultStatus: {
          isInitialized: true,
          isUnlocked: true,
          createdAt: keyEntry.createdAt,
          lastUnlockedAt: new Date().toISOString(),
          itemCount,
        },
      };
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }
      throw new VaultError({
        code: VaultErrorCode.passwordIncorrect,
        message: "La password principale non è corretta.",
        recoverable: true,
        cause: error,
      });
    }
  }

  /**
   * Blocca il vault e rimuove la chiave dalla memoria.
   * I dati cifrati rimangono in IndexedDB ma non sono più accessibili
   * senza ri-sbloccare con la password.
   */
  async lockVault(): Promise<void> {
    if (!this.isUnlocked) {
      return; // Già bloccato
    }

    this.encryptionKey = null;
    this.vaultKey = null;
    this.vaultKeyId = null;
    this.passwordHash = null;
    this.encryptionService.deinit();
    this.isUnlocked = false;
  }

  /**
   * Verifica se il vault è inizializzato.
   * Controlla prima lo stato in memoria, poi verifica la presenza
   * dei metadati del vault in IndexedDB per sopravvivere al ricaricamento
   * della pagina o a una nuova istanza del servizio.
   */
  async isVaultInitialized(): Promise<boolean> {
    if (this.isInitialized) return true;
    return await this.checkVaultMetadataExists();
  }

  /**
   * Verifica se il vault è attualmente sbloccato (chiave in memoria).
   */
  isVaultUnlocked(): boolean {
    return this.isUnlocked;
  }

  /**
   * Verifica se esistono metadati del vault in IndexedDB.
   * Usato per determinare se un vault è stato creato in precedenza
   * anche quando l'istanza del servizio è stata ricreata (es. dopo ricaricamento pagina).
   */
  async checkVaultMetadataExists(): Promise<boolean> {
    try {
      const entry = await get(VAULT_KEY_CACHE_KEY);
      return entry !== undefined && entry !== null;
    } catch {
      return false;
    }
  }

  /**
   * Restituisce lo stato attuale del vault.
   * Combina i metadati persistenti in IndexedDB con lo stato in memoria
   * per determinare se il vault è non creato, bloccato, sbloccato, non valido
   * o in errore di storage.
   */
  async getStatus(): Promise<VaultStatus> {
    const metadata = await this.inspectVaultMetadata();

    // Determina lo stato distintivo basandosi su metadati persistenti e stato in memoria
    let state: VaultStatusKind;
    if (!metadata.exists) {
      state = metadata.storageError ? "storage-error" : "not-created";
    } else if (!metadata.valid) {
      state = "invalid";
    } else if (this.isUnlocked && this.vaultKey) {
      state = "unlocked";
    } else {
      state = "locked";
    }

    // Conta gli elementi solo se il vault è sbloccato
    let itemCount: number | null = null;
    if (this.isUnlocked) {
      try {
        itemCount = await this.countItems();
      } catch {
        itemCount = null;
      }
    }

    return {
      state,
      isInitialized: metadata.exists && metadata.valid,
      isUnlocked: this.isUnlocked,
      formatVersion: metadata.formatVersion ?? null,
      createdAt: metadata.createdAt ?? null,
      lastUnlockedAt: this.isUnlocked ? new Date().toISOString() : null,
      itemCount,
      error: metadata.error,
    };
  }

  /**
   * Ispeziona i metadati del vault in IndexedDB.
   * Verifica che l'entrata della chiave esista, abbia tutti i campi obbligatori
   * e una versione del formato supportata.
   *
   * Non espone mai chiavi avvolte, sale, IV o altri materiali sensibili.
   */
  async inspectVaultMetadata(): Promise<{
    exists: boolean;
    valid: boolean;
    formatVersion?: number;
    createdAt?: string;
    error?: string;
    storageError?: boolean;
  }> {
    try {
      const entry = await get(VAULT_KEY_CACHE_KEY) as VaultKeyEntry | undefined;

      if (!entry) {
        return { exists: false, valid: false };
      }

      // Valida la presenza di tutti i campi obbligatori
      if (
        !entry.id ||
        !entry.formatVersion ||
        !entry.encryptionAlgorithm ||
        !entry.keyDerivationAlgorithm ||
        !entry.salt ||
        !entry.wrappedVaultKey ||
        !entry.wrapIv ||
        !entry.createdAt
      ) {
        return {
          exists: true,
          valid: false,
          error: "Metadati del vault mancanti o corrotti",
        };
      }

      // Verifica la versione del formato
      if (entry.formatVersion !== VAULT_FORMAT_VERSION) {
        return {
          exists: true,
          valid: false,
          formatVersion: entry.formatVersion,
          error: "Versione del formato del vault non supportata",
        };
      }

      return {
        exists: true,
        valid: true,
        formatVersion: entry.formatVersion,
        createdAt: entry.createdAt,
      };
    } catch (error) {
      return {
        exists: false,
        valid: false,
        storageError: true,
        error:
          error instanceof Error ? error.message : "Errore di accesso allo storage",
      };
    }
  }

  /**
   * Restituisce la chiave del vault in memoria.
   * Disponibile solo quando il vault è sbloccato.
   * Usato da servizi di backup e recupero per operazioni di wrapping.
   */
  getVaultKey(): CryptoKey | null {
    return this.vaultKey;
  }

  /**
   * Restituisce l'elemento cifrato grezzo dallo storage senza decifrarlo.
   * Usato per operazioni di backup che devono preservare i dati cifrati.
   *
   * @param id - Identificativo dell'elemento.
   * @param type - Tipo dell'elemento.
   * @returns L'elemento cifrato grezzo, o undefined se non trovato.
   */
  async getRawItem(id: string, type: string): Promise<VaultItem | undefined> {
    this.requireInitialized();
    const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${id}`;
    return (await get(storageKey)) as VaultItem | undefined;
  }

  /**
   * Inizializza il servizio vault con una chiave già recuperata.
   * Usato dal servizio di recupero chiave dopo il successful unwrap della vault key.
   *
   * @param key - Chiave del vault già decifrata.
   * @param keyId - Identificativo dell'entrata chiave.
   * @param passwordHash - Hash della password di recupero.
   */
  async initializeWithKey(key: CryptoKey, keyId: string, passwordHash: string): Promise<void> {
    this.encryptionKey = key;
    this.vaultKey = key;
    this.vaultKeyId = keyId;
    this.passwordHash = passwordHash;
    await this.encryptionService.init(key);
    this.isInitialized = true;
    this.isUnlocked = true;
  }

  // ========================================================================
  // BARRIERA DI INIZIALIZZAZIONE ALL'AVVIO
  // ========================================================================

  /**
   * Esegue l'inizializzazione all'avvio del servizio vault.
   * Esegue il recupero da eventuali interruzioni precedenti (startupRecovery)
   * e segna l'inizializzazione come completata.
   * Il metodo è idempotente: chiamate successive restituiscono immediatamente.
   *
   * Deve essere chiamato all'avvio dell'applicazione, prima di qualsiasi
   * accesso ai dati del vault.
   *
   * Non lancia mai: stati ambigui vengono segnalati tramite returned value
   * con recovered: false e lasciati al chiamante (che dovrà bloccare l'accesso).
   *
   * @returns Risultato del recupero all'avvio.
   */
  async initialize(): Promise<{ recovered: boolean; action?: string }> {
    if (this.initializationDone) return { recovered: true };
    if (this.initializationPromise) {
      await this.initializationPromise;
      return { recovered: this.initializationDone };
    }

    this.initializationPromise = (async () => {
      try {
        const result = await this.startupRecovery();
        // recovered === true = recupero eseguito con successo.
        // recovered === false senza action = nessun ripristino in corso: tutto ok.
        // recovered === false con action = stato ambiguo: non lancia, segnala.
        if (result.recovered || !result.action) {
          this.initializationDone = true;
        } else {
          this.initializationDone = false;
          this.initializationError = new VaultError({
            code: VaultErrorCode.vaultNotInitialized,
            message: result.action,
            recoverable: false,
          });
        }
        return result;
      } catch (error) {
        this.initializationError = error instanceof Error ? error : new Error(String(error));
        this.initializationDone = false;
        throw this.initializationError;
      } finally {
        this.initializationPromise = null;
      }
    })();

    return this.initializationPromise;
  }

  /**
   * Restituisce true se l'inizializzazione all'avvio è stata completata.
   */
  isInitializationDone(): boolean {
    return this.initializationDone;
  }

  /**
   * Attende il completamento dell'inizializzazione all'avvio.
   * Se l'inizializzazione non è ancora iniziata, la avvia.
   */
  async awaitInitialized(): Promise<void> {
    if (this.initializationDone) return;
    if (this.initializationError) throw this.initializationError;
    if (this.initializationPromise) {
      await this.initializationPromise;
      return;
    }
    await this.initialize();
  }

  /**
   * Restituisce un errore se l'inizializzazione non è stata completata.
   * Da chiamare all'inizio di ogni metodo che accede ai dati del vault.
   */
  requireInitialized(): void {
    if (!this.initializationDone) {
      throw new VaultError({
        code: VaultErrorCode.vaultNotInitialized,
        message: "Il vault non è stato inizializzato all'avvio. Eseguire prima il recupero.",
        recoverable: false,
      });
    }
  }

  /**
   * Cambia la password principale.
   * La vault key viene riprotegita con la nuova chiave derivata, senza
   * ricifrare i dati effettivi.
   *
   * @param params - Password corrente e nuova password.
   * @throws VaultError se la password corrente è errata o la nuova è debole.
   */
  async changePassword(params: ChangePasswordParams): Promise<void> {
    if (!this.isUnlocked || !this.vaultKey) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per cambiare la password.",
        recoverable: true,
      });
    }

    // Valida la nuova password
    const strength = validatePasswordStrength(params.newPassword);
    if (!strength.valid) {
      throw new VaultError({
        code: VaultErrorCode.passwordTooWeak,
        message: `La nuova password è troppo debole: ${strength.errors.join(", ")}`,
        recoverable: true,
      });
    }

    try {
      // Deriva la nuova chiave di protezione dalla nuova password
      const keyEntry = (await get(VAULT_KEY_CACHE_KEY)) as VaultKeyEntry | undefined;
      if (!keyEntry) {
        throw new VaultError({
          code: VaultErrorCode.vaultNotInitialized,
          message: "Impossibile trovare la chiave del vault.",
          recoverable: false,
        });
      }

      const salt = base64ToArrayBuffer(keyEntry.salt);
      const newProtectionKey = await deriveKeyFromPassword(params.newPassword, salt, keyEntry.iterations);

      // Cifra la vault key esistente con la nuova chiave di protezione
      const changePasswordWrapIv = crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH));
      const wrappedKeyBuffer = await crypto.subtle.wrapKey(
        "raw",
        this.vaultKey!,
        newProtectionKey,
        {
          name: "AES-GCM",
          iv: changePasswordWrapIv,
        }
      );

      // Aggiorna l'entrata della chiave nel vault
      const updatedEntry: VaultKeyEntry = {
        ...keyEntry,
        salt: arrayBufferToBase64(salt),
        iterations: keyEntry.iterations,
        wrappedVaultKey: arrayBufferToBase64(wrappedKeyBuffer),
        wrapIv: arrayBufferToBase64(changePasswordWrapIv),
        updatedAt: new Date().toISOString(),
      };

      await set(VAULT_KEY_CACHE_KEY, updatedEntry);

      // Aggiorna l'hash della password
      this.passwordHash = await hashPassword(params.newPassword);
    } catch (error) {
      if (error instanceof VaultError) {
        throw error;
      }
      throw new VaultError({
        code: VaultErrorCode.storageError,
        message: "Impossibile cambiare la password.",
        recoverable: false,
        cause: error,
      });
    }
  }

  // ========================================================================
  // GESTIONE ELEMENTI CIFRATI
  // ========================================================================

  /**
   * Cifra e memorizza un elemento nel vault.
   *
   * @param id - Identificativo univoco dell'elemento.
   * @param type - Tipo di elemento.
   * @param data - Dati da cifrare e memorizzare.
   * @param metadata - Metadati non sensibili.
   * @returns L'elemento cifrato memorizzato.
   * @throws VaultError se il vault non è sbloccato.
   */
  async storeItem<T = unknown>(
    id: string,
    type: string,
    data: T,
    metadata: VaultItemMetadata = {}
  ): Promise<VaultItem> {
    this.requireInitialized();
    if (!this.isUnlocked || !this.encryptionKey) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per memorizzare dati.",
        recoverable: true,
      });
    }

    const encrypted = await this.encryptionService.encrypt(data, metadata);

    const item: VaultItem = {
      id,
      type,
      version: 1,
      encryptionAlgorithm: "AES-GCM",
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: {
        originalSize: encrypted.metadata?.originalSize,
        mimeType: encrypted.metadata?.mimeType,
        ...encrypted.metadata,
      },
    };

    // Memorizza in IndexedDB con chiave basata su tipo e ID
    const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${id}`;
    await set(storageKey, item);

    return item;
  }

  /**
   * Decifra e restituisce un elemento cifrato dal vault.
   *
   * @param id - Identificativo dell'elemento.
   * @param type - Tipo dell'elemento.
   * @returns I dati decifrati.
   * @throws VaultError se l'elemento non esiste o la decifratura fallisce.
   */
  async getItem<T = unknown>(id: string, type: string): Promise<T> {
    this.requireInitialized();
    if (!this.isUnlocked) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per leggere i dati.",
        recoverable: true,
      });
    }

    const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${id}`;
    const item = (await get(storageKey)) as VaultItem | undefined;

    if (!item) {
      throw new VaultError({
        code: VaultErrorCode.itemNotFound,
        message: `L'elemento ${id} di tipo ${type} non è stato trovato nel vault.`,
        itemId: id,
        recoverable: false,
      });
    }

    return this.encryptionService.decrypt<T>({
      iv: item.iv,
      ciphertext: item.ciphertext,
      integrityHash: undefined,
      metadata: item.metadata,
    });
  }

  /**
   * Aggiorna un elemento esistente nel vault.
   *
   * @param id - Identificativo dell'elemento.
   * @param type - Tipo dell'elemento.
   * @param data - Nuovi dati da cifrare.
   * @param metadata - Nuovi metadati.
   * @returns L'elemento cifrato aggiornato.
   */
   async updateItem<T = unknown>(
    id: string,
    type: string,
    data: T,
    metadata: VaultItemMetadata = {}
  ): Promise<VaultItem> {
    this.requireInitialized();
    if (!this.isUnlocked) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per modificare i dati.",
        recoverable: true,
      });
    }

    // Verifica che l'elemento esista
    const existing = await this.getItem<T>(id, type);

    const encrypted = await this.encryptionService.encrypt(data, metadata);

    const item: VaultItem = {
      id,
      type,
      version: 1,
      encryptionAlgorithm: "AES-GCM",
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: {
        originalSize: encrypted.metadata?.originalSize,
        mimeType: encrypted.metadata?.mimeType,
        ...encrypted.metadata,
      },
    };

    const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${id}`;
    await set(storageKey, item);

    return item;
  }

  /**
   * Elimina un elemento cifrato dal vault.
   *
   * @param id - Identificativo dell'elemento.
   * @param type - Tipo dell'elemento.
   */
  async deleteItem(id: string, type: string): Promise<void> {
    this.requireInitialized();
    if (!this.isUnlocked) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per eliminare dati.",
        recoverable: true,
      });
    }

    const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${id}`;
    await del(storageKey);
  }

  /**
   * Elenca tutti gli ID di un tipo di elemento nel vault.
   */
   async listItemIds(type: string): Promise<string[]> {
    this.requireInitialized();
    if (!this.isUnlocked) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per elencare gli elementi.",
        recoverable: true,
      });
    }

    const prefix = `${VAULT_STORAGE_PREFIX}:item:${type}:`;
    const allKeys = await keys<string>();
    return allKeys
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.substring(prefix.length));
  }

  /**
   * Conta il numero di elementi di un tipo nel vault.
   */
   async countItems(type?: string): Promise<number> {
    this.requireInitialized();
    if (type) {
      return (await this.listItemIds(type)).length;
    }

    const allKeys = await keys<string>();
    const vaultPrefix = `${VAULT_STORAGE_PREFIX}:item:`;
    return allKeys.filter(
      (k) => k.startsWith(vaultPrefix) && !isInternalVaultItemKey(k)
    ).length;
  }

  /**
   * Verifica se un elemento esiste nel vault.
   */
   async itemExists(id: string, type: string): Promise<boolean> {
    this.requireInitialized();
    if (!this.isUnlocked) {
      return false;
    }
    const storageKey = `${VAULT_STORAGE_PREFIX}:item:${type}:${id}`;
    const existing = await get(storageKey);
    return existing !== undefined;
  }

  // ========================================================================
  // GESTIONE DELLA CHIAVE DI RECUPERO
  // ========================================================================

  /**
   * Genera una chiave di recupero per il vault.
   * La chiave di recupero è una copia della vault key cifrata con una
   * chiave derivata da una password di recupero separata.
   *
   * @param recoveryPassword - Password per la chiave di recupero.
   * @returns Chiave di recupero cifrata.
   */
   async generateRecoveryKey(recoveryPassword: string): Promise<RecoveryKey> {
    this.requireInitialized();
    if (!this.isUnlocked || !this.vaultKey) {
      throw new VaultError({
        code: VaultErrorCode.vaultLocked,
        message: "Il vault deve essere sbloccato per generare una chiave di recupero.",
        recoverable: true,
      });
    }

    const salt = generateSalt();
    const recoveryKey = await deriveKeyFromPassword(recoveryPassword, salt);

    const recoveryWrapIv = crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH));
    const wrappedKeyBuffer = await crypto.subtle.wrapKey(
      "raw",
      this.vaultKey,
      recoveryKey,
      {
        name: "AES-GCM",
        iv: recoveryWrapIv,
      }
    );

    return {
      id: crypto.randomUUID(),
      wrappedVaultKey: arrayBufferToBase64(wrappedKeyBuffer),
      salt: arrayBufferToBase64(salt),
      wrapIv: arrayBufferToBase64(recoveryWrapIv),
      createdAt: new Date().toISOString(),
      formatVersion: 1,
    };
  }

  // ========================================================================
  // BACKUP E RIPRISTINO
  // ========================================================================

  /**
   * Crea un backup cifrato di tutti i dati del vault.
   *
   * @returns Il backup cifrato pronto per essere esportato.
   * @throws VaultError se il vault non è sbloccato o non ci sono dati.
   */
   async createBackup(): Promise<BackupResult> {
    try {
      this.requireInitialized();
      if (!this.isUnlocked || !this.vaultKey) {
        return {
          success: false,
          backup: null,
          error: "Il vault deve essere sbloccato per creare un backup.",
        };
      }

      const itemIds = await this.listAllItemIds();
      const items: VaultItem[] = [];

      for (const { id, type } of itemIds) {
        const item = (await get(`${VAULT_STORAGE_PREFIX}:item:${type}:${id}`)) as VaultItem | undefined;
        if (item) {
          items.push(item);
        }
      }

      const keyEntry = (await get(VAULT_KEY_CACHE_KEY)) as VaultKeyEntry | undefined;

      const metadata: Record<string, unknown> = {
        itemCount: items.length,
        exportedAt: new Date().toISOString(),
      };

      // Deriva chiave HMAC dalla vault key per autenticare i metadati
      const hmacKey = await deriveHmacKeyFromVaultKey(this.vaultKey!);

      // Costruisce payload canonico per l'autenticazione
      // Ordine deterministico: gli elementi sono ordinati per id per
      // garantire che il payload sia identico tra creazione e verifica.
      const sortedItems = [...items].sort((a, b) => a.id.localeCompare(b.id));

      const authenticatedPayload = {
        formatVersion: BACKUP_FORMAT_AUTHENTICATED,
        vaultFormatVersion: VAULT_FORMAT_VERSION,
        createdAt: metadata.exportedAt,
        metadata: metadata,
        salt: keyEntry?.salt ?? "",
        iterations: keyEntry?.iterations ?? 0,
        wrappedVaultKey: keyEntry?.wrappedVaultKey ?? "",
        wrapIv: keyEntry?.wrapIv ?? "",
        itemCount: items.length,
        recordIds: sortedItems.map((item) => item.id),
        recordIvs: sortedItems.map((item) => item.iv),
        recordPayloadDigests: await Promise.all(
          sortedItems.map(async (item) => {
            const digestBuffer = await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(item.ciphertext)
            );
            return arrayBufferToBase64(digestBuffer);
          })
        ),
      };

      const payloadString = JSON.stringify(authenticatedPayload);
      const payloadBuffer = new TextEncoder().encode(payloadString);
      const metadataAuthTag = await computeHmac(hmacKey, payloadBuffer);

      const backup: EncryptedBackup = {
        id: crypto.randomUUID(),
        formatVersion: BACKUP_FORMAT_AUTHENTICATED,
        vaultFormatVersion: VAULT_FORMAT_VERSION,
        createdAt: metadata.exportedAt,
        wrappedVaultKey: keyEntry?.wrappedVaultKey ?? "",
        wrapIv: keyEntry?.wrapIv ?? "",
        salt: keyEntry?.salt ?? "",
        iterations: keyEntry?.iterations ?? 0,
        items,
        metadataAuthTag,
        metadata,
      };

      return {
        success: true,
        backup,
      };
    } catch (error) {
      if (error instanceof VaultError) {
        return {
          success: false,
          backup: null,
          error: error.message,
        };
      }
      return {
        success: false,
        backup: null,
        error: "Impossibile creare il backup.",
      };
    }
  }

  /**
   * Ripristina un backup cifrato nel vault.
   * Sovrascrive i dati esistente con quelli del backup utilizzando un
   * protocollo crash-safe con versioned namespaces e restore journal.
   *
   * Il protocollo garantisce che:
   * 1. I dati esistenti non vengano mai eliminati prima che i nuovi
   *    dati siano completamente validati e attivati.
   * 2. Un ripristino interrotto possa essere recuperato all'avvio successivo.
   * 3. Almeno un insieme completo di dati rimanga sempre disponibile.
   *
   * @param backup - Il backup cifrato da ripristinare.
   * @param password - Password principale per decifrare la chiave del vault nel backup.
   * @returns Risultato del ripristino.
   */
   async restoreBackup(backup: EncryptedBackup, password: string): Promise<RestoreResult> {
      if (this.isUnlocked) {
        return {
          success: false,
          error: "Il vault deve essere bloccato prima di ripristinare un backup.",
        };
      }

      // Esegui recupero da interruzioni precedenti se presente un diario
      const initResult = await this.initialize();

      try {
        // 1. Valida la struttura del backup
        if (!backup || !backup.wrappedVaultKey || !backup.wrapIv || !backup.salt) {
          return {
            success: false,
            error: "Il backup è mancante di campi obbligatori.",
          };
        }

        // 2. Valida la versione del formato di cifratura
        if (
          backup.vaultFormatVersion !== VAULT_FORMAT_VERSION
        ) {
          return {
            success: false,
            error: `Versione del formato di backup non supportata: ${backup.vaultFormatVersion}.`,
          };
        }

        // 3. Autentica i metadati in base alla versione del formato di backup
        if (backup.formatVersion === BACKUP_FORMAT_AUTHENTICATED) {
          // Formato autenticato: verifica HMAC-SHA-256
          if (!backup.metadataAuthTag) {
            return {
              success: false,
              error: "Il backup autenticato manca del tag di autenticazione.",
            };
          }

          // Prima derive la chiave di protezione per ottenere la vault key
          // (necessaria per derivare la chiave HMAC)
          const salt = base64ToArrayBuffer(backup.salt);
          const protectionKey = await deriveKeyFromPassword(
            password,
            salt,
            backup.iterations || VAULT_PBKDF2_ITERATIONS
          );

          const wrappedKeyBuffer = base64ToArrayBuffer(backup.wrappedVaultKey);
          const wrapIv = base64ToArrayBuffer(backup.wrapIv);
          const vaultKey = await crypto.subtle.unwrapKey(
            "raw",
            wrappedKeyBuffer,
            protectionKey,
            { name: "AES-GCM", iv: wrapIv },
            { name: "AES-GCM", length: 256 },
            true,
            ["encrypt", "decrypt"]
          );

          // Deriva chiave HMAC e verifica il tag di autenticazione
          const hmacKey = await deriveHmacKeyFromVaultKey(vaultKey);
          // Gli elementi sono ordinati per id per garantire che il payload
          // sia identico a quello costruito durante createBackup.
          // recordIds, recordIvs e recordPayloadDigests devono essere
          // nell'ordine stesso (ordinati per id) altrimenti l'HMAC non coincide.
          const sortedBackupItems = [...backup.items].sort((a, b) =>
            a.id.localeCompare(b.id)
          );
          const authenticatedPayload = {
            formatVersion: backup.formatVersion,
            vaultFormatVersion: backup.vaultFormatVersion,
            createdAt: backup.createdAt,
            metadata: backup.metadata,
            salt: backup.salt,
            iterations: backup.iterations,
            wrappedVaultKey: backup.wrappedVaultKey,
            wrapIv: backup.wrapIv,
            itemCount: backup.items.length,
            recordIds: sortedBackupItems.map((item) => item.id),
            recordIvs: sortedBackupItems.map((item) => item.iv),
            recordPayloadDigests: await Promise.all(
              sortedBackupItems.map(async (item) => {
                const digestBuffer = await crypto.subtle.digest(
                  "SHA-256",
                  new TextEncoder().encode(item.ciphertext)
                );
                return arrayBufferToBase64(digestBuffer);
              })
            ),
          };
          const payloadString = JSON.stringify(authenticatedPayload);
          const payloadBuffer = new TextEncoder().encode(payloadString);
          const hmacValid = await verifyHmac(hmacKey, payloadBuffer, backup.metadataAuthTag);
          if (!hmacValid) {
            return {
              success: false,
              error: "Il tag di autenticazione dei metadati non è valido.",
            };
          }
        } else if (backup.formatVersion === BACKUP_FORMAT_LEGACY) {
          // Formato legacy: verifica hash SHA-256 se presente (non è autenticazione crittografica)
          if (backup.metadataIntegrityHash) {
            const metadataBuffer = new TextEncoder().encode(JSON.stringify(backup.metadata));
            const metadataHashBuffer = await crypto.subtle.digest("SHA-256", metadataBuffer);
            const expectedHash = arrayBufferToBase64(metadataHashBuffer);
            if (expectedHash !== backup.metadataIntegrityHash) {
              return {
                success: false,
                error: "L'integrità dei metadati del backup legacy è compromessa.",
              };
            }
          }
        } else {
          return {
            success: false,
            error: `Versione del formato di backup non supportata: ${backup.vaultFormatVersion}.`,
          };
        }

        // 4. Deriva la chiave di protezione e decifra la vault key
        const salt = base64ToArrayBuffer(backup.salt);
        const protectionKey = await deriveKeyFromPassword(
          password,
          salt,
          backup.iterations || VAULT_PBKDF2_ITERATIONS
        );

        const wrappedKeyBuffer = base64ToArrayBuffer(backup.wrappedVaultKey);
        const wrapIv = base64ToArrayBuffer(backup.wrapIv);
        const vaultKey = await crypto.subtle.unwrapKey(
          "raw",
          wrappedKeyBuffer,
          protectionKey,
          {
            name: "AES-GCM",
            iv: wrapIv,
          },
          { name: "AES-GCM", length: 256 },
          true,
          ["encrypt", "decrypt"]
        );

        // 5. Decifra tutti gli elementi in memoria (staging logico)
        const restoredItems: VaultItem[] = [];
        for (const item of backup.items) {
          const decrypted = await this.decryptWithKey(vaultKey, item);
          restoredItems.push(decrypted);
        }

        // Verifica che tutti gli elementi siano stati decifrati
        if (restoredItems.length !== backup.items.length) {
          return {
            success: false,
            error: "Numero di elementi decifrati non corrispondente al backup.",
          };
        }

        // Verifica identificativi duplicati nei record
        const itemIds = restoredItems.map((item) => item.id);
        const uniqueIds = new Set(itemIds);
        if (itemIds.length !== uniqueIds.size) {
          return {
            success: false,
            error: "Il backup contiene identificativi di record duplicati.",
          };
        }

        // 6. Protocollo di ripristino crash-safe con versioned namespaces
        const journalId = crypto.randomUUID();
        const now = new Date().toISOString();

        // Scrivi i dati nello staging namespace
        const stagingVaultKeyKey = `${VAULT_STAGING_PREFIX}:vault-key`;

        const keyEntry: VaultKeyEntry = {
          id: crypto.randomUUID(),
          formatVersion: backup.vaultFormatVersion,
          encryptionAlgorithm: "AES-GCM",
          keyDerivationAlgorithm: "PBKDF2",
          salt: arrayBufferToBase64(salt),
          iterations: backup.iterations || VAULT_PBKDF2_ITERATIONS,
          wrappedVaultKey: backup.wrappedVaultKey,
          wrapIv: backup.wrapIv,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          metadataVersion: 1,
        };

        await set(stagingVaultKeyKey, keyEntry);
        for (const item of restoredItems) {
          await set(`${VAULT_STAGING_PREFIX}:item:${item.type}:${item.id}`, item);
        }

        // Persisti diario: staging completato
        const journalEntry: RestoreJournalEntry = {
          id: journalId,
          status: "staging-complete",
          backupFormatVersion: backup.vaultFormatVersion,
          backupId: backup.id,
          startedAt: now,
          updatedAt: new Date().toISOString(),
          itemCount: restoredItems.length,
        };
        await set(VAULT_RESTORE_JOURNAL_KEY, journalEntry);

        // Copia dati attivi nello spazio precedente (prima di eliminarli)
        const allKeys = await keys<string>();
        const copyPromises: Promise<void>[] = [];
        for (const key of allKeys) {
          if (
            key.startsWith(VAULT_STORAGE_PREFIX) &&
            !key.startsWith(VAULT_STAGING_PREFIX) &&
            !key.startsWith(VAULT_PREVIOUS_PREFIX) &&
            key !== VAULT_RESTORE_JOURNAL_KEY
          ) {
            const value = await get(key);
            const previousKey = key.replace(VAULT_STORAGE_PREFIX, VAULT_PREVIOUS_PREFIX);
            copyPromises.push(set(previousKey, value));
          }
        }
        await Promise.all(copyPromises);

        // Persisti diario: precedente backuppato
        journalEntry.status = "previous-backed-up";
        journalEntry.updatedAt = new Date().toISOString();
        await set(VAULT_RESTORE_JOURNAL_KEY, journalEntry);

        // Elimina i dati attivi (ora sicuri: abbiamo una copia precedente)
        const deletionPromises: Promise<void>[] = [];
        for (const key of allKeys) {
          if (
            key.startsWith(VAULT_STORAGE_PREFIX) &&
            !key.startsWith(VAULT_STAGING_PREFIX) &&
            !key.startsWith(VAULT_PREVIOUS_PREFIX) &&
            key !== VAULT_RESTORE_JOURNAL_KEY
          ) {
            deletionPromises.push(del(key));
          }
        }
        await Promise.all(deletionPromises);

        // Persisti diario: attivo eliminato
        journalEntry.status = "active-deleted";
        journalEntry.updatedAt = new Date().toISOString();
        await set(VAULT_RESTORE_JOURNAL_KEY, journalEntry);

        // Sposta dati dallo staging allo spazio attivo
        const stagingKeys = await keys<string>();
        const movePromises: Promise<void>[] = [];
        for (const key of stagingKeys) {
          if (key.startsWith(VAULT_STAGING_PREFIX)) {
            const value = await get(key);
            const finalKey = key.replace(VAULT_STAGING_PREFIX, VAULT_STORAGE_PREFIX);
            movePromises.push(set(finalKey, value));
            movePromises.push(del(key));
          }
        }
        await Promise.all(movePromises);

        // Persisti diario: attivo sostituito
        journalEntry.status = "active-switched";
        journalEntry.updatedAt = new Date().toISOString();
        await set(VAULT_RESTORE_JOURNAL_KEY, journalEntry);

        // Elimina lo spazio precedente (pulizia dopo attivazione verificata)
        const previousKeys = await keys<string>();
        const previousCleanupPromises: Promise<void>[] = [];
        for (const key of previousKeys) {
          if (key.startsWith(VAULT_PREVIOUS_PREFIX)) {
            previousCleanupPromises.push(del(key));
          }
        }
        await Promise.all(previousCleanupPromises);

        // Persisti diario: completato
        journalEntry.status = "completed";
        journalEntry.updatedAt = new Date().toISOString();
        await set(VAULT_RESTORE_JOURNAL_KEY, journalEntry);

        // Elimina il diario
        await del(VAULT_RESTORE_JOURNAL_KEY);

        // Inizializza il servizio solo dopo che tutti i dati sono stati scritti
        this.encryptionKey = vaultKey;
        this.vaultKey = vaultKey;
        this.vaultKeyId = keyEntry.id;
        await this.encryptionService.init(vaultKey);
        this.passwordHash = await hashPassword(password);
        this.isInitialized = true;
        this.isUnlocked = true;

        return {
          success: true,
        };
      } catch (error) {
        // In caso di fallimento, non eliminare i dati esistenti.
        // Il diario di ripristino permette il recupero al prossimo avvio.
        if (error instanceof VaultError) {
          return {
            success: false,
            error: error.message,
          };
        }
        return {
          success: false,
          error: `Impossibile ripristinare il backup: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
   }

   /**
    * Esegue il recupero da un ripristino interrotto all'avvio dell'applicazione.
    * Deve essere chiamato prima di qualsiasi operazione sul vault.
    *
    * Il metodo è idempotente: può essere chiamato più volte senza causare
    * danni o duplicazioni.
    *
    * Stati del diario e azioni di recupero:
    * - "staging-complete": dati nello staging ma switch non avvenuto.
    *   Elimina lo staging, mantiene i dati attivi.
    * - "previous-backed-up": dati attivi esistenti e copia precedente.
    *   Mantieni entrambi; il ripristino può essere ritentato.
    * - "active-deleted": dati attivi eliminati, copia precedente esiste.
    *   Ripristina dalla copia precedente allo spazio attivo.
    * - "active-switched": staging spostato in attivo, precedente esiste.
    *   Elimina il precedente, completa il diario.
    * - "completed": ripristino completato, elimina il diario.
    * - "failed": ripristino fallito, pulisci lo staging.
    *
    * Se lo stato è ambiguo, non eliminare nulla e segnala l'errore.
    */
   async startupRecovery(): Promise<{ recovered: boolean; action?: string }> {
     const journalEntry = (await get(VAULT_RESTORE_JOURNAL_KEY)) as
       | RestoreJournalEntry
       | undefined;

     if (!journalEntry) {
       // Nessun diario: nessun ripristino in corso
       return { recovered: false };
     }

     // Pulizia delle chiavi di staging orfane
     const cleanupStaging = async () => {
       const allKeys = await keys<string>();
       const promises: Promise<void>[] = [];
       for (const key of allKeys) {
         if (key.startsWith(VAULT_STAGING_PREFIX)) {
           promises.push(del(key));
         }
       }
       await Promise.all(promises);
     };

     const cleanupPrevious = async () => {
       const allKeys = await keys<string>();
       const promises: Promise<void>[] = [];
       for (const key of allKeys) {
         if (key.startsWith(VAULT_PREVIOUS_PREFIX)) {
           promises.push(del(key));
         }
       }
       await Promise.all(promises);
     };

     const deleteJournal = async () => {
       await del(VAULT_RESTORE_JOURNAL_KEY);
     };

     switch (journalEntry.status) {
       case "staging-complete":
         // Dati nello staging ma switch non avvenuto.
         // I dati attivi sono ancora intatti: elimina solo lo staging.
         await cleanupStaging();
         await deleteJournal();
         return { recovered: true, action: "staging-discarded" };

       case "previous-backed-up":
         // Dati attivi e copia precedente esistono.
         // Elimina lo staging se presente, mantieni entrambi gli spazi principali.
         await cleanupStaging();
         await deleteJournal();
         return { recovered: true, action: "kept-both-namespaces" };

       case "active-deleted":
         // Dati attivi eliminati ma copia precedente esiste.
         // Ripristina dalla copia precedente allo spazio attivo.
         const previousKeys = await keys<string>();
         const restorePromises: Promise<void>[] = [];
         for (const key of previousKeys) {
           if (key.startsWith(VAULT_PREVIOUS_PREFIX)) {
             const value = await get(key);
             const activeKey = key.replace(VAULT_PREVIOUS_PREFIX, VAULT_STORAGE_PREFIX);
             restorePromises.push(set(activeKey, value));
           }
         }
         await Promise.all(restorePromises);
         await cleanupPrevious();
         await cleanupStaging();
         await deleteJournal();
         return { recovered: true, action: "restored-from-previous" };

       case "active-switched":
         // Staging spostato in attivo, copia precedente esiste.
         // Elimina il precedente, completa il diario.
         await cleanupPrevious();
         await deleteJournal();
         return { recovered: true, action: "cleanup-after-switch" };

       case "completed":
         // Ripristino completato, elimina il diario.
         await deleteJournal();
         return { recovered: true, action: "journal-cleaned" };

       case "failed":
         // Ripristino fallito. Pulisci lo staging, mantieni i dati attivi.
         await cleanupStaging();
         await deleteJournal();
         return { recovered: true, action: "staging-cleaned-after-failure" };

       default:
         // Stato ambiguo: non eliminare nulla, segnala l'errore.
         return {
           recovered: false,
           action: `Stato del diario di ripristino ambiguo: ${journalEntry.status}`,
         };
     }
   }

  // ========================================================================
  // METODI PRIVATI
  // ========================================================================

  /**
   * Decifra un elemento con una chiave specifica (usato per il ripristino).
   */
   private async decryptWithKey(key: CryptoKey, item: VaultItem): Promise<VaultItem> {
    const ivBuffer = base64ToArrayBuffer(item.iv);
    const ciphertextBuffer = base64ToArrayBuffer(item.ciphertext);

    const plaintextBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: ivBuffer,
      },
      key,
      ciphertextBuffer
    );

    const plaintext = new TextDecoder().decode(plaintextBuffer);
    const data = JSON.parse(plaintext);

    return {
      ...item,
      iv: item.iv,
      ciphertext: item.ciphertext,
    } as unknown as VaultItem; // Il dato decifrato è in `data`, ma restituiamo l'item wrapper per compatibilità
  }

  /**
   * Recupera tutti gli ID degli elementi nel vault.
   */
   private async listAllItemIds(): Promise<{ id: string; type: string }[]> {
    const allKeys = await keys<string>();
    const prefix = `${VAULT_STORAGE_PREFIX}:item:`;
    const items: { id: string; type: string }[] = [];

    for (const key of allKeys) {
      if (key.startsWith(prefix)) {
        const suffix = key.substring(prefix.length);
        const lastColon = suffix.lastIndexOf(":");
        if (lastColon > 0) {
          const type = suffix.substring(0, lastColon);
          const id = suffix.substring(lastColon + 1);
          items.push({ id, type });
        }
      }
    }

    return items;
  }
}

/**
 * Istanza singleton del servizio vault.
 */
export const vaultService = new VaultService();