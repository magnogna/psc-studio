/**
 * Test per il checkpoint obbligatorio di selezione fasi e lavorazioni.
 * Verifica che la pipeline blocchi correttamente la generazione
 * senza approvazione esplicita dell'utente.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { PhaseSelectionManager } from "@/lib/ai/checkpoint/phase-selection-manager";
import type { PhaseProposal, WorkOperationProposal } from "@/lib/ai/checkpoint/phase-selection-types";
import { PipelineManager } from "@/lib/ai/pipeline/pipeline-manager";
import type { PipelineConfig } from "@/lib/ai/pipeline/pipeline-types";
import { RiskGenerator } from "@/lib/ai/generators/risk-generator";
import { MeasureGenerator } from "@/lib/ai/generators/measure-generator";
import { EquipmentGenerator } from "@/lib/ai/generators/equipment-generator";
import { InterferenceGenerator } from "@/lib/ai/generators/interference-generator";
import { GanttGenerator } from "@/lib/ai/generators/gantt-generator";
import { SectionGenerator } from "@/lib/ai/generators/section-generator";
import { CompletionService } from "@/lib/ai/services/completion-service";
import { OpenRouterClient } from "@/lib/ai/openrouter/openrouter-client";
import { MemoryCredentialProvider } from "@/lib/ai/credentials/memory-credential-provider";
import { createAIConfig } from "@/lib/ai/ai-config";
import { ModelSelectionService } from "@/lib/ai/services/models-service";
import { ModelsService } from "@/lib/ai/openrouter/openrouter-models";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockCompletionResponse(data: unknown, ok: boolean = true, status: number = 200): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok,
    status,
    statusText: ok ? "OK" : "Error",
    json: vi.fn().mockResolvedValue(data),
    text: vi.fn().mockResolvedValue(JSON.stringify(data)),
    headers: new Headers({ "content-type": "application/json" }),
  } as unknown as Response);
}

function mockFetchError(message: string): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error(message));
}

const config = createAIConfig();

describe("Checkpoint obbligatorio - fase-selection", () => {
  it("crea un checkpoint in stato aperto", () => {
    const manager = new PhaseSelectionManager();
    const checkpoint = manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    expect(checkpoint.status).toBe("open");
    expect(checkpoint.userModifications).toBe(false);
    expect(manager.canProceed()).toBe(false);
  });

  it("approva il checkpoint e permette di procedere", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Descrizione lavorazione A", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    const approved = manager.approve();
    expect(approved.status).toBe("approved");
    expect(approved.approvedAt).toBeDefined();
    expect(manager.canProceed()).toBe(true);
  });

  it("rifiuta il checkpoint", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    const rejected = manager.reject();
    expect(rejected.status).toBe("rejected");
    expect(manager.canProceed()).toBe(false);
  });

  it("riapre un checkpoint approvato", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Descrizione lavorazione A", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    manager.approve();
    expect(manager.canProceed()).toBe(true);

    const reopened = manager.reopen();
    expect(reopened.status).toBe("open");
    expect(manager.canProceed()).toBe(false);
  });

  it("toggle phase selection", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    expect(manager.getCheckpoint()?.phases[0].selected).toBe(false);
    manager.togglePhase("phase-1");
    expect(manager.getCheckpoint()?.phases[0].selected).toBe(true);
    manager.togglePhase("phase-1");
    expect(manager.getCheckpoint()?.phases[0].selected).toBe(false);
  });

  it("toggle work operation selection", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Descrizione lavorazione A", source: "ai", selected: false },
        ],
        selected: false,
      },
    ]);

    manager.togglePhase("phase-1");
    manager.toggleWorkOperation("phase-1", "wo-1");
    expect(manager.getCheckpoint()?.phases[0].workOperations[0].selected).toBe(true);
  });

  it("aggiunge una nuova fase", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", []);

    manager.addPhase({
      name: "Nuova fase",
      description: "Descrizione nuova fase",
      phaseType: "edilizia",
      source: "user",
      workOperations: [],
    });

    expect(manager.getCheckpoint()?.phases.length).toBe(1);
    expect(manager.getCheckpoint()?.phases[0].name).toBe("Nuova fase");
    expect(manager.getCheckpoint()?.phases[0].source).toBe("user");
  });

  it("aggiunge una nuova lavorazione a una fase", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    manager.togglePhase("phase-1");
    manager.addWorkOperation("phase-1", {
      name: "Nuova lavorazione",
      description: "Descrizione nuova lavorazione",
      source: "user",
      selected: false,
    });

    expect(manager.getCheckpoint()?.phases[0].workOperations.length).toBe(1);
    expect(manager.getCheckpoint()?.phases[0].workOperations[0].name).toBe("Nuova lavorazione");
  });

  it("rimuove una fase", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
      {
        id: "phase-2",
        name: "Fase B",
        description: "Descrizione fase B",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    manager.removePhase("phase-1");
    expect(manager.getCheckpoint()?.phases.length).toBe(1);
    expect(manager.getCheckpoint()?.phases[0].id).toBe("phase-2");
  });

  it("rimuove una lavorazione", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Descrizione fase A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          {
            id: "wo-1",
            name: "Lavorazione A",
            description: "Descrizione lavorazione A",
            source: "ai",
            selected: false,
          },
        ],
        selected: false,
      },
    ]);

    manager.removeWorkOperation("phase-1", "wo-1");
    expect(manager.getCheckpoint()?.phases[0].workOperations.length).toBe(0);
  });

  it("canApprove è false quando nessuna fase selezionata", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: false },
        ],
        selected: false,
      },
    ]);

    expect(manager.canApprove()).toBe(false);
  });

  it("canApprove è true quando almeno una fase e una lavorazione selezionate", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    expect(manager.canApprove()).toBe(true);
  });

  it("canApprove è false quando fase selezionata ma nessuna lavorazione", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: false },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    expect(manager.canApprove()).toBe(false);
  });

  it("approvate fallisce se nessuna fase selezionata", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    expect(() => manager.approve()).toThrow(
      "È necessario selezionare almeno una fase prima dell'approvazione"
    );
  });

  it("approvate fallisce se fase selezionata ma nessuna lavorazione", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: false },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    expect(() => manager.approve()).toThrow(
      'La fase "Fase A" deve avere almeno una lavorazione selezionata'
    );
  });

  it("reorderPhases rifiuta identificativi duplicati", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
      {
        id: "phase-2",
        name: "Fase B",
        description: "Desc B",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    expect(() => manager.reorderPhases(["phase-1", "phase-1"])).toThrow(
      "identificativi duplicati"
    );
  });

  it("reorderPhases rifiuta identificativi mancanti", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
      {
        id: "phase-2",
        name: "Fase B",
        description: "Desc B",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    expect(() => manager.reorderPhases(["phase-1"])).toThrow(
      "non contiene esattamente tutte le fasi esistenti"
    );
  });

  it("reorderPhases riordina correttamente le fasi", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc A",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
      {
        id: "phase-2",
        name: "Fase B",
        description: "Desc B",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [],
        selected: false,
      },
    ]);

    manager.reorderPhases(["phase-2", "phase-1"]);
    const phases = manager.getCheckpoint()?.phases;
    expect(phases?.length).toBe(2);
    expect(phases?.[0].id).toBe("phase-2");
    expect(phases?.[1].id).toBe("phase-1");
  });

  it("modifica dopo approvazione invalida l'approvazione (togglePhase)", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    manager.approve();
    expect(manager.canProceed()).toBe(true);

    manager.togglePhase("phase-1");
    expect(manager.canProceed()).toBe(false);
    expect(manager.getCheckpoint()?.status).toBe("open");
    expect(manager.getCheckpoint()?.approvedAt).toBeNull();
  });

  it("modifica dopo approvazione invalida l'approvazione (addPhase)", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    manager.approve();
    expect(manager.canProceed()).toBe(true);

    manager.addPhase({
      name: "Fase B",
      description: "Desc B",
      phaseType: "edilizia",
      source: "user",
      workOperations: [],
    });

    expect(manager.canProceed()).toBe(false);
    expect(manager.getCheckpoint()?.status).toBe("open");
  });

  it("modifica dopo approvazione invalida l'approvazione (toggleWorkOperation)", () => {
    const manager = new PhaseSelectionManager();
    manager.createCheckpoint("Intervento di prova", [
      {
        id: "phase-1",
        name: "Fase A",
        description: "Desc",
        phaseType: "edilizia",
        source: "ai",
        workOperations: [
          { id: "wo-1", name: "Lavoro A", description: "Desc", source: "ai", selected: true },
        ],
        selected: true,
      },
    ]);

    manager.togglePhase("phase-1");
    manager.approve();
    expect(manager.canProceed()).toBe(true);

    manager.toggleWorkOperation("phase-1", "wo-1");
    expect(manager.canProceed()).toBe(false);
    expect(manager.getCheckpoint()?.status).toBe("open");
  });
});

describe("Pipeline - blocco checkpoint", () => {
  it("non permette di avviare risk-generation senza checkpoint approvato", () => {
    const pipeline = new PipelineManager({});
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");

    // Il passo phase-selection richiede checkpoint
    expect(pipeline.canStartStep("phase-selection")).toBe(true);
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");

    // Senza checkpoint approvato, non si può avviare risk-generation
    expect(pipeline.canStartStep("risk-generation")).toBe(false);
  });

  it("permette di avviare risk-generation dopo checkpoint approvato", () => {
    const pipeline = new PipelineManager({}, () => true);
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");
    pipeline.startStep("phase-selection");
    pipeline.completeStep("phase-selection");
    pipeline.passCheckpoint("phase-selection");

    expect(pipeline.canStartStep("risk-generation")).toBe(true);
  });

  it("non permette di saltare il checkpoint", () => {
    const pipeline = new PipelineManager({});
    pipeline.start();
    pipeline.startStep("brief");
    pipeline.completeStep("brief");

    // Non si può passare direttamente a risk-generation senza passare per phase-selection
    expect(pipeline.canStartStep("risk-generation")).toBe(false);
  });
});

describe("Generatori - richiedono checkpoint approvato", () => {
  it("risk-generatore rifiuta senza checkpoint", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const generator = new RiskGenerator(service, modelsService);

    await expect(
      generator.generate({
        stepId: "risk-generation",
        context: {
          brief: { description: "Test" },
          phases: [{ id: "p1", name: "Fase A", code: "F001", name: "Fase A", category: "edilizia", version: "1.0.0", provenance: "test", updatedAt: "2026-01-01T00:00:00Z" }],
        },
        modelId: "test/model",
      })
    ).rejects.toMatchObject({ code: "checkpoint-required" });
  });

  it("risk-generatore accetta con checkpoint approvato", async () => {
    const client = new OpenRouterClient(config);
    mockCompletionResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify({ risks: [] }) }, finish_reason: "stop" }],
    });

    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const generator = new RiskGenerator(service, modelsService);

    const result = await generator.generate({
      stepId: "risk-generation",
      context: {
        brief: { description: "Test" },
        phases: [{ id: "p1", name: "Fase A", code: "F001", name: "Fase A", category: "edilizia", version: "1.0.0", provenance: "test", updatedAt: "2026-01-01T00:00:00Z" }],
      },
      modelId: "test/model",
      checkpointApproved: true,
    });

    // GeneratorOutput non ha proprietà 'ok', verifica il contenuto
    expect(result.content).toEqual([]);
  });

  it("measure-generatore rifiuta senza checkpoint", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const generator = new MeasureGenerator(service, modelsService);

    await expect(
      generator.generate({
        stepId: "measure-generation",
        context: {
          risks: [{ id: "r1", name: "Rischio A", category: "rischio", version: "1.0.0", provenance: "test", updatedAt: "2026-01-01T00:00:00Z" }],
        },
        modelId: "test/model",
      })
    ).rejects.toMatchObject({ code: "checkpoint-required" });
  });

  it("equipment-generatore rifiuta senza checkpoint", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const generator = new EquipmentGenerator(service, modelsService);

    await expect(
      generator.generate({
        stepId: "equipment-selection",
        context: {
          workOperations: [{ id: "wo1", name: "Lavoro A", code: "L001", name: "Lavoro A", category: "edilizia", version: "1.0.0", provenance: "test", updatedAt: "2026-01-01T00:00:00Z" }],
        },
        modelId: "test/model",
      })
    ).rejects.toMatchObject({ code: "checkpoint-required" });
  });

  it("gantt-generatore rifiuta senza checkpoint", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const generator = new GanttGenerator(service, modelsService);

    await expect(
      generator.generate({
        stepId: "gantt-generation",
        context: {
          phases: [{ id: "p1", name: "Fase A", code: "F001", name: "Fase A", category: "edilizia", version: "1.0.0", provenance: "test", updatedAt: "2026-01-01T00:00:00Z" }],
        },
        modelId: "test/model",
      })
    ).rejects.toMatchObject({ code: "checkpoint-required" });
  });

  it("section-generatore rifiuta senza checkpoint", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const generator = new SectionGenerator(service, modelsService);

    await expect(
      generator.generate({
        stepId: "section-generation",
        context: {
          brief: { description: "Test" },
        },
        modelId: "test/model",
      })
    ).rejects.toMatchObject({ code: "checkpoint-required" });
  });
});
