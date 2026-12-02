/**
 * Test per il servizio modelli OpenRouter.
 * Utilizza mock di fetch, nessuna chiamata reale.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { OpenRouterClient } from "@/lib/ai/openrouter/openrouter-client";
import { ModelsService } from "@/lib/ai/openrouter/openrouter-models";
import { createAIConfig } from "@/lib/ai/ai-config";
import type { OpenRouterModel } from "@/lib/ai/types";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockModelsResponse(models: any[]): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok: true,
    status: 200,
    statusText: "OK",
    json: vi.fn().mockResolvedValue({ data: models }),
    text: vi.fn().mockResolvedValue(JSON.stringify({ data: models })),
    headers: new Headers({ "content-type": "application/json" }),
  } as unknown as Response);
}

function mockFetchError(message: string): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error(message));
}

const config = createAIConfig({ baseUrl: "https://openrouter.ai/api/v1" });

describe("ModelsService - recupero modelli", () => {
  it("estrae correttamente i modelli dalla risposta API", async () => {
    mockModelsResponse([
      {
        id: "openrouter/auto",
        name: "OpenRouter Auto",
        created: 1234567890,
        description: "Modello di prova",
        context_length: 128000,
        architecture: { modality: "text->text", tokenizer: "cl100k_base", instruct_type: "default" },
        pricing: { prompt: "0.5", completion: "1.5" },
        top_provider: { context_length: 128000, max_completion_tokens: 4096, is_moderated: false },
      },
      {
        id: "anthropic/claude-3-haiku",
        name: "Claude 3 Haiku",
        context_length: 200000,
        pricing: { prompt: "0.25", completion: "1.25" },
      },
    ]);

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    const models = await service.getModels();

    expect(models.length).toBe(2);
    expect(models[0].id).toBe("openrouter/auto");
    expect(models[0].name).toBe("OpenRouter Auto");
    expect(models[0].contextLength).toBe(128000);
    expect(models[0].pricing?.prompt).toBe("0.5");
    expect(models[1].provider).toBe("anthropic");
  });

  it("gestisce modelli con dati incompleti", async () => {
    mockModelsResponse([
      { id: "minimal-model", name: "Minimal" },
    ]);

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    const models = await service.getModels();

    expect(models.length).toBe(1);
    expect(models[0].id).toBe("minimal-model");
    expect(models[0].contextLength).toBeUndefined();
    expect(models[0].pricing).toBeUndefined();
  });

  it("gestisce errori di rete", async () => {
    mockFetchError("DNS failure");

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    await expect(service.getModels()).rejects.toThrow();
  });

  it("usa la cache entro il TTL", async () => {
    mockModelsResponse([
      { id: "cached-model", name: "Cached" },
    ]);

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    await service.getModels();
    await service.getModels();

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("ignora la cache con forceRefresh", async () => {
    mockModelsResponse([
      { id: "model-a", name: "A" },
      { id: "model-b", name: "B" },
    ]);

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    await service.getModels();
    await service.getModels(true);

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("trova un modello per ID", async () => {
    mockModelsResponse([
      { id: "target-model", name: "Target" },
    ]);

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    const found = await service.findModel("target-model");
    const notFound = await service.findModel("inesistente");

    expect(found?.id).toBe("target-model");
    expect(notFound).toBeNull();
  });

  it("invalida la cache", async () => {
    mockModelsResponse([{ id: "model-1", name: "One" }]);

    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);
    await service.getModels();
    service.invalidateCache();
    mockModelsResponse([{ id: "model-2", name: "Two" }]);
    await service.getModels();

    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });
});

describe("ModelsService - capacità", () => {
  it("indica supporto output strutturato quando architettura presente", () => {
    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);

    const model: OpenRouterModel = {
      id: "test/model",
      name: "Test",
      architecture: { modality: "text->text", tokenizer: "cl100k", instruct_type: "default" },
    };
    expect(service.supportsStructuredOutput(model)).toBe(true);
  });

  it("indica assenza supporto output strutturato senza architettura", () => {
    const client = new OpenRouterClient(config);
    const service = new ModelsService(client);

    const model: OpenRouterModel = { id: "test/model", name: "Test" };
    expect(service.supportsStructuredOutput(model)).toBe(false);
  });
});
