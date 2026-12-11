/**
 * Test per il modulo di crittografia (crypto-provider) del vault PSC Studio.
 * Verifica che Web Crypto API funzioni correttamente per cifratura e decifratura.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  computeSHA256,
  encodeUtf8,
  generateRandomKey,
  exportKey,
  importKey,
  encrypt,
  decrypt,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  stringToArrayBuffer,
  arrayBufferToString,
  generateUuid,
  generateSalt,
  verifyPasswordHash,
} from "@/lib/vault/crypto-provider";

describe("crypto-provider - SHA-256 hashing", () => {
  it("calcola l'hash SHA-256 di una stringa", async () => {
    const data = stringToArrayBuffer("test");
    const hash = await computeSHA256(data);
    expect(typeof hash).toBe("string");
    expect(hash.length).toBe(64); // 256 bit = 64 hex chars
  });

  it("produce lo stesso hash per lo stesso input", async () => {
    const data1 = stringToArrayBuffer("hello");
    const data2 = stringToArrayBuffer("hello");
    const hash1 = await computeSHA256(data1);
    const hash2 = await computeSHA256(data2);
    expect(hash1).toBe(hash2);
  });

  it("produce hash diversi per input diversi", async () => {
    const data1 = stringToArrayBuffer("hello");
    const data2 = stringToArrayBuffer("world");
    const hash1 = await computeSHA256(data1);
    const hash2 = await computeSHA256(data2);
    expect(hash1).not.toBe(hash2);
  });
});

describe("crypto-provider - key generation", () => {
  it("genera una chiave AES-GCM a 256 bit", async () => {
    const key = await generateRandomKey();
    expect(key).toBeDefined();
    expect(key.type).toBe("secret");
    expect(key.extractable).toBe(true);
  });

  it("esporta e riimporta una chiave correttamente", async () => {
    const key = await generateRandomKey();
    const exported = await exportKey(key);
    const imported = await importKey(exported);
    
    expect(imported).toBeDefined();
    expect(imported.type).toBe("secret");
  });
});

describe("crypto-provider - encrypt/decrypt", () => {
  let testKey: CryptoKey;

  beforeEach(async () => {
    testKey = await generateRandomKey();
  });

  it("cifra e decifra correttamente un messaggio", async () => {
    const plaintext = stringToArrayBuffer("Messaggio segreto di prova");
    const result = await encrypt(testKey, plaintext);
    
    expect(result.iv).toBeDefined();
    expect(result.ciphertext).toBeDefined();
    expect(typeof result.iv).toBe("string");
    expect(typeof result.ciphertext).toBe("string");
    
    const decrypted = await decrypt(testKey, result.iv, result.ciphertext);
    const decryptedText = arrayBufferToString(decrypted);
    expect(decryptedText).toBe("Messaggio segreto di prova");
  });

  it("rifiuta la decifratura con chiave sbagliata", async () => {
    const plaintext = stringToArrayBuffer("Testo segreto");
    const result = await encrypt(testKey, plaintext);
    
    const wrongKey = await generateRandomKey();
    
    await expect(decrypt(wrongKey, result.iv, result.ciphertext)).rejects.toThrow();
  });

  it("rifiuta la decifratura con IV errato", async () => {
    const plaintext = stringToArrayBuffer("Testo segreto");
    const result = await encrypt(testKey, plaintext);
    
    const wrongIV = arrayBufferToBase64(crypto.getRandomValues(new Uint8Array(12)));
    
    await expect(decrypt(testKey, wrongIV, result.ciphertext)).rejects.toThrow();
  });
});

describe("crypto-provider - generateSalt", () => {
  it("genera un sale di 16 byte", async () => {
    const salt = generateSalt();
    expect(salt.length).toBe(16);
  });

  it("genera sali diversi ad ogni chiamata", async () => {
    const salt1 = generateSalt();
    const salt2 = generateSalt();
    expect(arrayBufferToBase64(salt1)).not.toBe(arrayBufferToBase64(salt2));
  });
});

describe("crypto-provider - UUID generation", () => {
  it("genera un UUID valido", async () => {
    const id1 = generateUuid();
    const id2 = generateUuid();
    
    expect(id1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id2).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id1).not.toBe(id2);
  });
});
