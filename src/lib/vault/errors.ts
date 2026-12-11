/**
 * Errori tipizzati per il sistema di cifratura locale di OpenPSC Studio.
 *
 * Tutti gli errori sono normalizzati: non contengono mai chiavi, password,
 * dati personali o informazioni sensibili del progetto.
 */

export type VaultErrorCode =
  | "vault-not-initialized"
  | "vault-already-initialized"
  | "vault-locked"
  | "vault-unlocked"
  | "password-incorrect"
  | "password-too-weak"
  | "decryption-failed"
  | "integrity-check-failed"
  | "format-not-supported"
  | "format-version-unsupported"
  | "item-not-found"
  | "item-already-exists"
  | "storage-error"
  | "storage-quota-exceeded"
  | "backup-not-found"
  | "backup-corrupted"
  | "backup-format-unsupported"
  | "recovery-key-invalid"
  | "recovery-key-not-found"
  | "migration-in-progress"
  | "migration-failed"
  | "unknown";

export const VaultErrorCode: Record<VaultErrorCode, VaultErrorCode> = {
  "vault-not-initialized": "vault-not-initialized",
  "vault-already-initialized": "vault-already-initialized",
  "vault-locked": "vault-locked",
  "vault-unlocked": "vault-unlocked",
  "password-incorrect": "password-incorrect",
  "password-too-weak": "password-too-weak",
  "decryption-failed": "decryption-failed",
  "integrity-check-failed": "integrity-check-failed",
  "format-not-supported": "format-not-supported",
  "format-version-unsupported": "format-version-unsupported",
  "item-not-found": "item-not-found",
  "item-already-exists": "item-already-exists",
  "storage-error": "storage-error",
  "storage-quota-exceeded": "storage-quota-exceeded",
  "backup-not-found": "backup-not-found",
  "backup-corrupted": "backup-corrupted",
  "backup-format-unsupported": "backup-format-unsupported",
  "recovery-key-invalid": "recovery-key-invalid",
  "recovery-key-not-found": "recovery-key-not-found",
  "migration-in-progress": "migration-in-progress",
  "migration-failed": "migration-failed",
  "unknown": "unknown",
};

export const VAULT_ERROR_CODES: Record<VaultErrorCode, VaultErrorCode> = {
  "vault-not-initialized": "vault-not-initialized",
  "vault-already-initialized": "vault-already-initialized",
  "vault-locked": "vault-locked",
  "vault-unlocked": "vault-unlocked",
  "password-incorrect": "password-incorrect",
  "password-too-weak": "password-too-weak",
  "decryption-failed": "decryption-failed",
  "integrity-check-failed": "integrity-check-failed",
  "format-not-supported": "format-not-supported",
  "format-version-unsupported": "format-version-unsupported",
  "item-not-found": "item-not-found",
  "item-already-exists": "item-already-exists",
  "storage-error": "storage-error",
  "storage-quota-exceeded": "storage-quota-exceeded",
  "backup-not-found": "backup-not-found",
  "backup-corrupted": "backup-corrupted",
  "backup-format-unsupported": "backup-format-unsupported",
  "recovery-key-invalid": "recovery-key-invalid",
  "recovery-key-not-found": "recovery-key-not-found",
  "migration-in-progress": "migration-in-progress",
  "migration-failed": "migration-failed",
  "unknown": "unknown",
};

export interface VaultErrorOptions {
  code: VaultErrorCode;
  message: string;
  itemId?: string;
  itemType?: string;
  recoverable?: boolean;
  cause?: unknown;
}

/**
 * Errore del vault.
 */
export class VaultError extends Error {
  readonly code: VaultErrorCode;
  readonly itemId?: string;
  readonly itemType?: string;
  readonly recoverable: boolean;
  readonly cause?: unknown;

  constructor(options: VaultErrorOptions) {
    super(options.message);
    this.name = "VaultError";
    this.code = options.code;
    this.itemId = options.itemId;
    this.itemType = options.itemType;
    this.recoverable = options.recoverable ?? false;
    this.cause = options.cause;
  }
}

/**
 * Crea un errore di vault da un codice e un messaggio.
 */
export function createVaultError(
  code: VaultErrorCode,
  message: string,
  options?: Partial<Pick<VaultErrorOptions, "itemId" | "itemType" | "recoverable" | "cause">>
): VaultError {
  return new VaultError({
    code,
    message,
    itemId: options?.itemId,
    itemType: options?.itemType,
    recoverable: options?.recoverable ?? false,
    cause: options?.cause,
  });
}

/**
 * Messaggi leggibili per gli errori del vault (in italiano per l'UI).
 */
export const VAULT_ERROR_MESSAGES: Record<VaultErrorCode, string> = {
  "vault-not-initialized": "Il vault non è stato inizializzato. Configura prima una password principale.",
  "vault-already-initialized": "Il vault è già stato inizializzato. Non è possibile crearne uno nuovo senza reimpostare.",
  "vault-locked": "Il vault è bloccato. Sbloccalo prima di accedere ai dati.",
  "vault-unlocked": "Il vault è già sbloccato.",
  "password-incorrect": "La password principale non è corretta.",
  "password-too-weak": "La password è troppo debole. Usa una password più lunga e complessa.",
  "decryption-failed": "Impossibile decifrare i dati. La chiave di decifrazione non è valida.",
  "integrity-check-failed": "L'integrità dei dati è compromessa. I dati potrebbero essere stati alterati.",
  "format-not-supported": "Il formato di cifratura non è supportato.",
  "format-version-unsupported": "La versione del formato di cifratura non è supportata.",
  "item-not-found": "L'elemento richiesto non è stato trovato nel vault.",
  "item-already-exists": "Un elemento con lo stesso identificativo esiste già nel vault.",
  "storage-error": "Errore di accesso allo storage IndexedDB.",
  "storage-quota-exceeded": "Spazio di archiviazione insufficiente.",
  "backup-not-found": "Il backup non è stato trovato.",
  "backup-corrupted": "Il file di backup è corrotto o danneggiato.",
  "backup-format-unsupported": "Il formato del backup non è supportato.",
  "recovery-key-invalid": "La chiave di recupero non è valida.",
  "recovery-key-not-found": "Nessuna chiave di recupero trovata.",
  "migration-in-progress": "Una migrazione è già in corso.",
  "migration-failed": "La migrazione è fallita. I dati originali sono stati conservati.",
  "unknown": "Errore sconosciuto del vault.",
};

/**
 * Restituisce il messaggio leggibile per un errore del vault.
 */
export function getVaultErrorMessage(code: VaultErrorCode): string {
  return VAULT_ERROR_MESSAGES[code] ?? VAULT_ERROR_MESSAGES["unknown"];
}
