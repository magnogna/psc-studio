/**
 * Servizio di test connessione OpenRouter.
 *
 * Verifica che la chiave API sia accettata e che OpenRouter sia raggiungibile,
 * senza inviare dati del progetto e senza effettuare richieste a pagamento
 * quando è possibile evitare.
 */

import { OpenRouterClient } from "../openrouter/openrouter-client";
import { CredentialProvider } from "../credentials/credential-provider";
import type { ConnectionTestResult } from "../../types";
import { normalizeError } from "../errors/error-normalizer";

/**
 * Servizio di test connessione.
 */
export class ConnectionService {
  private readonly client: OpenRouterClient;
  private readonly credentialProvider: CredentialProvider;

  constructor(client: OpenRouterClient, credentialProvider: CredentialProvider) {
    this.client = client;
    this.credentialProvider = credentialProvider;
  }

  /**
   * Esegue un test di connessione.
   * Utilizza l'endpoint /models come verifica minima di autenticazione.
   */
  async testConnection(signal?: AbortSignal): Promise<ConnectionTestResult> {
    const key = this.credentialProvider.getKey();

    if (!key) {
      return {
        ok: false,
        authenticated: false,
        reachable: false,
        message: "Chiave API non configurata",
        errorCode: "api-key-missing",
      };
    }

    try {
      const pingResult = await this.client.ping(signal);
      if (!pingResult.ok) {
        return {
          ok: false,
          authenticated: pingResult.authenticated === true,
          reachable: pingResult.reachable === true,
          message: pingResult.message ?? "Connessione OpenRouter non riuscita",
          errorCode: pingResult.code,
        };
      }
      return {
        ok: true,
        authenticated: true,
        reachable: true,
        message: "Connessione OpenRouter verificata",
      };
    } catch (error) {
      const aiError = normalizeError(error);
      return {
        ok: false,
        authenticated: aiError.code !== "network-error" && aiError.code !== "cors-error",
        reachable: aiError.code !== "network-error" && aiError.code !== "cors-error",
        message: aiError.message,
        errorCode: aiError.code,
      };
    }
  }
}
