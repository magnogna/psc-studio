/**
 * Test per il servizio di test connessione.
 * Mock di fetch e credential provider.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { ConnectionService } from "@/lib/ai/services/connection-service";
import { OpenRouterClient } from "@/lib/ai/openrouter/openrouter-client";
import { MemoryCredentialProvider } from "@/lib/ai/credentials/memory-credential-provider";
import { createAIConfig } from "@/lib/ai/ai-config";

const config = createAIConfig();

function mockFetchResponse(ok: boolean, status: number, data: unknown): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
    ok,
    status,
    statusText: ok ? "OK" : "Error",
    json: vi.fn().mockResolvedValue(data),
    text: vi.fn().mockResolvedValue(JSON.stringify(data)),
    headers: new Headers({ "content-type": "application/json" }),
  } as unknown as Response);
}

function mockFetchError(message: string): void {
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error(message));
}

describe("ConnectionService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as any;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("restituisce errore se chiave non configurata", async () => {
    const provider = new MemoryCredentialProvider();
    const client = new OpenRouterClient(config);
    const service = new ConnectionService(client, provider);

    const result = await service.testConnection();
    expect(result.ok).toBe(false);
    expect(result.authenticated).toBe(false);
    expect(result.errorCode).toBe("api-key-missing");
    expect(result.message).toContain("non configurata");
  });

  it("verifica connessione con successo", async () => {
    const provider = new MemoryCredentialProvider();
    provider.setKey("sk-test-1234567890abcdef");
    mockFetchResponse(true, 200, { data: [{ id: "m1", name: "Model 1" }] });

    const client = new OpenRouterClient(config);
    const service = new ConnectionService(client, provider);

    const result = await service.testConnection();
    expect(result.ok).toBe(true);
    expect(result.authenticated).toBe(true);
    expect(result.reachable).toBe(true);
    expect(globalThis.fetch).toHaveBeenCalled();
  });

  it("gestisce chiave non valida 401", async () => {
    const provider = new MemoryCredentialProvider();
    provider.setKey("sk-invalid");
    mockFetchResponse(false, 401, { error: { message: "Invalid API key" } });

    const client = new OpenRouterClient(config);
    // Test diretto del client per isolare il problema
    await expect(client.listModels()).rejects.toMatchObject({ code: "api-key-invalid" });
    // Test diretto di ping
    const pingResult = await client.ping();
    expect(pingResult.ok).toBe(false);
    expect(pingResult.code).toBe("api-key-invalid");

    const service = new ConnectionService(client, provider);
    const result = await service.testConnection();
    expect(result.ok).toBe(false);
    expect(result.authenticated).toBe(false);
    expect(result.errorCode).toBe("api-key-invalid");
  });

  it("gestisce errore di rete", async () => {
    const provider = new MemoryCredentialProvider();
    provider.setKey("sk-test-1234567890abcdef");
    mockFetchError("Network down");

    const client = new OpenRouterClient(config);
    const service = new ConnectionService(client, provider);

    const result = await service.testConnection();
    expect(globalThis.fetch).toHaveBeenCalled();
    expect(result.ok).toBe(false);
    expect(result.reachable).toBe(false);
  });
});
