/**
 * Generatore di rischi.
 *
 * Propone rischi associati alle fasi e lavorazioni confermate,
 * utilizzando prioritariamente gli archivi condivisi.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const riskSelectionSchema = z.object({
  risks: z.array(
    z.object({
      name: z.string(),
      description: z.string().optional(),
      category: z.string().optional(),
      relatedPhase: z.string().optional(),
      relatedWorkOperation: z.string().optional(),
      probability: z.number().int().min(1).max(4).optional(),
      severity: z.number().int().min(1).max(4).optional(),
      justification: z.string().optional(),
      catalogMatch: z.boolean().optional(),
      catalogId: z.string().optional(),
    })
  ),
  missingRisks: z.array(z.string()).optional(),
  reasoning: z.string().optional(),
});

/**
 * Generatore di rischi.
 */
export class RiskGenerator implements BaseGenerator<any[]> {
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
        message: "Il checkpoint di approvazione fasi e lavorazioni deve essere superato prima di generare rischi",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const brief = input.context.brief as any;
    const phases = input.context.phases as any[] || [];

    const prompt = this.buildPrompt(brief, phases);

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
      throw new Error(result.error?.message || "Errore nella generazione dei rischi");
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

    const validated = validateAIResponse(parsed, riskSelectionSchema);

    return {
      content: validated.risks || [],
      justification: validated.reasoning ?? "Rischi selezionati in base alle fasi confermate",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.phases && input.context.phases.length > 0;
  }

  private buildPrompt(brief: any, phases: any[]): { system: string; user: string } {
    return {
      system: `Sei un assistente specializzato nell'analisi dei rischi per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è proporre i rischi associati alle fasi lavorative e lavorazioni confermate.

Regole:
1. Utilizza prioritariamente gli archivi condivisi per i rischi già esistenti.
2. Collega ogni rischio alla fase e lavorazione di riferimento.
3. Non assegnare probabilità, entità del danno o livelli di rischio senza basi documentali.
4. Se un valore non può essere determinato, indicalo come mancante invece di inventarlo.
5. Rispondi in italiano con output JSON valido.
6. Non inventare riferimenti normativi o prescrizioni non verificabili.`,

      user: `Brief intervento:
${JSON.stringify(brief, null, 2)}

Fasi e lavorazioni confermate:
${JSON.stringify(phases, null, 2)}

Proponi i rischi associati a ciascuna fase e lavorazione. Per ogni rischio specifica: nome, descrizione, categoria, fase e lavorazione di riferimento, probabilità (1-4) e severità (1-4) solo se basate su dati certi, giustificazione e se esiste già nel catalogo.`,
    };
  }
}
