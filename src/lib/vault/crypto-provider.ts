/**
 * Operazioni crittografiche di base per il vault di OpenPSC Studio.
 *
 * Utilizza esclusivamente Web Crypto API nativa del browser.
 * Non introduce librerie crittografiche esterne.
 *
 * Algoritmo: AES-GCM a 256 bit con IV casuale per ogni operazione.
 * Fornisce riservatezza e integrità (AEAD - Authenticated Encryption with Associated Data).
 */

import {
  VAULT_KEY_LENGTH,
  VAULT_IV_LENGTH,
  VAULT_TAG_LENGTH,
  VAULT_SALT_LENGTH,
} from "./constants";
export { computeSHA256 } from "../archives/archive-integrity";

/**
 * Genera una chiave casuale simmetrica AES-GCM.
 */
export async function generateRandomKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    {
      name: "AES-GCM",
      length: VAULT_KEY_LENGTH,
    },
    true, // extractable: necessario per esportare la chiave nel vault protetto
    ["encrypt", "decrypt"],
  );
}

/**
 * Esporta una chiave AES-GCM in formato raw (ArrayBuffer).
 */
export async function exportKey(key: CryptoKey): Promise<ArrayBuffer> {
  return crypto.subtle.exportKey("raw", key);
}

/**
 * Importa una chiave AES-GCM da ArrayBuffer raw.
 */
export async function importKey(keyData: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "AES-GCM", length: VAULT_KEY_LENGTH },
    true, // extractable
    ["encrypt", "decrypt"],
  );
}

/**
 * Cifra dati con AES-GCM.
 *
 * @param key - Chiave di cifratura.
 * @param plaintext - Dati in chiaro da cifrare.
 * @param additionalData - Dati associati non cifrati (opzionali, per autenticazione).
 * @returns Oggetto con iv (base64) e ciphertext (base64).
 */
export async function encrypt(
  key: CryptoKey,
  plaintext: ArrayBuffer,
  additionalData?: ArrayBuffer
): Promise<{ iv: string; ciphertext: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(VAULT_IV_LENGTH));

  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData,
    },
    key,
    plaintext,
  );

  return {
    iv: arrayBufferToBase64(iv),
    ciphertext: arrayBufferToBase64(ciphertext),
  };
}

/**
 * Decifra dati cifrati con AES-GCM.
 *
 * @param key - Chiave di decifrazione.
 * @param iv - Vettore di inizializzazione (base64).
 * @param ciphertext - Dati cifrati (base64).
 * @param additionalData - Dati associati non cifrati (opzionali).
 * @returns Dati in chiaro decifrati.
 * @throws se l'integrità non è verificata (AES-GCM verifica l'autenticità).
 */
export async function decrypt(
  key: CryptoKey,
  iv: string,
  ciphertext: string,
  additionalData?: ArrayBuffer
): Promise<ArrayBuffer> {
  const ivBytes = base64ToArrayBuffer(iv);
  const ciphertextBytes = base64ToArrayBuffer(ciphertext);

  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: ivBytes,
      additionalData,
    },
    key,
    ciphertextBytes,
  );
}

/**
 * Converte un ArrayBuffer in stringa base64.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Converte una stringa base64 in ArrayBuffer.
 */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Converte una stringa in ArrayBuffer (UTF-8).
 */
export function stringToArrayBuffer(str: string): ArrayBuffer {
  return new TextEncoder().encode(str).buffer;
}

/**
 * Converte un ArrayBuffer in stringa (UTF-8).
 */
export function arrayBufferToString(buffer: ArrayBuffer): string {
  return new TextDecoder().decode(buffer);
}

/**
 * Genera un identificativo univoco (UUID v4).
 */
export function generateUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Genera un sale casuale per PBKDF2.
 */
export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(VAULT_SALT_LENGTH));
}

/**
 * Wraps (cifra) una chiave con un'altra chiave.
 * Usato per proteggere la vault key con la chiave derivata dalla password.
 *
 * @param wrappingKey - Chiave usata per il wrapping.
 * @param keyToWrap - Chiave da avvolgere.
 * @param wrapIv - Vettore di inizializzazione per l'operazione di wrapping.
 * @returns ArrayBuffer contenente la chiave avvolta.
 */
