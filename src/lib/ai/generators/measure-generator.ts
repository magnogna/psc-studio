/**
 * Generatore di misure preventive e protettive.
 *
 * Propone misure associate ai rischi identificati,
 * utilizzando prioritariamente gli archivi condivisi.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const measureSelectionSchema = z.object({
  measures: z.array(
    z.object({
      name: z.string(),
      description: z.string().optional(),
      type: z.enum(["organizzativa", "esecutiva", "protettiva", "segnaletica", "formativa"]),
      relatedRisk: z.string().optional(),
      relatedPhase: z.string().optional(),
      justification: z.string().optional(),
      catalogMatch: z.boolean().optional(),
      catalogId: z.string().optional(),
      referenceStandard: z.string().optional(),
    })
  ),
  reasoning: z.string().optional(),
});

/**
 * Generatore di misure preventive e protettive.
 */
export class MeasureGenerator implements BaseGenerator<any[]> {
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
        message: "Il checkpoint di approvazione fasi e lavorazioni deve essere superato prima di generare misure preventive",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const risks = input.context.risks as any[] || [];

    const prompt = this.buildPrompt(risks);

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
      throw new Error(result.error?.message || "Errore nella generazione delle misure");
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

    const validated = validateAIResponse(parsed, measureSelectionSchema);

    return {
      content: validated.measures || [],
      justification: validated.reasoning ?? "Misure selezionate in base ai rischi identificati",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.risks && input.context.risks.length > 0;
  }

  private buildPrompt(risks: any[]): { system: string; user: string } {
    return {
      system: `Sei un assistente specializzato nella definizione di misure preventive e protettive per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è proporre misure associate ai rischi identificati.

Regole:
1. Utilizza prioritariamente gli archivi condivisi per le misure già esistenti.
2. Collega ogni misura al rischio di riferimento.
3. Specifica il tipo di misura: organizzativa, esecutiva, protettiva, segnaletica o formativa.
4. Non presentare una misura come obbligatoria se non è supportata da una fonte verificabile.
5. Rispondi in italiano con output JSON valido.
6. Non inventare obblighi normativi.`,

      user: `Rischi identificati:
${JSON.stringify(risks, null, 2)}

Proponi le misure preventive e protettive per ciascun rischio. Per ogni misura specifica: nome, descrizione, tipo, rischio di riferimento, giustificazione e se esiste già nel catalogo.`,
    };
  }
}
