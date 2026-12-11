/**
 * Diario di migrazione persistente e versionato (FASE 4D.3).
 *
 * Traccia lo stato completo della migrazione in IndexedDB per sopravvivere
 * a chiusure del browser, schede, interruzioni e riavvii dell'applicazione.
 *
 * Il diario è durabile: non si affida esclusivamente allo stato in memoria
 * dei componenti React.
 */

import { get, set, del } from "idb-keyval";
import { MigrationError, MigrationErrorCode } from "./vault-migration-errors";
import { VAULT_STORAGE_PREFIX } from "./constants";

/**
 * Chiave IndexedDB per il diario di migrazione.
 */
export const MIGRATION_JOURNAL_KEY = `${VAULT_STORAGE_PREFIX}:migration-journal`;

/**
 * Versione del formato del diario di migrazione.
 * Viene incrementata quando il formato del diario cambia in modo incompatibile.
 */
export const MIGRATION_JOURNAL_FORMAT_VERSION = 1;

/**
 * Stati validi del diario di migrazione.
 */
export type MigrationJournalStatus =
  | "not-started"
  | "inventory-complete"
  | "snapshot-created"
  | "awaiting-confirmation"
  | "migrating"
  | "paused"
  | "verification-pending"
  | "verification-failed"
  | "verified"
  | "awaiting-finalization"
  | "finalized"
  | "rollback-in-progress"
  | "rolled-back"
  | "failed";

/**
 * Transizioni di stato valide: stato sorgente -> stati destinazione consentiti.
 */
const VALID_TRANSITIONS: Record<MigrationJournalStatus, MigrationJournalStatus[]> = {
  "not-started": ["inventory-complete", "failed"],
  "inventory-complete": ["snapshot-created", "failed"],
  "snapshot-created": ["awaiting-confirmation", "failed"],
  "awaiting-confirmation": ["migrating", "failed"],
  "migrating": ["paused", "verification-pending", "failed"],
  "paused": ["migrating", "rollback-in-progress", "failed"],
  "verification-pending": ["verified", "verification-failed", "rollback-in-progress", "failed"],
  "verification-failed": ["rollback-in-progress", "failed"],
  "verified": ["awaiting-finalization", "rollback-in-progress", "failed"],
  "awaiting-finalization": ["finalized", "rollback-in-progress", "failed"],
  "finalized": [], // Stato terminale
  "rollback-in-progress": ["rolled-back", "failed"],
  "rolled-back": ["not-started", "failed"],
  "failed": ["not-started"], // Pronto per un nuovo tentativo
};

/**
 * Verifica se una transizione di stato è valida.
 */
export function isValidTransition(
  from: MigrationJournalStatus,
  to: MigrationJournalStatus
): boolean {
  const allowed = VALID_TRANSITIONS[from];
  return allowed ? allowed.includes(to) : false;
}

/**
 * Entrata del diario di migrazione.
 */
export interface MigrationJournalEntry {
  /** Identificativo univoco dell'operazione di migrazione. */
  id: string;
  /** Versione del formato del diario. */
  formatVersion: number;
  /** Stato corrente della migrazione. */
  status: MigrationJournalStatus;
  /** Database di origine. */
  sourceDatabase: string;
  /** Namespace di origine (prefisso chiave). */
  sourceNamespace: string;
  /** Namespace di destinazione (vault). */
  targetNamespace: string;
  /** Timestamp di inizio. */
  startedAt: string;
  /** Timestamp dell'ultimo aggiornamento. */
  updatedAt: string;
  /** Fase corrente della migrazione. */
  phase: "inventory" | "snapshot" | "migrating" | "verification" | "finalization" | "rollback" | null;
  /** Record sorgente attualmente in elaborazione. */
  currentSourceKey: string | null;
  /** Record completati. */
  completedKeys: string[];
  /** Record falliti. */
  failedKeys: Array<{ key: string; error: string; at: string }>;
  /** Record saltati. */
  skippedKeys: string[];
  /** Riferimento allo snapshot pre-migrazione. */
  snapshotId: string | null;
  /** Risultati della verifica. */
  verification: {
    totalItems: number;
    verifiedItems: number;
    failedItems: number;
    completedAt: string | null;
    errors: string[];
  } | null;
  /** Informazioni sull'errore (senza payload sensibili). */
  error: { code: string; message: string; at: string } | null;
  /** Conferma utente ricevuta. */
  userConfirmedAt: string | null;
  /** Finalizzazione confermata dall'utente. */
  userFinalizedAt: string | null;
  /** Conteggio totale record sorgente. */
  totalSourceItems: number;
  /** Conteggio record migrati. */
  migratedItems: number;
}

