/**
 * Gestore della pipeline AI di OpenPSC Studio.
 *
 * Coordina l'esecuzione sequenziale dei passaggi di generazione
 * assistita del PSC, gestendo stati, checkpoint e transizioni.
 * Non modifica direttamente i dati definitivi del progetto: tutte
 * le generazioni sono trattate come proposte da approvare.
 */

import {
  DEFAULT_PIPELINE_CONFIG,
  PIPELINE_STEPS,
} from "./pipeline-types";
import type {
  PipelineState,
  PipelineConfig,
  PipelineStepId,
  PipelineStep,
  PipelineStatus,
} from "./pipeline-types";
import type { CompletionResult } from "../../types";
import { AIError } from "../errors/ai-errors";

/**
 * Funzione di validazione del checkpoint di fase.
 * Restituisce true se il checkpoint per lo step specificato è stato
 * effettivamente approvato tramite PhaseSelectionManager.approve().
 * Questo impedisce che chiamate dirette a passCheckpoint() aggirino
 * i controlli del PhaseSelectionManager.
 */
export type CheckpointValidator = (stepId: PipelineStepId) => boolean;

/**
 * Gestore della pipeline.
 */
export class PipelineManager {
  private state: PipelineState;
  private config: PipelineConfig;
  private listeners: Set<(state: PipelineState) => void> = new Set();
  private checkpointValidator: CheckpointValidator | null = null;

  constructor(config: Partial<PipelineConfig> = {}, checkpointValidator?: CheckpointValidator) {
    this.config = { ...DEFAULT_PIPELINE_CONFIG, ...config };
    this.checkpointValidator = checkpointValidator ?? null;
    const initialSteps = new Map<PipelineStepId, PipelineStep>();
    for (const [id, stepDef] of Object.entries(PIPELINE_STEPS)) {
      initialSteps.set(id as PipelineStepId, {
        ...stepDef,
        status: "pending",
        data: undefined,
        error: undefined,
      });
    }

    this.state = {
      status: "idle",
      currentStep: null,
      steps: initialSteps,
      checkpointRequired: false,
      checkpointPassed: false,
      lastError: null,
      startedAt: null,
      completedAt: null,
    };
    this.notify();
  }

  /**
   * Restituisce lo stato attuale della pipeline.
   */
  getState(): PipelineState {
    return { ...this.state };
  }

