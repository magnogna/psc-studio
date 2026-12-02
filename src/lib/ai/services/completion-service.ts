/**
 * Servizio Chat Completions OpenRouter.
 *
 * Invia richieste di completamento al modello selezionato,
 * con supporto output strutturati, timeout, AbortController
 * e validazione locale delle risposte.
 *
 * Non invia automaticamente dati del progetto.
 * Non modifica direttamente IndexedDB.
 */

import { OpenRouterClient } from "../openrouter/openrouter-client";
import {
  buildCompletionResult,
  calculateCost,
  extractContent,
  extractUsage,
} from "../openrouter/openrouter-response";
import type { ChatCompletionRequest } from "../openrouter/openrouter-types";
import type { CompletionResult } from "../../types";
import { AIError } from "../errors/ai-errors";
import { normalizeError } from "../errors/error-normalizer";

/**
 * Servizio completions.
 */
export class CompletionService {
  private readonly client: OpenRouterClient;
  private activeController: AbortController | null = null;

  constructor(client: OpenRouterClient) {
    this.client = client;
  }

  /**
   * Invia una richiesta di completamento.
   * La risposta viene validata localmente prima di essere restituita.
   */
  async complete(
    request: ChatCompletionRequest,
    modelPricing: { prompt?: string; completion?: string } | undefined,
    signal?: AbortSignal
  ): Promise<CompletionResult> {
    // Cancella eventuali richieste precedenti ancora in corso
    this.cancelPending();

    const controller = new AbortController();
    this.activeController = controller;

    const combinedSignal = signal
      ? this.combineSignals(signal, controller.signal)
      : controller.signal;

    try {
      const response = await this.client.createChatCompletion(request, combinedSignal);
      const content = extractContent(response);

      if (content === null || content === undefined) {
        throw new AIError({
          code: "incomplete-response",
          message: "Risposta incompleta da OpenRouter",
          provider: "openrouter",
          retryable: false,
          billable: false,
        });
      }

      return buildCompletionResult(response, modelPricing);
    } catch (error) {
      if (error instanceof AIError) {
        throw error;
      }
      throw normalizeError(error);
    } finally {
      if (this.activeController === controller) {
        this.activeController = null;
      }
    }
  }

  /**
   * Annulla la richiesta in corso, se presente.
   */
  cancelPending(): void {
    if (this.activeController) {
      this.activeController.abort();
      this.activeController = null;
    }
  }

  /**
   * Verifica se c'è una richiesta in corso.
   */
  isPending(): boolean {
    return this.activeController !== null;
  }

  /**
   * Combina due AbortSignal.
   */
  private combineSignals(signal1: AbortSignal, signal2: AbortSignal): AbortSignal {
    const combined = new AbortController();
    const abort = () => combined.abort();
    signal1.addEventListener("abort", abort, { once: true });
    signal2.addEventListener("abort", abort, { once: true });
    return combined.signal;
  }

  /**
   * Calcola il costo basato sull'uso e sui prezzi del modello.
   */
  calculateCost(
    usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number },
    pricing: { prompt?: string; completion?: string } | undefined
  ) {
    return calculateCost(usage, pricing);
  }
}
