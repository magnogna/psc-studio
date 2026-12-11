/**
 * Filtro di contesto per l'AI.
 *
 * Applica il principio di minimizzazione dei dati: prima di inviare
 * informazioni a OpenRouter, filtra i dati personali e sensibili
 * secondo le opzioni configurate.
 *
 * Il filtro non trunca mai silenziosamente dati strutturati in modo
 * da alterarne il significato. Se il superamento di maxContextSize
 * richiede la rimozione di campi, tali campi vengono esclusi e
 * riportati nell'array restituito.
 */

import type {
  ProjectContext,
  ContextFilterOptions,
} from "./context-types";
import {
  DEFAULT_CONTEXT_FILTER_OPTIONS,
} from "./context-types";

export interface ContextFilterResult {
  context: ProjectContext;
  excludedFields: string[];
  truncated: boolean;
  originalSize: number;
  finalSize: number;
}

/**
 * Pattern per rilevare codici fiscali italiani (16 caratteri alfanumerici).
 */
const TAX_ID_PATTERN = /\b[A-Z]{6}[0-9]{2}[A-Z][0-9]{2}[A-Z][0-9]{3}[A-Z]\b/g;

/**
 * Pattern per rilevare numeri di telefono italiani.
 */
const PHONE_PATTERN = /\b(?:\+39\s?)?(?:0\d{2,3}|3\d{2})\s?\d{6,7}\b/g;

/**
 * Pattern per rilevare indirizzi email.
 */
const EMAIL_PATTERN = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

/**
 * Pattern per rilevare Partite IVA italiane (11 cifre).
 */
const VAT_ID_PATTERN = /\b[0-9]{11}\b/g;

/**
 * Filtra un contesto progetto applicando le regole di minimizzazione.
 * Restituisce una copia del contesto con i dati sensibili rimossi o
 * anonimizzati secondo le opzioni.
 */
