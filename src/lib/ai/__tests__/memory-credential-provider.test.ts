/**
 * Test per MemoryCredentialProvider.
 * Verifica che la chiave rimanga solo in memoria e non sia esposta.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { MemoryCredentialProvider } from "@/lib/ai/credentials/memory-credential-provider";
import type { CredentialState } from "@/lib/ai/types";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("MemoryCredentialProvider", () => {
  it("inizia senza chiave", () => {
    const provider = new MemoryCredentialProvider();
    expect(provider.hasKey()).toBe(false);
    expect(provider.getKey()).toBeNull();
    const state = provider.getState();
    expect(state.hasKey).toBe(false);
    expect(state.keyMasked).toBe("");
  });

  it("imposta e recupera la chiave", () => {
    const provider = new MemoryCredentialProvider();
    const key = "sk-test-key-12345";
    provider.setKey(key);

    expect(provider.hasKey()).toBe(true);
    expect(provider.getKey()).toBe(key);
    const state = provider.getState();
    expect(state.hasKey).toBe(true);
    expect(state.keyMasked).not.toBe(key);
    expect(state.keyMasked).toContain("2345");
  });

  it("maschera la chiave mostrando solo gli ultimi 4 caratteri", () => {
    const provider = new MemoryCredentialProvider();
    provider.setKey("sk-or-v1-1234567890abcdef");
    const state = provider.getState();
    // 25 caratteri totali, ultimi 4 visibili -> 21 trattini + "cdef"
    expect(state.keyMasked).toBe("•".repeat(21) + "cdef");
  });

  it("rimuove la chiave", () => {
    const provider = new MemoryCredentialProvider();
    provider.setKey("sk-test-1234567890abcdef");
    provider.clearKey();

    expect(provider.hasKey()).toBe(false);
    expect(provider.getKey()).toBeNull();
    expect(provider.getState().hasKey).toBe(false);
  });

  it("accetta chiave vuota come rimozione", () => {
    const provider = new MemoryCredentialProvider();
    provider.setKey("sk-test-1234567890abcdef");
    provider.setKey("");

    expect(provider.hasKey()).toBe(false);
  });

  it("non espone la chiave nello stato serializzato", () => {
    const provider = new MemoryCredentialProvider();
    const key = "sk-secret-key-12345";
    provider.setKey(key);
    const state = provider.getState();

    // Lo stato non deve contenere la chiave in chiaro
    const stateJson = JSON.stringify(state);
    expect(stateJson).not.toContain(key);
    // Deve contenere la versione mascherata (ultimi 4: 2345, chiave 19 caratteri -> 15 trattini)
    expect(stateJson).toContain("•".repeat(15) + "2345");
  });

  it("traccia il tempo di configurazione", () => {
    const provider = new MemoryCredentialProvider();
    expect(provider.getState().configuredAt).toBeNull();

    provider.setKey("sk-test-1234567890abcdef");
    expect(typeof provider.getState().configuredAt).toBe("number");
    expect(provider.getState().configuredAt).toBeGreaterThan(0);
  });
});
