/**
 * Servizio di migrazione sicura dei dati esistenti da IndexedDB al vault cifrato (FASE 4D.3).
 *
 * La migrazione è:
 * - Interruptible: può essere sospesa e ripresa anche dopo chiusura del browser.
 * - Idempotent: può essere eseguita più volte senza duplicare dati.
 * - Traceable: ogni operazione è tracciata nel diario di migrazione persistente.
 * - Verifiable: ogni record migrato è verificato indipendentemente (decrypt(encrypt(source)) === source).
 * - Rollback-capable: i dati originali non sono eliminati finché la migrazione non è verificata e finalizzata.
 * - Consent-based: richiede conferma esplicita dell'utente prima di iniziare e prima della finalizzazione.
 *
 * I dati originali in chiaro NON vengono mai eliminati automaticamente.
 */

import { get, set, del, keys } from "idb-keyval";
import { VaultService, vaultService } from "./vault-service";
import { vaultInitialization } from "./vault-initialization";
import { VaultError, VaultErrorCode } from "./errors";
import {
  VAULT_STORAGE_PREFIX,
  VAULT_KEY_CACHE_KEY,
} from "./constants";
import {
  MIGRATION_JOURNAL_KEY,
  MIGRATION_JOURNAL_FORMAT_VERSION,
  MigrationJournalEntry,
  MigrationJournalStatus,
  createJournalEntry,
  loadMigrationJournal,
  saveMigrationJournal,
  deleteMigrationJournal,
  transitionJournalStatus,
  isValidTransition,
} from "./vault-migration-journal";
import {
  inventory,
  inventorySummary,
  type InventoryRecord,
  type DataClassification,
} from "./vault-migration-inventory";
import {
  createSnapshot,
  loadSnapshot,
  listSnapshots,
  deleteSnapshot,
  verifySnapshotIntegrity,
  type MigrationSnapshotMetadata,
} from "./vault-migration-snapshot";
import {
  verifyRecord,
  verifyMigrationRecords,
  verifyRecordPresence,
  type RecordVerificationResult,
  type MigrationVerificationResult,
} from "./vault-migration-validator";
import {
  MigrationError,
  MigrationErrorCode,
} from "./vault-migration-errors";

/**
 * Chiave IndexedDB per il conteggio degli elementi di migrazione.
 */
const MIGRATION_ITEM_COUNT_KEY = `${VAULT_STORAGE_PREFIX}:migration-item-count`;

/**
 * Tipo di elemento usato per i record migrati nel vault.
 * Ogni record sorgente diventa un elemento cifrato nel vault con questo tipo.
 */
const MIGRATED_ITEM_TYPE = "migrated-record";

/**
 * Stato della migrazione esposto all'UI.
 */
export interface MigrationStatus {
  status: MigrationJournalStatus;
  totalSourceItems: number;
  migratedItems: number;
  failedItems: number;
  skippedItems: number;
  startTime: string | null;
  endTime: string | null;
  lastUpdate: string | null;
  error: { code: string; message: string } | null;
  userConfirmed: boolean;
  userFinalized: boolean;
  currentPhase: string | null;
  currentSourceKey: string | null;
  snapshotId: string | null;
  canResume: boolean;
  canRollback: boolean;
  canFinalize: boolean;
  canStart: boolean;
}

/**
 * Piano di migrazione: cosa verrà migrato e cosa escluso.
 */
export interface MigrationPlan {
  totalKeys: number;
  migrateKeys: string[];
  excludeKeys: string[];
  estimatedItems: number;
  records: InventoryRecord[];
  summary: ReturnType<typeof import("./vault-migration-inventory").inventorySummary>;
}

/**
 * Servizio di migrazione del vault.
 *
 * Gestisce l'intero ciclo di vita della migrazione: inventario, snapshot,
 * migrazione record-by-record, verifica, rollback e finalizzazione.
 */
export class VaultMigrationService {
  private vaultService: VaultService;
  private journal: MigrationJournalEntry | null = null;
  private plan: MigrationPlan | null = null;

  constructor(vaultServiceParam?: VaultService) {
    this.vaultService = vaultServiceParam ?? vaultService;
  }

