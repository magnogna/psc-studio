/**
 * Generatore di fasi lavorative.
 *
 * Consulta gli archivi JSON condivisi e propone le fasi lavorative
 * pertinenti all'intervento descritto nel brief.
 */

import type { BaseGenerator, GeneratorInput, GeneratorOutput } from "./generator-types";
import type { PhaseProposal } from "../../checkpoint/phase-selection-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";
import { z } from "zod";

const phaseSelectionSchema = z.object({
  phases: z.array(
    z.object({
      name: z.string(),
      description: z.string().optional(),
      phaseType: z.string().optional(),
      justification: z.string().optional(),
      catalogMatch: z.boolean().optional(),
      catalogId: z.string().optional(),
    })
  ),
  missingPhases: z.array(z.string()).optional(),
  reasoning: z.string().optional(),
});

/**
 * Generatore di fasi lavorative.
 */
export class PhaseGenerator implements BaseGenerator<PhaseProposal[]> {
  private readonly completionService: CompletionService;
  private readonly modelService: ModelSelectionService;

  constructor(completionService: CompletionService, modelService: ModelSelectionService) {
    this.completionService = completionService;
    this.modelService = modelService;
  }

  async generate(input: GeneratorInput): Promise<GeneratorOutput<PhaseProposal[]>> {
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

    const brief = input.context.brief as any;
    const archives = input.context.archives as any[] || [];

    const prompt = this.buildPrompt(brief, archives);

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
      throw new Error(result.error?.message || "Errore nella generazione delle fasi");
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

    const validated = validateAIResponse(parsed, phaseSelectionSchema);

    const phases: PhaseProposal[] = (validated.phases || []).map((p: any) => ({
      id: crypto.randomUUID(),
      name: p.name,
      description: p.description ?? null,
      phaseType: p.phaseType ?? null,
      source: p.catalogMatch ? "catalog" : "ai",
      catalogId: p.catalogId,
      justification: p.justification ?? "",
      sources: [],
      workOperations: [],
      selected: false,
    }));

    return {
      content: phases,
      justification: validated.reasoning ?? "Fasi selezionate in base alla descrizione dell'intervento",
      sources: [],
    };
  }

  validateInput(input: GeneratorInput): boolean {
    return !!input.context.brief;
  }

  private buildPrompt(brief: any, archives: any[]): { system: string; user: string } {
    const catalogInfo = archives
      .filter((a) => a.recordCount > 0)
      .map((a) => `- ${a.archiveName}: ${a.recordCount} record`)
      .join("\n");

    return {
      system: `Sei un assistente specializzato nella selezione di fasi lavorative per Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è analizzare la descrizione dell'intervento e proporre le fasi lavorative pertinenti, consultando prioritariamente gli archivi JSON condivisi.

Regole:
1. Consulta prioritariamente gli archivi condivisi per trovare fasi già esistenti.
2. Non generare nuove fasi quando esistono già elementi adeguati nel catalogo.
3. Per ogni fase proposta, indica: nome, descrizione, tipologia, giustificazione e se proviene dal catalogo.
4. Se una fase non esiste nel catalogo, propolala come "nuova" con chiarissima motivazione.
5. Rispondi in italiano con output JSON valido.
6. Non inventare caratteristiche tecniche non supportate da fonti verificabili.

Archivi condivisi disponibili:
${catalogInfo || "Nessun archivio condiviso caricato"}`,

      user: `Descrizione dell'intervento:
${JSON.stringify(brief, null, 2)}

Proponi le fasi lavorative pertinenti per questo intervento. Per ogni fase specifica: nome, descrizione, tipologia, giustificazione e se esiste già nel catalogo condiviso.`,
    };
  }
}
