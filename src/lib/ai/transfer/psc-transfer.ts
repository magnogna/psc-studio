/**
 * Servizio di trasferimento proposte AI nel progetto PSC.
 *
 * Trasferisce proposte approvate nelle sezioni appropriate del documento
 * DSF2 aperto, con validazione dei dati, rilevamento conflitti e
 * prevenzione duplicati. Non modifica mai dati esistenti senza consenso
 * esplicito e non sovrascrive contenuti del progetto.
 */

import type { Proposal } from "../proposals/proposal-types";
import {
  TransferResult,
  TransferStatus,
  TransferConflict,
  PscTransferConfig,
  DEFAULT_PSC_TRANSFER_CONFIG,
  TransferableProposalType,
} from "./transfer-types";
import { getDoc, mutate, sectionByTag } from "@/lib/dsf2/store";
import { parseSectionXml } from "@/lib/dsf2/xml";
import { AIError } from "../errors/ai-errors";

/**
 * Genera un ID numerico univoco per un nuovo elemento DSF2.
 * Gli ID DSF2 sono numerici; questa funzione genera un valore
 * basato sul timestamp per evitare collisioni nella sessione corrente.
 */
let nextDsf2Id = 100000;

function generateDsf2Id(): number {
  return nextDsf2Id++;
}

/**
 * Schemi di validazione per i dati di proposta per ogni tipo trasferibile.
 * Verifica che i campi richiesti siano presenti prima del trasferimento.
 */
const proposalDataSchemas: Record<TransferableProposalType, (data: unknown) => string[]> = {
  phase: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta fase mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta fase");
    }
    return errors;
  },
  risk: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta rischio mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta rischio");
    }
    return errors;
  },
  measure: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta misura mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta misura");
    }
    return errors;
  },
  equipment: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta attrezzatura mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta attrezzatura");
    }
    return errors;
  },
  interference: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta interferenza mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta interferenza");
    }
    return errors;
  },
};

/**
 * Mappa il tipo di proposta alla sezione DSF2 di destinazione.
 */
const proposalTypeToSection: Record<TransferableProposalType, string> = {
  phase: "CollectionLavorazioni",
  risk: "CollectionRischi",
  measure: "CollectionPrevenzioni",
  equipment: "CollectionAttrezzi",
  interference: "CollectionInterferenze",
};

/**
 * Mappa il tipo di proposta al tag dell'elemento XML DSF2.
 */
const proposalTypeToElementTag: Record<TransferableProposalType, string> = {
  phase: "ItemLavorazione",
  risk: "ItemRischio",
  measure: "ItemPrevenzione",
  equipment: "ItemAttrezzo",
  interference: "ItemInterferenza",
};

/**
 * Crea un elemento XML per una proposta di fase.
 */
