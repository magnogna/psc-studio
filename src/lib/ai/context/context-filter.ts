/**
 * Filtro di contesto per l'AI.
 *
 * Applica il principio di minimizzazione dei dati: prima di inviare
 * informazioni a OpenRouter, filtra i dati personali e sensibili
 * secondo le opzioni configurate.
 */

import type {
  ProjectContext,
  ContextFilterOptions,
  DEFAULT_CONTEXT_FILTER_OPTIONS,
} from "./context-types";

/**
 * Filtra un contesto progetto applicando le regole di minimizzazione.
 * Restituisce una copia del contesto con i dati sensibili rimossi o
 * anonimizzati secondo le opzioni.
 */
export function filterProjectContext(
  context: ProjectContext,
  options: Partial<ContextFilterOptions> = {}
): ProjectContext {
  const opts = { ...DEFAULT_CONTEXT_FILTER_OPTIONS, ...options };
  const filtered = { ...context };

  if (opts.excludePersonalNames) {
    filtered.client = null;
    filtered.worksManager = null;
    filtered.csp = null;
    filtered.cse = null;
  }

  if (opts.excludeTaxIds) {
    // I campi fiscali non sono nel modello ProjectContext attuale,
    // ma se aggiunti in futuro vanno filtrati qui
  }

  if (opts.excludePhoneNumbers) {
    // Stesso discorso per i numeri telefonici
  }

  if (opts.excludePrivateAddresses) {
    filtered.siteAddress = null;
    filtered.siteCity = null;
    filtered.siteProvince = null;
    filtered.siteCap = null;
  }

  if (opts.excludeSignatures) {
    // Le firme non sono nel modello attuale
  }

  // Limita la dimensione del contesto se specificato
  if (opts.maxContextSize) {
    const ctxStr = JSON.stringify(filtered);
    if (ctxStr.length > opts.maxContextSize) {
      // Tronca la descrizione dell'opera se presente
      if (filtered.workDescription && filtered.workDescription.length > 500) {
        filtered.workDescription = filtered.workDescription.slice(0, 500) + "…";
      }
    }
  }

  return filtered;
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
  if (context.siteAddress) lines.push(`Indirizzo cantiere: ${context.siteAddress}`);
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
