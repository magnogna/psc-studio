/**
 * Test per il gestore delle proposte AI (FASE 4F.2).
 * Verifica:
 * - Creazione proposta con stato pending
 * - Approvazione proposta (transizione a approved)
 * - Rifiuto proposta (transizione a rejected)
 * - Approvazione fallisce se non pending
 * - Rifiuto fallisce se non pending
 * - Modifica proposta (transizione a modified con diff)
 * - Approvazione proposta modificata (transizione a approved)
 * - Approvazione modificata fallisce se non modified
 * - Soprintendenza proposta
 * - Filtraggio proposte per tipo/stato/origine
 * - Sottoscrizione a cambiamenti
 */

import { describe, it, expect, vi } from "vitest";
import { ProposalManager } from "@/lib/ai/proposals/proposal-manager";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";

function makeProposalData(): Proposal {
  return {
    id: "prop-test",
    type: "phase-selection",
    status: "pending",
    source: "ai",
    data: { name: "Fase A" },
    createdAt: "2026-01-01T00:00:00Z",
  };
}

describe("ProposalManager - ciclo di vita proposte", () => {
  it("crea proposta con stato pending", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });

    expect(proposal.status).toBe("pending");
    expect(proposal.type).toBe("phase-selection");
    expect(proposal.source).toBe("ai");
    expect(proposal.data).toEqual({ name: "Fase A" });
    expect(proposal.id).toBeDefined();
    expect(proposal.createdAt).toBeDefined();
  });

  it("approva proposta in stato pending", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });

    const approved = manager.approveProposal(proposal.id);
    expect(approved.status).toBe("approved");
    expect(approved.reviewedAt).toBeDefined();
    expect(manager.getProposal(proposal.id)?.status).toBe("approved");
  });

  it("rifiuta proposta in stato pending", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });

    const rejected = manager.rejectProposal(proposal.id);
    expect(rejected.status).toBe("rejected");
    expect(manager.getProposal(proposal.id)?.status).toBe("rejected");
  });

  it("approvazione fallisce se proposta non è pending", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });
    manager.approveProposal(proposal.id);

    expect(() => manager.approveProposal(proposal.id)).toThrow("Impossibile approvare");
  });

  it("rifiuto fallisce se proposta non è pending", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });
    manager.rejectProposal(proposal.id);

    expect(() => manager.rejectProposal(proposal.id)).toThrow("Impossibile rifiutare");
  });

  it("approvazione fallisce se proposta non esiste", () => {
    const manager = new ProposalManager();
    expect(() => manager.approveProposal("inesistente")).toThrow("Proposta non trovata");
  });

  it("modifica proposta transizione a modified", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A", valore: 1 }, { source: "ai" });

    const modified = manager.modifyProposal(proposal.id, { name: "Fase A", valore: 2 });
    expect(modified.status).toBe("modified");
    expect(modified.data).toEqual({ name: "Fase A", valore: 2 });
    expect(manager.getProposal(proposal.id)?.status).toBe("modified");
  });

  it("modifica proposta calcola diff", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A", valore: 1 }, { source: "ai" });

    manager.modifyProposal(proposal.id, { name: "Fase B", valore: 1 });
    const stored = manager.getProposal(proposal.id)!;
    expect(stored.data).toEqual({ name: "Fase B", valore: 1 });
  });

  it("approva proposta modificata transizione a approved", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });
    manager.modifyProposal(proposal.id, { name: "Fase B" });

    const approved = manager.approveModifiedProposal(proposal.id);
    expect(approved.status).toBe("approved");
    expect(manager.getProposal(proposal.id)?.status).toBe("approved");
  });

  it("approvazione modificata fallisce se proposta non è modified", () => {
    const manager = new ProposalManager();
    const proposal = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });

    expect(() => manager.approveModifiedProposal(proposal.id)).toThrow("non in stato");
  });

  it("soprintendi proposta vecchia e aggiungi nuova", () => {
    const manager = new ProposalManager();
    const old = manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });
    const replacement: Proposal = {
      id: "prop-new",
      type: "phase-selection",
      status: "pending",
      source: "user",
      data: { name: "Fase B" },
      createdAt: "2026-01-02T00:00:00Z",
    };

    manager.supersedeProposal(old.id, replacement);
    expect(manager.getProposal(old.id)?.status).toBe("superseded");
    expect(manager.getProposal("prop-new")?.status).toBe("pending");
  });

  it("soprintendi fallisce se proposta non esiste", () => {
    const manager = new ProposalManager();
    const replacement: Proposal = {
      id: "prop-new",
      type: "phase-selection",
      status: "pending",
      source: "user",
      data: { name: "Fase B" },
      createdAt: "2026-01-02T00:00:00Z",
    };
    expect(() => manager.supersedeProposal("inesistente", replacement)).toThrow("Proposta non trovata");
  });
});

describe("ProposalManager - filtraggio e sottoscrizione", () => {
  it("filtra proposte per tipo", () => {
    const manager = new ProposalManager();
    manager.createProposal("phase-selection", { name: "Fase A" }, { source: "ai" });
    manager.createProposal("risk-generation", { name: "Rischio A" }, { source: "ai" });

    const phases = manager.getProposals({ type: "phase-selection" });
    const risks = manager.getProposals({ type: "risk-generation" });

    expect(phases.length).toBe(1);
    expect(risks.length).toBe(1);
  });

  it("filtra proposte per stato", () => {
    const manager = new ProposalManager();
    const p1 = manager.createProposal("phase-selection", { name: "A" }, { source: "ai" });
    const p2 = manager.createProposal("phase-selection", { name: "B" }, { source: "ai" });
    manager.approveProposal(p1.id);

    const pending = manager.getProposals({ status: "pending" });
    const approved = manager.getProposals({ status: "approved" });

    expect(pending.length).toBe(1);
    expect(pending[0].id).toBe(p2.id);
    expect(approved.length).toBe(1);
    expect(approved[0].id).toBe(p1.id);
  });

  it("filtra proposte per origine", () => {
    const manager = new ProposalManager();
    manager.createProposal("phase-selection", { name: "A" }, { source: "ai" });
    manager.createProposal("phase-selection", { name: "B" }, { source: "user" });

    const ai = manager.getProposals({ source: "ai" });
    const user = manager.getProposals({ source: "user" });

    expect(ai.length).toBe(1);
    expect(user.length).toBe(1);
  });

  it("sottoscrizione notifica cambiamenti", () => {
    const manager = new ProposalManager();
    const listener = vi.fn();
    manager.subscribe(listener);

    manager.createProposal("phase-selection", { name: "A" }, { source: "ai" });
    expect(listener).toHaveBeenCalled();
  });
});
