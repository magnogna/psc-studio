/**
 * Configurazione del modulo AI OpenRouter di OpenPSC Studio.
 *
 * La chiave API non è mai memorizzata qui: viene gestita da CredentialProvider.
 */

import type { AIConfig } from "./types";

const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_REQUEST_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface AIConfigOptions {
  baseUrl?: string;
  timeoutMs?: number;
  maxRequestSizeBytes?: number;
}

/**
 * Crea una configurazione AI con valori di default sicuri.
 * Non contiene mai la chiave API.
 */
export function createAIConfig(options: AIConfigOptions = {}): AIConfig {
  return {
    provider: "openrouter",
    baseUrl: options.baseUrl ?? DEFAULT_BASE_URL,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxRequestSizeBytes: options.maxRequestSizeBytes ?? DEFAULT_MAX_REQUEST_SIZE_BYTES,
  };
}

export { DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS, DEFAULT_MAX_REQUEST_SIZE_BYTES };
