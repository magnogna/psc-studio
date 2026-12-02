/**
 * Tipi per la pipeline AI di OpenPSC Studio.
 *
 * Definisce gli stati, i passaggi e le transizioni della pipeline
 * di generazione assistita del PSC.
 */

export type PipelineStepId =
  | "brief"
  | "phase-selection"
  | "risk-generation"
  | "measure-generation"
  | "equipment-selection"
  | "interference-analysis"
  | "gantt-generation"
  | "section-generation"
  | "consistency-check";

export type PipelineStatus =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "error"
  | "checkpoint-required";

export interface PipelineStep {
  id: PipelineStepId;
  label: string;
  description: string;
  status: "pending" | "in-progress" | "completed" | "blocked" | "skipped";
  requiresCheckpoint: boolean;
  checkpointPassed: boolean;
  data?: unknown;
  error?: string;
}

export interface PipelineState {
  status: PipelineStatus;
  currentStep: PipelineStepId | null;
  steps: Map<PipelineStepId, PipelineStep>;
  checkpointRequired: boolean;
  checkpointPassed: boolean;
  lastError: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export interface PipelineConfig {
  autoAdvance: boolean;
  requireCheckpoint: boolean;
  allowSkipping: boolean;
}

export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  autoAdvance: false,
  requireCheckpoint: true,
  allowSkipping: false,
};

export const PIPELINE_STEPS: Record<PipelineStepId, Omit<PipelineStep, "status" | "data" | "error">> = {
  brief: {
    id: "brief",
    label: "Interpretazione intervento",
    description: "Analisi della descrizione dell'intervento e individuazione informazioni mancanti",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "phase-selection": {
    id: "phase-selection",
    label: "Selezione fasi e lavorazioni",
    description: "Selezione delle fasi lavorative e delle relative lavorazioni dal catalogo condiviso",
    requiresCheckpoint: true,
    checkpointPassed: false,
  },
  "risk-generation": {
    id: "risk-generation",
    label: "Generazione rischi",
    description: "Proposta dei rischi associati alle fasi e lavorazioni confermate",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "measure-generation": {
    id: "measure-generation",
    label: "Generazione misure preventive",
    description: "Proposta delle misure preventive e protettive per ogni rischio",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "equipment-selection": {
    id: "equipment-selection",
    label: "Selezione attrezzature e DPI",
    description: "Selezione di macchinari, attrezzature, DPI e materiali pertinenti",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "interference-analysis": {
    id: "interference-analysis",
    label: "Analisi interferenze",
    description: "Individuazione delle possibili interferenze tra fasi, imprese e attrezzature",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "gantt-generation": {
    id: "gantt-generation",
    label: "Generazione cronoprogramma",
    description: "Proposta della programmazione temporale e del diagramma di Gantt",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "section-generation": {
    id: "section-generation",
    label: "Redazione sezioni descrittive",
    description: "Proposta delle sezioni descrittive del PSC",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
  "consistency-check": {
    id: "consistency-check",
    label: "Verifica coerenza",
    description: "Verifica di coerenza e completezza dei contenuti generati",
    requiresCheckpoint: false,
    checkpointPassed: false,
  },
};
