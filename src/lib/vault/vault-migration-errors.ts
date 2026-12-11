/**
 * Errori tipizzati per il servizio di migrazione del vault (FASE 4D.3).
 *
 * Tutti gli errori sono normalizzati: non contengono mai chiavi,
 * password, dati personali o informazioni sensibili del progetto.
 */

export type MigrationErrorCode =
  | "migration-not-initialized"
  | "migration-already-in-progress"
  | "migration-vault-locked"
  | "migration-vault-not-unlocked"
  | "migration-snapshot-failed"
  | "migration-snapshot-corrupted"
  | "migration-read-failed"
  | "migration-write-failed"
  | "migration-encryption-failed"
  | "migration-verification-failed"
  | "migration-journal-corrupted"
  | "migration-invalid-state-transition"
  | "migration-user-confirmation-required"
  | "migration-rollback-failed"
  | "migration-finalization-required"
  | "migration-unknown";

export const MigrationErrorCode: Record<MigrationErrorCode, MigrationErrorCode> = {
  "migration-not-initialized": "migration-not-initialized",
  "migration-already-in-progress": "migration-already-in-progress",
  "migration-vault-locked": "migration-vault-locked",
  "migration-vault-not-unlocked": "migration-vault-not-unlocked",
  "migration-snapshot-failed": "migration-snapshot-failed",
  "migration-snapshot-corrupted": "migration-snapshot-corrupted",
  "migration-read-failed": "migration-read-failed",
  "migration-write-failed": "migration-write-failed",
  "migration-encryption-failed": "migration-encryption-failed",
  "migration-verification-failed": "migration-verification-failed",
  "migration-journal-corrupted": "migration-journal-corrupted",
  "migration-invalid-state-transition": "migration-invalid-state-transition",
  "migration-user-confirmation-required": "migration-user-confirmation-required",
  "migration-rollback-failed": "migration-rollback-failed",
  "migration-finalization-required": "migration-finalization-required",
  "migration-unknown": "migration-unknown",
};

export interface MigrationErrorOptions {
  code: MigrationErrorCode;
  message: string;
  sourceKey?: string;
  recoverable?: boolean;
  cause?: unknown;
}

/**
 * Errore di migrazione.
 */
export class MigrationError extends Error {
  readonly code: MigrationErrorCode;
  readonly sourceKey?: string;
  readonly recoverable: boolean;
  readonly cause?: unknown;

  constructor(options: MigrationErrorOptions) {
    super(options.message);
    this.name = "MigrationError";
    this.code = options.code;
    this.sourceKey = options.sourceKey;
    this.recoverable = options.recoverable ?? false;
    this.cause = options.cause;
  }
}

/**
 * Crea un errore di migrazione da un codice e un messaggio.
 */
export function createMigrationError(
  code: MigrationErrorCode,
  message: string,
  options?: Partial<Pick<MigrationErrorOptions, "sourceKey" | "recoverable" | "cause">>
): MigrationError {
  return new MigrationError({
    code,
    message,
    sourceKey: options?.sourceKey,
    recoverable: options?.recoverable ?? false,
    cause: options?.cause,
  });
}

/**
 * Messaggi leggibili per gli errori di migrazione (in italiano per l'UI).
 */
export const MIGRATION_ERROR_MESSAGES: Record<MigrationErrorCode, string> = {
  "migration-not-initialized": "La migrazione non è stata inizializzata.",
  "migration-already-in-progress": "Una migrazione è già in corso.",
  "migration-vault-locked": "Il vault è bloccato. Sbloccalo prima di avviare la migrazione.",
  "migration-vault-not-unlocked": "Il vault non è sbloccato.",
  "migration-snapshot-failed": "Impossibile creare lo snapshot pre-migrazione.",
  "migration-snapshot-corrupted": "Lo snapshot pre-migrazione è corrotto o illeggibile.",
  "migration-read-failed": "Impossibile leggere un record sorgente da IndexedDB.",
  "migration-write-failed": "Impossibile scrivere un record cifrato nel vault.",
  "migration-encryption-failed": "Impossibile cifrare un record per il vault.",
  "migration-verification-failed": "La verifica dei dati migrati è fallita.",
  "migration-journal-corrupted": "Il diario di migrazione è corrotto.",
  "migration-invalid-state-transition": "Transizione di stato della migrazione non valida.",
  "migration-user-confirmation-required": "È richiesta la conferma esplicita dell'utente.",
  "migration-rollback-failed": "Il rollback della migrazione è fallito.",
  "migration-finalization-required": "La migrazione è verificata ma attende la finalizzazione esplicita.",
  "migration-unknown": "Errore sconosciuto durante la migrazione.",
};

/**
 * Restituisce il messaggio leggibile per un errore di migrazione.
 */
export function getMigrationErrorMessage(code: MigrationErrorCode): string {
  return MIGRATION_ERROR_MESSAGES[code] ?? MIGRATION_ERROR_MESSAGES["migration-unknown"];
}
