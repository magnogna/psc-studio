/**
 * Tipi per il sistema di cifratura locale (vault) di OpenPSC Studio.
 *
 * Fase 4D: cifratura locale dei dati personali e professionali.
 * Tutti i tipi sono in inglese (codice), l'interfaccia utente sarà in italiano.
 */

import type { ArchiveData } from "../archives/types";

/**
 * Versione del formato di cifratura del vault.
 * Viene incrementata quando il formato dei dati cifrati cambia in modo
 * incompatibile, per permettere migrazioni future.
 */
export const VAULT_FORMAT_VERSION = 1;

/**
 * Versione del formato di backup non autenticato (legacy).
 * Usa hash SHA-256 non chiavato per l'integrità dei metadati.
 */
export const BACKUP_FORMAT_LEGACY = 1;

/**
 * Versione del formato di backup autenticato.
 * Usa HMAC-SHA-256 con chiave derivata dalla vault key per
 * l'autenticazione crittografica dei metadati.
 */
export const BACKUP_FORMAT_AUTHENTICATED = 2;

/**
 * Chiave IndexedDB per il diario di ripristino (restore journal).
 * Usato per il recupero dopo interruzioni durante il ripristino del backup.
 */
export const VAULT_RESTORE_JOURNAL_KEY = `${VAULT_STORAGE_PREFIX}:restore-journal`;

/**
 * Stati del diario di ripristino.
 */
export type RestoreJournalStatus =
  | "staging-complete"
  | "previous-backed-up"
  | "active-deleted"
  | "active-switched"
  | "completed"
  | "failed";

export interface RestoreJournalEntry {
  /** Identificativo univoco dell'operazione di ripristino. */
  id: string;
  /** Stato corrente del ripristino. */
  status: RestoreJournalStatus;
  /** Versione del formato di backup da ripristinare. */
  backupFormatVersion: number;
  /** Identificativo del backup da ripristinare. */
  backupId: string;
  /** Timestamp di inizio del ripristino. */
  startedAt: string;
  /** Timestamp di aggiornamento dello stato. */
  updatedAt: string;
  /** Numero di elementi nello staging. */
  itemCount: number;
  /** Errore se il ripristino è fallito. */
  error?: string;
}

/**
 * Chiave di autenticazione derivata per HMAC-SHA-256.
 * Non viene mai persistita: esiste solo in memoria durante l'operazione.
 */
export interface BackupAuthContext {
  /** Chiave HMAC derivata dalla vault key. */
  hmacKey: CryptoKey;
  /** Versione del formato di backup usato. */
  formatVersion: number;
}

/**
 * Prefisso per lo staging durante il ripristino crash-safe.
 */
export const VAULT_STAGING_PREFIX = `${VAULT_STORAGE_PREFIX}:staging`;

/**
 * Prefisso per il backup precedente durante il ripristino crash-safe.
 */
export const VAULT_PREVIOUS_PREFIX = `${VAULT_STORAGE_PREFIX}:previous`;

/**
 * Algoritmo di cifratura simmetrica usato.
 * AES-GCM fornisce riservatezza e autenticità (AEAD).
 */
export const VAULT_ENCRYPTION_ALGORITHM = "AES-GCM";

/**
 * Lunghezza della chiave AES in bit.
 */
export const VAULT_KEY_LENGTH = 256;

/**
 * Lunghezza dell'IV (nonce) in byte per AES-GCM (96 bit raccomandati).
 */
export const VAULT_IV_LENGTH = 12;

/**
 * Lunghezza del tag di autenticazione in byte per AES-GCM (128 bit).
 */
export const VAULT_TAG_LENGTH = 16;

/**
 * Lunghezza del sale per PBKDF2 in byte (>= 128 bit raccomandati).
 */
export const VAULT_SALT_LENGTH = 16;

/**
 * Numero di iterazioni PBKDF2.
 * Valore iniziale adeguato per dispositivi moderni.
 * Può essere aumentato in futuro per contrastare attacchi di forza bruta.
 */
export const VAULT_PBKDF2_ITERATIONS = 100_000;

/**
 * Algorithmo di derivazione chiave usato.
 */
export const VAULT_KEY_DERIVATION_ALGORITHM = "PBKDF2";

/**
 * Algoritmo di hash usato per PBKDF2.
 */
export const VAULT_KEY_DERIVATION_HASH = "SHA-256";

/**
 * Prefisso per le chiavi IndexedDB usate dal vault.
 * Usato per isolare fisicamente i dati del vault dagli altri dati del progetto.
 */
export const VAULT_STORAGE_PREFIX = "psc-vault";

/**
 * Chiave IndexedDB per il contenitore del vault (vault key protetta).
 */
export const VAULT_KEY_CACHE_KEY = `${VAULT_STORAGE_PREFIX}:vault-key`;

export type VaultStatusKind = "not-created" | "locked" | "unlocked" | "invalid" | "storage-error";

export interface VaultStatus {
  /** Stato distintivo del vault: non creato, bloccato, sbloccato, non valido o errore storage. */
  state: VaultStatusKind;
  /** Indica se il vault è stato inizializzato (metadati persistenti esistenti e validi). */
  isInitialized: boolean;
  /** Indica se il vault è attualmente sbloccato (chiave in memoria). */
  isUnlocked: boolean;
  /** Versione del formato di cifratura del vault, se i metadati sono validi. */
  formatVersion: number | null;
  /** Data e ora di creazione del vault, se disponibile. */
  createdAt: string | null;
  /** Data e ora dell'ultimo sblocco. */
  lastUnlockedAt: string | null;
  /** Numero di elementi protetti nel vault, null se non disponibile. */
  itemCount: number | null;
  /** Errore descrittivo, se presente (es. metadati corrotti, errore storage). */
  error?: string;
}

