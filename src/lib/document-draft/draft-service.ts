/**
 * Servizio bozze documenti con integrazione Vault (FASE 4E.1).
 *
 * Gestisce:
 * - Creazione di bozze documentali da dati progetto + mapping
 * - Archiviazione cifrata delle bozze nel Vault (nessuna persistenza in chiaro)
 * - Recupero bozze dal Vault
 * - Tracciamento provenienza e stato
 * - Gestione stati Vault (bloccato, sbloccato, errore storage)
 *
 * Non modifica mai il progetto PSC originale.
 * Non esegue operazioni Vault senza consenso esplicito dell'utente.
 */

import { vaultService } from "@/lib/vault/vault-service";
import { VaultError, VaultErrorCode } from "@/lib/vault/errors";
import type {
  DocumentDraft,
  CreateDraftParams,
  UpdateDraftParams,
  DraftProvenance,
  DraftStatus,
  FieldResult,
  MappingResult,
  DocumentDraftError as DocumentDraftErrorClass,
  VaultOperationResult,
} from "./types";
import { DocumentDraftError } from "./types";

/**
 * Chiave di storage nel Vault per le bozze documenti.
 * Usa il tipo "document-draft" per isolare le bozze dagli altri elementi.
 */
const DRAFT_VAULT_TYPE = "document-draft";

/**
 * Versione dello schema di mapping usato per le bozze.
 */
const MAPPING_SCHEMA_VERSION = "1.0.0";

/**
 * Genera un UUID semplice (senza dipendenze esterne).
 */
function generateId(): string {
  return (
    "draft-" +
    crypto.randomUUID()
  );
}

/**
 * Timestamp corrente in ISO 8601.
 */
function now(): string {
  return new Date().toISOString();
}

/**
 * Servizio bozze documenti.
 */