/**
 * Crea una nuova entrata di diario vuota.
 */
export function createJournalEntry(
  id: string,
  sourceDatabase: string,
  sourceNamespace: string,
  targetNamespace: string
): MigrationJournalEntry {
  const now = new Date().toISOString();
  return {
    id,
    formatVersion: MIGRATION_JOURNAL_FORMAT_VERSION,
    status: "not-started",
    sourceDatabase,
    sourceNamespace,
    targetNamespace,
    startedAt: now,
    updatedAt: now,
    phase: null,
    currentSourceKey: null,
    completedKeys: [],
    failedKeys: [],
    skippedKeys: [],
    snapshotId: null,
    verification: null,
    error: null,
    userConfirmedAt: null,
    userFinalizedAt: null,
    totalSourceItems: 0,
    migratedItems: 0,
  };
}

/**
 * Carica il diario di migrazione da IndexedDB.
 * Restituisce null se non esiste.
 */
export async function loadMigrationJournal(): Promise<MigrationJournalEntry | null> {
  try {
    const entry = (await get(MIGRATION_JOURNAL_KEY)) as MigrationJournalEntry | undefined;
    if (!entry) return null;

    // Valida la versione del formato
    if (entry.formatVersion !== MIGRATION_JOURNAL_FORMAT_VERSION) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationJournalCorrupted,
        message: `Versione del diario non supportata: ${entry.formatVersion}.`,
        recoverable: false,
      });
    }

    return entry;
  } catch (error) {
    if (error instanceof MigrationError) throw error;
    throw new MigrationError({
      code: MigrationErrorCode.migrationJournalCorrupted,
      message: "Impossibile caricare il diario di migrazione.",
      cause: error,
    });
  }
}

/**
 * Salva l'entrata del diario in IndexedDB.
 */
export async function saveMigrationJournal(entry: MigrationJournalEntry): Promise<void> {
  try {
    const updated = { ...entry, updatedAt: new Date().toISOString() };
    await set(MIGRATION_JOURNAL_KEY, updated);
  } catch (error) {
    throw new MigrationError({
      code: MigrationErrorCode.migrationJournalCorrupted,
      message: "Impossibile salvare il diario di migrazione.",
      cause: error,
    });
  }
}

/**
 * Elimina il diario di migrazione da IndexedDB.
 */
export async function deleteMigrationJournal(): Promise<void> {
  try {
    await del(MIGRATION_JOURNAL_KEY);
  } catch {
    // Ignora errori di eliminazione del diario
  }
}

/**
 * Transizione di stato del diario. Lancia errore se la transizione non è valida.
 */
export async function transitionJournalStatus(
  entry: MigrationJournalEntry,
  newStatus: MigrationJournalStatus
): Promise<MigrationJournalEntry> {
  if (!isValidTransition(entry.status, newStatus)) {
    throw new MigrationError({
      code: MigrationErrorCode.migrationInvalidStateTransition,
      message: `Transizione non valida: ${entry.status} -> ${newStatus}`,
      recoverable: false,
    });
  }

  return { ...entry, status: newStatus };
}
