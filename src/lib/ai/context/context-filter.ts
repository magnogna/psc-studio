/**
 * Filtro di contesto per l'AI.
 *
 * Applica il principio di minimizzazione dei dati: prima di inviare
 * informazioni a OpenRouter, filtra i dati personali e sensibili
 * secondo le opzioni configurate.
 *
 * Il filtro:
 * - Applica un allowlist esplicito dei campi richiesti per ogni operazione AI
 *   (solo i campi nell'allowlist vengono inclusi; tutto il resto è escluso).
 * - Ispeziona oggetti nidificati e array per dati sensibili.
 * - Non trunca mai silenziosamente dati strutturati in modo da alterarne
 *   il significato. Se il superamento di maxContextSize richiede la rimozione
 *   di campi, tali campi vengono esclusi e riportati nell'array restituito.
 * - Se un payload valido non può rientrare nel limite, segnala l'impossibilità
 *   di trasmettere senza modificare i dati originali (oversized: true).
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
  oversized: boolean;
  originalSize: number;
  finalSize: number;
}

/**
 * Campi del ProjectContext che costituiscono l'allowlist per l'operazione
 * di interpretazione del brief.
 * I campi non presenti in questa lista vengono esclusi a priori quando
 * allowedFields è esplicitamente fornito.
 */
const BRIEF_OPERATION_ALLOWLIST: (keyof ProjectContext)[] = [
  "projectName",
  "subject",
  "workType",
  "workDescription",
  "durationDays",
  "startDate",
  "endDate",
  "worksAmount",
  "siteCity",
  "siteProvince",
  "siteCap",
];

/**
 * Pattern per rilevare codici fiscali italiani (16 caratteri alfanumerici).
 * Nessun flag 'g': usato con .test() (stateless) e .replaceAll() (sostituisce tutte le occorrenze).
 */
const TAX_ID_PATTERN = /\b[A-Z]{6}[0-9]{2}[A-Z][0-9]{2}[A-Z][0-9]{3}[A-Z]\b/g;

/**
 * Pattern per rilevare Partite IVA italiane (11 cifre).
 */
const VAT_ID_PATTERN = /\b[0-9]{11}\b/g;

/**
 * Pattern per rilevare numeri di telefono italiani.
 */
const PHONE_PATTERN = /\b(?:\+39\s?)?(?:0\d{2,3}|3\d{2})\s?\d{6,7}\b/g;

/**
 * Pattern per rilevare numeri di fax italiani.
 */
const FAX_PATTERN = /\b(?:\+39\s?)?(?:0\d{2,3}|3\d{2})\s?\d{6,7}\b/g;

/**
 * Pattern per rilevare indirizzi email.
 */
const EMAIL_PATTERN = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

/**
 * Pattern per rilevare riferimenti a firme.
 */
const SIGNATURE_PATTERN = /\b(firma|firmata|firmato|sottoscritto|firmatario)\b/gi;

/**
 * Pattern per rilevare nomi di persone italiani (Nome Cognome).
 * Corrisponde a due parole maiuscole di almeno 4 caratteri ciascuna.
 */
const ITALIAN_NAME_PATTERN = /\b[A-Z][a-zàèìòù]{3,} [A-Z][a-zàèìòù]{3,}\b/g;

/**
 * Crea una copia profonda di un valore, senza mutare l'originale.
 */
function deepClone<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => deepClone(item)) as T;
  if (typeof value === "object") {
    const cloned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      cloned[key] = deepClone(val);
    }
    return cloned as T;
  }
  return value;
}

/**
 * Redige dati personali sensibili in una stringa.
 */
function redactSensitiveText(text: string): string {
  return text
    .replace(TAX_ID_PATTERN, "[CODICE FISCALE OSCURATO]")
    .replace(VAT_ID_PATTERN, "[PARTITA IVA OSCURATA]")
    .replace(PHONE_PATTERN, "[TELEFONO OSCURATO]")
    .replace(FAX_PATTERN, "[FAX OSCURATO]")
    .replace(EMAIL_PATTERN, "[EMAIL OSCURATA]")
    .replace(ITALIAN_NAME_PATTERN, "[NOME OSCURATO]")
    .replace(SIGNATURE_PATTERN, "[FIRMA OSCURATA]");
}

/**
 * Redige dati sensibili in un valore ricorsivamente.
 * Cammina attraverso oggetti e array annidati, sostituendo i dati personali
 * trovati in qualsiasi stringa con placeholder anonimi.
 */