export class DocumentDraftService {
  /**
   * Crea una nuova bozza documento da dati progetto e mapping.
   * Non salva ancora nel Vault: restituisce la bozza in memoria.
   * L'utente deve chiamare saveDraft() per persisterla.
   *
   * Non modifica il progetto originale.
   */
  createDraft(
    projectId: string,
    projectName: string,
    documentType: string,
    mappingResult: MappingResult,
    sourceSections: any[] = [],
  ): DocumentDraft {
    const id = generateId();
    const timestamp = now();

    const provenance: DraftProvenance = {
      projectId,
      projectName,
      documentType: documentType as any,
      mappingSchemaVersion: MAPPING_SCHEMA_VERSION,
      sourceSections: sourceSections as any,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const draft: DocumentDraft = {
      id,
      provenance,
      status: "draft",
      fields: mappingResult.fields,
      missingRequired: mappingResult.missingRequired,
      vaultStored: false,
    };

    return draft;
  }

  /**
   * Salva una bozza nel Vault (cifrata).
   * Richiede che il Vault sia sbloccato.
   * Non salva bozze incomplete senza consenso esplicito (gestito dal chiamante).
   */
  async saveDraft(draft: DocumentDraft): Promise<VaultOperationResult> {
    try {
      // Verifica che il Vault sia inizializzato e sbloccato
      const status = await vaultService.getStatus();
      if (!status.isInitialized) {
        return {
          success: false,
          error: "Il Vault non è stato inizializzato. Crea prima un Vault.",
          vaultStatus: status,
        };
      }
      if (!status.isUnlocked) {
        return {
          success: false,
          error: "Il Vault è bloccato. Sbloccalo prima di salvare la bozza.",
          vaultStatus: status,
        };
      }

      const draftToSave: DocumentDraft = {
        ...draft,
        updatedAt: now(),
        vaultStored: true,
      };

      await vaultService.storeItem(
        draft.id,
        DRAFT_VAULT_TYPE,
        draftToSave,
        {
          originalSize: JSON.stringify(draftToSave).length,
          mimeType: "application/json",
          documentType: draft.provenance.documentType,
          projectId: draft.provenance.projectId,
          status: draft.status,
        },
      );

      return {
        success: true,
        vaultStatus: status,
      };
    } catch (err) {
      if (err instanceof VaultError) {
        return {
          success: false,
          error: err.message,
          code: err.code as any,
        };
      }
      return {
        success: false,
        error:
          err instanceof Error ? err.message : "Errore sconosciuto durante il salvataggio.",
      };
    }
  }

  /**
   * Recupera una bozza dal Vault.
   * Richiede che il Vault sia sbloccato.
   */
  async getDraft(draftId: string): Promise<VaultOperationResult & { draft?: DocumentDraft }> {
    try {
      const status = await vaultService.getStatus();
      if (!status.isInitialized) {
        return {
          success: false,
          error: "Il Vault non è stato inizializzato.",
          vaultStatus: status,
        };
      }
      if (!status.isUnlocked) {
        return {
          success: false,
          error: "Il Vault è bloccato. Sbloccalo per leggere le bozze.",
          vaultStatus: status,
        };
      }

      const draft = await vaultService.getItem<DocumentDraft>(draftId, DRAFT_VAULT_TYPE);

      return {
        success: true,
        draft,
        vaultStatus: status,
      };
    } catch (err) {
      if (err instanceof VaultError) {
        if (err.code === VaultErrorCode.itemNotFound) {
          return {
            success: false,
            error: "Bozza non trovata.",
          };
        }
        return {
          success: false,
          error: err.message,
        };
      }
      return {
        success: false,
        error:
          err instanceof Error ? err.message : "Errore sconosciuto durante il recupero.",
      };
    }
  }

  /**
   * Elenca tutte le bozze documenti nel Vault.
   */
  async listDrafts(): Promise<VaultOperationResult & { drafts: DocumentDraft[] }> {
    try {
      const status = await vaultService.getStatus();
      if (!status.isInitialized || !status.isUnlocked) {
        return {
          success: false,
          error:
            !status.isInitialized
              ? "Il Vault non è stato inizializzato."
              : "Il Vault è bloccato.",
          vaultStatus: status,
          drafts: [],
        };
      }

      const ids = await vaultService.listItemIds(DRAFT_VAULT_TYPE);
      const drafts: DocumentDraft[] = [];

      for (const id of ids) {
        try {
          const draft = await vaultService.getItem<DocumentDraft>(id, DRAFT_VAULT_TYPE);
          drafts.push(draft);
        } catch {
          // Salta bozze illeggibili
        }
      }

      // Ordina per data di aggiornamento (più recente prima)
      drafts.sort(
        (a, b) =>
          new Date(b.provenance.updatedAt).getTime() -
          new Date(a.provenance.updatedAt).getTime(),
      );

      return {
        success: true,
        drafts,
        vaultStatus: status,
      };
    } catch (err) {
      return {
        success: false,
        error:
          err instanceof Error ? err.message : "Errore durante l'elenco bozze.",
        drafts: [],
      };
    }
  }

  /**
   * Aggiorna una bozza esistente con modifiche utente.
   */
  async updateDraft(draftId: string, updates: UpdateDraftParams): Promise<VaultOperationResult> {
    try {
      const status = await vaultService.getStatus();
      if (!status.isInitialized || !status.isUnlocked) {
        return {
          success: false,
          error:
            !status.isInitialized
              ? "Il Vault non è stato inizializzato."
              : "Il Vault è bloccato.",
          vaultStatus: status,
        };
      }

      const existing = await vaultService.getItem<DocumentDraft>(draftId, DRAFT_VAULT_TYPE);

      const updated: DocumentDraft = {
        ...existing,
        ...updates,
        updatedAt: now(),
        vaultStored: true,
      };

      // Aggiorna i campi specifici
      if (updates.fieldUpdates) {
        for (const field of updated.fields) {
          const newValue = updates.fieldUpdates![field.field.documentField];
          if (newValue !== undefined) {
            field.userValue = newValue;
            field.userModified = true;
          }
        }
      }

      if (updates.status) {
        updated.status = updates.status;
      }

      await vaultService.updateItem(draftId, DRAFT_VAULT_TYPE, updated, {
        originalSize: JSON.stringify(updated).length,
        mimeType: "application/json",
        documentType: updated.provenance.documentType,
        projectId: updated.provenance.projectId,
        status: updated.status,
      });

      return {
        success: true,
        vaultStatus: status,
      };
    } catch (err) {
      if (err instanceof VaultError) {
        if (err.code === VaultErrorCode.itemNotFound) {
          return {
            success: false,
            error: "Bozza non trovata.",
          };
        }
        return {
          success: false,
          error: err.message,
        };
      }
      return {
        success: false,
        error:
          err instanceof Error ? err.message : "Errore sconosciuto durante l'aggiornamento.",
      };
    }
  }

  /**
   * Elimina una bozza dal Vault.
   */
  async deleteDraft(draftId: string): Promise<VaultOperationResult> {
    try {
      const status = await vaultService.getStatus();
      if (!status.isInitialized || !status.isUnlocked) {
        return {
          success: false,
          error:
            !status.isInitialized
              ? "Il Vault non è stato inizializzato."
              : "Il Vault è bloccato.",
          vaultStatus: status,
        };
      }

      await vaultService.deleteItem(draftId, DRAFT_VAULT_TYPE);

      return {
        success: true,
        vaultStatus: status,
      };
    } catch (err) {
      if (err instanceof VaultError) {
        if (err.code === VaultErrorCode.itemNotFound) {
          return {
            success: false,
            error: "Bozza non trovata.",
          };
        }
        return {
          success: false,
          error: err.message,
        };
      }
      return {
        success: false,
        error:
          err instanceof Error ? err.message : "Errore sconosciuto durante l'eliminazione.",
      };
    }
  }

  /**
   * Verifica se il Vault è pronto per operazioni bozze (inizializzato e sbloccato).
   */
  async isVaultReady(): Promise<{ ready: boolean; status?: any; error?: string }> {
    try {
      const status = await vaultService.getStatus();
      if (!status.isInitialized) {
        return { ready: false, status, error: "Vault non inizializzato" };
      }
      if (!status.isUnlocked) {
        return { ready: false, status, error: "Vault bloccato" };
      }
      return { ready: true, status };
    } catch (err) {
      return {
        ready: false,
        error: err instanceof Error ? err.message : "Errore sconosciuto",
      };
    }
  }
}

/**
 * Istanza singleton del servizio bozze documenti.
 */
export const documentDraftService = new DocumentDraftService();

/**
 * Crea una nuova istanza del servizio bozze (per test).
 */
export function createDocumentDraftService(): DocumentDraftService {
  return new DocumentDraftService();
}
