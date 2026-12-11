/**
 * Esportazioni pubbliche del modulo di cifratura locale di OpenPSC Studio (FASE 4D).
 *
 * Fornisce:
 * - Tipi e costanti per la cifratura locale
 * * Servizio di cifratura/decrittografia (AES-GCM 256)
 * * Servizio principale del vault (creazione, sblocco, blocco, cambio password)
 * * Servizio di migrazione dei dati esistenti da IndexedDB in chiaro
 * * Servizio di backup e ripristino cifrati
 * * Servizio di chiave di recupero
 * * Servizio di validazione
 * * Tipi e errori tipizzati
 *
 * Tutti i dati personali e professionali sono cifrati con AES-GCM 256
 * prima di essere memorizzati in IndexedDB.
 */

// Tipi
export type {
  VaultStatus,
  VaultItem,
  VaultItemMetadata,
  VaultKeyEntry,
  EncryptedBackup,
  BackupResult,
  RestoreResult,
  CreateVaultParams,
  UnlockVaultParams,
  ChangePasswordParams,
  RecoveryKey,
  VaultItemType,
} from "./types";

// Errori
export {
  VaultError,
  createVaultError,
  getVaultErrorMessage,
} from "./errors";
export type { VaultErrorCode } from "./errors";

// Costanti
export {
  VAULT_FORMAT_VERSION,
  VAULT_ENCRYPTION_ALGORITHM,
  VAULT_KEY_LENGTH,
  VAULT_IV_LENGTH,
  VAULT_TAG_LENGTH,
  VAULT_SALT_LENGTH,
  VAULT_PBKDF2_ITERATIONS,
  VAULT_KEY_DERIVATION_ALGORITHM,
  VAULT_KEY_DERIVATION_HASH,
  VAULT_STORAGE_PREFIX,
  VAULT_KEY_CACHE_KEY,
  VAULT_MIN_PASSWORD_LENGTH,
  VAULT_MAX_PASSWORD_LENGTH,
  VAULT_ERROR_CODES,
  VAULT_ITEM_TYPES,
  VAULT_STATUSES,
} from "./constants";

// Crypto provider
export {
  generateRandomKey,
  exportKey,
  importKey,
  encrypt,
  decrypt,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  stringToArrayBuffer,
  arrayBufferToString,
  generateUuid,
  generateSalt,
  wrapKey,
  unwrapKey,
  hashSHA256,
  arrayBufferToHex,
  hexToArrayBuffer,
  generateKeyPair,
} from "./crypto-provider";

// Key derivation
export {
  generateSalt as deriveKeyGenerateSalt,
  deriveKeyFromPassword,
  hashPassword,
  validatePasswordStrength,
  verifyPasswordHash,
} from "./key-derivation";

// Encryption service
export { EncryptionService } from "./encryption-service";

// Vault service
export { VaultService, vaultService } from "./vault-service";

// Initialization service
export {
  VaultInitializationService,
  vaultInitialization,
} from "./vault-initialization";

// Migration service
export {
  VaultMigrationService,
  vaultMigration,
  type MigrationStatus,
  type MigrationPlan,
} from "./vault-migration";

// Migration errors
export {
  MigrationError,
  createMigrationError,
  getMigrationErrorMessage,
} from "./vault-migration-errors";
export type { MigrationErrorCode } from "./vault-migration-errors";

// Migration journal
export {
  MIGRATION_JOURNAL_KEY,
  MIGRATION_JOURNAL_FORMAT_VERSION,
  type MigrationJournalEntry,
  type MigrationJournalStatus,
  createJournalEntry,
  loadMigrationJournal,
  saveMigrationJournal,
  deleteMigrationJournal,
  transitionJournalStatus,
  isValidTransition,
} from "./vault-migration-journal";

// Migration inventory
export {
  inventory,
  type InventoryRecord,
  type DataClassification,
} from "./vault-migration-inventory";

// Migration snapshot
export {
  MIGRATION_SNAPSHOT_PREFIX,
  MIGRATION_SNAPSHOT_FORMAT_VERSION,
  type MigrationSnapshot,
  type MigrationSnapshotMetadata,
  createSnapshot,
  loadSnapshot,
  listSnapshots,
  deleteSnapshot,
  verifySnapshotIntegrity,
} from "./vault-migration-snapshot";

// Migration validator
export {
  verifyRecord,
  verifyMigrationRecords,
  verifyRecordPresence,
  type RecordVerificationResult,
  type MigrationVerificationResult,
} from "./vault-migration-validator";

// Backup service
export {
  ArchiveBackupService,
  createArchiveBackupService,
} from "./vault-backup";

// Recovery service
export {
  VaultRecoveryService,
  createVaultRecoveryService,
} from "./vault-recovery";

// Validation service
export {
  VaultValidationService,
  createVaultValidationService,
} from "./vault-validation";