/**
 * Chiave del vault cifrata con la chiave derivata dalla password principale.
 * Questa è la struttura che viene memorizzata in IndexedDB.
 */
export interface VaultKeyEntry {
  id: string;
  /** Versione del formato di cifratura usato. */
  formatVersion: number;
  /** Algoritmo di cifratura usato per la vault key. */
  encryptionAlgorithm: string;
  /** Algoritmo di derivazione chiave usato. */
  keyDerivationAlgorithm: string;
  /** Sale usato per derivare la chiave di protezione dalla password. */
  salt: string; // Base64
  /** Numero di iterazioni PBKDF2 usate. */
  iterations: number;
  /** Chiave del vault cifrata con la chiave derivata dalla password. */
  wrappedVaultKey: string; // Base64
  /** IV usato per l'operazione di wrapping della vault key. */
  wrapIv: string; // Base64
  /** Data di creazione. */
  createdAt: string;
  /** Data di ultima modifica (es. cambio password). */
  updatedAt: string;
  /** Versione del metadato. */
  metadataVersion: number;
}

/**
 * Elemento cifrato conservato nel vault.
 * Ogni elemento è cifrato individualmente con la vault key.
 */
export interface VaultItem {
  /** Identificativo univoco dell'elemento. */
  id: string;
  /** Tipo di elemento (es. "project", "document", "archive-item", "api-key"). */
  type: string;
  /** Versione del formato usato per questo elemento. */
  formatVersion: number;
  /** Algoritmo di cifratura usato. */
  encryptionAlgorithm: string;
  /** IV (nonce) usato per questa cifratura, base64. */
  iv: string;
  /** Dati cifrati, base64. */
  ciphertext: string;
  /** Data di creazione. */
  createdAt: string;
  /** Data di ultima modifica. */
  updatedAt: string;
  /** Metadati non sensibili (es. tipo MIME, dimensione originale). */
  metadata: Record<string, unknown>;
}

/**
 * Parametri per la creazione di un nuovo vault.
 */
export interface CreateVaultParams {
  password: string;
}

/**
 * Parametri per lo sblocco del vault.
 */
export interface UnlockVaultParams {
  password: string;
}

/**
 * Risultato dello sblocco del vault.
 */
export interface UnlockVaultResult {
  success: boolean;
  vaultStatus: VaultStatus | null;
  error?: string;
}

/**
 * Parametri per il cambio password.
 */
export interface ChangePasswordParams {
  currentPassword: string;
  newPassword: string;
}

/**
 * Chiave di recupero generata localmente.
 */
export interface RecoveryKey {
  id: string;
  /** Chiave di recupero cifrata con la chiave derivata dalla password di recupero (base64). */
  wrappedVaultKey: string;
  /** Sale usato per derivare la chiave di protezione dalla password di recupero. */
  salt: string; // Base64
  /** IV usato per l'operazione di wrapping della chiave di recupero. */
  wrapIv: string; // Base64
  /** Data di creazione. */
  createdAt: string;
  /** Versione del formato. */
  formatVersion: number;
}

/**
 * Backup cifrato del vault.
 */
export interface EncryptedBackup {
  id: string;
  /** Versione del formato di backup (1=legacy, 2=autenticato). */
  formatVersion: number;
  /** Versione del formato di cifratura. */
  vaultFormatVersion: number;
  /** Data di creazione. */
  createdAt: string;
  /** Chiave del vault cifrata (per ripristino con nuova password). */
  wrappedVaultKey: string; // Base64
  /** IV usato per l'operazione di wrapping della vault key nel backup. */
  wrapIv: string; // Base64
  /** Sale usato per derivare la chiave di protezione durante il backup. */
  salt: string; // Base64
  /** Numero di iterazioni PBKDF2 usate per derivare la chiave di protezione. */
  iterations: number;
  /** Elementi cifrati del vault. */
  items: VaultItem[];
  /** Hash di integrità dei metadati (SHA-256 base64, solo formato legacy). */
  metadataIntegrityHash?: string; // Base64
  /** Tag di autenticazione HMAC-SHA-256 dei metadati (solo formato autenticato). */
  metadataAuthTag?: string; // Base64
  /** Metadati del backup. */
  metadata: Record<string, unknown>;
}

/**
 * Risultato di un'operazione di backup.
 */
export interface BackupResult {
  success: boolean;
  backup: EncryptedBackup | null;
  error?: string;
}

/**
 * Risultato di un'operazione di ripristino.
 */
export interface RestoreResult {
  success: boolean;
  error?: string;
}

/**
 * Errore del vault.
 */
export class VaultError extends Error {
  readonly code: string;
  readonly archiveId?: string;
  readonly status: "validation-error" | "integrity-error" | "not-available" | "not-initialized" | "locked" | "unauthorized";

  constructor(
    message: string,
    code: string,
    status: "validation-error" | "integrity-error" | "not-available" | "not-initialized" | "locked" | "unauthorized" = "validation-error",
    archiveId?: string
  ) {
    super(message);
    this.name = "VaultError";
    this.code = code;
    this.status = status;
    this.archiveId = archiveId;
  }
}

/**
 * Tipi di elementi supportati nel vault.
 */
export type VaultItemType =
  | "project"
  | "document"
  | "attachment"
  | "archive-item"
  | "api-key"
  | "config"
  | "draft";

/**
 * Metadati minimi per un elemento del vault.
 */
export interface VaultItemMetadata {
  originalSize?: number;
  mimeType?: string;
  originalName?: string;
  [key: string]: unknown;
}
