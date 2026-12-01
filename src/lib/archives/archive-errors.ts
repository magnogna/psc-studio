/**
 * Errori specifici per il sistema di archivi JSON condivisi.
 * Ogni errore ha un codice, un identificativo di archivio opzionale e uno status.
 */

export type ArchiveStatus =
  | "available"
  | "not-published"
  | "not-updated"
  | "not-available"
  | "validation-error"
  | "integrity-error";

export class ArchiveError extends Error {
  readonly code: string;
  readonly archiveId?: string;
  readonly status: ArchiveStatus;

  constructor(
    message: string,
    code: string,
    status: ArchiveStatus = "validation-error",
    archiveId?: string
  ) {
    super(message);
    this.name = "ArchiveError";
    this.code = code;
    this.status = status;
    this.archiveId = archiveId;
  }
}

export class ManifestError extends ArchiveError {
  constructor(message: string, code: string = "manifest-invalid", archiveId?: string) {
    super(message, code, "validation-error", archiveId);
    this.name = "ManifestError";
  }
}

export class IntegrityError extends ArchiveError {
  constructor(message: string, archiveId?: string) {
    super(message, "integrity-failed", "integrity-error", archiveId);
    this.name = "IntegrityError";
  }
}

export class ValidationError extends ArchiveError {
  constructor(message: string, archiveId?: string) {
    super(message, "validation-failed", "validation-error", archiveId);
    this.name = "ValidationError";
  }
}

export class NetworkError extends ArchiveError {
  constructor(message: string, archiveId?: string) {
    super(message, "network-error", "not-available", archiveId);
    this.name = "NetworkError";
  }
}

export class NotPublishedError extends ArchiveError {
  constructor(archiveId: string) {
    super(
      `L'archivio "${archiveId}" non è ancora pubblicato (nessun record o hash vuoto).`,
      "not-published",
      "not-published",
      archiveId
    );
    this.name = "NotPublishedError";
  }
}
