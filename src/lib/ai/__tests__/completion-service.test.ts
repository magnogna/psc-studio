/**
 * Test per il servizio di completamento.
 * Mock di fetch e verify della validazione delle risposte.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { CompletionService } from "@/lib/ai/services/completion-service";
import { OpenRouterClient } from "@/lib/ai/openrouter/openrouter-client";
import { createAIConfig } from "@/lib/ai/ai-config";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const config = createAIConfig();

function mockCompletionResponse(data: unknown, ok: boolean = true, status: number = 200): void {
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

describe("CompletionService", () => {
  it("restituisce una risposta valida con uso token", async () => {
    mockCompletionResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: "Risposta test" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    });

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    const result = await service.complete(
      { model: "test/model", messages: [{ role: "user", content: "Ciao" }] },
      { prompt: "0.5", completion: "1.5" }
    );

    expect(result.ok).toBe(true);
    expect(result.data).toBe("Risposta test");
    expect(result.usage?.total_tokens).toBe(15);
    expect(result.cost?.total).toBeCloseTo((10 / 1_000_000) * 0.5 + (5 / 1_000_000) * 1.5, 6);
  });

  it("gestisce risposta senza contenuto", async () => {
    mockCompletionResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: null }, finish_reason: "stop" }],
    });

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    await expect(
      service.complete({ model: "test/model", messages: [{ role: "user", content: "Ciao" }] })
    ).rejects.toMatchObject({ code: "incomplete-response" });
  });

  it("gestisce errore 401", async () => {
    mockCompletionResponse({ error: { message: "Invalid API key" } }, false, 401);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    await expect(
      service.complete({ model: "test/model", messages: [{ role: "user", content: "Ciao" }] })
    ).rejects.toMatchObject({ code: "api-key-invalid" });
  });

  it("gestisce errore di rete", async () => {
    mockFetchError("Network down");

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    await expect(
      service.complete({ model: "test/model", messages: [{ role: "user", content: "Ciao" }] })
    ).rejects.toThrow();
  });

  it("gestisce annullamento richiesta", async () => {
    // Mock che risponde subito, per permettere di testare cancelPending
    mockCompletionResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
    });

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    const requestPromise = service.complete(
      { model: "test/model", messages: [{ role: "user", content: "Ciao" }] }
    );
    service.cancelPending();
    expect(service.isPending()).toBe(false);

    // La richiesta potrebbe risolversi o essere rigettata a seconda del timing
    await expect(requestPromise).resolves.toBeDefined();
  });

  it("non include la chiave API nel corpo della richiesta", async () => {
    mockCompletionResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: "Ok" }, finish_reason: "stop" }],
    });

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    await service.complete(
      { model: "test/model", messages: [{ role: "user", content: "Ciao" }] }
    );

    const callArgs = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    const body = JSON.parse(callArgs[1].body as string);
    expect(JSON.stringify(body)).not.toContain("sk-");
    expect(body.model).toBe("test/model");
  });

  it("calcola il costo correttamente", async () => {
    mockCompletionResponse({
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [{ index: 0, message: { role: "assistant", content: "Test" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
    });

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    const result = await service.complete(
      { model: "test/model", messages: [{ role: "user", content: "Ciao" }] },
      { prompt: "1.0", completion: "2.0" }
    );

    expect(result.cost).toBeDefined();
    expect(result.cost!.prompt).toBe((1000 / 1_000_000) * 1.0);
    expect(result.cost!.completion).toBe((500 / 1_000_000) * 2.0);
    expect(result.cost!.total).toBe(result.cost!.prompt + result.cost!.completion);
  });

  it("indica quando c'è una richiesta in corso", async () => {
    let resolveFn: ((value: unknown) => void) | null = null;
    const promise = new Promise((resolve) => { resolveFn = resolve; });
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockReturnValueOnce(promise);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);

    const requestPromise = service.complete(
      { model: "test/model", messages: [{ role: "user", content: "Ciao" }] }
    );
    expect(service.isPending()).toBe(true);

    resolveFn!({ ok: true, status: 200, statusText: "OK", json: async () => ({ id: "x", object: "chat.completion", created: 0, model: "m", choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }] }), headers: new Headers({ "content-type": "application/json" }) } as unknown as Response);
    await requestPromise;
    expect(service.isPending()).toBe(false);
  });
});
