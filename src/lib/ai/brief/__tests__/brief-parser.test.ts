/**
 * Test per il parser del brief di intervento (FASE 4F.2).
 * Verifica:
 * - Descrizione vuota genera errore
 * - Nessun modello selezionato genera errore
 * - Parsing di risposta JSON valida
 * - Risposta JSON non parsabile genera AIError
 * - Estrazione informazioni mancanti
 * - Informazioni mancanti standard aggiunte quando non presenti
 * - Provenienza dei dati tracciata
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BriefParser } from "@/lib/ai/brief/brief-parser";
import { CompletionService } from "@/lib/ai/services/completion-service";
import { OpenRouterClient } from "@/lib/ai/openrouter/openrouter-client";
import { ModelSelectionService } from "@/lib/ai/services/models-service";
import { ModelsService } from "@/lib/ai/openrouter/openrouter-models";
import { createAIConfig } from "@/lib/ai/ai-config";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = vi.fn() as any;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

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

const config = createAIConfig();

describe("BriefParser - validazione input", () => {
  it("descrizione vuota genera errore", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    const parser = new BriefParser(service, modelsService);

    await expect(parser.parseBrief("")).rejects.toThrow("Descrizione intervento non può essere vuota");
    await expect(parser.parseBrief("   ")).rejects.toThrow("Descrizione intervento non può essere vuota");
  });

  it("nessun modello selezionato genera errore", async () => {
    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue(null);
    const parser = new BriefParser(service, modelsService);

    await expect(parser.parseBrief("Descrizione test")).rejects.toThrow("Nessun modello AI selezionato");
  });
});

describe("BriefParser - parsing risposta AI", () => {
  it("parsing risposta JSON valida", async () => {
    const responseData = {
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              type: "brief-interpretation",
              data: {
                interventionType: "manutenzione",
                workDescription: "Sostituzione copertura",
                declaredWorks: ["Lavoro A", "Lavoro B"],
                constraints: [],
                knownInterferences: [],
                aiInterpretations: ["Ipotesi test"],
                provenance: { interventionType: "user", workDescription: "user" },
                missingInfo: [{ field: "durationDays", label: "Durata", description: "Durata", importance: "important" as const, suggestedQuestion: "Durata?" }]
              }
            }),
            finish_reason: "stop"
          }
        }
      ]
    };
    mockCompletionResponse(responseData);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue("test/model");
    const parser = new BriefParser(service, modelsService);

    const result = await parser.parseBrief("Descrizione intervento test");

    expect(result.brief.interventionType).toBe("manutenzione");
    expect(result.brief.workDescription).toBe("Sostituzione copertura");
    expect(result.brief.declaredWorks).toEqual(["Lavoro A", "Lavoro B"]);
    expect(result.brief.aiInterpretations).toContain("Ipotesi test");
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("risposta JSON non parsabile genera AIError", async () => {
    const responseData = {
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: "non è JSON valido",
            finish_reason: "stop"
          }
        }
      ]
    };
    mockCompletionResponse(responseData);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue("test/model");
    const parser = new BriefParser(service, modelsService);

    await expect(parser.parseBrief("Descrizione test")).rejects.toMatchObject({
      code: "invalid-json",
    });
  });

  it("errore di rete genera AIError", async () => {
    mockFetchError("Network down");

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue("test/model");
    const parser = new BriefParser(service, modelsService);

    await expect(parser.parseBrief("Descrizione test")).rejects.toThrow();
  });
});

describe("BriefParser - costruzione dati brief", () => {
  it("campi mancanti restano null quando non estratti", async () => {
    const responseData = {
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              type: "brief-interpretation",
              data: {
                interventionType: null,
                workDescription: null,
                declaredWorks: [],
                constraints: [],
                knownInterferences: [],
                aiInterpretations: [],
                provenance: {},
                missingInfo: []
              }
            }),
            finish_reason: "stop"
          }
        }
      ]
    };
    mockCompletionResponse(responseData);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue("test/model");
    const parser = new BriefParser(service, modelsService);

    const result = await parser.parseBrief("Descrizione test");

    expect(result.brief.interventionType).toBeNull();
    expect(result.brief.workDescription).toBeNull();
    expect(result.brief.location).toBeNull();
    expect(result.brief.durationDays).toBeNull();
    expect(result.brief.companiesCount).toBeNull();
    expect(result.brief.worksAmount).toBeNull();
  });

  it("informazioni mancanti standard aggiunte quando non presenti", async () => {
    const responseData = {
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              type: "brief-interpretation",
              data: {
                interventionType: "costruzione",
                workDescription: "Nuova costruzione",
                declaredWorks: [],
                constraints: [],
                knownInterferences: [],
                aiInterpretations: [],
                provenance: {},
                missingInfo: []
              }
            }),
            finish_reason: "stop"
          }
        }
      ]
    };
    mockCompletionResponse(responseData);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue("test/model");
    const parser = new BriefParser(service, modelsService);

    const result = await parser.parseBrief("Descrizione test");

    const missingFields = result.missingInfo.map((m) => m.field);
    expect(missingFields).toContain("durationDays");
    expect(missingFields).toContain("companiesCount");
    expect(missingFields).toContain("worksAmount");
  });

  it("provenienza dei dati tracciata", async () => {
    const responseData = {
      id: "cmpl-1",
      object: "chat.completion",
      created: 1234567890,
      model: "test/model",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: JSON.stringify({
              type: "brief-interpretation",
              data: {
                interventionType: "ristrutturazione",
                workDescription: "Rifacimento tetto",
                declaredWorks: [],
                constraints: [],
                knownInterferences: [],
                aiInterpretations: [],
                provenance: { interventionType: "user", workDescription: "ai" },
                missingInfo: []
              }
            }),
            finish_reason: "stop"
          }
        }
      ]
    };
    mockCompletionResponse(responseData);

    const client = new OpenRouterClient(config);
    const service = new CompletionService(client);
    const modelsService = new ModelSelectionService(new ModelsService(client));
    vi.spyOn(modelsService, "getSelectedModelId").mockReturnValue("test/model");
    const parser = new BriefParser(service, modelsService);

    const result = await parser.parseBrief("Descrizione test");

    expect(result.brief.provenance.interventionType).toBe("user");
    expect(result.brief.provenance.workDescription).toBe("ai");
  });
});
