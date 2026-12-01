/**
 * Funzioni di integrità per gli archivi JSON condivisi.
 * Utilizza Web Crypto API (crypto.subtle.digest) per SHA-256.
 * Nessuna dipendenza esterna.
 */

export interface HashResult {
  sha256: string;
  matched: boolean;
}

/**
 * Calcola l'hash SHA-256 di un ArrayBuffer e lo restituisce come stringa esadecimale.
 * Lancia un errore se Web Crypto API non è disponibile.
 */
export async function computeSHA256(data: ArrayBuffer): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("Web Crypto API non disponibile in questo ambiente.");
  }
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Converte una stringa in Uint8Array (UTF-8).
 */
export function encodeUtf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * Verifica che l'hash SHA-256 del contenuto corrisponda all'hash atteso.
 */
export async function verifySHA256(
  content: string | ArrayBuffer,
  expectedSha256: string
): Promise<HashResult> {
  const data =
    typeof content === "string" ? encodeUtf8(content) : new Uint8Array(content);
  const computed = await computeSHA256(data);
  return {
    sha256: computed,
    matched: computed.toLowerCase() === expectedSha256.toLowerCase(),
  };
}

/**
 * Verifica che un hash SHA-256 sia formato da 64 caratteri esadecimali.
 */
export function isValidSHA256(hash: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(hash);
}
