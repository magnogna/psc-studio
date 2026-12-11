/**
 * Mapping tra campi progetto PSC e campi documento (FASE 4E.1).
 *
 * Definisce, per ciascuno dei 5 tipi di documento supportati, quali campi
 * del progetto vengono mappati, se sono obbligatori, e se richiedono
 * conferma esplicita dell'utente.
 *
 * Nessun valore è inventato: se un campo sorgente è assente, il campo
 * destinatario risulta mancante.
 */

import type {
  DocumentType,
  MappedField,
  DocumentTypeMapping,
  FieldResult,
} from "./types";

// ========================================================================
// CAMPI MAPPATI PER OGNI TIPO DI DOCUMENTO
// ========================================================================

/**
 * Incarico RLV - Nomina Responsabile dei Lavori.
 * Ruolo: Committente. Categoria: Nomine e incarichi.
 */
const RLV_FIELDS: MappedField[] = [
  {
    documentField: "committente.ragioneSociale",
    sourcePath: "committente.ragioneSociale",
    required: true,
    manualConfirmation: true,
    label: "Ragione sociale committente",
  },
  {
    documentField: "committente.indirizzo",
    sourcePath: "committente.indirizzo",
    required: true,
    manualConfirmation: true,
    label: "Indirizzo committente",
  },
  {
    documentField: "committente.citta",
    sourcePath: "committente.citta",
    required: true,
    manualConfirmation: false,
    label: "Città committente",
  },
  {
    documentField: "committente.provincia",
    sourcePath: "committente.provincia",
    required: true,
    manualConfirmation: false,
    label: "Provincia committente",
  },
  {
    documentField: "committente.partitaIva",
    sourcePath: "committente.partitaIva",
    required: false,
    manualConfirmation: true,
    label: "Partita IVA committente",
  },
  {
    documentField: "committente.codiceFiscale",
    sourcePath: "committente.codiceFiscale",
    required: false,
    manualConfirmation: true,
    label: "Codice fiscale committente",
  },
  {
    documentField: "committente.fax",
    sourcePath: "committente.fax",
    required: false,
    manualConfirmation: true,
    label: "Fax committente",
  },
  {
    documentField: "lavoro.oggetto",
    sourcePath: "lavoro.oggetto",
    required: true,
    manualConfirmation: true,
    label: "Oggetto lavori",
  },
  {
    documentField: "lavoro.indirizzo",
    sourcePath: "lavoro.indirizzo",
    required: true,
    manualConfirmation: false,
    label: "Indirizzo cantiere",
  },
  {
    documentField: "lavoro.citta",
    sourcePath: "lavoro.citta",
    required: true,
    manualConfirmation: false,
    label: "Città cantiere",
  },
  {
    documentField: "lavoro.provincia",
    sourcePath: "lavoro.provincia",
    required: true,
    manualConfirmation: false,
    label: "Provincia cantiere",
  },
  {
    documentField: "lavoro.importo",
    sourcePath: "lavoro.importo",
    required: false,
    manualConfirmation: true,
    label: "Importo lavori",
  },
  {
    documentField: "lavoro.dataInizio",
    sourcePath: "lavoro.dataInizioLavori",
    required: false,
    manualConfirmation: true,
    label: "Data inizio lavori",
  },
  {
    documentField: "lavoro.dataFine",
    sourcePath: "lavoro.dataFineLavori",
    required: false,
    manualConfirmation: true,
    label: "Data fine lavori",
  },
  {
    documentField: "rlv.nome",
    sourcePath: "responsabile.nome",
    required: true,
    manualConfirmation: true,
    label: "Nome Responsabile dei Lavori",
  },
  {
    documentField: "rlv.cognome",
    sourcePath: "responsabile.cognome",
    required: true,
    manualConfirmation: true,
    label: "Cognome Responsabile dei Lavori",
  },
  {
    documentField: "rlv.qualifica",
    sourcePath: "responsabile.qualifica",
    required: true,
    manualConfirmation: true,
    label: "Qualifica Responsabile dei Lavori",
  },
];

/**
 * Designazione CSP - Coordinatore Sicurezza Progettazione.
 * Ruolo: Committente. Categoria: Nomine e incarichi.
 */
