/**
 * Validatori per modelli OpenRouter e risposte AI.
 *
 * Utilizzano Zod (già presente come dipendenza del progetto)
 * per la validazione runtime degli schemi.
 */

import { z } from "zod";
import type { OpenRouterModel } from "../../types";
import type { CompletionResult } from "../../types";

/**
 * Schema per un modello OpenRouter recuperato dall'API.
 */
export const openRouterModelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  provider: z.string().optional(),
  description: z.string().optional(),
  contextLength: z.number().int().nonnegative().optional(),
  maxCompletionTokens: z.number().int().nonnegative().optional(),
  inputModality: z.array(z.string()).optional(),
  outputModality: z.array(z.string()).optional(),
  pricing: z
    .object({
      prompt: z.string().optional(),
      completion: z.string().optional(),
      unit: z.string().optional(),
    })
    .optional(),
  supportedParameters: z.array(z.string()).optional(),
  architecture: z.any().optional().nullable(),
  topProvider: z.any().optional().nullable(),
});

/**
 * Valida un singolo modello OpenRouter.
 */
export function validateModel(data: unknown): OpenRouterModel {
  const result = openRouterModelSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Modello non valido: ${issues}`);
  }
  return result.data as OpenRouterModel;
}

/**
 * Valida un elenco di modelli OpenRouter.
 */
export function validateModels(data: unknown): OpenRouterModel[] {
  if (!Array.isArray(data)) {
    throw new Error("L'elenco modelli non è un array");
  }
  return data.map((item) => validateModel(item));
}

/**
 * Schema generico per una risposta JSON strutturata AI.
 * Può essere esteso nella FASE 4C con schemi specifici per ogni entità.
 */
export const aiJsonResponseSchema = z.object({
  type: z.string().min(1),
  data: z.unknown(),
  confidence: z.number().min(0).max(1).optional(),
  sources: z
    .array(
      z.object({
        authority: z.string().min(1),
        title: z.string().min(1),
        url: z.string().url().optional(),
        verified: z.boolean().optional(),
      })
    )
    .optional(),
});

/**
 * Valida una risposta JSON strutturata generata dall'AI.
 */
export function validateAIResponse<T = unknown>(
  data: unknown,
  schema?: z.ZodType<T>
): T {
  if (schema) {
    const result = schema.safeParse(data);
    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      throw new Error(`Risposta AI non valida: ${issues}`);
    }
    return result.data as T;
  }

  const result = aiJsonResponseSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Risposta AI non valida: ${issues}`);
  }
  return result.data as unknown as T;
}

/**
 * Verifica se un CompletionResult contiene dati validi.
 */
export function isValidCompletionResult(result: CompletionResult): boolean {
  return result.ok === true && result.data != null;
}
