/**
 * Normalizzazione degli errori OpenRouter e di rete.
 *
 * Converte eccezioni grezze (Error, Response, eventi di rete) in AIError
 * tipizzati, senza mai esporre chiavi API o dati personali nei messaggi.
 */

import { AIError, createAIErrorFromStatus, type AIErrorCode } from "./ai-errors";

/**
 * Classifica un errore di fetch come CORS o rete.
 */
function classifyFetchError(error: unknown): AIErrorCode {
  if (error instanceof Error) {
    const name = error.name;
    const message = error.message.toLowerCase();
    if (name === "AbortError" || message.includes("aborted")) {
      return "request-aborted";
    }
    if (message.includes("cors")) {
      return "cors-error";
    }
    if (message.includes("failed to fetch") || message.includes("network")) {
      return "network-error";
    }
    if (message.includes("timeout") || message.includes("timed out")) {
      return "timeout";
    }
  }
  return "network-error";
}

/**
 * Normalizza un errore sconosciuto in AIError.
 */
export function normalizeError(error: unknown): AIError {
  if (error instanceof AIError) {
    return error;
  }

  if (error instanceof Response) {
    return createAIErrorFromStatus(error.status, `Errore HTTP ${error.status}`, {
      provider: "openrouter",
    });
  }

  if (error instanceof Error) {
    const code = classifyFetchError(error);
    return new AIError({
      code,
      message: error.message || "Errore sconosciuto durante la richiesta AI",
      cause: error,
      provider: "openrouter",
      retryable: code === "timeout" || code === "network-error" || code === "rate-limited",
      billable: false,
    });
  }

  return new AIError({
    code: "unknown",
    message: "Errore sconosciuto durante la richiesta AI",
    provider: "openrouter",
    retryable: false,
    billable: false,
  });
}

/**
 * Verifica se un errore è retryable (senza addebiti).
 */
export function isRetryableError(error: unknown): boolean {
  const aiError = normalizeError(error);
  return aiError.retryable === true && aiError.billable === false;
}