export async function wrapKey(
  wrappingKey: CryptoKey,
  keyToWrap: CryptoKey,
  wrapIv: Uint8Array
): Promise<ArrayBuffer> {
  return crypto.subtle.wrapKey(
    "raw",
    keyToWrap,
    wrappingKey,
    { name: "AES-GCM", iv: wrapIv },
  );
}

/**
 * Unwraps (decifra) una chiave con un'altra chiave.
 *
 * @param wrappingKey - Chiave usata per l'unwrapping.
 * @param wrappedKey - Chiave avvolta da decifrare.
 * @param wrapIv - Vettore di inizializzazione usato nel wrapping originale.
 * @returns Chiave crittografica decifrata.
 */
export async function unwrapKey(
  wrappingKey: CryptoKey,
  wrappedKey: ArrayBuffer,
  wrapIv: Uint8Array
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "raw",
    wrappedKey,
    wrappingKey,
    { name: "AES-GCM", iv: wrapIv },
    { name: "AES-GCM", length: VAULT_KEY_LENGTH },
    true,
    ["encrypt", "decrypt"],
  );
}

/**
 * Calcola un hash SHA-256 di dati.
 * Usato per verificare l'integrità.
 */
export async function hashSHA256(data: ArrayBuffer): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", data);
}

/**
 * Converte un ArrayBuffer in stringa esadecimale.
 */
export function arrayBufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return bytes
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Converte una stringa esadecimale in ArrayBuffer.
 */
export function hexToArrayBuffer(hex: string): ArrayBuffer {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes.buffer;
}

/**
 * Genera una coppia di chiavi per la derivazione deterministica (opzionale, per uso futuro).
 */
export async function generateKeyPair(): Promise<{ publicKey: CryptoKey; privateKey: CryptoKey }> {
  return crypto.subtle.generateKey(
    {
      name: "ECDSA",
      namedCurve: "P-256",
    },
    true,
    ["sign", "verify"],
  );
}

/**
 * Deriva una chiave HMAC-SHA-256 dalla vault key per l'autenticazione dei metadati di backup.
 * La chiave derivata NON viene mai persistita: esiste solo in memoria durante l'operazione.
 *
 * Utilizza HKDF-SHA-256 con dominio di separazione per derivare una chiave indipendente
 * dalla chiave di cifratura AES-GCM del vault.
 *
 * Il dominio di separazione ("psc-vault-backup-auth-v2") impedisce che la stessa chiave
 * venga riutilizzata per scopi diversi.
 *
 * @param vaultKey - Chiave del vault già estratta (raw).
 * @returns Chiave HMAC-SHA-256 pronta per operazioni sign/verify.
 */
export async function deriveHmacKeyFromVaultKey(vaultKey: CryptoKey): Promise<CryptoKey> {
  const vaultKeyRaw = await crypto.subtle.exportKey("raw", vaultKey);
  // Sale a zero per HKDF (nessun sale esterno disponibile, la casualità deriva dalla vault key)
  const salt = new Uint8Array(32);
  const info = new TextEncoder().encode("psc-vault-backup-auth-v2");

  // Importa la chiave vault come materiale per HKDF con permesso deriveKey
  const hkdfKeyMaterial = await crypto.subtle.importKey(
    "raw",
    vaultKeyRaw,
    { name: "HKDF" },
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info,
    },
    hkdfKeyMaterial,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign", "verify"],
  );
}

/**
 * Calcola un tag HMAC-SHA-256 su dati serializzati.
 *
 * @param hmacKey - Chiave HMAC.
 * @param data - Dati da autenticare.
 * @returns Tag HMAC in base64.
 */
export async function computeHmac(hmacKey: CryptoKey, data: ArrayBuffer): Promise<string> {
  const tag = await crypto.subtle.sign("HMAC", hmacKey, data);
  return arrayBufferToBase64(tag);
}

/**
 * Verifica un tag HMAC-SHA-256 su dati serializzati.
 *
 * @param hmacKey - Chiave HMAC.
 * @param data - Dati da autenticare.
 * @param tag - Tag HMAC in base64 da verificare.
 * @returns true se il tag è valido.
 */
export async function verifyHmac(
  hmacKey: CryptoKey,
  data: ArrayBuffer,
  tag: string
): Promise<boolean> {
  try {
    const tagBuffer = base64ToArrayBuffer(tag);
    return await crypto.subtle.verify("HMAC", hmacKey, tagBuffer, data);
  } catch {
    return false;
  }
}
