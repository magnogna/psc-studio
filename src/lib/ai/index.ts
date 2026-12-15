/**
 * Esportazioni pubbliche del modulo AI di OpenPSC Studio.
 *
 * Fase 4B: infrastruttura OpenRouter, client, credenziali in memoria,
 * servizi di connessione, modelli e completions.
 * Fase 4C: assistente AI per la redazione guidata del PSC,
 * pipeline, checkpoint, generatori, proposte, fonti e prompt.
 */

// Tipi
export type {
  AIProvider,
  AIConfig,
  CredentialState,
  ConnectionTestResult,
  OpenRouterModel,
  CompletionResult,
  ProposalSource,
  ProposalStatus,
  AIProposal,
  AIError,
} from "./types";

// Configurazione
export { createAIConfig, DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS, DEFAULT_MAX_REQUEST_SIZE_BYTES } from "./ai-config";
export type { AIConfigOptions } from "./ai-config";

// Errori
export { AIError, createAIErrorFromStatus, normalizeError, isRetryableError } from "./errors/ai-errors";
export type { AIErrorCode } from "./errors/ai-errors";

// OpenRouter
export { OpenRouterClient } from "./openrouter/openrouter-client";
export type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  OpenRouterModelsResponse,
  OpenRouterErrorResponse,
} from "./openrouter/openrouter-types";
export { createOpenRouterError, OPENROUTER_ERROR_CODES } from "./openrouter/openrouter-errors";
export {
  ModelsService,
  normalizeModel,
} from "./openrouter/openrouter-models";
export {
  extractContent,
  extractUsage,
  calculateCost,
  buildCompletionResult,
} from "./openrouter/openrouter-response";

// Credenziali
export { CredentialProvider } from "./credentials/credential-provider";
export { MemoryCredentialProvider, maskKey } from "./credentials/memory-credential-provider";

// Servizi
export { ConnectionService } from "./services/connection-service";
export { ModelSelectionService } from "./services/models-service";
export { CompletionService } from "./services/completion-service";

// Context
export { buildProjectContext, filterProjectContext, contextToText } from "./context/context-builder";
export { DEFAULT_CONTEXT_FILTER_OPTIONS } from "./context/context-types";
export type {
  ProjectContext,
  ContextState,
  ContextFilterOptions,
  DSF2SectionInfo,
} from "./context/context-types";

// Pipeline
export { PipelineManager } from "./pipeline/pipeline-manager";
export { DEFAULT_PIPELINE_CONFIG } from "./pipeline/pipeline-types";
export type {
  PipelineState,
  PipelineConfig,
  PipelineStepId,
  PipelineStep,
} from "./pipeline/pipeline-types";

// Checkpoint
export { PhaseSelectionManager } from "./checkpoint/phase-selection-manager";
export { DependencyTracker } from "./checkpoint/dependency-tracker";
export type {
  PhaseSelectionCheckpoint,
  PhaseProposal,
  WorkOperationProposal,
  PhaseSelectionResult,
} from "./checkpoint/phase-selection-types";
export type { DependencyTrace } from "./checkpoint/dependency-tracker";

// Brief
export { BriefParser } from "./brief/brief-parser";
export type {
  BriefData,
  BriefExtractionResult,
  MissingInfoItem,
} from "./brief/brief-types";

// Generatori
export {
  PhaseGenerator,
  RiskGenerator,
  MeasureGenerator,
  EquipmentGenerator,
  InterferenceGenerator,
  GanttGenerator,
  SectionGenerator,
} from "./generators";
export type {
  GeneratorInput,
  GeneratorOutput,
  BaseGenerator,
} from "./generators/generator-types";

// Proposte
export {
  ProposalManager,
  computeProposalDiff,
} from "./proposals/proposal-manager";
export type {
  Proposal,
  ProposalDiff,
  ProposalReview,
} from "./proposals/proposal-types";

// Fonti
export { SourceRegistry } from "./sources/source-registry";
export type { SourceReference } from "./sources/source-registry";

// Trasferimento PSC
export { PscTransferService } from "./transfer/psc-transfer";
export type {
  TransferResult,
  TransferStatus,
  TransferConflict,
  PscTransferConfig,
  TransferableProposalType,
  TransferableProposal,
  ParentChildRelation,
} from "./transfer/transfer-types";
export {
  DSF2_TYPE_CODES,
  PROPOSAL_SECTIONS,
  SUPPORTED_RELATIONS,
  VERIFIED_TRANSFERABLE_TYPES,
} from "./transfer/transfer-types";

// Prompt
export {
  BRIEF_SYSTEM_PROMPT,
  BRIEF_USER_PROMPT_TEMPLATE,
} from "./prompts/brief-prompts";
export {
  PHASE_SELECTION_SYSTEM_PROMPT,
  PHASE_SELECTION_USER_PROMPT_TEMPLATE,
} from "./prompts/phase-prompts";

// Validatori
export {
  openRouterModelSchema,
  validateModel,
  validateModels,
  aiJsonResponseSchema,
  validateAIResponse,
  isValidCompletionResult,
  validatePhaseProposal,
  validatePhaseSelectionCheckpoint,
} from "./validators";
