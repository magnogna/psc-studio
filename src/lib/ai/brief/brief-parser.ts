/**
 * Parser del brief di intervento.
 *
 * Analizza la descrizione in linguaggio naturale fornita dall'utente
 * e la organizza in dati strutturati, distinguendo tra informazioni
 * fornite esplicitamente, interpretazioni AI e informazioni mancanti.
 */

import type { BriefData, BriefExtractionResult, MissingInfoItem } from "./brief-types";
import { CompletionService } from "../services/completion-service";
import { ModelSelectionService } from "../services/models-service";
import { validateAIResponse, aiJsonResponseSchema } from "../validators/model-validator";
import { AIError } from "../errors/ai-errors";

/**
 * Parser del brief.
 */
export class BriefParser {
  private readonly completionService: CompletionService;
  private readonly modelService: ModelSelectionService;

  constructor(completionService: CompletionService, modelService: ModelSelectionService) {
    this.completionService = completionService;
    this.modelService = modelService;
  }

  /**
   * Analizza la descrizione dell'intervento e restituisce dati strutturati.
   *
   * @param description Descrizione in linguaggio naturale
   * @param context Contesto opzionale (es. dati già presenti nel progetto)
   * @returns Risultato dell'estrazione con dati, confidenza e informazioni mancanti
   */
  async parseBrief(
    description: string,
    context?: Record<string, unknown>
  ): Promise<BriefExtractionResult> {
    if (!description || description.trim().length === 0) {
      throw new Error("Descrizione intervento non può essere vuota");
    }

    const modelId = this.modelService.getSelectedModelId();
    if (!modelId) {
      throw new Error("Nessun modello AI selezionato");
    }

    const prompt = this.buildPrompt(description, context);

    try {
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
        undefined // pricing verrà recuperato separatamente se necessario
      );

      if (!result.ok || !result.data) {
        throw new Error(result.error?.message || "Errore nell'analisi del brief");
      }

      // La risposta dovrebbe essere JSON; proviamo a parsarla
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

      // Valida la risposta
      const validated = validateAIResponse(parsed, aiJsonResponseSchema);

      // Costruisce il risultato
      const briefData: BriefData = this.buildBriefData(validated.data || parsed, description);
      const missingInfo: MissingInfoItem[] = this.buildMissingInfo(validated.data || parsed);

      return {
        brief: briefData,
        confidence: validated.confidence ?? 0.7,
        missingInfo,
        suggestions: this.buildSuggestions(briefData),
      };
    } catch (error) {
      if (error instanceof AIError) throw error;
      throw new AIError({
        code: "unknown",
        message: error instanceof Error ? error.message : "Errore sconosciuto nell'analisi del brief",
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
    }
  }

  /**
   * Costruisce il prompt per l'analisi del brief.
   */
  private buildPrompt(description: string, context?: Record<string, unknown>): {
    system: string;
    user: string;
  } {
    const system = `Sei un assistente specializzato nella redazione di Piani di Sicurezza e Coordinamento (PSC).
Il tuo compito è analizzare la descrizione di un intervento fornita dall'utente e estrarre le informazioni rilevanti in formato JSON strutturato.

Regole:
1. Estrai SOLO le informazioni esplicitamente fornite dall'utente.
2. Non inventare caratteristiche del cantiere, date, importi o dati non menzionati.
3. Distingui tra informazioni certe (fornite dall'utente) e ipotesi (tue interpretazioni).
4. Identifica le informazioni mancanti che sarebbero necessarie per un PSC completo.
5. Rispondi in italiano con output JSON valido.
6. Non includere dati personali sensibili (nomi, codici fiscali, indirizzi precisi) a meno che non siano esplicitamente forniti e necessari.

Campi da estrarre:
- interventionType: tipologia di intervento (es. "manutenzione", "costruzione", "ristrutturazione")
- workDescription: descrizione dell'opera
- location: ubicazione generale (senza indirizzo preciso)
- buildingType: tipologia del fabbricato
- surroundingContext: contesto circostante
- access: accessi e viabilità
- traffic: presenza di traffico
- durationDays: durata complessiva in giorni
- companiesCount: numero di imprese coinvolte
- worksAmount: importo lavori in euro
- declaredWorks: elenco delle lavorazioni dichiarate
- constraints: vincoli dichiarati
- knownInterferences: interferenze note
- aiInterpretations: tue interpretazioni come ipotesi non confermate
- provenance: mappa campo -> "user" o "ai" per indicare la provenienza`;

    const user = `Descrizione intervento:
${description}

${context ? `Contesto aggiuntivo disponibile: ${JSON.stringify(context)}` : ""}

Analizza questa descrizione e restituisci un JSON con i campi estratti e le informazioni mancanti.`;

    return { system, user };
  }

  /**
   * Costruisce l'oggetto BriefData dalla risposta AI.
   */
  private buildBriefData(data: any, originalDescription: string): BriefData {
    return {
      description: originalDescription,
      interventionType: data.interventionType ?? null,
      workDescription: data.workDescription ?? null,
      location: data.location ?? null,
      buildingType: data.buildingType ?? null,
      surroundingContext: data.surroundingContext ?? null,
      access: data.access ?? null,
      traffic: data.traffic ?? null,
      durationDays: data.durationDays ?? null,
      companiesCount: data.companiesCount ?? null,
      worksAmount: data.worksAmount ?? null,
      declaredWorks: Array.isArray(data.declaredWorks) ? data.declaredWorks : [],
      constraints: Array.isArray(data.constraints) ? data.constraints : [],
      knownInterferences: Array.isArray(data.knownInterferences) ? data.knownInterferences : [],
      missingInfo: [], // Sarà popolato da buildMissingInfo
      aiInterpretations: Array.isArray(data.aiInterpretations) ? data.aiInterpretations : [],
      provenance: data.provenance || {},
    };
  }

  /**
   * Costruisce l'elenco delle informazioni mancanti.
   */
  private buildMissingInfo(data: any): MissingInfoItem[] {
    const missing: MissingInfoItem[] = [];
    const rawMissing = Array.isArray(data.missingInfo) ? data.missingInfo : [];

    for (const item of rawMissing) {
      missing.push({
        field: item.field ?? "",
        label: item.label ?? item.field ?? "",
        description: item.description ?? "",
        importance: item.importance ?? "optional",
        suggestedQuestion: item.suggestedQuestion ?? "",
      });
    }

    // Aggiunge informazioni mancanti standard se non già presenti
    const standardMissing: MissingInfoItem[] = [
      {
        field: "durationDays",
        label: "Durata complessiva",
        description: "Durata prevista dell'intervento in giorni",
        importance: "important",
        suggestedQuestion: "Qual è la durata prevista dell'intervento in giorni?",
      },
      {
        field: "companiesCount",
        label: "Numero di imprese",
        description: "Numero di imprese coinvolte nei lavori",
        importance: "important",
        suggestedQuestion: "Quante imprese parteciperanno ai lavori?",
      },
      {
        field: "worksAmount",
        label: "Importo lavori",
        description: "Importo presunto dei lavori in euro",
        importance: "important",
        suggestedQuestion: "Qual è l'importo presunto dei lavori?",
      },
    ];

    for (const sm of standardMissing) {
      if (!missing.find((m) => m.field === sm.field)) {
        missing.push(sm);
      }
    }

    return missing;
  }

  /**
   * Costruisce suggerimenti basati sui dati estratti.
   */
  private buildSuggestions(brief: BriefData): string[] {
    const suggestions: string[] = [];

    if (!brief.durationDays) {
      suggestions.push("Specificare la durata prevista dell'intervento per una pianificazione più accurata");
    }
    if (!brief.companiesCount) {
      suggestions.push("Indicare il numero di imprese coinvolte per l'analisi delle interferenze");
    }
    if (!brief.worksAmount) {
      suggestions.push("Inserire l'importo lavori per la valutazione dei requisiti");
    }
    if (brief.declaredWorks.length === 0) {
      suggestions.push("Elencare le lavorazioni principali per la selezione delle fasi");
    }

    return suggestions;
  }
}
