/**
 * Derivazione chiave da password per il vault di OpenPSC Studio.
 *
 * Utilizza PBKDF2-SHA-256 con sale casuale per derivare una chiave di protezione
 * dalla password principale dell'utente.
 *
 * La chiave derivata NON cifrerà direttamente i dati: proteggerà la vault key,
 * che a sua volta cifrerà i dati effettivi. Questo consente il cambio password
 * senza dover ricifrare tutti i documenti.
 */

import { computeSHA256, encodeUtf8 } from "../archives/archive-integrity";
import {
  VAULT_KEY_DERIVATION_ALGORITHM,
  VAULT_KEY_DERIVATION_HASH,
  VAULT_PBKDF2_ITERATIONS,
  VAULT_PBKDF2_MAX_ITERATIONS,
  VAULT_PBKDF2_MIN_ITERATIONS,
} from "./constants";
import { VaultError, VaultErrorCode } from "./errors";

/**
 * Genera un sale casuale per PBKDF2.
 * Il sale deve essere casuale e unico per ogni derivazione.
 */
export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

/**
 * Deriva una chiave AES-GCM da una password utilizzando PBKDF2.
 *
 * @param password - Password in chiaro fornita dall'utente.
 * @param salt - Sale casuale generato casualmente.
 * @param iterations - Numero di iterazioni PBKDF2 (default: 100.000).
 * @returns Chiave crittografica CryptoKey (AES-GCM, 256 bit).
 *
 * @throws VaultError se la derivazione fallisce.
 */
export async function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array,
  iterations: number = VAULT_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  if (!password || password.length === 0) {
    throw new VaultError({
      code: VaultErrorCode.passwordIncorrect,
      message: "La password non può essere vuota.",
      recoverable: true,
    });
  }

  // Valida i limiti delle iterazioni per prevenire attacchi DoS
  if (iterations < VAULT_PBKDF2_MIN_ITERATIONS || iterations > VAULT_PBKDF2_MAX_ITERATIONS) {
    throw new VaultError({
      code: VaultErrorCode.decryptionFailed,
      message: `Numero di iterazioni PBKDF2 non valido: ${iterations}.`,
      recoverable: false,
    });
  }

  try {
    // Importa la password come chiave materiale per PBKDF2
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      encodeUtf8(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );

    // Deriva la chiave AES-GCM
    const derivedKey = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations,
        hash: { name: VAULT_KEY_DERIVATION_HASH },
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      true, // extractable: true (necessario per esportare/wrappare la chiave derivata)
      ["encrypt", "decrypt", "wrapKey", "unwrapKey"],
    );

    return derivedKey;
  } catch (error) {
    if (error instanceof VaultError) {
      throw error;
    }
    throw new VaultError({
      code: VaultErrorCode.decryptionFailed,
      message: "Impossibile derivare la chiave dalla password.",
      recoverable: true,
      cause: error,
    });
  }
}

/**
 * Calcola un hash SHA-256 di una password per uso come identificativo non reversibile.
 * Non deve essere usato per autenticazione, solo per identificazione anonima.
 */
export async function hashPassword(password: string): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", encodeUtf8(password));
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Verifica la complessità minima di una password.
 * Non impone regole troppo rigide ma impedisce password troppo corte o banali.
 */
export function validatePasswordStrength(password: string): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!password || password.length < 8) {
    errors.push("La password deve contenere almeno 8 caratteri.");
  }

  if (password.length > 128) {
    errors.push("La password non deve superare 128 caratteri.");
  }

  // Verifica che non sia solo numeri
  if (/^\d+$/.test(password)) {
    errors.push("La password non deve contenere solo numeri.");
  }

  // Verifica che non sia solo lettere
  if (/^[a-zA-Z]+$/.test(password)) {
    errors.push("La password non deve contenere solo lettere.");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Verifica se una password derivata corrisponde a un valore hash memorizzato.
 * Usato per verificare la password senza esporla.
 */
export async function verifyPasswordHash(
  password: string,
  storedHash: string
): Promise<boolean> {
  const computedHash = await hashPassword(password);
  return computedHash === storedHash;
}
