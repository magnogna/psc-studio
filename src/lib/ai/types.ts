/**
 * Tipi condivisi del modulo AI di OpenPSC Studio.
 *
 * Fase 4B: infrastruttura OpenRouter, non ancora l'assistente completo per il PSC.
 * Nessun dato del PSC viene trasmesso automaticamente.
 */

export type AIProvider = "openrouter";

export interface AIConfig {
  provider: AIProvider;
  baseUrl: string;
  timeoutMs: number;
  maxRequestSizeBytes: number;
}

/**
 * Stato della chiave API in memoria.
 */
export interface CredentialState {
  hasKey: boolean;
  keyMasked: string;
  configuredAt: number | null;
}

/**
 * Risultato di un test di connessione.
 */
export interface ConnectionTestResult {
  ok: boolean;
  authenticated: boolean;
  reachable: boolean;
  message: string;
  errorCode?: string;
}

/**
 * Informazioni su un modello OpenRouter recuperate dinamicamente.
 */
export interface OpenRouterModel {
  id: string;
  name: string;
  provider?: string;
  description?: string;
  contextLength?: number;
  maxCompletionTokens?: number;
  inputModality?: string[];
  outputModality?: string[];
  pricing?: {
    prompt?: string;
    completion?: string;
    unit?: string;
  };
  supportedParameters?: string[];
  architecture?: {
    modality?: string;
    tokenizer?: string;
    instruct_type?: string;
  } | null;
  topProvider?: {
    context_length?: number;
    max_completion_tokens?: number;
    is_moderated?: boolean;
  } | null;
}

/**
 * Risultato di una richiesta di completamento.
 */
export interface CompletionResult<T = unknown> {
  ok: boolean;
  data?: T;
  raw?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  cost?: {
    prompt?: number;
    completion?: number;
    total?: number;
    unit?: string;
  };
  error?: AIError;
}

export type ProposalSource = "catalog" | "user" | "ai";

export type ProposalStatus = "pending" | "approved" | "rejected" | "modified" | "superseded";

export interface AIProposal<T = unknown> {
  id: string;
  type: string;
  status: ProposalStatus;
  source: ProposalSource;
  catalogId?: string;
  catalogVersion?: string;
  data: T;
  justification?: string;
  sources?: Array<{
    authority: string;
    title: string;
    url?: string;
    version?: string;
    accessedAt: string;
    pageOrSection?: string;
    contentSupported: string;
    license?: string;
    verified: boolean;
  }>;
  createdAt: string;
  reviewedAt?: string;
}

/**
 * Errore tipizzato del modulo AI.
 */
export interface AIError {
  code: string;
  message: string;
  statusCode?: number;
  provider?: string;
  retryable: boolean;
  billable: boolean;
}