const CSP_FIELDS: MappedField[] = [
  {
    documentField: "committente.ragioneSociale",
    sourcePath: "committente.ragioneSociale",
    required: true,
    manualConfirmation: true,
    label: "Ragione sociale committente",
  },
  {
    documentField: "committente.indirizzo",
    sourcePath: "committente.indirizzo",
    required: true,
    manualConfirmation: true,
    label: "Indirizzo committente",
  },
  {
    documentField: "committente.citta",
    sourcePath: "committente.citta",
    required: true,
    manualConfirmation: false,
    label: "Città committente",
  },
  {
    documentField: "committente.provincia",
    sourcePath: "committente.provincia",
    required: true,
    manualConfirmation: false,
    label: "Provincia committente",
  },
  {
    documentField: "lavoro.oggetto",
    sourcePath: "lavoro.oggetto",
    required: true,
    manualConfirmation: true,
    label: "Oggetto lavori",
  },
  {
    documentField: "lavoro.indirizzo",
    sourcePath: "lavoro.indirizzo",
    required: true,
    manualConfirmation: false,
    label: "Indirizzo cantiere",
  },
  {
    documentField: "lavoro.citta",
    sourcePath: "lavoro.citta",
    required: true,
    manualConfirmation: false,
    label: "Città cantiere",
  },
  {
    documentField: "lavoro.provincia",
    sourcePath: "lavoro.provincia",
    required: true,
    manualConfirmation: false,
    label: "Provincia cantiere",
  },
  {
    documentField: "csp.nome",
    sourcePath: "responsabile.nome",
    required: true,
    manualConfirmation: true,
    label: "Nome CSP",
  },
  {
    documentField: "csp.cognome",
    sourcePath: "responsabile.cognome",
    required: true,
    manualConfirmation: true,
    label: "Cognome CSP",
  },
  {
    documentField: "csp.qualifica",
    sourcePath: "responsabile.qualifica",
    required: true,
    manualConfirmation: true,
    label: "Qualifica CSP",
  },
];

/**
 * Designazione CSE - Coordinatore Sicurezza Esecuzione.
 * Ruolo: Committente. Categoria: Nomine e incarichi.
 */
const CSE_FIELDS: MappedField[] = [
  {
    documentField: "committente.ragioneSociale",
    sourcePath: "committente.ragioneSociale",
    required: true,
    manualConfirmation: true,
    label: "Ragione sociale committente",
  },
  {
    documentField: "committente.indirizzo",
    sourcePath: "committente.indirizzo",
    required: true,
    manualConfirmation: true,
    label: "Indirizzo committente",
  },
  {
    documentField: "committente.citta",
    sourcePath: "committente.citta",
    required: true,
    manualConfirmation: false,
    label: "Città committente",
  },
  {
    documentField: "committente.provincia",
    sourcePath: "committente.provincia",
    required: true,
    manualConfirmation: false,
    label: "Provincia committente",
  },
  {
    documentField: "lavoro.oggetto",
    sourcePath: "lavoro.oggetto",
    required: true,
    manualConfirmation: true,
    label: "Oggetto lavori",
  },
  {
    documentField: "lavoro.indirizzo",
    sourcePath: "lavoro.indirizzo",
    required: true,
    manualConfirmation: false,
    label: "Indirizzo cantiere",
  },
  {
    documentField: "cse.nome",
    sourcePath: "responsabile.nome",
    required: true,
    manualConfirmation: true,
    label: "Nome CSE",
  },
  {
    documentField: "cse.cognome",
    sourcePath: "responsabile.cognome",
    required: true,
    manualConfirmation: true,
    label: "Cognome CSE",
  },
  {
    documentField: "cse.qualifica",
    sourcePath: "responsabile.qualifica",
    required: true,
    manualConfirmation: true,
    label: "Qualifica CSE",
  },
];

/**
 * Trasmissione PSC all'impresa esecutrice.
 * Ruolo: Committente. Categoria: Piani della sicurezza.
 */
const PSC_FIELDS: MappedField[] = [
  {
    documentField: "committente.ragioneSociale",
    sourcePath: "committente.ragioneSociale",
    required: true,
    manualConfirmation: true,
    label: "Ragione sociale committente",
  },
  {
    documentField: "committente.indirizzo",
    sourcePath: "committente.indirizzo",
    required: true,
    manualConfirmation: true,
    label: "Indirizzo committente",
  },
  {
    documentField: "committente.citta",
    sourcePath: "committente.citta",
    required: true,
    manualConfirmation: false,
    label: "Città committente",
  },
  {
    documentField: "lavoro.oggetto",
    sourcePath: "lavoro.oggetto",
    required: true,
    manualConfirmation: true,
    label: "Oggetto lavori",
  },
  {
    documentField: "lavoro.indirizzo",
    sourcePath: "lavoro.indirizzo",
    required: true,
    manualConfirmation: false,
    label: "Indirizzo cantiere",
  },
  {
    documentField: "lavoro.citta",
    sourcePath: "lavoro.citta",
    required: true,
    manualConfirmation: false,
    label: "Città cantiere",
  },
  {
    documentField: "lavoro.provincia",
    sourcePath: "lavoro.provincia",
    required: true,
    manualConfirmation: false,
    label: "Provincia cantiere",
  },
  {
    documentField: "lavoro.importo",
    sourcePath: "lavoro.importo",
    required: false,
    manualConfirmation: true,
    label: "Importo lavori",
  },
  {
    documentField: "impresa.ragioneSociale",
    sourcePath: "impresaEsecutrice.ragioneSociale",
    required: true,
    manualConfirmation: true,
    label: "Ragione sociale impresa esecutrice",
  },
  {
    documentField: "impresa.indirizzo",
    sourcePath: "impresaEsecutrice.indirizzo",
    required: false,
    manualConfirmation: true,
    label: "Indirizzo impresa esecutrice",
  },
];

/**
 * Verbale di visita cantiere.
 * Ruolo: Coordinatore Esecuzione. Categoria: Vigilanza.
 */
