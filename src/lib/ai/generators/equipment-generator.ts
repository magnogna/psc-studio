/**
 * Generatore di attrezzature, macchinari, DPI e materiali.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const equipmentSelectionSchema = z.object({
  equipments: z.array(
    z.object({
      name: z.string(),
      type: z.string(),
      category: z.enum(["macchina", "attrezzo", "dpi", "materiale"]),
      relatedWorkOperation: z.string().optional(),
      justification: z.string().optional(),
      catalogMatch: z.boolean().optional(),
      catalogId: z.string().optional(),
      technicalSpecs: z.string().optional(),
    })
  ),
  reasoning: z.string().optional(),
});

/**
 * Generatore di attrezzature, macchinari, DPI e materiali.
 */
export class EquipmentGenerator implements BaseGenerator<any[]> {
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
        message: "Il checkpoint di approvazione fasi e lavorazioni deve essere superato prima di generare attrezzature",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }

    const workOperations = input.context.workOperations as any[] || [];

    const prompt = this.buildPrompt(workOperations);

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
      throw new Error(result.error?.message || "Errore nella generazione delle attrezzature");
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

    const validated = validateAIResponse(parsed, equipmentSelectionSchema);

    return {
      content: validated.equipments || [],
      justification: validated.reasoning ?? "Attrezzature selezionate in base alle lavorazioni confermate",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.workOperations && input.context.workOperations.length > 0;
  }

  private buildPrompt(workOperations: any[]): { system: string; user: string } {
    return {
      system: `Sei un assistente specializzato nella selezione di attrezzature, macchinari, DPI e materiali per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è individuare gli elementi coerenti con le lavorazioni confermate.

Regole:
1. Utilizza prioritariamente gli archivi condivisi per gli elementi già esistenti.
2. Collega ogni elemento alla lavorazione di riferimento.
3. Per macchinari e attrezzature, preferisci la documentazione ufficiale del fabbricante per caratteristiche tecniche specifiche.
4. Non inventare caratteristiche, prestazioni, portate o limiti operativi.
5. Non associare automaticamente tutti i DPI a tutte le lavorazioni.
6. Rispondi in italiano con output JSON valido.`,

      user: `Lavorazioni confermate:
${JSON.stringify(workOperations, null, 2)}

Proponi le attrezzature, macchinari, DPI e materiali pertinenti. Per ciascun elemento specifica: nome, tipo, categoria (macchina, attrezzo, dpi, materiale), lavorazione di riferimento, giustificazione e se esiste già nel catalogo.`,
    };
  }
}
