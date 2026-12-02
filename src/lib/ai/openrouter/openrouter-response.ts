/**
 * Gestione delle risposte OpenRouter.
 *
 * Estrazione di uso, costi e contenuto dalle risposte di chat completions.
 * I valori di costo sono mostrati solo quando disponibili nei dati restituiti.
 */

import type { ChatCompletionResponse } from "./openrouter-types";
import type { CompletionResult } from "../../types";

/**
 * Estrae il contenuto testuale dalla risposta di completamento.
 */
export function extractContent(response: ChatCompletionResponse): string | null {
  const choice = response.choices?.[0];
  return choice?.message?.content ?? null;
}

/**
 * Estrae le informazioni di utilizzo token, se disponibili.
 */
export function extractUsage(response: ChatCompletionResponse) {
  return response.usage ?? undefined;
}

/**
 * Calcola il costo stimato basato sui prezzi del modello e sull'uso effettivo.
 * Restituisce undefined se i prezzi non sono disponibili.
 */
export function calculateCost(
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number },
  pricing: { prompt?: string; completion?: string } | undefined
) {
  if (!pricing || !usage) {
    return undefined;
  }

  const promptPrice = pricing.prompt ? parseFloat(pricing.prompt) : undefined;
  const completionPrice = pricing.completion ? parseFloat(pricing.completion) : undefined;

  if (promptPrice === undefined || completionPrice === undefined) {
    return undefined;
  }

  const promptTokens = usage.prompt_tokens ?? 0;
  const completionTokens = usage.completion_tokens ?? 0;

  // I prezzi OpenRouter sono espressi per 1 milione di token
  const promptCost = (promptTokens / 1_000_000) * promptPrice;
  const completionCost = (completionTokens / 1_000_000) * completionPrice;

  return {
    prompt: promptCost,
    completion: completionCost,
    total: promptCost + completionCost,
    unit: "USD",
  };
}

/**
 * Costruisce un CompletionResult da una risposta OpenRouter.
 */
export function buildCompletionResult(
  response: ChatCompletionResponse,
  pricing: { prompt?: string; completion?: string } | undefined
): CompletionResult {
  const content = extractContent(response);
  const usage = extractUsage(response);
  const cost = usage ? calculateCost(usage, pricing) : undefined;

  return {
    ok: true,
    data: content,
    raw: content,
    usage,
    cost,
  };
}
