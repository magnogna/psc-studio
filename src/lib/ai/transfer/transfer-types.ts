/**
 * Tipi per il trasferimento di proposte approvate nel progetto PSC.
 *
 * Definisce il risultato di un'operazione di trasferimento, lo stato
 * del trasferimento e i possibili errori di conflitto.
 */

export type TransferStatus =
  | "pending"
  | "transferred"
  | "rejected"
  | "conflict"
  | "not-transferable"
  | "failed";

export interface TransferConflict {
  field: string;
  existingValue: unknown;
  proposedValue: unknown;
  reason: string;
}

export interface TransferResult {
  /** Identificativo univoco dell'operazione di trasferimento. */
  transferId: string;
  /** ID della proposta trasferita. */
  proposalId: string;
  /** Tipo di proposta (es. "phase", "risk", "measure"). */
  proposalType: string;
  /** Sezione PSC di destinazione (es. "CollectionLavorazioni"). */
  targetSection: string;
  /** Stato del trasferimento. */
  status: TransferStatus;
  /** Timestamp del trasferimento. */
  transferredAt: string | null;
  /** Conflitti rilevati, se presenti. */
  conflicts: TransferConflict[];
  /** Messaggio di errore, se il trasferimento è fallito. */
  error: string | null;
  /** Se il trasferimento ha creato un duplicato evitato. */
  duplicatePrevented: boolean;
  /** Se i dati del progetto esistente sono stati preservati. */
  existingDataPreserved: boolean;
}

export interface PscTransferConfig {
  /** Sezioni PSC abilitate al trasferimento. */
  allowedSections: string[];
  /** Impedisce il trasferimento di duplicati. */
  preventDuplicates: boolean;
  /** Richiede validazione dei dati target prima del persist. */
  requireValidation: boolean;
}

export const DEFAULT_PSC_TRANSFER_CONFIG: PscTransferConfig = {
  allowedSections: [
    "CollectionLavorazioni",
    "CollectionRischi",
    "CollectionPrevenzioni",
    "CollectionAttrezzi",
    "CollectionMacchine",
  ],
  preventDuplicates: true,
  requireValidation: true,
};

/**
 * Tipi di proposta supportati per il trasferimento nel PSC.
 */
export type TransferableProposalType =
  | "phase"
  | "risk"
  | "measure"
  | "equipment"
  | "interference";

export interface TransferableProposal {
  id: string;
  type: TransferableProposalType;
  status: "approved";
  data: Record<string, unknown>;
  sources?: Array<{
    authority: string;
    title: string;
    url?: string;
    verified: boolean;
  }>;
}
