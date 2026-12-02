/**
 * Client HTTP per OpenRouter.
 *
 * Responsabilità:
 * - Costruzione delle richieste HTTP verso gli endpoint OpenRouter
 * - Inserimento degli header di autenticazione
 * - Parsing delle risposte
 * - Normalizzazione degli errori
 * - Timeout e AbortController
 * - Controllo degli status HTTP
 * - Gestione delle risposte malformate
 *
 * Il client è indipendente dall'interfaccia grafica e può essere utilizzato
 * successivamente dalla FASE 4C senza dipendere dai componenti React.
 */

import { AIError } from "../errors/ai-errors";
import { normalizeError } from "../errors/error-normalizer";
import { createOpenRouterError } from "./openrouter-errors";
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  OpenRouterErrorResponse,
  OpenRouterModelsResponse,
} from "./openrouter-types";
import type { AIConfig } from "../ai-config";

/**
 * Opzioni per una richiesta generica.
 */
interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

/**
 * Client OpenRouter.
 */
export class OpenRouterClient {
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;

  constructor(config: AIConfig) {
    this.baseUrl = config.baseUrl.endsWith("/")
      ? config.baseUrl.slice(0, -1)
      : config.baseUrl;
    this.defaultTimeoutMs = config.timeoutMs;
  }

  /**
   * Esegue una richiesta JSON con timeout e gestione errori.
   */
  private async request<T>(
    path: string,
    init: RequestInit,
    options: RequestOptions = {}
  ): Promise<T> {
    const { signal, timeoutMs = this.defaultTimeoutMs } = options;

    const controller = new AbortController();
    const combinedSignal = signal
      ? this.combineSignals(signal, controller.signal)
      : controller.signal;

    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: combinedSignal,
        headers: {
          "Content-Type": "application/json",
          ...init.headers,
        },
      });

      if (!response.ok) {
        let errorBody: OpenRouterErrorResponse | null = null;
        try {
          errorBody = (await response.json()) as OpenRouterErrorResponse;
        } catch {
          // Ignora errori di parsing del body di errore
        }
        throw createOpenRouterError(errorBody ?? { error: { message: `HTTP ${response.status}` } }, response.status);
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("application/json")) {
        throw new AIError({
          code: "invalid-json",
          message: "Risposta non JSON da OpenRouter",
          statusCode: response.status,
          provider: "openrouter",
          retryable: false,
          billable: false,
        });
      }

      let parsed: T;
      try {
        parsed = (await response.json()) as T;
      } catch {
        throw new AIError({
          code: "invalid-json",
          message: "Risposta JSON non valida da OpenRouter",
          statusCode: response.status,
          provider: "openrouter",
          retryable: false,
          billable: false,
        });
      }
      return parsed;
    } catch (error) {
      if (error instanceof AIError) {
        throw error;
      }
      throw normalizeError(error);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Combina due AbortSignal in uno solo.
   */
  private combineSignals(signal1: AbortSignal, signal2: AbortSignal): AbortSignal {
    const combined = new AbortController();
    const abort = () => combined.abort();
    signal1.addEventListener("abort", abort, { once: true });
    signal2.addEventListener("abort", abort, { once: true });
    return combined.signal;
  }

  /**
   * Recupera l'elenco dei modelli disponibili.
   */
  async listModels(signal?: AbortSignal): Promise<OpenRouterModelsResponse> {
    return this.request<OpenRouterModelsResponse>("/models", {
      method: "GET",
    }, { signal });
  }

  /**
   * Invia una richiesta di chat completions.
   */
  async createChatCompletion(
    request: ChatCompletionRequest,
    signal?: AbortSignal
  ): Promise<ChatCompletionResponse> {
    return this.request<ChatCompletionResponse>("/chat/completions", {
      method: "POST",
      body: JSON.stringify(request),
    }, { signal });
  }

  /**
   * Verifica che l'endpoint dei modelli sia raggiungibile e risponda.
   * Non invia dati del progetto.
   */
  async ping(signal?: AbortSignal): Promise<{ ok: boolean; reachable: boolean }> {
    try {
      await this.listModels(signal);
      return { ok: true, reachable: true };
    } catch (error) {
      const aiError = normalizeError(error);
      return {
        ok: false,
        reachable: aiError.code !== "network-error" && aiError.code !== "cors-error",
        message: aiError.message,
        code: aiError.code,
      };
    }
  }
}
