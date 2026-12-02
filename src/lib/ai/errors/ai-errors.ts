/**
 * Errori tipizzati del modulo AI di OpenPSC Studio.
 *
 * Tutti gli errori sono normalizzati: non contengono mai chiavi API,
 * dati personali o informazioni sensibili del progetto.
 */

export type AIErrorCode =
  | "api-key-missing"
  | "api-key-invalid"
  | "unauthorized"
  | "forbidden"
  | "rate-limited"
  | "bad-request"
  | "model-not-available"
  | "model-parameter-not-supported"
  | "server-error"
  | "timeout"
  | "request-aborted"
  | "cors-error"
  | "network-error"
  | "invalid-json"
  | "incomplete-response"
  | "schema-validation-failed"
  | "unknown";

export interface AIErrorOptions {
  code: AIErrorCode;
  message: string;
  statusCode?: number;
  provider?: string;
  retryable?: boolean;
  billable?: boolean;
  cause?: unknown;
}

/**
 * Errore tipizzato del modulo AI.
 */
export class AIError extends Error {
  readonly code: AIErrorCode;
  readonly statusCode?: number;
  readonly provider?: string;
  readonly retryable: boolean;
  readonly billable: boolean;
  readonly cause?: unknown;

  constructor(options: AIErrorOptions) {
    super(options.message);
    this.name = "AIError";
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.provider = options.provider;
    this.retryable = options.retryable ?? false;
    this.billable = options.billable ?? false;
    this.cause = options.cause;
  }
}

/**
 * Costruttore di errori predefiniti per codice HTTP.
 */
export function createAIErrorFromStatus(
  status: number,
  message: string,
  options: Partial<AIErrorOptions> = {}
): AIError {
  const base: AIErrorOptions = {
    code: "unknown",
    message,
    statusCode: status,
    retryable: false,
    billable: false,
    ...options,
  };

  switch (status) {
    case 401:
      return new AIError({ ...base, code: "api-key-invalid", retryable: false, billable: false });
    case 403:
      return new AIError({ ...base, code: "forbidden", retryable: false, billable: false });
    case 429:
      return new AIError({
        ...base,
        code: "rate-limited",
        message: "Limite di richieste superato. Riprova più tardi.",
        retryable: true,
        billable: false,
      });
    case 400:
      return new AIError({ ...base, code: "bad-request", retryable: false, billable: false });
    case 500:
    case 502:
    case 503:
    case 504:
      return new AIError({
        ...base,
        code: "server-error",
        retryable: true,
        billable: false,
      });
    default:
      return new AIError(base);
  }
}
