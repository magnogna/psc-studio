/**
 * Generatore di sezioni descrittive del PSC.
 *
 * Propone bozze per le sezioni descrittive del PSC sulla base
 * dei dati disponibili e approvati.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const sectionSelectionSchema = z.object({
  sections: z.array(
    z.object({
      title: z.string(),
      content: z.string(),
      sectionType: z.string().optional(),
      justification: z.string().optional(),
      sources: z.array(z.string()).optional(),
    })
  ),
  reasoning: z.string().optional(),
});

/**
 * Generatore di sezioni descrittive.
 */
export class SectionGenerator implements BaseGenerator<any[]> {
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
        message: "Il checkpoint di approvazione fasi e lavorazioni deve essere superato prima di generare sezioni descrittive",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const brief = input.context.brief as any;
    const phases = input.context.phases as any[] || [];
    const risks = input.context.risks as any[] || [];
    const measures = input.context.measures as any[] || [];

    const prompt = this.buildPrompt(brief, phases, risks, measures);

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
      throw new Error(result.error?.message || "Errore nella generazione delle sezioni");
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

    const validated = validateAIResponse(parsed, sectionSelectionSchema);

    return {
      content: validated.sections || [],
      justification: validated.reasoning ?? "Sezioni proposte in base ai dati approvati",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.brief;
  }

  private buildPrompt(brief: any, phases: any[], risks: any[], measures: any[]): { system: string; user: string } {
    return {
      system: `Sei un assistente specializzato nella redazione di sezioni descrittive per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è proporre bozze per le sezioni descrittive sulla base dei dati disponibili.

Regole:
1. Utilizza i dati già presenti nel progetto e non introdurre dati non confermati.
2. Ogni sezione deve essere generata separatamente.
3. Distingui informazioni certe e ipotesi.
4. Riporta fonti quando necessarie.
5. Non generare testo riempitivo per sezioni prive di informazioni sufficienti.
6. Rispondi in italiano con output JSON valido.`,

      user: `Dati disponibili:
Brief: ${JSON.stringify(brief, null, 2)}
Fasi: ${JSON.stringify(phases, null, 2)}
Rischi: ${JSON.stringify(risks, null, 2)}
Misure: ${JSON.stringify(measures, null, 2)}

Proponi le sezioni descrittive del PSC. Per ciascuna specifica: titolo, contenuto, tipo di sezione, giustificazione e fonti.`,
    };
  }
}
