/**
 * Tipi per il trasferimento di proposte approvate nel progetto PSC.
 *
 * Definisce il risultato di un'operazione di trasferimento, lo stato
 * del trasferimento, i conflitti e le relazioni genitore-figlio del modello DSF2.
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
  /** ID dell'elemento DSF2 creato, se il trasferimento è riuscito. */
  createdElementId: string | null;
  /** ID dell'elemento genitore, se applicabile. */
  parentElementId: string | null;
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
  /** Se la struttura risultante è stata verificata dopo il mutamento. */
  structureVerified: boolean;
}

export interface PscTransferConfig {
  /** Sezioni PSC abilitate al trasferimento. */
  allowedSections: string[];
  /** Impedisce il trasferimento di duplicati. */
  preventDuplicates: boolean;
  /** Richiede validazione dei dati target prima del persist. */
  requireValidation: boolean;
  /** Verifica la struttura risultante dopo ogni mutamento. */
  verifyStructure: boolean;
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
  verifyStructure: true,
};

/**
 * Codici Tipo (Tp) degli elementi DSF2, estratti dal modello dati esistente
 * (fixture di test e codice dell'applicazione).
 */
export const DSF2_TYPE_CODES: Record<string, string> = {
  /** Fase lavorativa (ItemLavorazione) */
  phase: "31",
  /** Lavoratore (ItemLavoratore) */
  worker: "32",
  /** Rischio (ItemRischio) */
  risk: "12",
};

/**
 * Sezioni DSF2 mappate ai tipi di proposta supportati.
 */
export const PROPOSAL_SECTIONS: Record<string, string> = {
  phase: "CollectionLavorazioni",
  risk: "CollectionRischi",
  measure: "CollectionPrevenzioni",
  equipment: "CollectionAttrezzi",
  interference: "CollectionInterferenze",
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

/**
 * Proposta trasferibile con informazioni di relazione genitore-figlio.
 */
export interface TransferableProposal {
  id: string;
  type: TransferableProposalType;
  status: "approved";
  data: Record<string, unknown>;
  /** ID DSF2 dell'elemento genitore (opzionale, per fasi è la cartella/root). */
  parentId?: string;
  /** Codice Tipo (Tp) dell'elemento genitore (opzionale). */
  parentTp?: string;
  sources?: Array<{
    authority: string;
    title: string;
    url?: string;
    verified: boolean;
  }>;
}

/**
 * Tipi di relazione genitore-figlio supportati dal modello DSF2.
 * Le relazioni sono determinate dal codice esistente (risks.ts, insert.ts).
 */
export interface ParentChildRelation {
  /** Tipo dell'elemento figlio. */
  childType: string;
  /** Codice Tipo (Tp) del figlio. */
  childTp: string;
  /** Tipo dell'elemento genitore. */
  parentType: string;
  /** Codice Tipo (Tp) del genitore. */
  parentTp: string;
  /** Sezione DSF2 in cui risiede il figlio. */
  childSection: string;
  /** Sezione DSF2 in cui risiede il genitore. */
  parentSection: string;
  /** Se la relazione è obbligatoria (il figlio non può esistere senza genitore). */
  required: boolean;
}

/**
 * Mappa delle relazioni genitore-figlio supportate, estratta dal modello DSF2 esistente.
 *
 * Evidenze:
 * - Fixture test: CollectionLavorazioni contiene ItemLavorazione (Tp="31") con IdPrnt/TpPrnt
 * - Fixture test: CollectionLavoratori contiene ItemLavoratore (Tp="32") con IdPrnt/TpPrnt verso fase (Tp="31")
 * - Fixture test: CollectionRischi contiene ItemRischio (Tp="12") con IdPrnt/TpPrnt verso lavoratore (Tp="32")
 * - risks.ts PARENT_TAGS: CollectionRischi può avere genitori in CollectionLavorazioni, CollectionLavoratori, CollectionAttrezzi, CollectionMacchine, AreaCantiere, CollectionOrganizCnt
 */
export const SUPPORTED_RELATIONS: ParentChildRelation[] = [
  {
    childType: "phase",
    childTp: "31",
    parentType: "folder",
    parentTp: "31",
    childSection: "CollectionLavorazioni",
    parentSection: "CollectionLavorazioni",
    required: false,
  },
  {
    childType: "risk",
    childTp: "12",
    parentType: "worker",
    parentTp: "32",
    childSection: "CollectionRischi",
    parentSection: "CollectionLavoratori",
    required: false,
  },
  {
    childType: "risk",
    childTp: "12",
    parentType: "phase",
    parentTp: "31",
    childSection: "CollectionRischi",
    parentSection: "CollectionLavorazioni",
    required: false,
  },
];

/**
 * Tipi di proposta che hanno un modello DSF2 verificato (fixture + codice esistente).
 * Gli altri tipi (measure, equipment, interference) non hanno evidenza di struttura
 * DSF2 nel codice esistente e sono documentati come non supportati.
 */
export const VERIFIED_TRANSFERABLE_TYPES: TransferableProposalType[] = ["phase", "risk"];
