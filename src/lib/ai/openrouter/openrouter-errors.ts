/**
 * Errori specifici di OpenRouter.
 *
 * Normalizzano le risposte dell'API OpenRouter in AIError tipizzati.
 */

import { AIError, createAIErrorFromStatus, type AIErrorCode } from "../errors/ai-errors";
import type { OpenRouterErrorResponse } from "./openrouter-types";

/**
 * Crea un AIError da una risposta di errore OpenRouter.
 */
export function createOpenRouterError(
  response: OpenRouterErrorResponse,
  statusCode: number
): AIError {
  const message =
    response.error?.message ?? `Errore OpenRouter ${statusCode}`;
  return createAIErrorFromStatus(statusCode, message, {
    provider: "openrouter",
  });
}

/**
 * Codici errore specifici OpenRouter mappati.
 */
export const OPENROUTER_ERROR_CODES: Record<string, AIErrorCode> = {
  model_not_found: "model-not-available",
  invalid_api_key: "api-key-invalid",
  rate_limit_exceeded: "rate-limited",
  context_length_exceeded: "bad-request",
  unsupported_parameter: "model-parameter-not-supported",
};