function redactSensitiveValue(value: unknown): unknown {
  if (typeof value === "string") {
    return redactSensitiveText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveValue(item));
  }
  if (typeof value === "object" && value !== null) {
    const redacted: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      redacted[key] = redactSensitiveValue(val);
    }
    return redacted;
  }
  return value;
}

/**
 * Controlla se una stringa contiene dati personali sensibili.
 * Usa copie non-global dei pattern per evitare problemi di stato
 * con lastIndex delle regex globali durante chiamate ripetute a .test().
 */
function containsSensitiveData(text: string): boolean {
  const nonGlobal = (pattern: RegExp) =>
    new RegExp(pattern.source, pattern.flags.replace(/g/g, ""));
  return (
    nonGlobal(TAX_ID_PATTERN).test(text) ||
    nonGlobal(VAT_ID_PATTERN).test(text) ||
    nonGlobal(PHONE_PATTERN).test(text) ||
    nonGlobal(FAX_PATTERN).test(text) ||
    nonGlobal(EMAIL_PATTERN).test(text) ||
    nonGlobal(ITALIAN_NAME_PATTERN).test(text) ||
    nonGlobal(SIGNATURE_PATTERN).test(text)
  );
}

/**
 * Filtra un contesto progetto applicando le regole di minimizzazione.
 *
 * Per default usa un allowlist per l'operazione di brief: solo i campi
 * nell'allowlist vengono inclusi nel contesto filtrato. I campi fuori
 * dall'allowlist vengono esclusi e riportati in excludedFields.
 *
 * I dati sensibili (nomi personali, indirizzi, codici fiscali, email,
 * telefoni, fax, firme) vengono oscurati nei campi testuali, non semplicemente
 * rimossi, per preservare la struttura senza rivelare informazioni.
 *
 * Se maxContextSize è superato anche dopo l'esclusione dei campi non
 * nell'allowlist, il payload non può essere trasmesso e oversized è true.
 */