  /**
   * Iscrittore a cambiamenti di stato.
   */
  subscribe(listener: (state: PipelineState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const s = this.getState();
    this.listeners.forEach((l) => l(s));
  }

  /**
   * Avvia la pipeline dal primo passaggio.
   */
  start(): void {
    if (this.state.status === "running") return;

    const steps = new Map(this.state.steps);
    for (const [id, step] of steps) {
      steps.set(id, { ...step, status: "pending", data: undefined, error: undefined });
    }

    this.state = {
      ...this.state,
      status: "running",
      currentStep: "brief",
      steps,
      checkpointRequired: false,
      checkpointPassed: false,
      lastError: null,
      startedAt: new Date().toISOString(),
      completedAt: null,
    };
    this.notify();
  }

  /**
   * Segna un passaggio come completato.
   *
   * Il passaggio deve essere nello stato "in-progress". I passaggi
   * "pending" non possono essere completati direttamente: devono prima
   * essere avviati tramite startStep().
   */
  completeStep(stepId: PipelineStepId, data?: unknown): void {
    const step = this.state.steps.get(stepId);
    if (!step) throw new Error(`Passaggio sconosciuto: ${stepId}`);
    if (step.status !== "in-progress") {
      throw new Error(
        `Impossibile completare il passaggio ${stepId}: si trova nello stato ${step.status}. Deve essere "in-progress".`
      );
    }

    const steps = new Map(this.state.steps);
    steps.set(stepId, { ...step, status: "completed", data, error: undefined });

    // Determina il prossimo passaggio
    const stepIds: PipelineStepId[] = Object.keys(PIPELINE_STEPS) as PipelineStepId[];
    const currentIdx = stepIds.indexOf(stepId);
    const nextStepId = currentIdx < stepIds.length - 1 ? stepIds[currentIdx + 1] : null;

    let nextStatus: PipelineStatus = "running";
    let checkpointRequired = false;
    let checkpointPassed = this.state.checkpointPassed;

    // Se il passo completato richiede un checkpoint, non avanzare automaticamente
    // al passo successivo finché il checkpoint non è superato tramite passCheckpoint().
    if (step.requiresCheckpoint) {
      checkpointRequired = true;
      nextStatus = "checkpoint-required";
      // Rimani sul passo corrente fino a che il checkpoint non è superato
    } else if (nextStepId) {
      const nextStep = steps.get(nextStepId)!;
      steps.set(nextStepId, { ...nextStep, status: "in-progress" });

      if (nextStep.requiresCheckpoint) {
        checkpointRequired = true;
        nextStatus = "checkpoint-required";
      }
    } else {
      nextStatus = "completed";
    }

    this.state = {
      ...this.state,
      status: nextStatus,
      currentStep: step.requiresCheckpoint ? stepId : nextStepId ?? null,
      steps,
      checkpointRequired,
      checkpointPassed,
    };
    this.notify();
  }

  /**
   * Segna un passaggio come fallito.
   */
  failStep(stepId: PipelineStepId, error: string): void {
    const step = this.state.steps.get(stepId);
    if (!step) throw new Error(`Passaggio sconosciuto: ${stepId}`);

    const steps = new Map(this.state.steps);
    steps.set(stepId, { ...step, status: "blocked", error });

    this.state = {
      ...this.state,
      status: "error",
      currentStep: stepId,
      steps,
      lastError: error,
    };
    this.notify();
  }

  /**
   * Segna un checkpoint come superato.
   *
   * Il passaggio deve essere il corrente passo che richiede un checkpoint
   * e deve trovarsi nello stato "checkpoint-required".
   * Il checkpoint deve essere stato effettivamente approvato tramite
   * PhaseSelectionManager.approve() (verificato tramite checkpointValidator).
   */
  passCheckpoint(stepId: PipelineStepId): void {
    const step = this.state.steps.get(stepId);
    if (!step || !step.requiresCheckpoint) {
      throw new Error(`Nessun checkpoint richiesto per il passaggio ${stepId}`);
    }
    // Verifica che sia il passo corrente e che il checkpoint sia richiesto
    if (this.state.currentStep !== stepId) {
      throw new Error(
        `Impossibile superare il checkpoint per ${stepId}: non è il passo corrente (${this.state.currentStep})`
      );
    }
    if (this.state.status !== "checkpoint-required") {
      throw new Error(
        `Impossibile superare il checkpoint per ${stepId}: lo stato della pipeline è ${this.state.status}, non "checkpoint-required"`
      );
    }
    // Verifica che il checkpoint sia stato effettivamente approvato
    // tramite PhaseSelectionManager. Senza validator, l'operazione non
    // è autorizzata.
    if (!this.checkpointValidator || !this.checkpointValidator(stepId)) {
      throw new Error(
        `Impossibile superare il checkpoint per ${stepId}: il checkpoint non è stato approvato tramite PhaseSelectionManager`
      );
    }

    const steps = new Map(this.state.steps);
    steps.set(stepId, { ...step, checkpointPassed: true, status: "completed" });

    this.state = {
      ...this.state,
      checkpointPassed: true,
      checkpointRequired: false,
      status: "running",
      steps,
    };
    this.notify();
  }

  /**
   * Segna un checkpoint come non superato (riapre).
   */
  failCheckpoint(stepId: PipelineStepId): void {
    const step = this.state.steps.get(stepId);
    if (!step || !step.requiresCheckpoint) {
      throw new Error(`Nessun checkpoint richiesto per il passaggio ${stepId}`);
    }

    const steps = new Map(this.state.steps);
    steps.set(stepId, { ...step, checkpointPassed: false, status: "in-progress" });

    this.state = {
      ...this.state,
      checkpointPassed: false,
      checkpointRequired: true,
      steps,
    };
    this.notify();
  }

  /**
   * Verifica se un passaggio può essere avviato.
   */
  canStartStep(stepId: PipelineStepId): boolean {
    const step = this.state.steps.get(stepId);
    if (!step) return false;

    // Il primo passaggio può sempre essere avviato
    const stepIds: PipelineStepId[] = Object.keys(PIPELINE_STEPS) as PipelineStepId[];
    const idx = stepIds.indexOf(stepId);
    if (idx === 0) return this.state.status === "running" || this.state.status === "idle";

    // Il passaggio precedente deve essere completato
    const prevStepId = stepIds[idx - 1];
    const prevStep = this.state.steps.get(prevStepId);
    if (!prevStep || prevStep.status !== "completed") return false;

    // Se il passaggio precedente richiede un checkpoint, deve essere superato
    if (prevStep.requiresCheckpoint && !prevStep.checkpointPassed) return false;

    return true;
  }

  /**
   * Avvia un passaggio specifico.
   */
  startStep(stepId: PipelineStepId): void {
    if (!this.canStartStep(stepId)) {
      throw new Error(`Impossibile avviare il passaggio ${stepId}`);
    }

    const steps = new Map(this.state.steps);
    steps.set(stepId, { ...this.state.steps.get(stepId)!, status: "in-progress", error: undefined });

    this.state = {
      ...this.state,
      status: "running",
      currentStep: stepId,
      steps,
      lastError: null,
    };
    this.notify();
  }

  /**
   * Reimposta la pipeline allo stato iniziale.
   */
  reset(): void {
    const steps = new Map<PipelineStepId, PipelineStep>();
    for (const [id, stepDef] of Object.entries(PIPELINE_STEPS)) {
      steps.set(id as PipelineStepId, {
        ...stepDef,
        status: "pending",
        data: undefined,
        error: undefined,
      });
    }

    this.state = {
      status: "idle",
      currentStep: null,
      steps,
      checkpointRequired: false,
      checkpointPassed: false,
      lastError: null,
      startedAt: null,
      completedAt: null,
    };
    this.notify();
  }

  /**
   * Restituisce la configurazione attuale.
   */
  getConfig(): PipelineConfig {
    return { ...this.config };
  }

  /**
   * Aggiorna la configurazione.
   */
  updateConfig(config: Partial<PipelineConfig>): void {
    this.config = { ...this.config, ...config };
  }
}
