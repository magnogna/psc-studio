/**
 * Test per il client OpenRouter.
 * Mock di fetch, nessuna chiamata reale.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { OpenRouterClient } from "@/lib/ai/openrouter/openrouter-client";
import { createAIConfig } from "@/lib/ai/ai-config";
import { AIError } from "@/lib/ai/errors/ai-errors";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const config = createAIConfig({ baseUrl: "https://openrouter.ai/api/v1", timeoutMs: 5000 });

function mockJsonResponse(data: unknown, ok: boolean = true, status: number = 200): void {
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

function mockAbortError(): void {
  const err = new Error("The operation was aborted") as Error & { name: string };
  err.name = "AbortError";
  (globalThis.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(err);
}

describe("OpenRouterClient - modelli", () => {
  it("recupera la lista modelli con successo", async () => {
    mockJsonResponse({ data: [{ id: "m1", name: "Model 1" }] });

    const client = new OpenRouterClient(config);
    const result = await client.listModels();

    expect(result.data.length).toBe(1);
    expect(result.data[0].id).toBe("m1");
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/models",
      expect.objectContaining({ method: "GET" })
    );
  });

  it("gestisce errore 401 chiave non valida", async () => {
    mockJsonResponse({ error: { message: "Invalid API key" } }, false, 401);

    const client = new OpenRouterClient(config);
    await expect(client.listModels()).rejects.toBeInstanceOf(AIError);
    await expect(client.listModels()).rejects.toMatchObject({ code: "api-key-invalid" });
  });

  it("gestisce errore 429 rate limit", async () => {
    mockJsonResponse({ error: { message: "Rate limit exceeded" } }, false, 429);

    const client = new OpenRouterClient(config);
    await expect(client.listModels()).rejects.toMatchObject({ code: "rate-limited" });
  });

  it("gestisce errore di rete", async () => {
    mockFetchError("Network failure");

    const client = new OpenRouterClient(config);
    await expect(client.listModels()).rejects.toThrow();
  });

  it("gestisce JSON non valido", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: vi.fn().mockRejectedValue(new Error("Unexpected token")),
      text: vi.fn().mockResolvedValue("{ non valido"),
      headers: new Headers({ "content-type": "application/json" }),
    } as unknown as Response);

    const client = new OpenRouterClient(config);
    await expect(client.listModels()).rejects.toMatchObject({ code: "invalid-json" });
  });
});

describe("OpenRouterClient - chat completions", () => {
  it("invia una richiesta di completamento con successo", async () => {
    mockJsonResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: "Risposta" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    });

    const client = new OpenRouterClient(config);
    const response = await client.createChatCompletion({
      model: "test/model",
      messages: [{ role: "user", content: "Ciao" }],
    });

    expect(response.id).toBe("cmpl-1");
    expect(response.choices[0].message.content).toBe("Risposta");
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/chat/completions",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("gestisce errore di abort", async () => {
    mockAbortError();

    const client = new OpenRouterClient(config);
    await expect(
      client.createChatCompletion({ model: "m", messages: [{ role: "user", content: "x" }] })
    ).rejects.toThrow();
  });

  it("non include la chiave API negli URL", async () => {
    mockJsonResponse({ data: [] });

    const client = new OpenRouterClient(config);
    await client.listModels();

    const callUrl = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(callUrl).not.toContain("sk-");
    expect(callUrl).not.toContain("Bearer");
  });
});
