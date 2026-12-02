/**
 * Servizio modelli di alto livello.
 *
 * Espone il recupero dei modelli, la selezione e la verifica delle capacità
 * per l'interfaccia utente.
 */

import { ModelsService } from "../openrouter/openrouter-models";
import type { OpenRouterModel } from "../../types";

/**
 * Servizio modelli esposto all'interfaccia.
 */
export class ModelSelectionService {
  private readonly modelsService: ModelsService;
  private selectedModelId: string | null = null;

  constructor(modelsService: ModelsService) {
    this.modelsService = modelsService;
  }

  /**
   * Recupera l'elenco dei modelli disponibili.
   */
  async getAvailableModels(signal?: AbortSignal): Promise<OpenRouterModel[]> {
    return this.modelsService.getModels(false, signal);
  }

  /**
   * Aggiorna la lista dei modelli ignorando la cache.
   */
  async refreshModels(signal?: AbortSignal): Promise<OpenRouterModel[]> {
    return this.modelsService.getModels(true, signal);
  }

  /**
   * Seleziona un modello esplicitamente.
   */
  selectModel(modelId: string): void {
    this.selectedModelId = modelId;
  }

  /**
   * Restituisce l'ID del modello selezionato.
   */
  getSelectedModelId(): string | null {
    return this.selectedModelId;
  }

  /**
   * Deseleziona il modello corrente.
   */
  deselectModel(): void {
    this.selectedModelId = null;
  }

  /**
   * Trova un modello per ID.
   */
  async findModel(modelId: string, signal?: AbortSignal): Promise<OpenRouterModel | null> {
    return this.modelsService.findModel(modelId, signal);
  }

  /**
   * Verifica se il modello selezionato supporta output strutturato.
   */
  async selectedModelSupportsStructuredOutput(signal?: AbortSignal): Promise<boolean> {
    if (!this.selectedModelId) {
      return false;
    }
    const model = await this.findModel(this.selectedModelId, signal);
    if (!model) {
      return false;
    }
    return this.modelsService.supportsStructuredOutput(model);
  }

  /**
   * Invalida la cache dei modelli.
   */
  invalidateCache(): void {
    this.modelsService.invalidateCache();
  }
}
