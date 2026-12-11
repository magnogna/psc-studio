/**
 * Test per la derivazione chiave e validazione password del vault PSC Studio.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import {
  deriveKeyFromPassword,
  generateSalt,
  hashPassword,
  validatePasswordStrength,
  verifyPasswordHash,
} from "@/lib/vault/key-derivation";

describe("key-derivation - password strength validation", () => {
  it("accetta una password valida", () => {
    const result = validatePasswordStrength("MiaPasswordSicura123!");
    expect(result.valid).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  it("rifiuta una password troppo corta", () => {
    const result = validatePasswordStrength("abc123");
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rifiuta una password troppo lunga", () => {
    const longPassword = "a".repeat(129);
    const result = validatePasswordStrength(longPassword);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("rifiuta password solo numeri", () => {
    const result = validatePasswordStrength("12345678");
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("solo numeri"))).toBe(true);
  });

  it("rifiuta password solo lettere", () => {
    const result = validatePasswordStrength("PasswordSenzaNumeri");
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("solo lettere"))).toBe(true);
  });
});

describe("key-derivation - password hashing", () => {
  it("hashes una password in modo deterministico", async () => {
    const hash1 = await hashPassword("MiaPassword123!");
    const hash2 = await hashPassword("MiaPassword123!");
    expect(hash1).toBe(hash2);
    expect(hash1.length).toBe(64); // SHA-256 = 64 hex chars
  });

  it("produce hash diversi per password diverse", async () => {
    const hash1 = await hashPassword("Password1");
    const hash2 = await hashPassword("Password2");
    expect(hash1).not.toBe(hash2);
  });

  it("verifica correttamente una password", async () => {
    const password = "MiaPassword123!";
    const hash = await hashPassword(password);
    const match = await verifyPasswordHash(password, hash);
    expect(match).toBe(true);
  });

  it("rifiuta una password errata", async () => {
    const hash = await hashPassword("Password1");
    const match = await verifyPasswordHash("Password2", hash);
    expect(match).toBe(false);
  });
});

describe("key-derivation - key derivation from password", () => {
  let salt: Uint8Array;

  beforeEach(async () => {
    salt = generateSalt();
  });

  it("deriva una chiave AES-GCM da una password", async () => {
    const key = await deriveKeyFromPassword("MiaPassword123!", salt);
    expect(key).toBeDefined();
    expect(key.type).toBe("secret");
    expect(key.extractable).toBe(true);
  });

  it("deriva chiavi diverse da password diverse", async () => {
    const key1 = await deriveKeyFromPassword("Password1", salt);
    const key2 = await deriveKeyFromPassword("Password2", salt);
    
    expect(key1).toBeDefined();
    expect(key2).toBeDefined();
    expect(key1).not.toBe(key2);
  });

  it("deriva la stessa chiave dalla stessa password e sale", async () => {
    const key1 = await deriveKeyFromPassword("MiaPassword123!", salt);
    const key2 = await deriveKeyFromPassword("MiaPassword123!", salt);
    
    const exported1 = await crypto.subtle.exportKey("raw", key1);
    const exported2 = await crypto.subtle.exportKey("raw", key2);
    
    expect(exported1).toEqual(exported2);
  });

  it("rifiuta password vuota", async () => {
    await expect(deriveKeyFromPassword("", salt)).rejects.toThrow();
  });
});
