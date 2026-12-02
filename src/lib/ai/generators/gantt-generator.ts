/**
 * Generatore di cronoprogramma (Gantt).
 *
 * Propone una programmazione temporale coerente con le fasi,
 * le lavorazioni, le durate e le dipendenze.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const ganttSelectionSchema = z.object({
  tasks: z.array(
    z.object({
      name: z.string(),
      phase: z.string().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      durationDays: z.number().int().nonnegative().optional(),
      dependencies: z.array(z.string()).optional(),
      isEstimated: z.boolean().optional(),
      justification: z.string().optional(),
    })
  ),
  reasoning: z.string().optional(),
});

/**
 * Generatore di cronoprogramma.
 */
export class GanttGenerator implements BaseGenerator<any[]> {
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
        message: "Il checkpoint di approvazione fasi e lavorazioni deve essere superato prima di generare il cronoprogramma",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const phases = input.context.phases as any[] || [];
    const totalDuration = input.context.totalDurationDays as number | undefined;

    const prompt = this.buildPrompt(phases, totalDuration);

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
      throw new Error(result.error?.message || "Errore nella generazione del Gantt");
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

    const validated = validateAIResponse(parsed, ganttSelectionSchema);

    return {
      content: validated.tasks || [],
      justification: validated.reasoning ?? "Programmazione proposta in base alle fasi e durate confermate",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.phases && input.context.phases.length > 0;
  }

  private buildPrompt(phases: any[], totalDuration?: number): { system: string; user: string } {
    return {
      system: `Sei un assistente specializzato nella redazione di cronoprogrammi per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è proporre una programmazione temporale coerente con le fasi e lavorazioni confermate.

Regole:
1. Considera la durata complessiva dell'intervento, le fasi e le lavorazioni confermate.
2. Indica dipendenze tra attività e possibili sovrapposizioni.
3. Non inventare date effettive se non sono state fornite.
4. Distingui tra durate fornite dall'utente, durate stimate dall'AI e dipendenze verificate o ipotizzate.
5. Se viene fornita soltanto la durata complessiva, non inventare una pianificazione certa.
6. Proponi una distribuzione temporale motivata e chiaramente qualificata come ipotesi.
7. Rispondi in italiano con output JSON valido.`,

      user: `Fasi e lavorazioni confermate:
${JSON.stringify(phases, null, 2)}

Durata complessiva prevista: ${totalDuration ?? "non specificata"} giorni

Proponi un cronoprogramma con: nome attività, fase di riferimento, data inizio, data fine, durata in giorni, dipendenze e se è una stima.`,
    };
  }
}
