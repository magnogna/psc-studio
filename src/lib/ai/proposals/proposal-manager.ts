/**
 * Gestore delle proposte AI.
 *
 * Gestisce il ciclo di vita delle proposte generate dall'AI:
 * creazione, approvazione, rifiuto, modifica e tracciamento
 * delle dipendenze tra proposte.
 */

import type {
  Proposal,
  ProposalReview,
  ProposalDiff,
} from "./proposal-types";
import { v4 as uuidv4 } from "crypto";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Gestore delle proposte.
 */
export class ProposalManager {
  private proposals: Map<string, Proposal> = new Map();
  private listeners: Set<(proposals: Map<string, Proposal>) => void> = new Set();

  /**
   * Crea una nuova proposta.
   */
  createProposal<T>(
    type: string,
    data: T,
    options: {
      source?: "catalog" | "user" | "ai";
      catalogId?: string;
      catalogVersion?: string;
      justification?: string;
      sources?: Proposal["sources"];
      parentId?: string;
    } = {}
  ): Proposal<T> {
    const now = new Date().toISOString();
    const proposal: Proposal<T> = {
      id: generateUuid(),
      type,
      status: "pending",
      source: options.source ?? "ai",
      catalogId: options.catalogId,
      catalogVersion: options.catalogVersion,
      data,
      justification: options.justification,
      sources: options.sources,
      createdAt: now,
      parentId: options.parentId,
    };

    this.proposals.set(proposal.id, proposal);
    this.notify();
    return proposal;
  }

  /**
   * Restituisce una proposta per ID.
   */
  getProposal(id: string): Proposal | undefined {
    return this.proposals.get(id);
  }

  /**
   * Restituisce tutte le proposte, opzionalmente filtrate per tipo o stato.
   */
  getProposals(filter?: {
    type?: string;
    status?: Proposal["status"];
    source?: Proposal["source"];
  }): Proposal[] {
    let result = Array.from(this.proposals.values());
    if (filter?.type) result = result.filter((p) => p.type === filter.type);
    if (filter?.status) result = result.filter((p) => p.status === filter.status);
    if (filter?.source) result = result.filter((p) => p.source === filter.source);
    return result;
  }

  /**
   * Approvare una proposta.
   */
  approveProposal(id: string, reviewer?: string): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new Error(`Proposta non trovata: ${id}`);
    if (proposal.status !== "pending") {
      throw new Error(`Impossibile approvare una proposta nello stato ${proposal.status}`);
    }

    proposal.status = "approved";
    proposal.reviewedAt = new Date().toISOString();
    proposal.reviewedBy = reviewer;
    this.notify();
    return { ...proposal };
  }

  /**
   * Rifiutare una proposta.
   */
  rejectProposal(id: string, reviewer?: string, notes?: string): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new Error(`Proposta non trovata: ${id}`);
    if (proposal.status !== "pending") {
      throw new Error(`Impossibile rifiutare una proposta nello stato ${proposal.status}`);
    }

    proposal.status = "rejected";
    proposal.reviewedAt = new Date().toISOString();
    proposal.reviewedBy = reviewer;
    this.notify();
    return { ...proposal };
  }

  /**
   * Modificare una proposta (la modifica diventa pending per approvazione).
   */
  modifyProposal(
    id: string,
    modifiedData: unknown,
    reviewer?: string,
    notes?: string
  ): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new Error(`Proposta non trovata: ${id}`);

    const diff: ProposalDiff[] = this.computeDiff(proposal.data, modifiedData);

    proposal.status = "modified";
    proposal.data = modifiedData as any;
    proposal.reviewedAt = new Date().toISOString();
    proposal.reviewedBy = reviewer;
    this.notify();
    return { ...proposal };
  }

  /**
   * Approvare una proposta modificata.
   */
  approveModifiedProposal(id: string, reviewer?: string): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) throw new Error(`Proposta non trovata: ${id}`);
    if (proposal.status !== "modified") {
      throw new Error(`Impossibile approvare una proposta non in stato "modified"`);
    }

    proposal.status = "approved";
    this.notify();
    return { ...proposal };
  }

  /**
   * Calcola le differenze tra due oggetti.
   */
  private computeDiff(oldVal: unknown, newVal: unknown): ProposalDiff[] {
    const diffs: ProposalDiff[] = [];
    if (typeof oldVal !== typeof newVal) {
      diffs.push({ field: "root", oldValue: oldVal, newValue: newVal });
      return diffs;
    }
    if (oldVal === newVal) return diffs;
    if (typeof oldVal !== "object" || oldVal === null) {
      diffs.push({ field: "root", oldValue: oldVal, newValue: newVal });
      return diffs;
    }
    const oldObj = oldVal as Record<string, unknown>;
    const newObj = newVal as Record<string, unknown>;
    const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
    for (const key of allKeys) {
      if (!(key in oldObj)) {
        diffs.push({ field: key, oldValue: undefined, newValue: newObj[key] });
      } else if (!(key in newObj)) {
        diffs.push({ field: key, oldValue: oldObj[key], newValue: undefined });
      } else if (oldObj[key] !== newObj[key]) {
        diffs.push({ field: key, oldValue: oldObj[key], newValue: newObj[key] });
      }
    }
    return diffs;
  }

  /**
   * Soprintende una proposta (la sostituisce con una nuova versione).
   */
  supersedeProposal(id: string, newProposal: Proposal): void {
    const old = this.proposals.get(id);
    if (!old) throw new Error(`Proposta non trovata: ${id}`);
    old.status = "superseded";
    this.proposals.set(newProposal.id, newProposal);
    this.notify();
  }

  /**
   * Restituisce le proposte genitore per un dato ID.
   */
  getParentProposals(id: string): Proposal[] {
    const proposal = this.proposals.get(id);
    if (!proposal || !proposal.parentId) return [];
    const parent = this.proposals.get(proposal.parentId);
    return parent ? [parent] : [];
  }

  /**
   * Restituisce le proposte figlie di una data proposta.
   */
  getChildProposals(parentId: string): Proposal[] {
    return Array.from(this.proposals.values()).filter((p) => p.parentId === parentId);
  }

  /**
   * Iscrittore a cambiamenti delle proposte.
   */
  subscribe(listener: (proposals: Map<string, Proposal>) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l(new Map(this.proposals)));
  }

  /**
   * Rimuove tutte le proposte.
   */
  clear(): void {
    this.proposals.clear();
    this.notify();
  }
}