const VERB_FIELDS: MappedField[] = [
  {
    documentField: "cse.nome",
    sourcePath: "responsabile.nome",
    required: true,
    manualConfirmation: true,
    label: "Nome CSE",
  },
  {
    documentField: "cse.cognome",
    sourcePath: "responsabile.cognome",
    required: true,
    manualConfirmation: true,
    label: "Cognome CSE",
  },
  {
    documentField: "lavoro.oggetto",
    sourcePath: "lavoro.oggetto",
    required: true,
    manualConfirmation: true,
    label: "Oggetto lavori",
  },
  {
    documentField: "lavoro.citta",
    sourcePath: "lavoro.citta",
    required: true,
    manualConfirmation: false,
    label: "Città cantiere",
  },
  {
    documentField: "visita.dataVisita",
    sourcePath: null,
    required: false,
    manualConfirmation: true,
    label: "Data visita",
  },
  {
    documentField: "visita.esito",
    sourcePath: null,
    required: false,
    manualConfirmation: true,
    label: "Esito visita",
  },
];

// ========================================================================
// REGISTRO TIPI DOCUMENTO
// ========================================================================

/**
 * Tutte le definizioni di mapping per tipo di documento.
 */
export const DOCUMENT_TYPE_MAPPINGS: Record<DocumentType, DocumentTypeMapping> = {
  "RLV-001": {
    type: "RLV-001",
    title: "Incarico RLV (Responsabile dei Lavori)",
    role: "Committente",
    category: "Nomine e incarichi",
    version: "1.0.0",
    fields: RLV_FIELDS,
  },
  "CSP-001": {
    type: "CSP-001",
    title: "Designazione CSP",
    role: "Committente",
    category: "Nomine e incarichi",
    version: "1.0.0",
    fields: CSP_FIELDS,
  },
  "CSE-001": {
    type: "CSE-001",
    title: "Designazione CSE",
    role: "Committente",
    category: "Nomine e incarichi",
    version: "1.0.0",
    fields: CSE_FIELDS,
  },
  "PSC-001": {
    type: "PSC-001",
    title: "Trasmissione PSC all'impresa esecutrice",
    role: "Committente",
    category: "Piani della sicurezza",
    version: "1.0.0",
    fields: PSC_FIELDS,
  },
  "VERB-CSE-001": {
    type: "VERB-CSE-001",
    title: "Verbale di visita [CONFORME]",
    role: "Coordinatore Esecuzione",
    category: "Vigilanza",
    version: "1.0.0",
    fields: VERB_FIELDS,
  },
};

/**
 * Restituisce la definizione di mapping per un tipo di documento.
 */
export function getDocumentTypeMapping(type: DocumentType): DocumentTypeMapping {
  return DOCUMENT_TYPE_MAPPINGS[type];
}

/**
 * Restituisce tutti i tipi di documento supportati.
 */
export function getAllDocumentTypes(): DocumentTypeMapping[] {
  return Object.values(DOCUMENT_TYPE_MAPPINGS);
}

// ========================================================================
// MAPPING MOTORE
// ========================================================================

/**
 * Risolve il valore di un campo sorgente dal progetto usando un path annidato.
 * Esempio: "committente.ragioneSociale" -> project.committente.ragioneSociale
 */
function resolveSourcePath(project: any, path: string | null): string | null {
  if (!path) return null;
  const parts = path.split(".");
  let value: any = project;
  for (const part of parts) {
    if (value == null || typeof value !== "object") return null;
    value = value[part];
  }
  return value == null || value === "" ? null : String(value);
}

/**
 * Determina la sezione DSF2 di origine per un campo, basandosi sul campo sorgente.
 */
function findSourceSection(
  project: any,
  sourcePath: string | null,
): string | undefined {
  if (!sourcePath || !project.sections) return undefined;
  const lastPart = sourcePath.split(".").pop();
  if (!lastPart) return undefined;
  const section = project.sections.find((s: any) =>
    s.fields.includes(lastPart),
  );
  return section?.rootTag;
}

/**
 * Esegue il mapping dei campi progetto verso un tipo di documento.
 *
 * @param project - Dati progetto estratti dal DSF2.
 * @param type - Tipo di documento di destinazione.
 * @returns Oggetto con campi mappati, campi obbligatori mancanti e possibilità di generazione.
 */
export function mapProjectToDocument(
  project: any,
  type: DocumentType,
): {
  fields: FieldResult[];
  missingRequired: string[];
  canGenerate: boolean;
} {
  const mapping = getDocumentTypeMapping(type);
  const fields: FieldResult[] = [];
  const missingRequired: string[] = [];

  for (const field of mapping.fields) {
    const rawValue = resolveSourcePath(project, field.sourcePath);
    const status: "mapped" | "missing" | "optional" =
      rawValue != null ? "mapped" : field.required ? "missing" : "optional";

    if (status === "missing") {
      missingRequired.push(field.documentField);
    }

    fields.push({
      field,
      value: rawValue,
      status,
      sourceSection: findSourceSection(project, field.sourcePath),
      userModified: false,
    });
  }

  return {
    fields,
    missingRequired,
    canGenerate: missingRequired.length === 0,
  };
}