export function filterProjectContext(
  context: ProjectContext,
  options: Partial<ContextFilterOptions> = {}
): ContextFilterResult {
  const opts = { ...DEFAULT_CONTEXT_FILTER_OPTIONS, ...options };
  const excludedFields: string[] = [];
  const filtered = { ...context };

  if (opts.excludePersonalNames) {
    if (filtered.client) { excludedFields.push("client"); filtered.client = null; }
    if (filtered.worksManager) { excludedFields.push("worksManager"); filtered.worksManager = null; }
    if (filtered.csp) { excludedFields.push("csp"); filtered.csp = null; }
    if (filtered.cse) { excludedFields.push("cse"); filtered.cse = null; }
  }

  if (opts.excludeTaxIds) {
    // I campi fiscali (codice fiscale, Partita IVA) non sono campi diretti
    // del modello ProjectContext attuale, ma possono apparire in
    // workDescription o in altri campi testuali. Anonimizzali se presenti.
    if (filtered.workDescription) {
      const before = filtered.workDescription;
      filtered.workDescription = before
        .replace(TAX_ID_PATTERN, "[CODICE FISCALE OSCURATO]")
        .replace(VAT_ID_PATTERN, "[PARTITA IVA OSCURATA]");
      if (filtered.workDescription !== before) {
        excludedFields.push("workDescription.taxIds");
      }
    }
  }

  if (opts.excludePhoneNumbers) {
    if (filtered.workDescription) {
      const before = filtered.workDescription;
      filtered.workDescription = before.replace(PHONE_PATTERN, "[TELEFONO OSCURATO]");
      if (filtered.workDescription !== before) {
        excludedFields.push("workDescription.phoneNumbers");
      }
    }
  }

  if (opts.excludePrivateAddresses) {
    if (filtered.siteAddress) { excludedFields.push("siteAddress"); filtered.siteAddress = null; }
    if (filtered.siteCity) { excludedFields.push("siteCity"); filtered.siteCity = null; }
    if (filtered.siteProvince) { excludedFields.push("siteProvince"); filtered.siteProvince = null; }
    if (filtered.siteCap) { excludedFields.push("siteCap"); filtered.siteCap = null; }
  }

  if (opts.excludeSignatures) {
    // Le firme non sono campi diretti del modello attuale, ma possono
    // apparire in workDescription. Anonimizza riferimenti a firme.
    if (filtered.workDescription) {
      const before = filtered.workDescription;
      filtered.workDescription = before.replace(
        /\b(firma|firmata|firmato|sottoscritto|firmatario)\b/gi,
        "[FIRMA OSCURATA]"
      );
      if (filtered.workDescription !== before) {
        excludedFields.push("workDescription.signatures");
      }
    }
  }

  // Limita la dimensione del contesto se specificato.
  // Il contesto viene serializzato e, se supera maxContextSize, vengono
  // esclusi i campi opzionali in ordine di priorità (dal meno al più
  // importante) fino a rientrare nel limite, senza mai troncare
  // silenziosamente testi che altererebbero il significato.
  let truncated = false;
  let ctxStr = JSON.stringify(filtered);
  let originalSize = ctxStr.length;

  if (opts.maxContextSize && ctxStr.length > opts.maxContextSize) {
    truncated = true;
    // Campi opzionali escludibili in ordine di priorità (prima i meno importanti)
    const optionalFields: (keyof ProjectContext)[] = [
      "workDescription",
      "catalogArchives",
      "dsf2Sections",
      "workType",
      "durationDays",
      "worksAmount",
      "startDate",
      "endDate",
      "subject",
    ];

    for (const field of optionalFields) {
      if (ctxStr.length <= opts.maxContextSize!) break;
      if (filtered[field] != null && filtered[field] !== "") {
        excludedFields.push(`${field} (size limit)`);
        (filtered as any)[field] = null;
        ctxStr = JSON.stringify(filtered);
      }
    }

    // Se ancora troppo grandi dopo aver escluso tutti gli opzionali,
    // segnala il superamento senza trincare il contenuto restante.
    if (ctxStr.length > opts.maxContextSize!) {
      excludedFields.push(`maxContextSize superato di ${ctxStr.length - opts.maxContextSize!} caratteri`);
    }
  }

  return {
    context: filtered,
    excludedFields,
    truncated,
    originalSize,
    finalSize: ctxStr.length,
  };
}

/**
 * Crea un riassunto testuale del contesto per l'invio all'AI.
 * Include solo i campi non nulli e non filtrati.
 */
export function contextToText(context: ProjectContext): string {
  const lines: string[] = [];

  if (context.subject) lines.push(`Oggetto: ${context.subject}`);
  if (context.workType) lines.push(`Tipologia opera: ${context.workType}`);
  if (context.workDescription) lines.push(`Descrizione: ${context.workDescription}`);
  if (context.durationDays) lines.push(`Durata prevista: ${context.durationDays} giorni`);
  if (context.startDate) lines.push(`Data inizio: ${context.startDate}`);
  if (context.endDate) lines.push(`Data fine prevista: ${context.endDate}`);
  if (context.worksAmount) lines.push(`Importo lavori: ${context.worksAmount} euro`);
  // Indirizzo cantiere non incluso per minimizzazione (dato personale/sensibile)
  // if (context.siteAddress) lines.push(`Indirizzo cantiere: ${context.siteAddress}`);
  if (context.siteCity) lines.push(`Località: ${context.siteCity}`);
  if (context.siteProvince) lines.push(`Provincia: ${context.siteProvince}`);
  if (context.siteCap) lines.push(`CAP: ${context.siteCap}`);

  const archivesWithRecords = context.catalogArchives.filter((a) => a.recordCount > 0);
  if (archivesWithRecords.length > 0) {
    lines.push(
      `Archivi condivisi disponibili: ${archivesWithRecords.map((a) => a.archiveName).join(", ")}`
    );
  }

  if (context.dsf2Sections.length > 0) {
    lines.push(
      `Sezioni documento disponibili: ${context.dsf2Sections.map((s) => s.rootTag).join(", ")}`
    );
  }

  return lines.join("\n");
}