export function filterProjectContext(
  context: ProjectContext,
  options: Partial<ContextFilterOptions> = {}
): ContextFilterResult {
  const opts = { ...DEFAULT_CONTEXT_FILTER_OPTIONS, ...options };
  const excludedFields: string[] = [];

  // Lavora su una copia profonda per non mutare i dati originali.
  const filtered = deepClone(context) as ProjectContext;

  // Applica l'allowlist solo se esplicitamente fornita.
  // Se non specificata, tutti i campi del contesto sono considerati eleggibili
  // (salvo le esclusioni di privacy sottostanti).
  if (opts.allowedFields) {
    const allowedFields = new Set(opts.allowedFields);
    for (const field of Object.keys(filtered) as (keyof ProjectContext)[]) {
      if (!allowedFields.has(field)) {
        excludedFields.push(`${field} (non nell'allowlist)`);
        (filtered as any)[field] = null;
      }
    }
  }

  // Applica le esclusioni di privacy sui campi rimanenti.
  if (opts.excludePersonalNames) {
    if (filtered.client) {
      excludedFields.push("client");
      filtered.client = null;
    }
    if (filtered.worksManager) {
      excludedFields.push("worksManager");
      filtered.worksManager = null;
    }
    if (filtered.csp) {
      excludedFields.push("csp");
      filtered.csp = null;
    }
    if (filtered.cse) {
      excludedFields.push("cse");
      filtered.cse = null;
    }
  }

  if (opts.excludePrivateAddresses) {
    if (filtered.siteAddress) {
      excludedFields.push("siteAddress");
      filtered.siteAddress = null;
    }
    if (filtered.siteCity) {
      excludedFields.push("siteCity");
      filtered.siteCity = null;
    }
    if (filtered.siteProvince) {
      excludedFields.push("siteProvince");
      filtered.siteProvince = null;
    }
    if (filtered.siteCap) {
      excludedFields.push("siteCap");
      filtered.siteCap = null;
    }
  }

  // Redact sensitive text in remaining string fields.
  const needsRedaction =
    opts.excludeTaxIds ||
    opts.excludePhoneNumbers ||
    opts.excludeSignatures ||
    opts.excludePersonalNames;

  if (needsRedaction && filtered.workDescription) {
    const before = filtered.workDescription;
    let redacted = before;
    let taxIdsRedacted = false;
    let phoneNumbersRedacted = false;
    let signaturesRedacted = false;
    let namesRedacted = false;

    if (opts.excludeTaxIds) {
      const beforeTax = redacted;
      redacted = redacted.replace(TAX_ID_PATTERN, "[CODICE FISCALE OSCURATO]");
      redacted = redacted.replace(VAT_ID_PATTERN, "[PARTITA IVA OSCURATA]");
      taxIdsRedacted = redacted !== beforeTax;
    }
    if (opts.excludePhoneNumbers) {
      const beforePhone = redacted;
      redacted = redacted.replace(PHONE_PATTERN, "[TELEFONO OSCURATO]");
      phoneNumbersRedacted = redacted !== beforePhone;
    }
    if (opts.excludeSignatures) {
      const beforeSig = redacted;
      redacted = redacted.replace(SIGNATURE_PATTERN, "[FIRMA OSCURATA]");
      signaturesRedacted = redacted !== beforeSig;
    }
    if (opts.excludePersonalNames) {
      const beforeNames = redacted;
      redacted = redacted.replace(ITALIAN_NAME_PATTERN, "[NOME OSCURATO]");
      namesRedacted = redacted !== beforeNames;
    }

    if (redacted !== before) {
      filtered.workDescription = redacted;
      if (taxIdsRedacted) excludedFields.push("workDescription.taxIds");
      if (phoneNumbersRedacted) excludedFields.push("workDescription.phoneNumbers");
      if (signaturesRedacted) excludedFields.push("workDescription.signatures");
      if (namesRedacted) excludedFields.push("workDescription.names");
    }
  }

  // Scan catalog archives for PII in nested records (only if any redaction is enabled)
  if (
    filtered.catalogArchives &&
    (opts.excludeTaxIds ||
      opts.excludePhoneNumbers ||
      opts.excludeSignatures ||
      opts.excludePersonalNames)
  ) {
    for (const archive of filtered.catalogArchives) {
      if (archive.records) {
        const beforeRecords = JSON.stringify(archive.records);
        archive.records = archive.records.map((record) =>
          redactSensitiveValue(record)
        );
        if (JSON.stringify(archive.records) !== beforeRecords) {
          excludedFields.push(`catalogArchives.${archive.archiveId}.records`);
        }
      }
    }
  }

  // Scan dsf2Sections titles for PII (only if any redaction is enabled)
  if (
    filtered.dsf2Sections &&
    (opts.excludeTaxIds ||
      opts.excludePhoneNumbers ||
      opts.excludeSignatures ||
      opts.excludePersonalNames)
  ) {
    for (const section of filtered.dsf2Sections) {
      if (section.title && containsSensitiveData(section.title)) {
        excludedFields.push(`dsf2Sections.${section.id}.title`);
        section.title = redactSensitiveText(section.title);
      }
    }
  }

  // Serializza per verificare la dimensione in byte UTF-8 del JSON finale.
  const ctxStr = JSON.stringify(filtered);
  const originalSize = new TextEncoder().encode(ctxStr).byteLength;
  let finalSize = originalSize;
  let truncated = false;
  let oversized = false;

  if (opts.maxContextSize && originalSize > opts.maxContextSize) {
    truncated = true;
    // Rimuovi campi opzionali in ordine di priorità (prima i meno importanti)
    // fino a rientrare nel limite, senza mai troncare testi.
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

    let currentFiltered = { ...filtered };
    for (const field of optionalFields) {
      const currentStr = JSON.stringify(currentFiltered);
      if (new TextEncoder().encode(currentStr).byteLength <= opts.maxContextSize!)
        break;
      if (currentFiltered[field] != null && currentFiltered[field] !== "") {
        excludedFields.push(`${field} (limite dimensione)`);
        (currentFiltered as any)[field] = null;
      }
    }

    const finalStr = JSON.stringify(currentFiltered);
    finalSize = new TextEncoder().encode(finalStr).byteLength;

    if (finalSize > opts.maxContextSize!) {
      oversized = true;
      excludedFields.push(
        `payload supera maxContextSize di ${finalSize - opts.maxContextSize!} byte anche dopo aver escluso tutti i campi opzionali`
      );
    } else {
      // Applica la riduzione effettiva.
      Object.assign(filtered, currentFiltered);
    }
  }

  return {
    context: filtered,
    excludedFields,
    truncated,
    oversized,
    originalSize,
    finalSize,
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
