/**
 * Provider di credenziali in memoria per la fase 4B.
 *
 * La chiave API OpenRouter è mantenuta esclusivamente in memoria volatile
 * durante la sessione. Non viene mai salvata in localStorage, sessionStorage,
 * IndexedDB, cookie, variabili VITE_, bundle, URL o log.
 *
 * Al ricaricamento della pagina la chiave deve essere reinserita.
 */

import { CredentialProvider } from "./credential-provider";
import type { CredentialState } from "../types";

/**
 * Maschera una chiave API per la visualizzazione (mostra solo gli ultimi 4 caratteri).
 */
function maskKey(key: string): string {
  if (!key || key.length <= 8) {
    return "••••••••";
  }
  return "•".repeat(key.length - 4) + key.slice(-4);
}

/**
 * Implementazione in memoria di CredentialProvider.
 */
export class MemoryCredentialProvider implements CredentialProvider {
  private key: string | null = null;
  private configuredAt: number | null = null;

  hasKey(): boolean {
    return this.key !== null && this.key.length > 0;
  }

  getKey(): string | null {
    return this.key;
  }

  setKey(key: string): void {
    if (!key || key.trim().length === 0) {
      this.clearKey();
      return;
    }
    this.key = key.trim();
    this.configuredAt = Date.now();
  }

  clearKey(): void {
    this.key = null;
    this.configuredAt = null;
  }

  getState(): CredentialState {
    return {
      hasKey: this.hasKey(),
      keyMasked: this.hasKey() ? maskKey(this.key!) : "",
      configuredAt: this.configuredAt,
    };
  }
}
