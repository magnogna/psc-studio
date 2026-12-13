/**
 * Test per l'integrità della pipeline (FASE 4F.1.2 - Work Package 5).
 * Verifica:
 * - Transizioni valide solo tra step consecutivi
 * - Blocco completamento step non corrente
 * - Blocco completamento step non avviato
 * - Blocco superamento checkpoint senza approvazione
 * - Blocco superamento checkpoint per step non corrente
 * - Blocco superamento ripetuto dello stesso checkpoint
 * - Verifica approvazione fase tramite PhaseSelectionManager
 * - Nessun bypass tramite chiamate dirette
 * - Nessuno stato parzialmente aggiornato dopo errore
 */

import { describe, it, expect } from "vitest";
import { PipelineManager } from "@/lib/ai/pipeline/pipeline-manager";
import type { PipelineStepId } from "@/lib/ai/pipeline/pipeline-types";
import { PhaseSelectionManager } from "@/lib/ai/checkpoint/phase-selection-manager";

describe("PipelineManager - transizioni valide", () => {
  it("permette avvio primo step da stato idle", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    expect(pipeline.canStartStep("brief")).toBe(true);
  });

  it("permette avvio step successivo dopo completamento precedente", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    expect(pipeline.canStartStep("phase-selection")).toBe(true);
  });

  it("non permette di completare step non corrente", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    // non chiamare completeStep("brief"), prova direttamente phase-selection
    expect(() => pipeline.completeStep("phase-selection")).toThrow();
  });

  it("non permette di completare step pendente (non avviato)", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    // phase-selection è pending, non in-progress
    expect(() => pipeline.completeStep("phase-selection")).toThrow();
  });

  it("non permette di saltare step intermedi", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    // phase-selection richiede checkpoint, non si può saltare
    expect(pipeline.canStartStep("risk-generation")).toBe(false);
  });

  it("non permette startStep su step già completato", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    expect(() => pipeline.startStep("brief")).toThrow();
  });

  it("permette startStep su step bloccato dopo completamento precedente", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.failStep("phase-selection", "errore test");
    // Dopo failStep, lo step torna in-progress e può essere ri-avviato
    expect(() => pipeline.startStep("phase-selection")).not.toThrow();
  });
});

describe("PipelineManager - integrità checkpoint", () => {
  it("non permette passCheckpoint su step senza checkpoint richiesto", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    expect(() => pipeline.passCheckpoint("brief")).toThrow();
  });

  it("non permette passCheckpoint su step non corrente", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    // phase-selection è corrente, ma proviamo passCheckpoint su brief
    expect(() => pipeline.passCheckpoint("brief")).toThrow();
  });

  it("non permette passCheckpoint ripetuto sullo stesso step", () => {
    const pipeline = new PipelineManager({}, () => true);
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");
    pipeline.passCheckpoint("phase-selection");
    // Secondo passCheckpoint fallisce perché lo step è già completato
    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow();
  });

  it("non permette startStep su step dopo checkpoint non approvato", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");
    // Senza passCheckpoint, non si può avviare risk-generation
    expect(pipeline.canStartStep("risk-generation")).toBe(false);
    expect(() => pipeline.startStep("risk-generation")).toThrow();
  });
});

describe("PipelineManager - integrità checkpoint con PhaseSelectionManager", () => {
  it("non permette passCheckpoint senza approvazione PhaseSelectionManager", () => {
    const phaseSelectionManager = new PhaseSelectionManager();
    phaseSelectionManager.createCheckpoint("Test", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Test",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);
    phaseSelectionManager.togglePhase("phase-1");
    // NON chiamare approve()

    const pipeline = new PipelineManager({}, (stepId) => {
      const cp = phaseSelectionManager.getCheckpoint();
      return cp && cp.status === "approved" && stepId === "phase-selection";
    });

    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");

    // passCheckpoint dovrebbe fallire perché checkpoint non approvato
    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow();
    expect(pipeline.canStartStep("risk-generation")).toBe(false);
  });

  it("permette passCheckpoint dopo approvazione PhaseSelectionManager", () => {
    const phaseSelectionManager = new PhaseSelectionManager();
    phaseSelectionManager.createCheckpoint("Test", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Test",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);
    phaseSelectionManager.togglePhase("phase-1");
    phaseSelectionManager.approve();

    const pipeline = new PipelineManager({}, (stepId) => {
      const cp = phaseSelectionManager.getCheckpoint();
      return cp && cp.status === "approved" && stepId === "phase-selection";
    });

    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");
    pipeline.passCheckpoint("phase-selection");

    expect(pipeline.canStartStep("risk-generation")).toBe(true);
  });

  it("stato pipeline non modificato dopo operazione fallita", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    const stateBefore = pipeline.getState();

    // Tentativo di operazione non valida
    expect(() => pipeline.completeStep("risk-generation")).toThrow();

    const stateAfter = pipeline.getState();
    expect(stateAfter).toEqual(stateBefore);
    expect(stateAfter.currentStep).toBe("phase-selection");
    expect(stateAfter.status).toBe("checkpoint-required");
  });
});

describe("PipelineManager - prevenzione bypass checkpoint", () => {
  it("passCheckpoint rifiuta validator mancante", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");

    // Senza validator, passCheckpoint deve fallire
    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow(
      "non è stato approvato tramite PhaseSelectionManager"
    );
  });

  it("passCheckpoint rifiuta validator che restituisce false", () => {
    const pipeline = new PipelineManager({}, () => false);
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");

    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow();
  });

  it("non permette transizione diretta da brief a risk-generation saltando phase-selection", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");

    // phase-selection non è stato completato, quindi risk-generation non è accessibile
    expect(pipeline.canStartStep("risk-generation")).toBe(false);
    expect(() => pipeline.startStep("risk-generation")).toThrow();
  });

  it("non permette completamento step già completato", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");

    expect(() => pipeline.completeStep("brief")).toThrow();
  });

  it("stato atomico: operazione fallita non lascia stato parziale", () => {
    const pipeline = new PipelineManager();
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");

    const stateBefore = pipeline.getState();

    // Dopo startStep, lo status è "running", non "checkpoint-required"
    // passCheckpoint fallisce perché status non è "checkpoint-required"
    expect(() => pipeline.passCheckpoint("phase-selection")).toThrow();

    const stateAfter = pipeline.getState();
    expect(stateAfter).toEqual(stateBefore);
    expect(stateAfter.status).toBe("running");
    expect(stateAfter.currentStep).toBe("phase-selection");
  });

  it("validator viene invocato con lo stepId corretto", () => {
    const validatorCalls: string[] = [];
    const pipeline = new PipelineManager({}, (stepId) => {
      validatorCalls.push(stepId);
      return true;
    });
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");
    pipeline.passCheckpoint("phase-selection");

    expect(validatorCalls).toContain("phase-selection");
  });
});
