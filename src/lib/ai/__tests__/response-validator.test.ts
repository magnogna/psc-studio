/**
 * Test per i validatori di modello e risposta AI.
 * Utilizzano Zod già presente nel progetto.
 */

import { describe, it, expect } from "vitest";
import { z } from "zod";
import {
  validateModel,
  validateModels,
  validateAIResponse,
  isValidCompletionResult,
  openRouterModelSchema,
  aiJsonResponseSchema,
} from "@/lib/ai/validators/model-validator";
import type { CompletionResult } from "@/lib/ai/types";

describe("model-validator - modelli", () => {
  it("valida un modello completo", () => {
    const model = validateModel({
      id: "test/model",
      name: "Test Model",
      provider: "test",
      description: "Un modello di test",
      contextLength: 128000,
      maxCompletionTokens: 4096,
      inputModality: ["text"],
      outputModality: ["text"],
      pricing: { prompt: "0.5", completion: "1.5", unit: "per token" },
      supportedParameters: ["temperature", "max_tokens"],
      architecture: { modality: "text->text", tokenizer: "cl100k_base", instruct_type: "default" },
      topProvider: { context_length: 128000, max_completion_tokens: 4096, is_moderated: false },
    });

    expect(model.id).toBe("test/model");
    expect(model.name).toBe("Test Model");
    expect(model.contextLength).toBe(128000);
  });

  it("valida un modello minimo", () => {
    const model = validateModel({ id: "minimal", name: "Minimal" });
    expect(model.id).toBe("minimal");
    expect(model.contextLength).toBeUndefined();
  });

  it("rifiuta un modello senza id", () => {
    expect(() => validateModel({ name: "No ID" })).toThrow();
  });

  it("valida un elenco di modelli", () => {
    const models = validateModels([
      { id: "m1", name: "Model 1" },
      { id: "m2", name: "Model 2" },
    ]);
    expect(models.length).toBe(2);
    expect(models[0].id).toBe("m1");
  });

  it("rifiuta un elenco non array", () => {
    expect(() => validateModels({} as any)).toThrow();
  });
});

describe("model-validator - risposte AI", () => {
  it("valida una risposta JSON strutturata", () => {
    const data = validateAIResponse({
      type: "phase-selection",
      data: { phases: [], workOperations: [] },
      confidence: 0.9,
    });

    expect(data.type).toBe("phase-selection");
    expect(data.confidence).toBe(0.9);
  });

  it("valida una risposta con schema custom", () => {
    const schema = z.object({ value: z.string() });
    const result = validateAIResponse({ value: "ok" }, schema);
    expect(result.value).toBe("ok");
  });

  it("rifiuta una risposta non valida", () => {
    expect(() => validateAIResponse({ type: "", data: null })).toThrow();
  });
});

describe("CompletionResult", () => {
  it("identifica un risultato valido", () => {
    const result: CompletionResult = { ok: true, data: "contenuto" };
    expect(isValidCompletionResult(result)).toBe(true);
  });

  it("identifica un risultato non valido", () => {
    const result: CompletionResult = { ok: false, error: { code: "network-error", message: "Errore", provider: "openrouter", retryable: true, billable: false } };
    expect(isValidCompletionResult(result)).toBe(false);
  });

  it("identifica un risultato con dati null", () => {
    const result: CompletionResult = { ok: true, data: null };
    expect(isValidCompletionResult(result)).toBe(false);
  });
});
