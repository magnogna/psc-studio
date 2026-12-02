/**
 * Generatore di analisi interferenze.
 *
 * Propone le possibili interferenze tra fasi, imprese, lavoratori,
 * attrezzature e aree di cantiere.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const interferenceSelectionSchema = z.object({
  interferences: z.array(
    z.object({
      name: z.string(),
      description: z.string().optional(),
      type: z.enum(["temporale", "spaziale", "operativa", "organizzativa"]),
      relatedPhases: z.array(z.string()),
      relatedWorkers: z.array(z.string()).optional(),
      relatedEquipment: z.array(z.string()).optional(),
      documented: z.boolean().optional(),
      hypothesis: z.boolean().optional(),
      justification: z.string().optional(),
    })
  ),
  reasoning: z.string().optional(),
});

/**
 * Generatore di analisi interferenze.
 */
export class InterferenceGenerator implements BaseGenerator<any[]> {
  private readonly completionService: CompletionService;
  private readonly modelService: ModelSelectionService;

  constructor(completionService: CompletionService, modelService: ModelSelectionService) {
    this.completionService = completionService;
    this.modelService = modelService;
  }

  async generate(input: GeneratorInput): Promise<GeneratorOutput<any[]>> {
    const modelId = input.modelId;
    if (!modelId) {
      throw new AIError({
        code: "model-not-available",
        message: "Nessun modello AI selezionato",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    // Verifica checkpoint obbligatorio
    if (input.checkpointApproved !== true) {
      throw new AIError({
        code: "checkpoint-required",
        message: "Il checkpoint di approvazione fasi e lavorazioni deve essere superato prima di generare analisi interferenze",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const phases = input.context.phases as any[] || [];
    const workOperations = input.context.workOperations as any[] || [];

    const prompt = this.buildPrompt(phases, workOperations);

    const result = await this.completionService.complete(
      {
        model: modelId,
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
        response_format: { type: "json_object" },
        temperature: 0.3,
      },
      input.signal
    );

    if (!result.ok || !result.data) {
      throw new Error(result.error?.message || "Errore nella generazione delle interferenze");
    }

    let parsed: any;
    try {
      parsed = typeof result.data === "string" ? JSON.parse(result.data) : result.data;
    } catch {
      throw new AIError({
        code: "invalid-json",
        message: "Risposta AI non parsabile come JSON",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const validated = validateAIResponse(parsed, interferenceSelectionSchema);

    return {
      content: validated.interferences || [],
      justification: validated.reasoning ?? "Interferenze individuate in base alle fasi e lavorazioni confermate",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.phases && input.context.phases.length > 0;
  }

  private buildPrompt(phases: any[], workOperations: any[]): { system: string; user: string } {
    return {
      system: `Sei un assistente specializzato nell'analisi delle interferenze per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è individuare le possibili interferenze tra fasi, imprese, lavoratori, attrezzature e aree di cantiere.

Regole:
1. Considera sovrapposizione temporale e spaziale (quando nota).
2. Considera imprese coinvolte, fasi e lavorazioni, accessi e percorsi.
3. Distingui tra interferenze documentate, dedotte dai dati, ipotizzate e da verificare.
4. Non inventare la disposizione spaziale del cantiere.
5. Ogni interferenza proposta deve riportare la motivazione.
6. Rispondi in italiano con output JSON valido.`,

      user: `Fasi e lavorazioni confermate:
Fasi: ${JSON.stringify(phases, null, 2)}
Lavorazioni: ${JSON.stringify(workOperations, null, 2)}

Proponi le possibili interferenze. Per ciascuna specifica: nome, descrizione, tipo (temporale, spaziale, operativa, organizzativa), fasi di riferimento, lavoratori e attrezzature coinvolte, se è documentata o ipotizzata, e la giustificazione.`,
    };
  }
}
