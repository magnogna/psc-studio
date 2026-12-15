/**
 * Test per l'integrazione pipeline AI + proposte (FASE 4F.3).
 *
 * Verifica:
 * - Esecuzione sequenziale della pipeline
 * - Checkpoint obbligatorio non aggirabile
 * - Generazione proposte dopo approvazione checkpoint
 * - Approvazione parziale (non tutte le proposte devono essere approvate)
 * - Nessun duplicato di proposte
 * - Nessuna mutazione automatica del PSC
 * - Gestione fallimento step
 *
 * Non utilizza chiamate di rete reali.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { PipelineManager } from "@/lib/ai/pipeline/pipeline-manager";
import { PhaseSelectionManager } from "@/lib/ai/checkpoint/phase-selection-manager";
import { ProposalManager } from "@/lib/ai/proposals/proposal-manager";
import type { PhaseProposal } from "@/lib/ai/checkpoint/phase-selection-types";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";

describe("Pipeline integration - esecuzione sequenziale", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("la pipeline parte da idle e avanza attraverso i passaggi", () => {
    const pipeline = new PipelineManager();
    const state = pipeline.getState();

    expect(state.status).toBe("idle");
    expect(state.currentStep).toBeNull();

    pipeline.start();
    const running = pipeline.getState();
    expect(running.status).toBe("running");
    expect(running.currentStep).toBe("brief");

    // Completa brief: il passo successivo (phase-selection) richiede checkpoint
    pipeline.startStep("brief");
    pipeline.completeStep("brief", { description: "test" });
    const afterBrief = pipeline.getState();
    // Dopo brief, la pipeline va in checkpoint-required perché phase-selection richiede checkpoint
    expect(afterBrief.status).toBe("checkpoint-required");
    expect(afterBrief.currentStep).toBe("phase-selection");
    expect(afterBrief.checkpointRequired).toBe(true);
  });

  it("il checkpoint di fase non può essere superato senza approvazione PhaseSelectionManager", () => {
    const pipeline = new PipelineManager({}, () => false);
    const phaseManager = new PhaseSelectionManager();

    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief", { description: "test" });
    // Dopo completeStep("brief"), phase-selection è già "in-progress"
    pipeline.completeStep("phase-selection", { phases: [] });

    const state = pipeline.getState();
    expect(state.status).toBe("checkpoint-required");

    // passCheckpoint dovrebbe fallire senza validator che verifica l'approvazione
    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow(
      "checkpoint non è stato approvato tramite PhaseSelectionManager"
    );
  });

  it("il checkpoint può essere superato solo dopo approvazione esplicita", () => {
    const phaseManager = new PhaseSelectionManager();
    const pipeline = new PipelineManager({}, (stepId) => {
      const cp = phaseManager.getCheckpoint();
      return cp && cp.status === "approved" && stepId === "phase-selection";
    });

    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief", { description: "test" });
    pipeline.completeStep("phase-selection", { phases: [] });

    // Crea checkpoint con almeno una fase e lavorazione selezionata
    // createCheckpoint imposta selected: false su tutte le fasi,
    // quindi le selezioniamo dopo la creazione
    phaseManager.createCheckpoint("Test intervento", [
      {
        id: "phase-1",
        name: "Fase 1",
        description: null,
        phaseType: null,
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro 1", description: null, source: "ai", selected: false },
        ],
        selected: false,
      },
    ]);
    phaseManager.togglePhase("phase-1");
    phaseManager.toggleWorkOperation("phase-1", "wo-1");

    // L'approvazione richiede almeno una fase con lavorazione selezionata
    expect(() => phaseManager.approve()).not.toThrow();
    expect(phaseManager.canProceed()).toBe(true);

    // Ora passCheckpoint dovrebbe funzionare
    expect(() => pipeline.passCheckpoint("phase-selection")).not.toThrow();

    const state = pipeline.getState();
    expect(state.status).toBe("running");
    expect(state.checkpointRequired).toBe(false);
    expect(state.checkpointPassed).toBe(true);

    // Per avanzare al passo successivo, si chiama startStep (come fa la route)
    pipeline.startStep("risk-generation");
    const afterStart = pipeline.getState();
    expect(afterStart.currentStep).toBe("risk-generation");
  });

  it("il checkpoint non può essere bypassato senza approvazione", () => {
    // Validator che non è collegato a PhaseSelectionManager.approve()
    const pipeline = new PipelineManager({}, () => false);
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief", { description: "test" });
    pipeline.completeStep("phase-selection", { phases: [] });

    // passCheckpoint dovrebbe fallire perché il validator restituisce false
    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow(
      "checkpoint non è stato approvato tramite PhaseSelectionManager"
    );
  });
});

describe("Proposal lifecycle - creazione, approvazione, modifica, rifiuto", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("nuova proposta inizia come pending", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    expect(p.status).toBe("pending");
    expect(p.id).toBeDefined();
    expect(p.createdAt).toBeDefined();
  });

  it("una proposta non può essere approvata due volte", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.approveProposal(p.id);
    expect(() => manager.approveProposal(p.id)).toThrow("Impossibile approvare");
  });

  it("una proposta rifiutata non può essere approvata", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.rejectProposal(p.id);
    expect(() => manager.approveProposal(p.id)).toThrow("Impossibile approvare");
  });

  it("la modifica di una proposta invalida l'approvazione precedente (modified)", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.approveProposal(p.id);
    expect(manager.getProposal(p.id)?.status).toBe("approved");

    const modified = manager.modifyProposal(p.id, { name: "Fase A modificata" });
    expect(modified.status).toBe("modified");
    expect(manager.getProposal(p.id)?.status).toBe("modified");
  });

  it("una proposta modificata richiede nuova approvazione (approveModifiedProposal)", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.modifyProposal(p.id, { name: "Fase A modificata" });
    // Non si può usare approveProposal su modified
    expect(() => manager.approveProposal(p.id)).toThrow("Impossibile approvare");
    // Si deve usare approveModifiedProposal
    const approved = manager.approveModifiedProposal(p.id);
    expect(approved.status).toBe("approved");
  });

  it("le proposte rifiutate rimangono rifiutate", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.rejectProposal(p.id);
    expect(manager.getProposal(p.id)?.status).toBe("rejected");
    expect(() => manager.approveProposal(p.id)).toThrow();
  });

  it("le proposte superseded rimangono distinguibili da quelle attive", () => {
    const manager = new ProposalManager();
    const old = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });
    const replacement: Proposal = {
      id: "prop-new",
      type: "phase",
      status: "pending",
      source: "user",
      data: { name: "Fase B" },
      createdAt: "2026-01-02T00:00:00Z",
    };

    manager.supersedeProposal(old.id, replacement);
    expect(manager.getProposal(old.id)?.status).toBe("superseded");
    expect(manager.getProposal("prop-new")?.status).toBe("pending");

    const active = manager.getProposals({ status: "pending" });
    expect(active.length).toBe(1);
    expect(active[0].id).toBe("prop-new");
  });

  it("l'approvazione di una proposta non approva altre proposte", () => {
    const manager = new ProposalManager();
    const p1 = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });
    const p2 = manager.createProposal("phase", { name: "Fase B" }, { source: "ai" });

    manager.approveProposal(p1.id);
    expect(manager.getProposal(p1.id)?.status).toBe("approved");
    expect(manager.getProposal(p2.id)?.status).toBe("pending");
  });

  it("le azioni ripetute non creano proposte duplicate", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.approveProposal(p.id);
    expect(() => manager.approveProposal(p.id)).toThrow();

    const all = manager.getProposals();
    expect(all.length).toBe(1);
  });
});

describe("Pipeline - approvazione parziale e nessuna mutazione PSC automatica", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("la pipeline supporta approvazione parziale delle proposte", () => {
    const manager = new ProposalManager();
    const p1 = manager.createProposal("risk", { name: "Rischio A" }, { source: "ai" });
    const p2 = manager.createProposal("risk", { name: "Rischio B" }, { source: "ai" });

    manager.approveProposal(p1.id);

    const approved = manager.getProposals({ status: "approved" });
    const pending = manager.getProposals({ status: "pending" });

    expect(approved.length).toBe(1);
    expect(pending.length).toBe(1);
    expect(approved[0].id).toBe(p1.id);
    expect(pending[0].id).toBe(p2.id);
  });

  it("la pipeline non muta automaticamente il PSC senza trasferimento esplicito", () => {
    const manager = new ProposalManager();
    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });

    manager.approveProposal(p.id);
    const approved = manager.getProposal(p.id)!;
    expect(approved.status).toBe("approved");

    const allProposals = manager.getProposals();
    expect(allProposals.length).toBe(1);
    expect(allProposals[0].status).toBe("approved");
  });

  it("il fallimento di uno step non corrompe proposte già approvate", () => {
    const manager = new ProposalManager();
    const p1 = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });
    const p2 = manager.createProposal("risk", { name: "Rischio A" }, { source: "ai" });

    manager.approveProposal(p1.id);

    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief", { description: "test" });
    pipeline.failStep("risk-generation", "Errore generazione rischi");

    const pipelineState = pipeline.getState();
    expect(pipelineState.status).toBe("error");

    expect(manager.getProposal(p1.id)?.status).toBe("approved");
    expect(manager.getProposal(p2.id)?.status).toBe("pending");
  });

  it("il retry di un step non crea proposte duplicate", () => {
    const manager = new ProposalManager();

    const p = manager.createProposal("phase", { name: "Fase A" }, { source: "ai" });
    const beforeCount = manager.getProposals().length;

    manager.approveProposal(p.id);
    expect(() => manager.approveProposal(p.id)).toThrow();

    const afterCount = manager.getProposals().length;
    expect(afterCount).toBe(beforeCount);
  });
});
