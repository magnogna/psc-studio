/**
 * Tipi OpenRouter specifici per l'API ufficiale.
 *
 * Basati su https://openrouter.ai/docs
 * Prima di qualsiasi modifica, verificare la documentazione aggiornata.
 */

/**
 * Risposta dell'endpoint /api/v1/models
 */
export interface OpenRouterModelsResponse {
  data: OpenRouterModelData[];
}

/**
 * Singolo modello restituito da OpenRouter
 */
export interface OpenRouterModelData {
  id: string;
  name: string;
  created?: number;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    tokenizer?: string;
    instruct_type?: string;
  } | null;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  top_provider?: {
    context_length?: number;
    max_completion_tokens?: number;
    is_moderated?: boolean;
  } | null;
}

/**
 * Parametri della richiesta Chat Completions
 */
export interface ChatCompletionRequest {
  model: string;
  messages: Array<{
    role: "system" | "user" | "assistant" | "tool";
    content: string;
  }>;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  response_format?: {
    type: "text" | "json_object";
    schema?: unknown;
  };
  stream?: boolean;
}

/**
 * Risposta Chat Completions
 */
export interface ChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string | null;
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

/**
 * Errore restituito da OpenRouter
 */
export interface OpenRouterErrorResponse {
  error: {
    message: string;
    type?: string;
    code?: number | string;
    param?: string | null;
  };
}
