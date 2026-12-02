/**
 * Interfaccia astratta per i provider di credenziali AI.
 *
 * La fase 4B utilizza esclusivamente MemoryCredentialProvider.
 * La fase 4D potrà integrare un provider cifrato con il vault locale
 * senza modificare questa interfaccia.
 */

import type { CredentialState } from "../types";

export interface CredentialProvider {
  /**
   * Verifica se una chiave è configurata.
   */
  hasKey(): boolean;

  /**
   * Recupera la chiave in chiaro.
   * Restituisce null se non configurata.
   */
  getKey(): string | null;

  /**
   * Imposta la chiave.
   */
  setKey(key: string): void;

  /**
   * Rimuove la chiave.
   */
  clearKey(): void;

  /**
   * Restituisce lo stato della credenziale (senza esporre la chiave).
   */
  getState(): CredentialState;

  /**
   * Testa la connessione con la chiave corrente.
   * Implementato dal servizio che usa il provider.
   */
  testConnection?(): Promise<{ ok: boolean; message: string }>;
}
