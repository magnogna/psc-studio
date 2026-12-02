/**
 * Servizio modelli OpenRouter.
 *
 * Recupera dinamicamente l'elenco dei modelli disponibili,
 * li normalizza e consente la selezione esplicita da parte dell'utente.
 * Nessun modello è hardcodato.
 */

import { OpenRouterClient } from "../openrouter/openrouter-client";
import type { OpenRouterModel } from "../../types";
import type { OpenRouterModelsResponse, OpenRouterModelData } from "../openrouter/openrouter-types";
import { AIError } from "../errors/ai-errors";

/**
 * Converte un dato modello OpenRouter nel formato interno.
 */
function normalizeModel(data: OpenRouterModelData): OpenRouterModel {
  return {
    id: data.id,
    name: data.name || data.id,
    provider: data.id.split("/")[0] || undefined,
    description: data.description,
    contextLength: data.context_length ?? data.top_provider?.context_length,
    maxCompletionTokens: data.top_provider?.max_completion_tokens,
    inputModality: data.architecture?.modality ? [data.architecture.modality] : undefined,
    outputModality: data.architecture?.modality ? [data.architecture.modality] : undefined,
    pricing: data.pricing
      ? {
          prompt: data.pricing.prompt ?? undefined,
          completion: data.pricing.completion ?? undefined,
          unit: "per token",
        }
      : undefined,
    supportedParameters: undefined,
    architecture: data.architecture ?? null,
    topProvider: data.top_provider ?? null,
  };
}

/**
 * Servizio modelli.
 */
export class ModelsService {
  private readonly client: OpenRouterClient;
  private cache: { data: OpenRouterModel[]; fetchedAt: number } | null = null;
  private readonly cacheTTLMs = 5 * 60 * 1000; // 5 minuti

  constructor(client: OpenRouterClient) {
    this.client = client;
  }

  /**
   * Recupera i modelli disponibili da OpenRouter.
   * Usa una cache temporanea con invalidazione controllata.
   */
  async getModels(forceRefresh = false, signal?: AbortSignal): Promise<OpenRouterModel[]> {
    const now = Date.now();
    if (!forceRefresh && this.cache && now - this.cache.fetchedAt < this.cacheTTLMs) {
      return this.cache.data;
    }

    const response = await this.client.listModels(signal);
    const models = response.data.map(normalizeModel);
    this.cache = { data: models, fetchedAt: now };
    return models;
  }

  /**
   * Trova un modello per ID.
   */
  async findModel(
    modelId: string,
    signal?: AbortSignal
  ): Promise<OpenRouterModel | null> {
    const models = await this.getModels(false, signal);
    return models.find((m) => m.id === modelId) ?? null;
  }

  /**
   * Invalida la cache dei modelli.
   */
  invalidateCache(): void {
    this.cache = null;
  }

  /**
   * Verifica se un modello supporta output strutturato (JSON).
   * Basato sui dati effettivamente restituiti da OpenRouter.
   */
  supportsStructuredOutput(model: OpenRouterModel): boolean {
    // OpenRouter non espone sempre un campo esplicito per response_format.
    // Usiamo come indicazione la presenza di architettura e il fatto che
    // il modello non sia esplicitamente escluso. La validazione finale
    // avviene al momento della richiesta.
    return model.architecture != null;
  }
}