function createPhaseElement(data: Record<string, unknown>): Element {
  const el = document.createElement("ItemLavorazione");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", "1");
  el.setAttribute("IdND", String(generateDsf2Id()));
  el.setAttribute("TpPrnt", "0");
  el.setAttribute("IdPrnt", "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("DesAttivita", String(data.description ?? ""));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea un elemento XML per una proposta di rischio.
 */
function createRiskElement(data: Record<string, unknown>): Element {
  const el = document.createElement("ItemRischio");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", "2");
  el.setAttribute("IdND", String(generateDsf2Id()));
  el.setAttribute("TpPrnt", "0");
  el.setAttribute("IdPrnt", "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("Descrizione", String(data.description ?? ""));
  const prob = Number(data.probability ?? 1);
  const sev = Number(data.severity ?? 1);
  el.setAttribute("DannoPro", String(Math.max(1, Math.min(4, prob))));
  el.setAttribute("DannoEnt", String(Math.max(1, Math.min(4, sev))));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea un elemento XML per una proposta di misura.
 */
function createMeasureElement(data: Record<string, unknown>): Element {
  const el = document.createElement("ItemPrevenzione");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", "3");
  el.setAttribute("IdND", String(generateDsf2Id()));
  el.setAttribute("TpPrnt", "0");
  el.setAttribute("IdPrnt", "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("DesAttivita", String(data.description ?? ""));
  el.setAttribute("Tipo", String(data.type ?? "organizzativa"));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea un elemento XML per una proposta di attrezzatura.
 */
function createEquipmentElement(data: Record<string, unknown>): Element {
  const el = document.createElement("ItemAttrezzo");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", "4");
  el.setAttribute("IdND", String(generateDsf2Id()));
  el.setAttribute("TpPrnt", "0");
  el.setAttribute("IdPrnt", "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("Categoria", String(data.category ?? "attrezzatura"));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea un elemento XML per una proposta di interferenza.
 */
function createInterferenceElement(data: Record<string, unknown>): Element {
  const el = document.createElement("ItemInterferenza");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", "5");
  el.setAttribute("IdND", String(generateDsf2Id()));
  el.setAttribute("TpPrnt", "0");
  el.setAttribute("IdPrnt", "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("Descrizione", String(data.description ?? ""));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea l'elemento XML DSF2 appropriato per il tipo di proposta.
 */
function createElementForProposal(type: TransferableProposalType, data: Record<string, unknown>): Element {
  switch (type) {
    case "phase":
      return createPhaseElement(data);
    case "risk":
      return createRiskElement(data);
    case "measure":
      return createMeasureElement(data);
    case "equipment":
      return createEquipmentElement(data);
    case "interference":
      return createInterferenceElement(data);
    default:
      throw new AIError({
        code: "unsupported-proposal-type",
        message: `Tipo di proposta non supportato per il trasferimento: ${type}`,
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
  }
}

/**
 * Verifica se esiste già un elemento con lo stesso titolo nella sezione target.
 * Usato per il rilevamento di duplicati.
 */
function findExistingByTitle(sectionId: number, tagName: string, title: string): Element | null {
  const root = getDoc(sectionId);
  if (!root) return null;
  const items = Array.from(root.querySelectorAll(tagName));
  return items.find((el) => el.getAttribute("Titolo") === title) ?? null;
}

/**
 * Servizio di trasferimento proposte PSC.
 */
export class PscTransferService {
  private config: PscTransferConfig;
  private transfers: Map<string, TransferResult> = new Map();
  private listeners: Set<(results: Map<string, TransferResult>) => void> = new Set();

  constructor(config: Partial<PscTransferConfig> = {}) {
    this.config = { ...DEFAULT_PSC_TRANSFER_CONFIG, ...config };
  }

  /**
   * Restituisce la configurazione corrente.
   */
  getConfig(): PscTransferConfig {
    return { ...this.config };
  }

  /**
   * Aggiorna la configurazione.
   */
  updateConfig(config: Partial<PscTransferConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Verifica se una proposta può essere trasferita.
   * La proposta deve essere nello stato "approved" e di un tipo supportato.
   */
  canTransfer(proposal: Proposal): { allowed: boolean; reason: string | null } {
    if (proposal.status !== "approved") {
      return {
        allowed: false,
        reason: `Impossibile trasferire proposta nello stato "${proposal.status}". Richiesto stato "approved".`,
      };
    }

    const type = proposal.type as TransferableProposalType;
    if (!proposalTypeToSection[type]) {
      return {
        allowed: false,
        reason: `Tipo di proposta "${proposal.type}" non trasferibile nel PSC.`,
      };
    }

    const sectionTag = proposalTypeToSection[type];
    if (!this.config.allowedSections.includes(sectionTag)) {
      return {
        allowed: false,
        reason: `Sezione di destinazione "${sectionTag}" non abilitata per il trasferimento.`,
      };
    }

    // Valida i dati della proposta
    const schemaValidator = proposalDataSchemas[type];
    if (schemaValidator) {
      const errors = schemaValidator(proposal.data);
      if (errors.length > 0) {
        return {
          allowed: false,
          reason: `Dati proposta non validi: ${errors.join("; ")}`,
        };
      }
    }

    return { allowed: true, reason: null };
  }

  /**
   * Rileva conflitti tra la proposta e i dati esistenti nel PSC.
   */
  detectConflicts(proposal: Proposal): TransferConflict[] {
    const type = proposal.type as TransferableProposalType;
    const sectionTag = proposalTypeToSection[type];
    const elementTag = proposalTypeToElementTag[type];

    const section = getDocByTag(sectionTag);
    if (!section) return [];

    const title = String((proposal.data as Record<string, unknown>)?.name ?? "");
    if (!title) return [];

    const existing = findExistingByTitle(section.id, elementTag, title);
    if (!existing) return [];

    return [
      {
        field: "name",
        existingValue: existing.getAttribute("Titolo"),
        proposedValue: title,
        reason: `Esiste già un elemento con il titolo "${title}" nella sezione ${sectionTag}.`,
      },
    ];
  }

  /**
   * Trasferisce una proposta approvata nel progetto PSC.
   *
   * La proposta deve essere nello stato "approved". Il trasferimento:
   * - Valida i dati della proposta
   * - Rileva conflitti con dati esistenti
   * - Crea l'elemento XML nella sezione DSF2 appropriata
   * - Applica la modifica tramite mutate()
   * - Restituisce un risultato dettagliato
   */
  transferProposal(proposal: Proposal): TransferResult {
    const transferId = crypto.randomUUID();
    const now = new Date().toISOString();

    // Verifica che la proposta sia approvata
    const check = this.canTransfer(proposal);
    if (!check.allowed) {
      const result: TransferResult = {
        transferId,
        proposalId: proposal.id,
        proposalType: proposal.type,
        targetSection: "",
        status: "rejected",
        transferredAt: null,
        conflicts: [],
        error: check.reason,
        duplicatePrevented: false,
        existingDataPreserved: true,
      };
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    const type = proposal.type as TransferableProposalType;
    const sectionTag = proposalTypeToSection[type];
    const elementTag = proposalTypeToElementTag[type];

    // Rileva conflitti
    const conflicts = this.detectConflicts(proposal);

    // Se ci sono conflitti e i duplicati sono prevenuti, blocca il trasferimento
    if (conflicts.length > 0 && this.config.preventDuplicates) {
      const result: TransferResult = {
        transferId,
        proposalId: proposal.id,
        proposalType: type,
        targetSection: sectionTag,
        status: "conflict",
        transferredAt: null,
        conflicts,
        error: `Trasferimento bloccato: ${conflicts.length} conflitto(i) rilevato(i).`,
        duplicatePrevented: true,
        existingDataPreserved: true,
      };
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    // Trova o crea la sezione di destinazione
    const section = getDocByTag(sectionTag);
    if (!section) {
      const result: TransferResult = {
        transferId,
        proposalId: proposal.id,
        proposalType: type,
        targetSection: sectionTag,
        status: "failed",
        transferredAt: null,
        conflicts,
        error: `Sezione PSC "${sectionTag}" non trovata nel documento aperto.`,
        duplicatePrevented: false,
        existingDataPreserved: true,
      };
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    // Valida i dati della proposta
    const schemaValidator = proposalDataSchemas[type];
    if (schemaValidator && this.config.requireValidation) {
      const errors = schemaValidator(proposal.data);
      if (errors.length > 0) {
        const result: TransferResult = {
          transferId,
          proposalId: proposal.id,
          proposalType: type,
          targetSection: sectionTag,
          status: "failed",
          transferredAt: null,
          conflicts,
          error: `Dati proposta non validi: ${errors.join("; ")}`,
          duplicatePrevented: false,
          existingDataPreserved: true,
        };
        this.transfers.set(transferId, result);
        this.notify();
        return result;
      }
    }

    // Applica il trasferimento: crea l'elemento XML nella sezione DSF2
    try {
      const data = proposal.data as Record<string, unknown>;
      const el = createElementForProposal(type, data);

      mutate(section.id, () => {
        const root = getDoc(section.id);
        if (!root) throw new Error(`Impossibile accedere alla sezione ${section.id}`);
        const firstChild = root.firstElementChild;
        if (firstChild) {
          firstChild.appendChild(el);
        } else {
          root.appendChild(el);
        }
      });

      const result: TransferResult = {
        transferId,
        proposalId: proposal.id,
        proposalType: type,
        targetSection: sectionTag,
        status: "transferred",
        transferredAt: now,
        conflicts,
        error: null,
        duplicatePrevented: false,
        existingDataPreserved: true,
      };
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    } catch (e) {
      const result: TransferResult = {
        transferId,
        proposalId: proposal.id,
        proposalType: type,
        targetSection: sectionTag,
        status: "failed",
        transferredAt: null,
        conflicts,
        error: e instanceof Error ? e.message : String(e),
        duplicatePrevented: false,
        existingDataPreserved: true,
      };
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }
  }

  /**
   * Restituisce il risultato di un trasferimento per ID.
   */
  getTransfer(transferId: string): TransferResult | undefined {
    return this.transfers.get(transferId);
  }

  /**
   * Restituisce tutti i risultati di trasferimento.
   */
  getTransfers(): TransferResult[] {
    return Array.from(this.transfers.values());
  }

  /**
   * Restituisce i trasferimenti per stato.
   */
  getTransfersByStatus(status: TransferStatus): TransferResult[] {
    return this.getTransfers().filter((t) => t.status === status);
  }

  /**
   * Restituisce i trasferimenti per ID proposta.
   */
  getTransfersByProposal(proposalId: string): TransferResult[] {
    return this.getTransfers().filter((t) => t.proposalId === proposalId);
  }

  /**
   * Iscrittore a cambiamenti dei risultati di trasferimento.
   */
  subscribe(listener: (results: Map<string, TransferResult>) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l(new Map(this.transfers)));
  }

  /**
   * Rimuove tutti i risultati di trasferimento.
   */
  clear(): void {
    this.transfers.clear();
    this.notify();
  }
}

/**
 * Restituisce la sezione DSF2 per tag, o null se non trovata.
 */
function getDocByTag(tag: string): { id: number; rootTag: string } | null {
  const sec = sectionByTag(tag);
  if (!sec) return null;
  return { id: sec.id, rootTag: sec.rootTag };
}