  // ========================================================================
  // BARRIERA DI INIZIALIZZAZIONE
  // ========================================================================

  /**
   * Verifica che il vault sia stato inizializzato all'avvio.
   * La migrazione non può iniziare prima che l'inizializzazione sia completata.
   */
  private requireInitialization(): void {
    if (!vaultInitialization.isInitialized()) {
      throw new VaultError({
        code: VaultErrorCode.vaultNotInitialized,
        message: "Il vault deve essere inizializzato all'avvio prima di avviare la migrazione.",
        recoverable: false,
      });
    }
  }

  /**
   * Verifica che il vault sia sbloccato.
   * Le operazioni di migrazione richiedono la chiave del vault in memoria.
   */
  private requireUnlocked(): void {
    if (!this.vaultService.isVaultUnlocked()) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationVaultLocked,
        message: "Il vault deve essere sbloccato per eseguire operazioni di migrazione.",
        recoverable: true,
      });
    }
  }

  // ========================================================================
  // DIARIO DI MIGRAZIONE
  // ========================================================================

  /**
   * Carica il diario di migrazione esistente, se presente.
   */
  async loadJournal(): Promise<MigrationJournalEntry | null> {
    this.journal = await loadMigrationJournal();
    return this.journal;
  }

  /**
   * Restituisce il diario corrente in memoria.
   */
  getJournal(): MigrationJournalEntry | null {
    return this.journal;
  }

  // ========================================================================
  // INVENTARIO
  // ========================================================================

  /**
   * Esegue l'inventario completo di IndexedDB e classifica ogni chiave.
   *
   * Il metodo è idempotente: può essere chiamato più volte.
   * Non modifica alcun dato.
   */
  async inventory(): Promise<MigrationPlan> {
    this.requireInitialization();

    const result = await inventory();

    this.plan = {
      totalKeys: result.totalKeys,
      migrateKeys: result.migrateKeys,
      excludeKeys: result.excludeKeys,
      estimatedItems: result.estimatedItems,
      records: result.records,
      summary: inventorySummary(result),
    };

    // Crea o aggiorna il diario con stato inventory-complete
    if (!this.journal) {
      this.journal = createJournalEntry(
        crypto.randomUUID(),
        "indexeddb",
        "indexeddb",
        `${VAULT_STORAGE_PREFIX}:item:${MIGRATED_ITEM_TYPE}:`
      );
    }
    this.journal = await transitionJournalStatus(this.journal, "inventory-complete");
    this.journal.phase = "inventory";
    this.journal.totalSourceItems = result.estimatedItems;
    await saveMigrationJournal(this.journal);

    return this.plan;
  }

  /**
   * Restituisce il piano di migrazione corrente.
   */
  getPlan(): MigrationPlan | null {
    return this.plan;
  }

  // ========================================================================
  // SNAPSHOT PRE-MIGRAZIONE
  // ========================================================================

  /**
   * Crea uno snapshot cifrato di tutti i dati sorgente prima della migrazione.
   * Lo snapshot permette il rollback e il recupero in caso di interruzione.
   *
   * Deve essere chiamato dopo l'inventario e prima della migrazione.
   */
  async createSnapshot(): Promise<MigrationSnapshotMetadata> {
    this.requireInitialization();
    this.requireUnlocked();

    if (!this.plan) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Eseguire l'inventario prima di creare lo snapshot.",
        recoverable: true,
      });
    }

    if (this.journal && this.journal.status === "snapshot-created") {
      // Snapshot già esistente: verifica integrità e restituisce
      const existing = this.journal.snapshotId
        ? await loadSnapshot(this.vaultService, this.journal.snapshotId)
        : null;
      if (existing && (await verifySnapshotIntegrity(this.vaultService, existing))) {
        return this.journal.snapshotMetadata;
      }
      // Snapshot corrotto: ne creiamo uno nuovo
    }

    const migrateRecords = this.plan.records.filter((r) => r.shouldMigrate);
    const metadata = await createSnapshot(this.vaultService, migrateRecords);

    // Aggiorna o crea il diario
    if (!this.journal) {
      this.journal = createJournalEntry(
        crypto.randomUUID(),
        "indexeddb",
        "indexeddb",
        `${VAULT_STORAGE_PREFIX}:item:${MIGRATED_ITEM_TYPE}:`
      );
    }

    this.journal = await transitionJournalStatus(this.journal, "snapshot-created");
    this.journal.snapshotId = metadata.id;
    this.journal.totalSourceItems = this.plan.estimatedItems;
    this.journal.phase = "snapshot";
    await saveMigrationJournal(this.journal);

    return metadata;
  }

  /**
   * Restituisce i metadati dello snapshot corrente, se presente.
   */
  getSnapshotMetadata(): MigrationSnapshotMetadata | null {
    if (!this.journal || !this.journal.snapshotId) return null;
    // I metadati completi sono disponibili solo caricando lo snapshot dal vault.
    // Restituiamo un riferimento leggero.
    return {
      id: this.journal.snapshotId,
      formatVersion: MIGRATION_JOURNAL_FORMAT_VERSION,
      sourceDatabase: this.journal.sourceDatabase,
      createdAt: this.journal.startedAt,
      totalKeys: 0,
      migratedKeys: [],
      excludedKeys: [],
      itemCountByClassification: {} as Record<DataClassification, number>,
      totalSizeBytes: 0,
      integrityDigest: "",
      vaultItemId: this.journal.snapshotId,
    };
  }

  // ========================================================================
  // CONSENSO UTENTE
  // ========================================================================

  /**
   * Registra il consenso esplicito dell'utente per avviare la migrazione.
   * Richiesto prima che la migrazione possa iniziare.
   */
  async confirmUserConsent(): Promise<void> {
    this.requireInitialization();
    this.requireUnlocked();

    if (!this.journal) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Creare lo snapshot prima di confermare la migrazione.",
        recoverable: true,
      });
    }

    if (this.journal.status !== "snapshot-created") {
      throw new MigrationError({
        code: MigrationErrorCode.migrationInvalidStateTransition,
        message: `Impossibile confermare dallo stato: ${this.journal.status}`,
        recoverable: false,
      });
    }

    this.journal = await transitionJournalStatus(this.journal, "awaiting-confirmation");
    this.journal = await transitionJournalStatus(this.journal, "migrating");
    this.journal.userConfirmedAt = new Date().toISOString();
    this.journal.phase = "migrating";
    await saveMigrationJournal(this.journal);
  }

  // ========================================================================
  // MIGRAZIONE RECORD-BY-RECORD
  // ========================================================================

  /**
   * Esegue la migrazione dei record classificati.
   * I record vengono migrati uno alla volta con verifica immediata.
   * Il metodo è idempotente: i record già migrati vengono saltati.
   *
   * Può essere interrotto in qualsiasi momento: lo stato è persistito nel diario.
   */
  async migrate(): Promise<{
    success: boolean;
    migratedItems: number;
    failedItems: number;
    skippedItems: number;
    error: string | null;
  }> {
    this.requireInitialization();
    this.requireUnlocked();

    if (!this.journal) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Inizializzare il diario di migrazione prima di eseguire la migrazione.",
        recoverable: true,
      });
    }

    if (this.journal.status === "migrating" && this.journal.completedKeys.length > 0) {
      // Ripresa: i record già completati vengono saltati
      // Continua da dove eravamo rimasti
    } else if (this.journal.status !== "migrating" && this.journal.status !== "verification-pending") {
      throw new MigrationError({
        code: MigrationErrorCode.migrationInvalidStateTransition,
        message: `Impossibile migrare dallo stato: ${this.journal.status}`,
        recoverable: false,
      });
    }

    if (!this.plan) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Eseguire l'inventario prima di migrare.",
        recoverable: true,
      });
    }

    // Se già in verification-pending, tutti i record sono già stati migrati
    // (esecuzione idempotente: restituisce successo senza duplicare)
    if (this.journal.status === "verification-pending") {
      return {
        success: true,
        migratedItems: this.journal.migratedItems,
        failedItems: this.journal.failedKeys.length,
        skippedItems: this.journal.skippedKeys.length,
        error: null,
      };
    }

    const keysToMigrate = this.plan.migrateKeys.filter(
      (k) => !this.journal!.completedKeys.includes(k)
    );

    let migratedItems = this.journal.migratedItems;
    let failedItems = this.journal.failedKeys.length;
    let skippedItems = this.journal.skippedKeys.length;

    for (const key of keysToMigrate) {
      // Aggiorna il record corrente nel diario
      this.journal.currentSourceKey = key;
      this.journal.phase = "migrating";
      await saveMigrationJournal(this.journal);

      try {
        const value = await get(key);

        if (value === null || value === undefined) {
          this.journal.skippedKeys.push(key);
          skippedItems++;
          await saveMigrationJournal(this.journal);
          continue;
        }

        // Determina il tipo basato sulla chiave
        let type: string;
        if (key === "certus-archive") type = "archive";
        else if (key === "certus-archive-files") type = "archive-files";
        else if (key === "dsf2-draft") type = "draft";
        else type = "generic";

        // Cifra e memorizza nel vault
        await this.vaultService.storeItem(key, type, value, {
          originalKey: key,
          originalType: type,
          migratedFrom: "IndexedDB",
          migratedAt: new Date().toISOString(),
        });

        // Verifica immediata: leggi indietro e decifra
        const decrypted = await this.vaultService.getItem<unknown>(key, type);
        if (!canonicalEqual(decrypted, value)) {
          throw new MigrationError({
            code: MigrationErrorCode.migrationVerificationFailed,
            message: `Verifica fallita per la chiave: ${key}`,
            sourceKey: key,
            recoverable: true,
          });
        }

        // Segna come completato
        this.journal.completedKeys.push(key);
        this.journal.migratedItems = migratedItems + 1;
        migratedItems++;
        this.journal.currentSourceKey = null;
        await saveMigrationJournal(this.journal);
      } catch (error) {
        failedItems++;
        this.journal.failedKeys.push({
          key,
          error: error instanceof Error ? error.message : String(error),
          at: new Date().toISOString(),
        });
        this.journal.currentSourceKey = null;
        await saveMigrationJournal(this.journal);
        // Continua con il prossimo record
      }
    }

    // Determina lo stato finale
    if (failedItems > 0) {
      this.journal = await transitionJournalStatus(this.journal, "verification-failed");
      this.journal.phase = "verification";
      await saveMigrationJournal(this.journal);

      return {
        success: false,
        migratedItems,
        failedItems,
        skippedItems,
        error: `${failedItems} record non migrati correttamente`,
      };
    }

    this.journal = await transitionJournalStatus(this.journal, "verification-pending");
    this.journal.phase = "verification";
    await saveMigrationJournal(this.journal);

    return {
      success: true,
      migratedItems,
      failedItems: 0,
      skippedItems,
      error: null,
    };
  }

  // ========================================================================
  // VERIFICA
  // ========================================================================

  /**
   * Esegue la verifica completa di tutti i record migrati.
   * Legge i dati da origine e destinazione e li confronta indipendentemente.
   */
  async verify(): Promise<MigrationVerificationResult> {
    this.requireInitialization();
    this.requireUnlocked();

    if (!this.journal) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Diario di migrazione non trovato.",
        recoverable: true,
      });
    }

    if (!this.plan) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Piano di migrazione non trovato. Eseguire l'inventario.",
        recoverable: true,
      });
    }

    this.journal.phase = "verification";
    await saveMigrationJournal(this.journal);

    // Prepara i record per la verifica: legge i valori sorgente
    const recordsForVerification = await Promise.all(
      this.plan.migrateKeys.map(async (key) => {
        const value = await get(key);
        let type: string;
        if (key === "certus-archive") type = "archive";
        else if (key === "certus-archive-files") type = "archive-files";
        else if (key === "dsf2-draft") type = "draft";
        else type = "generic";
        return { key, value, type };
      })
    );

    // Verifica ogni record individualmente (presenza + contenuto)
    const verification = await verifyMigrationRecords(
      this.vaultService,
      recordsForVerification
    );

    // Aggiorna il diario con i risultati
    this.journal.verification = {
      totalItems: verification.totalItems,
      verifiedItems: verification.verifiedItems,
      failedItems: verification.failedItems,
      completedAt: new Date().toISOString(),
      errors: verification.records
        .filter((r) => !r.verified)
        .map((r) => `Chiave ${r.key}: ${r.error ?? "verifica fallita"}`),
    };

    if (verification.allVerified) {
      this.journal = await transitionJournalStatus(this.journal, "verified");
      this.journal = await transitionJournalStatus(this.journal, "awaiting-finalization");
      this.journal.phase = null;
    } else {
      this.journal = await transitionJournalStatus(this.journal, "verification-failed");
    }

    await saveMigrationJournal(this.journal);

    return verification;
  }

  // ========================================================================
  // ROLLBACK
  // ========================================================================

  /**
   * Esegue il rollback della migrazione.
   * Rimuove solo i record migrati dal vault, preservando i dati originali.
   * I record del vault pre-esistenti non vengono toccati.
   */
  async rollback(): Promise<{
    success: boolean;
    removedItems: number;
    failedItems: number;
    error: string | null;
  }> {
    this.requireInitialization();
    this.requireUnlocked();

    if (!this.journal) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Diario di migrazione non trovato.",
        recoverable: true,
      });
    }

    if (this.journal.status !== "migrating" &&
        this.journal.status !== "verification-pending" &&
        this.journal.status !== "verification-failed" &&
        this.journal.status !== "awaiting-finalization" &&
        this.journal.status !== "paused") {
      throw new MigrationError({
        code: MigrationErrorCode.migrationInvalidStateTransition,
        message: `Impossibile eseguire il rollback dallo stato: ${this.journal.status}`,
        recoverable: false,
      });
    }

    this.journal = await transitionJournalStatus(this.journal, "rollback-in-progress");
    this.journal.phase = "rollback";
    await saveMigrationJournal(this.journal);

    let removedItems = 0;
    let failedItems = 0;

    // Rimuove solo i record migrati dal vault
    for (const key of this.journal.completedKeys) {
      try {
        // Determina il tipo per la chiave di storage
        let type: string;
        if (key === "certus-archive") type = "archive";
        else if (key === "certus-archive-files") type = "archive-files";
        else if (key === "dsf2-draft") type = "draft";
        else type = "generic";

        await this.vaultService.deleteItem(key, type);
        removedItems++;
      } catch {
        failedItems++;
      }
    }

    // Rimuove lo snapshot se presente
    if (this.journal.snapshotId) {
      try {
        await deleteSnapshot(this.vaultService, this.journal.snapshotId);
      } catch {
        // Ignora errori di eliminazione dello snapshot
      }
    }

    // Elimina il diario di migrazione
    await deleteMigrationJournal();
    this.journal = null;

    return {
      success: failedItems === 0,
      removedItems,
      failedItems,
      error: failedItems > 0 ? `${failedItems} record non rimossi durante il rollback` : null,
    };
  }

  // ========================================================================
  // FINALIZAZIONE
  // ========================================================================

  /**
   * Finalizza la migrazione dopo verifica riuscita.
   * Richiede conferma esplicita dell'utente.
   *
   * NOTA: I dati originali NON vengono eliminati. Questa operazione
   * segna la migrazione come completata e preserva lo snapshot.
   */
  async finalize(userConfirmed: boolean = false): Promise<{
    success: boolean;
    message: string;
  }> {
    this.requireInitialization();

    if (!this.journal) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationNotInitialized,
        message: "Diario di migrazione non trovato.",
        recoverable: true,
      });
    }

    if (this.journal.status !== "awaiting-finalization") {
      throw new MigrationError({
        code: MigrationErrorCode.migrationInvalidStateTransition,
        message: `Impossibile finalizzare dallo stato: ${this.journal.status}`,
        recoverable: false,
      });
    }

    if (!userConfirmed) {
      throw new MigrationError({
        code: MigrationErrorCode.migrationUserConfirmationRequired,
        message: "È richiesta la conferma esplicita dell'utente per finalizzare la migrazione.",
        recoverable: true,
      });
    }

    this.journal = await transitionJournalStatus(this.journal, "finalized");
    this.journal.userFinalizedAt = new Date().toISOString();
    this.journal.phase = null;
    await saveMigrationJournal(this.journal);

    return {
      success: true,
      message: "Migrazione finalizzata. I dati originali rimangono preservati.",
    };
  }

  // ========================================================================
  // STATO
  // ========================================================================

  /**
   * Restituisce lo stato attuale della migrazione per l'UI.
   */
  getStatus(): MigrationStatus {
    if (!this.journal) {
      return {
        status: "not-started",
        totalSourceItems: 0,
        migratedItems: 0,
        failedItems: 0,
        skippedItems: 0,
        startTime: null,
        endTime: null,
        lastUpdate: null,
        error: null,
        userConfirmed: false,
        userFinalized: false,
        currentPhase: null,
        currentSourceKey: null,
        snapshotId: null,
        canResume: false,
        canRollback: false,
        canFinalize: false,
        canStart: true,
      };
    }

    const status = this.journal.status;
    const canResume = status === "paused" || status === "failed" || status === "verification-failed";
    const canRollback = status === "migrating" || status === "verification-failed" ||
      status === "awaiting-finalization" || status === "paused";
    const canFinalize = status === "awaiting-finalization";
    const canStart = status === "not-started" || status === "rolled-back" || status === "failed";

    return {
      status,
      totalSourceItems: this.journal.totalSourceItems,
      migratedItems: this.journal.migratedItems,
      failedItems: this.journal.failedKeys.length,
      skippedItems: this.journal.skippedKeys.length,
      startTime: this.journal.startedAt,
      endTime: this.journal.updatedAt,
      lastUpdate: this.journal.updatedAt,
      error: this.journal.error
        ? { code: this.journal.error.code, message: this.journal.error.message }
        : null,
      userConfirmed: !!this.journal.userConfirmedAt,
      userFinalized: !!this.journal.userFinalizedAt,
      currentPhase: this.journal.phase,
      currentSourceKey: this.journal.currentSourceKey,
      snapshotId: this.journal.snapshotId,
      canResume,
      canRollback,
      canFinalize,
      canStart,
    };
  }

  /**
   * Mette in pausa la migrazione.
   */
  async pause(): Promise<void> {
    if (!this.journal || this.journal.status !== "migrating") {
      throw new MigrationError({
        code: MigrationErrorCode.migrationInvalidStateTransition,
        message: "Impossibile mettere in pausa: la migrazione non è in corso.",
        recoverable: true,
      });
    }

    this.journal = await transitionJournalStatus(this.journal, "paused");
    this.journal.phase = null;
    this.journal.currentSourceKey = null;
    await saveMigrationJournal(this.journal);
  }

  /**
   * Riprende una migrazione in pausa.
   */
  async resume(): Promise<void> {
    this.requireInitialization();
    this.requireUnlocked();

    if (!this.journal || this.journal.status !== "paused") {
      throw new MigrationError({
        code: MigrationErrorCode.migrationInvalidStateTransition,
        message: "Impossibile riprendere: la migrazione non è in pausa.",
        recoverable: true,
      });
    }

    await this.migrate();
  }

  /**
   * Resetta lo stato di migrazione (solo per test o dopo rollback).
   */
  reset(): void {
    this.journal = null;
    this.plan = null;
  }
}

/**
 * Istanza singleton del servizio di migrazione.
 */
export const vaultMigration = new VaultMigrationService();

/**
 * Funzione di confronto canonico (esportata per i test).
 */
function canonicalEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;

  if (a instanceof ArrayBuffer || b instanceof ArrayBuffer) {
    const ba = a instanceof ArrayBuffer ? new Uint8Array(a) : a;
    const bb = b instanceof ArrayBuffer ? new Uint8Array(b) : b;
    if (!(ba instanceof Uint8Array) || !(bb instanceof Uint8Array)) return false;
    if (ba.length !== bb.length) return false;
    for (let i = 0; i < ba.length; i++) {
      if (ba[i] !== bb[i]) return false;
    }
    return true;
  }

  if (typeof a === "object" && typeof b === "object") {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }

  return String(a) === String(b);
}
