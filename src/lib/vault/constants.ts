/**
 * Costanti per il sistema di cifratura locale di OpenPSC Studio.
 *
 * Tutti i valori sono definiti qui per facilitare la manutenzione
 * e la verifica di sicurezza.
 */

import type { VaultErrorCode } from "./errors";

/**
 * Versione del formato di cifratura del vault.
 * Viene incrementata quando il formato cambia in modo incompatibile.
 */
export const VAULT_FORMAT_VERSION = 1;

/**
 * Algoritmo di cifratura simmetrica usato (AES-GCM fornisce autenticità + riservatezza).
 */
export const VAULT_ENCRYPTION_ALGORITHM = "AES-GCM";

/**
 * Lunghezza della chiave AES in bit.
 */
export const VAULT_KEY_LENGTH = 256;

/**
 * Lunghezza dell'IV (nonce) in byte per AES-GCM.
 */
export const VAULT_IV_LENGTH = 12;

/**
 * Lunghezza del tag di autenticazione in byte per AES-GCM.
 */
export const VAULT_TAG_LENGTH = 16;

/**
 * Lunghezza del sale per PBKDF2 in byte.
 */
export const VAULT_SALT_LENGTH = 16;

/**
 * Numero di iterazioni PBKDF2.
 * Valore iniziale adeguato per dispositivi moderni.
 * Deve essere rivalutato periodicamente in base all'hardware disponibile.
 */
export const VAULT_PBKDF2_ITERATIONS = 100_000;

/**
 * Numero minimo di iterazioni PBKDF2 accettato.
 * Sotto questo valore la derivazione chiave è considerata insicura.
 */
export const VAULT_PBKDF2_MIN_ITERATIONS = 10_000;

/**
 * Numero massimo di iterazioni PBKDF2 accettato.
 * Sopra questo valore si rischia l'esaurimento delle risorse (DoS).
 */
export const VAULT_PBKDF2_MAX_ITERATIONS = 1_000_000;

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
 * Isola fisicamente i dati del vault dagli altri dati del progetto.
 */
export const VAULT_STORAGE_PREFIX = "psc-vault";

/**
 * Chiave IndexedDB per il contenitore del vault (vault key protetta).
 */
export const VAULT_KEY_CACHE_KEY = `${VAULT_STORAGE_PREFIX}:vault-key`;

/**
 * Chiave IndexedDB per il diario di ripristino (restore journal).
 */
export const VAULT_RESTORE_JOURNAL_KEY = `${VAULT_STORAGE_PREFIX}:restore-journal`;

/**
 * Prefisso per lo staging durante il ripristino crash-safe.
 */
export const VAULT_STAGING_PREFIX = `${VAULT_STORAGE_PREFIX}:staging`;

/**
 * Prefisso per il backup precedente durante il ripristino crash-safe.
 */
export const VAULT_PREVIOUS_PREFIX = `${VAULT_STORAGE_PREFIX}:previous`;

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
 * Chiave IndexedDB per il conteggio degli elementi nel vault.
 */
export const VAULT_ITEM_COUNT_KEY = `${VAULT_STORAGE_PREFIX}:item-count`;

/**
 * Lunghezza minima consigliata per la password principale.
 */
export const VAULT_MIN_PASSWORD_LENGTH = 12;

/**
 * Lunghezza massima consigliata per la password principale.
 */
export const VAULT_MAX_PASSWORD_LENGTH = 128;

/**
 * Codici di errore del vault.
 */
export const VAULT_ERROR_CODES: VaultErrorCode[] = [
  "vault-not-initialized",
  "vault-already-initialized",
  "vault-locked",
  "vault-unlocked",
  "password-incorrect",
  "password-too-weak",
  "decryption-failed",
  "integrity-check-failed",
  "format-not-supported",
  "format-version-unsupported",
  "item-not-found",
  "item-already-exists",
  "storage-error",
  "storage-quota-exceeded",
  "backup-not-found",
  "backup-corrupted",
  "backup-format-unsupported",
  "recovery-key-invalid",
  "recovery-key-not-found",
  "migration-in-progress",
  "migration-failed",
  "unknown",
] as const;

/**
 * Tipi di elementi supportati nel vault.
 */
export const VAULT_ITEM_TYPES: VaultItemType[] = [
  "project",
  "document",
  "attachment",
  "archive-item",
  "api-key",
  "config",
  "draft",
] as const;

export type VaultItemType = (typeof VAULT_ITEM_TYPES)[number];

/**
 * Stati del vault.
 */
export const VAULT_STATUSES: VaultStatus[] = ["locked", "unlocked", "not-initialized"] as const;

export type VaultStatus = (typeof VAULT_STATUSES)[number];
