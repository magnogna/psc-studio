/**
 * Catalogo documenti strutturato (FASE 4E.2).
 *
 * Definisce le entry del catalogo per tutti i tipi di documento supportati:
 * i 5 template esistenti di FASE 4E.1 più nuovi tipi candidati per la
 * gestione della sicurezza nei cantieri.
 *
 * Le nuove tipologie sono candidate operative, non template legalmente
 * obbligatori. Non si dichiarano requisiti normativi senza fonte autoritativa.
 */

import type {
  CatalogEntry,
  TemplateDefinition,
  TemplateField,
  TemplateBlock,
  FieldCategory,
  TemplateBlockType,
  ConditionalRule,
} from "./types";

/**
 * Campo helper per costruire i campi di template.
 */
function field(
  id: string,
  label: string,
  type: TemplateField["type"],
  category: FieldCategory,
  opts?: {
    sourcePath?: string | null;
    helpText?: string;
    manualConfirmation?: boolean;
    validation?: TemplateField["validation"];
    conditional?: ConditionalRule;
    provenance?: TemplateField["provenance"];
  },
): TemplateField {
  return {
    id,
    label,
    type,
    category,
    sourcePath: opts?.sourcePath ?? null,
    helpText: opts?.helpText,
    manualConfirmation: opts?.manualConfirmation ?? false,
    validation: opts?.validation,
    conditional: opts?.conditional,
    provenance: opts?.provenance,
  };
}

/**
 * Blocco helper per costruire blocchi di template.
 */
function block(
  id: string,
  type: TemplateBlockType,
  opts?: {
    title?: string;
    content?: string;
    fields?: string[];
    children?: string[];
    optional?: boolean;
    conditional?: ConditionalRule;
  },
): TemplateBlock {
  return {
    id,
    type,
    title: opts?.title,
    content: opts?.content,
    fields: opts?.fields,
    children: opts?.children,
    optional: opts?.optional,
    conditional: opts?.conditional,
  };
}

/**
 * Regola condizionale helper.
 */
function conditional(
  dependsOn: string,
  opts?: { equals?: string; isEmpty?: boolean },
): ConditionalRule {
  return { dependsOn, ...opts };
}

// ========================================================================
// CAMPI COMUNI (riutilizzati tra template)
// ========================================================================

const COMMON_FIELDS: Record<string, TemplateField> = {
  committenteRagioneSociale: field(
    "committente.ragioneSociale",
    "Ragione sociale committente",
    "text",
    "required",
    { sourcePath: "committente.ragioneSociale", manualConfirmation: true },
  ),
  committenteIndirizzo: field(
    "committente.indirizzo",
    "Indirizzo committente",
    "text",
    "required",
    { sourcePath: "committente.indirizzo", manualConfirmation: true },
  ),
  committenteCitta: field(
    "committente.citta",
    "Città committente",
    "text",
    "required",
    { sourcePath: "committente.citta" },
  ),
  committenteProvincia: field(
    "committente.provincia",
    "Provincia committente",
    "text",
    "required",
    { sourcePath: "committente.provincia" },
  ),
  committentePartitaIva: field(
    "committente.partitaIva",
    "Partita IVA committente",
    "text",
    "optional",
    { sourcePath: "committente.partitaIva", manualConfirmation: true },
  ),
  committenteCodiceFiscale: field(
    "committente.codiceFiscale",
    "Codice fiscale committente",
    "text",
    "optional",
    { sourcePath: "committente.codiceFiscale", manualConfirmation: true },
  ),
  lavoroOggetto: field(
    "lavoro.oggetto",
    "Oggetto lavori",
    "text",
    "required",
    { sourcePath: "lavoro.oggetto", manualConfirmation: true },
  ),
  lavoroIndirizzo: field(
    "lavoro.indirizzo",
    "Indirizzo cantiere",
    "text",
    "required",
    { sourcePath: "lavoro.indirizzo", manualConfirmation: false },
  ),
  lavoroCitta: field(
    "lavoro.citta",
    "Città cantiere",
    "text",
    "required",
    { sourcePath: "lavoro.citta" },
  ),
  lavoroProvincia: field(
    "lavoro.provincia",
    "Provincia cantiere",
    "text",
    "required",
    { sourcePath: "lavoro.provincia" },
  ),
  lavoroImporto: field(
    "lavoro.importo",
    "Importo lavori",
    "text",
    "optional",
    { sourcePath: "lavoro.importo", manualConfirmation: true },
  ),
  lavoroDataInizio: field(
    "lavoro.dataInizio",
    "Data inizio lavori",
    "date",
    "optional",
    { sourcePath: "lavoro.dataInizioLavori", manualConfirmation: true },
  ),
  lavoroDataFine: field(
    "lavoro.dataFine",
    "Data fine lavori",
    "date",
    "optional",
    { sourcePath: "lavoro.dataFineLavori", manualConfirmation: true },
  ),
  responsabileNome: field(
    "rlv.nome",
    "Nome responsabile",
    "text",
    "required",
    { sourcePath: "responsabile.nome", manualConfirmation: true },
  ),
  responsabileCognome: field(
    "rlv.cognome",
    "Cognome responsabile",
    "text",
    "required",
    { sourcePath: "responsabile.cognome", manualConfirmation: true },
  ),
  responsabileQualifica: field(
    "rlv.qualifica",
    "Qualifica responsabile",
    "text",
    "required",
    { sourcePath: "responsabile.qualifica", manualConfirmation: true },
  ),
  responsabileNomeCSP: field(
    "csp.nome",
    "Nome CSP",
    "text",
    "required",
    { sourcePath: "responsabile.nome", manualConfirmation: true },
  ),
  responsabileCognomeCSP: field(
    "csp.cognome",
    "Cognome CSP",
    "text",
    "required",
    { sourcePath: "responsabile.cognome", manualConfirmation: true },
  ),
  responsabileQualificaCSP: field(
    "csp.qualifica",
    "Qualifica CSP",
    "text",
    "required",
    { sourcePath: "responsabile.qualifica", manualConfirmation: true },
  ),
  responsabileNomeCSE: field(
    "cse.nome",
    "Nome CSE",
    "text",
    "required",
    { sourcePath: "responsabile.nome", manualConfirmation: true },
  ),
  responsabileCognomeCSE: field(
    "cse.cognome",
    "Cognome CSE",
    "text",
    "required",
    { sourcePath: "responsabile.cognome", manualConfirmation: true },
  ),
  responsabileQualificaCSE: field(
    "cse.qualifica",
    "Qualifica CSE",
    "text",
    "required",
    { sourcePath: "responsabile.qualifica", manualConfirmation: true },
  ),
  responsabileNomeCSP: field(
    "csp.nome",
    "Nome CSP",
    "text",
    "required",
    { sourcePath: "responsabile.nome", manualConfirmation: true },
  ),
  responsabileCognomeCSP: field(
    "csp.cognome",
    "Cognome CSP",
    "text",
    "required",
    { sourcePath: "responsabile.cognome", manualConfirmation: true },
  ),
  responsabileQualificaCSP: field(
    "csp.qualifica",
    "Qualifica CSP",
    "text",
    "required",
    { sourcePath: "responsabile.qualifica", manualConfirmation: true },
  ),
  responsabileNomeCSE: field(
    "cse.nome",
    "Nome CSE",
    "text",
    "required",
    { sourcePath: "responsabile.nome", manualConfirmation: true },
  ),
  responsabileCognomeCSE: field(
    "cse.cognome",
    "Cognome CSE",
    "text",
    "required",
    { sourcePath: "responsabile.cognome", manualConfirmation: true },
  ),
  responsabileQualificaCSE: field(
    "cse.qualifica",
    "Qualifica CSE",
    "text",
    "required",
    { sourcePath: "responsabile.qualifica", manualConfirmation: true },
  ),
  impresaRagioneSociale: field(
    "impresa.ragioneSociale",
    "Ragione sociale impresa esecutrice",
    "text",
    "optional",
    { sourcePath: "impresaEsecutrice.ragioneSociale", manualConfirmation: true },
  ),
  impresaIndirizzo: field(
    "impresa.indirizzo",
    "Indirizzo impresa esecutrice",
    "text",
    "optional",
    { sourcePath: "impresaEsecutrice.indirizzo", manualConfirmation: true },
  ),
  visitaDataVisita: field(
    "visita.dataVisita",
    "Data visita",
    "date",
    "optional",
    { sourcePath: null, manualConfirmation: true },
  ),
  visitaEsito: field(
    "visita.esito",
    "Esito visita",
    "text",
    "optional",
    { sourcePath: null, manualConfirmation: true },
  ),
  nominaNome: field(
    "nomina.nome",
    "Nome nominato",
    "text",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  nominaCognome: field(
    "nomina.cognome",
    "Cognome nominato",
    "text",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  nominaQualifica: field(
    "nomina.qualifica",
    "Qualifica nominato",
    "text",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  comunicazioneOggetto: field(
    "comunicazione.oggetto",
    "Oggetto comunicazione",
    "text",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  comunicazioneDescrizione: field(
    "comunicazione.descrizione",
    "Descrizione comunicazione",
    "textarea",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  comunicazioneData: field(
    "comunicazione.data",
    "Data comunicazione",
    "date",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  registroDataVerifica: field(
    "registro.dataVerifica",
    "Data verifica",
    "date",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  registroEsito: field(
    "registro.esito",
    "Esito verifica",
    "text",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  sospensioneMotivo: field(
    "sospensione.motivo",
    "Motivo sospensione/ripresa",
    "text",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
  sospensioneData: field(
    "sospensione.data",
    "Data sospensione/ripresa",
    "date",
    "required",
    { sourcePath: null, manualConfirmation: true },
  ),
};

// ========================================================================
// BLOCCHI COMUNI
// ========================================================================

const COMMON_BLOCKS: Record<string, TemplateBlock> = {
  intestazione: block(
    "blocco.intestazione",
    "section",
    {
      title: "Intestazione",
      content: "Committente: {committente.ragioneSociale}, {committente.indirizzo}, {committente.citta} ({committente.provincia})",
      fields: ["committente.ragioneSociale", "committente.indirizzo", "committente.citta", "committente.provincia"],
    },
  ),
  oggettoLavori: block(
    "blocco.oggettoLavori",
    "section",
    {
      title: "Oggetto lavori",
      fields: ["lavoro.oggetto", "lavoro.indirizzo", "lavoro.citta", "lavoro.provincia"],
    },
  ),
  firmaResponsabile: block(
    "blocco.firmaResponsabile",
    "signature",
    {
      title: "Firma",
      fields: ["responsabile.nome", "responsabile.cognome", "responsabile.qualifica"],
    },
  ),
};

// ========================================================================
// DEFINIZIONI TEMPLATE
// ========================================================================

/**
 * Incarico RLV - Nomina Responsabile dei Lavori.
 */
export const TMPL_RLV_001: TemplateDefinition = {
  id: "RLV-001",
  title: "Incarico RLV (Responsabile dei Lavori)",
  subtitle: "Nomina formale del Responsabile dei Lavori per cantiere edile",
  authorRole: "Committente",
  recipientRole: "Responsabile dei Lavori",
  purpose: "Nomina formale del Responsabile dei Lavori con indicazione di poteri, doveri e responsabilità.",
  category: "Nomine e incarichi",
  version: "1.0.0",
  status: "published",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.committentePartitaIva,
    COMMON_FIELDS.committenteCodiceFiscale,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroIndirizzo,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.lavoroProvincia,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.responsabileQualifica,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    COMMON_BLOCKS.oggettoLavori,
    block("blocco.incaricoRLV", "paragraph", {
      title: "Incarico",
      content: "Il committente nomina quale Responsabile dei Lavori il Sig./Sig.ra {responsabile.nome} {responsabile.cognome}, qualifica {responsabile.qualifica}, per il cantiere di {lavoro.oggetto} sito in {lavoro.indirizzo}, {lavoro.citta} ({lavoro.provincia}).",
      fields: ["lavoro.oggetto", "lavoro.indirizzo", "lavoro.citta", "lavoro.provincia", "rlv.nome", "rlv.cognome", "rlv.qualifica"],
    }),
    block("blocco.poteriDoveri", "paragraph", {
      title: "Poteri e doveri",
      content: "Il Responsabile dei Lavori svolge i compiti di cui all'art. 90 del D.Lgs. 81/08, in particolare: verifica l'idoneità tecnico-professionale delle imprese esecutrici, trasmette il piano di sicurezza e coordinamento, e cura l'adozione delle misure necessarie per la tutela della salute e sicurezza dei lavoratori.",
      fields: [],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati responsabile estratti automaticamente dal file .dsf2 aperto."],
  authoritativeSources: ["D.Lgs. 81/08, art. 90"],
};

/**
 * Designazione CSP - Coordinatore Sicurezza Progettazione.
 */
export const TMPL_CSP_001: TemplateDefinition = {
  id: "CSP-001",
  title: "Designazione CSP",
  subtitle: "Designazione del Coordinatore della Sicurezza per la Progettazione",
  authorRole: "Committente",
  recipientRole: "CSP",
  purpose: "Designazione del Coordinatore della Sicurezza per la Progettazione (CSP) ai sensi del D.Lgs. 81/08.",
  category: "Nomine e incarichi",
  version: "1.0.0",
  status: "published",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.committentePartitaIva,
    COMMON_FIELDS.committenteCodiceFiscale,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroIndirizzo,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.lavoroProvincia,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.responsabileQualifica,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    COMMON_BLOCKS.oggettoLavori,
    block("blocco.designazioneCSP", "paragraph", {
      title: "Designazione",
      content: "Il committente designa quale Coordinatore della Sicurezza per la Progettazione (CSP) il Sig./Sig.ra {responsabile.nome} {responsabile.cognome}, qualifica {responsabile.qualifica}, per il cantiere di {lavoro.oggetto} sito in {lavoro.indirizzo}, {lavoro.citta} ({lavoro.provincia}), ai sensi dell'art. 91 del D.Lgs. 81/08.",
      fields: ["lavoro.oggetto", "lavoro.indirizzo", "lavoro.citta", "lavoro.provincia", "responsabile.nome", "responsabile.cognome", "responsabile.qualifica"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati responsabile estratti automaticamente dal file .dsf2 aperto."],
  authoritativeSources: ["D.Lgs. 81/08, art. 91"],
};

/**
 * Designazione CSE - Coordinatore Sicurezza Esecuzione.
 */
export const TMPL_CSE_001: TemplateDefinition = {
  id: "CSE-001",
  title: "Designazione CSE",
  subtitle: "Designazione del Coordinatore della Sicurezza per l'Esecuzione",
  authorRole: "Committente",
  recipientRole: "CSE",
  purpose: "Designazione del Coordinatore della Sicurezza per l'Esecuzione (CSE) ai sensi del D.Lgs. 81/08.",
  category: "Nomine e incarichi",
  version: "1.0.0",
  status: "published",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.committentePartitaIva,
    COMMON_FIELDS.committenteCodiceFiscale,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroIndirizzo,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.lavoroProvincia,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.responsabileQualifica,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    COMMON_BLOCKS.oggettoLavori,
    block("blocco.designazioneCSE", "paragraph", {
      title: "Designazione",
      content: "Il committente designa quale Coordinatore della Sicurezza per l'Esecuzione (CSE) il Sig./Sig.ra {responsabile.nome} {responsabile.cognome}, qualifica {responsabile.qualifica}, per il cantiere di {lavoro.oggetto} sito in {lavoro.indirizzo}, {lavoro.citta} ({lavoro.provincia}), ai sensi dell'art. 91 del D.Lgs. 81/08.",
      fields: ["lavoro.oggetto", "lavoro.indirizzo", "lavoro.citta", "lavoro.provincia", "responsabile.nome", "responsabile.cognome", "responsabile.qualifica"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati responsabile estratti automaticamente dal file .dsf2 aperto."],
  authoritativeSources: ["D.Lgs. 81/08, art. 91"],
};

/**
 * Trasmissione PSC all'impresa esecutrice.
 */
export const TMPL_PSC_001: TemplateDefinition = {
  id: "PSC-001",
  title: "Trasmissione PSC all'impresa esecutrice",
  subtitle: "Comunicazione formale del Piano di Sicurezza e Coordinamento",
  authorRole: "Committente",
  recipientRole: "Impresa esecutrice",
  purpose: "Comunicazione formale del Piano di Sicurezza e Coordinamento all'impresa esecutrice ai sensi dell'art. 91 del D.Lgs. 81/08.",
  category: "Piani della sicurezza",
  version: "1.0.0",
  status: "published",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroIndirizzo,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.lavoroProvincia,
    COMMON_FIELDS.lavoroImporto,
    COMMON_FIELDS.impresaRagioneSociale,
    COMMON_FIELDS.impresaIndirizzo,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    COMMON_BLOCKS.oggettoLavori,
    block("blocco.trasmissionePSC", "paragraph", {
      title: "Trasmissione",
      content: "Il committente trasmette all'impresa esecutrice {impresa.ragioneSociale}, con sede in {impresa.indirizzo}, il Piano di Sicurezza e Coordinamento (PSC) relativo al cantiere di {lavoro.oggetto} sito in {lavoro.indirizzo}, {lavoro.citta} ({lavoro.provincia}), importo lavori €{lavoro.importo}, ai sensi dell'art. 91 del D.Lgs. 81/08.",
      fields: ["lavoro.oggetto", "lavoro.indirizzo", "lavoro.citta", "lavoro.provincia", "lavoro.importo", "impresa.ragioneSociale", "impresa.indirizzo"],
    }),
    block("blocco.firmaCommittente", "signature", {
      title: "Firma committente",
      fields: ["committente.ragioneSociale"],
    }),
  ],
  provenanceNotes: ["Dati committente, lavoro e impresa estratti automaticamente dal file .dsf2 aperto."],
  authoritativeSources: ["D.Lgs. 81/08, art. 91"],
};

/**
 * Verbale di visita cantiere.
 */
export const TMPL_VERB_CSE_001: TemplateDefinition = {
  id: "VERB-CSE-001",
  title: "Verbale di visita [CONFORME]",
  subtitle: "Verbale di sopralluogo di cantiere con verifica di conformità",
  authorRole: "Coordinatore Esecuzione",
  recipientRole: "Committente / Impresa esecutrice",
  purpose: "Verbale di sopralluogo di cantiere con verifica di conformità alle misure di sicurezza previste dal PSC.",
  category: "Vigilanza",
  version: "1.0.0",
  status: "published",
  fields: [
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.visitaDataVisita,
    COMMON_FIELDS.visitaEsito,
  ],
  blocks: [
    block("blocco.intestazioneVerbale", "section", {
      title: "Verbale di visita",
      fields: ["responsabile.nome", "responsabile.cognome"],
    }),
    block("blocco.datiCantiere", "section", {
      title: "Dati cantiere",
      fields: ["lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.visita", "paragraph", {
      title: "Visita di sopralluogo",
      content: "In data {visita.dataVisita} il Coordinatore per l'Esecuzione ha effettuato sopralluogo presso il cantiere di {lavoro.oggetto} sito in {lavoro.citta}. Esito della verifica: {visita.esito}.",
      fields: ["visita.dataVisita", "lavoro.oggetto", "lavoro.citta", "visita.esito"],
    }),
  ],
  provenanceNotes: ["Dati CSE e lavoro estratti automaticamente dal file .dsf2 aperto.", "Data visita ed esito sono inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

// ========================================================================
// NUOVE TIPOLOGIE CANDIDATE (operativi, non obbligatori per legge)
// ========================================================================

/**
 * Comunicazione di nomina del CSE.
 */
export const TMPL_NOM_CSE_001: TemplateDefinition = {
  id: "NOM-CSE-001",
  title: "Comunicazione nomina CSE",
  subtitle: "Comunicazione al committente della nomina del CSE",
  authorRole: "Committente",
  recipientRole: "Committente",
  purpose: "Comunica al committente la nomina del Coordinatore della Sicurezza per l'Esecuzione.",
  category: "Comunicazioni",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.nominaNome,
    COMMON_FIELDS.nominaCognome,
    COMMON_FIELDS.nominaQualifica,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneDescrizione,
    COMMON_FIELDS.comunicazioneData,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    block("blocco.comunicazioneNomina", "paragraph", {
      title: "Comunicazione",
      content: "Si comunica che in data {comunicazione.data} è stato nominato quale Coordinatore della Sicurezza per l'Esecuzione (CSE) il Sig./Sig.ra {nomina.nome} {nomina.cognome}, qualifica {nomina.qualifica}, per il cantiere di {lavoro.oggetto} sito in {lavoro.citta}.",
      fields: ["comunicazione.data", "nomina.nome", "nomina.cognome", "nomina.qualifica", "lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.descrizioneComunicazione", "paragraph", {
      title: "Descrizione",
      content: "{comunicazione.descrizione}",
      fields: ["comunicazione.descrizione"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati nomina, oggetto comunicazione e data inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Trasmissione documentazione di sicurezza.
 */
export const TMPL_TRAS_DOC_001: TemplateDefinition = {
  id: "TRAS-DOC-001",
  title: "Trasmissione documentazione di sicurezza",
  subtitle: "Trasmissione documentazione al committente",
  authorRole: "CSE",
  recipientRole: "Committente",
  purpose: "Trasmette al committente la documentazione di sicurezza relativa al cantiere.",
  category: "Trasmissioni",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneDescrizione,
    COMMON_FIELDS.comunicazioneData,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    block("blocco.trasmissioneDoc", "paragraph", {
      title: "Trasmissione",
      content: "In data {comunicazione.data} si trasmette al committente {committente.ragioneSociale}, con sede in {committente.indirizzo}, {committente.citta} ({committente.provincia}), la documentazione di sicurezza relativa al cantiere di {lavoro.oggetto} sito in {lavoro.citta}.",
      fields: ["comunicazione.data", "committente.ragioneSociale", "committente.indirizzo", "committente.citta", "committente.provincia", "lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.descrizioneDoc", "paragraph", {
      title: "Descrizione documentazione",
      content: "{comunicazione.descrizione}",
      fields: ["comunicazione.descrizione"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati comunicazione e documentazione inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Verbale di coordinamento.
 */
export const TMPL_VERB_COORD_001: TemplateDefinition = {
  id: "VERB-COORD-001",
  title: "Verbale di coordinamento",
  subtitle: "Verbale di riunione di coordinamento sicurezza",
  authorRole: "CSE",
  recipientRole: "Committente / Imprese esecutrici",
  purpose: "Verbale di riunione di coordinamento per la sicurezza in cantiere.",
  category: "Verbali",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.comunicazioneData,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneDescrizione,
  ],
  blocks: [
    block("blocco.intestazioneVerbaleCoord", "section", {
      title: "Verbale di coordinamento",
      fields: ["responsabile.nome", "responsabile.cognome"],
    }),
    block("blocco.datiCantiereCoord", "section", {
      title: "Dati cantiere",
      fields: ["lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.riunione", "paragraph", {
      title: "Riunione",
      content: "In data {comunicazione.data} si è tenuta riunione di coordinamento presso il cantiere di {lavoro.oggetto} sito in {lavoro.citta}, presieduta dal CSE Sig./Sig.ra {responsabile.nome} {responsabile.cognome}. Oggetto: {comunicazione.oggetto}.",
      fields: ["comunicazione.data", "lavoro.oggetto", "lavoro.citta", "responsabile.nome", "responsabile.cognome", "comunicazione.oggetto"],
    }),
    block("blocco.esitoRiunione", "paragraph", {
      title: "Esito",
      content: "{comunicazione.descrizione}",
      fields: ["comunicazione.descrizione"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati CSE e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati riunione, oggetto e descrizione inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Richiesta di documentazione all'impresa.
 */
export const TMPL_RICH_DOC_001: TemplateDefinition = {
  id: "RICH-DOC-001",
  title: "Richiesta documentazione all'impresa",
  subtitle: "Richiesta documentazione di sicurezza all'impresa esecutrice",
  authorRole: "CSE",
  recipientRole: "Impresa esecutrice",
  purpose: "Richiesta all'impresa esecutrice di documentazione di sicurezza mancante.",
  category: "Richieste",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.impresaRagioneSociale,
    COMMON_FIELDS.impresaIndirizzo,
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneDescrizione,
    COMMON_FIELDS.comunicazioneData,
  ],
  blocks: [
    block("blocco.intestazioneRichiesta", "section", {
      title: "Richiesta documentazione",
      fields: ["impresa.ragioneSociale", "impresa.indirizzo"],
    }),
    block("blocco.datiCantiereRichiesta", "section", {
      title: "Dati cantiere",
      fields: ["lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.richiestaDoc", "paragraph", {
      title: "Richiesta",
      content: "Si richiede all'impresa {impresa.ragioneSociale}, con sede in {impresa.indirizzo}, di trasmettere la documentazione di sicurezza relativa al cantiere di {lavoro.oggetto} sito in {lavoro.citta}.",
      fields: ["impresa.ragioneSociale", "impresa.indirizzo", "lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.dettagliRichiesta", "paragraph", {
      title: "Dettagli",
      content: "{comunicazione.descrizione}. Si prega di fornire entro il {comunicazione.data}.",
      fields: ["comunicazione.descrizione", "comunicazione.data"],
    }),
    block("blocco.firmaCSE", "signature", {
      title: "Firma CSE",
      fields: ["responsabile.nome", "responsabile.cognome"],
    }),
  ],
  provenanceNotes: ["Dati impresa, committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Dati richiesta e descrizione inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Comunicazione di non conformità.
 */
export const TMPL_COMM_NC_001: TemplateDefinition = {
  id: "COMM-NC-001",
  title: "Comunicazione di non conformità",
  subtitle: "Comunicazione di non conformità alle misure di sicurezza",
  authorRole: "CSE",
  recipientRole: "Impresa esecutrice / Committente",
  purpose: "Comunica all'impresa esecutrice o al committente una non conformità riscontrata in cantiere.",
  category: "Comunicazioni",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.impresaRagioneSociale,
    COMMON_FIELDS.impresaIndirizzo,
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneDescrizione,
    COMMON_FIELDS.comunicazioneData,
  ],
  blocks: [
    block("blocco.intestazioneNC", "section", {
      title: "Comunicazione di non conformità",
      fields: ["responsabile.nome", "responsabile.cognome"],
    }),
    block("blocco.dettagliNC", "paragraph", {
      title: "Dettagli",
      content: "In data {comunicazione.data} il CSE Sig./Sig.ra {responsabile.nome} {responsabile.cognome} ha riscontrato non conformità alle misure di sicurezza presso il cantiere di {lavoro.oggetto} sito in {lavoro.citta}.",
      fields: ["comunicazione.data", "responsabile.nome", "responsabile.cognome", "lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.descrizioneNC", "paragraph", {
      title: "Descrizione non conformità",
      content: "{comunicazione.descrizione}",
      fields: ["comunicazione.descrizione"],
    }),
    block("blocco.destinatarioNC", "paragraph", {
      title: "Destinatario",
      content: "La presente è inviata a {impresa.ragioneSociale} e per conoscenza al committente {committente.ragioneSociale}.",
      fields: ["impresa.ragioneSociale", "committente.ragioneSociale"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati CSE, lavoro e committente estratti automaticamente dal file .dsf2 aperto.", "Dati impresa, oggetto comunicazione e descrizione inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Registro delle verifiche.
 */
export const TMPL_REG_VERIF_001: TemplateDefinition = {
  id: "REG-VERIF-001",
  title: "Registro delle verifiche",
  subtitle: "Registro periodico delle verifiche di sicurezza in cantiere",
  authorRole: "CSE",
  recipientRole: "Committente",
  purpose: "Registro periodico delle verifiche di sicurezza effettuate in cantiere.",
  category: "Registri",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.registroDataVerifica,
    COMMON_FIELDS.registroEsito,
  ],
  blocks: [
    block("blocco.intestazioneRegistro", "section", {
      title: "Registro verifiche",
      fields: ["responsabile.nome", "responsabile.cognome"],
    }),
    block("blocco.datiCantiereRegistro", "section", {
      title: "Dati cantiere",
      fields: ["lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.verifica", "paragraph", {
      title: "Verifica",
      content: "In data {registro.dataVerifica} il CSE Sig./Sig.ra {responsabile.nome} {responsabile.cognome} ha effettuato verifica di sicurezza presso il cantiere di {lavoro.oggetto} sito in {lavoro.citta}. Esito: {registro.esito}.",
      fields: ["registro.dataVerifica", "responsabile.nome", "responsabile.cognome", "lavoro.oggetto", "lavoro.citta", "registro.esito"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati CSE e lavoro estratti automaticamente dal file .dsf2 aperto.", "Data verifica ed esito inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Verbale di sospensione o ripresa lavori.
 */
export const TMPL_VERB_SOSP_001: TemplateDefinition = {
  id: "VERB-SOSP-001",
  title: "Verbale di sospensione o ripresa lavorazioni",
  subtitle: "Verbale di sospensione temporanea o ripresa dei lavori",
  authorRole: "CSE / Committente",
  recipientRole: "Impresa esecutrice",
  purpose: "Verbale di sospensione temporanea o ripresa delle lavorazioni in cantiere.",
  category: "Verbali",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.impresaRagioneSociale,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.sospensioneMotivo,
    COMMON_FIELDS.sospensioneData,
  ],
  blocks: [
    block("blocco.intestazioneSosp", "section", {
      title: "Verbale sospensione/ripresa",
      fields: ["responsabile.nome", "responsabile.cognome"],
    }),
    block("blocco.datiCantiereSosp", "section", {
      title: "Dati cantiere",
      fields: ["lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.sospensione", "paragraph", {
      title: "Provvedimento",
      content: "In data {sospensione.data} il CSE Sig./Sig.ra {responsabile.nome} {responsabile.cognome} ha disposto {sospensione.motivo} per le lavorazioni in corso presso il cantiere di {lavoro.oggetto} sito in {lavoro.citta}.",
      fields: ["sospensione.data", "responsabile.nome", "responsabile.cognome", "sospensione.motivo", "lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.destinatarioSosp", "paragraph", {
      title: "Destinatario",
      content: "La presente è inviata all'impresa {impresa.ragioneSociale}.",
      fields: ["impresa.ragioneSociale"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati CSE, impresa e lavoro estratti automaticamente dal file .dsf2 aperto.", "Motivo e data sospensione/ripresa inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Comunicazione al committente.
 */
export const TMPL_COMM_COMM_001: TemplateDefinition = {
  id: "COMM-COMM-001",
  title: "Comunicazione al committente",
  subtitle: "Comunicazione periodica al committente sullo stato del cantiere",
  authorRole: "CSE",
  recipientRole: "Committente",
  purpose: "Comunicazione periodica al committente sullo stato di avanzamento e sicurezza del cantiere.",
  category: "Comunicazioni",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneDescrizione,
    COMMON_FIELDS.comunicazioneData,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    block("blocco.comunicazioneComm", "paragraph", {
      title: "Comunicazione",
      content: "In data {comunicazione.data} il CSE Sig./Sig.ra {responsabile.nome} {responsabile.cognome} comunica al committente {committente.ragioneSociale}, con sede in {committente.indirizzo}, {committente.citta} ({committente.provincia}), quanto segue riguardo al cantiere di {lavoro.oggetto} sito in {lavoro.citta}.",
      fields: ["comunicazione.data", "responsabile.nome", "responsabile.cognome", "committente.ragioneSociale", "committente.indirizzo", "committente.citta", "committente.provincia", "lavoro.oggetto", "lavoro.citta"],
    }),
    block("blocco.contenutoComm", "paragraph", {
      title: "Contenuto",
      content: "{comunicazione.descrizione}",
      fields: ["comunicazione.descrizione"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati CSE, committente e lavoro estratti automaticamente dal file .dsf2 aperto.", "Oggetto, descrizione e data comunicazione inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

/**
 * Attestazione di ricezione documentazione.
 */
export const TMPL_ATT_REC_001: TemplateDefinition = {
  id: "ATT-REC-001",
  title: "Attestazione di ricezione documentazione",
  subtitle: "Attestazione di ricezione documentazione di sicurezza",
  authorRole: "Committente",
  recipientRole: "CSE",
  purpose: "Attesta la ricezione della documentazione di sicurezza da parte del committente.",
  category: "Attestazioni",
  version: "1.0.0",
  status: "draft",
  fields: [
    COMMON_FIELDS.committenteRagioneSociale,
    COMMON_FIELDS.committenteIndirizzo,
    COMMON_FIELDS.committenteCitta,
    COMMON_FIELDS.committenteProvincia,
    COMMON_FIELDS.responsabileNome,
    COMMON_FIELDS.responsabileCognome,
    COMMON_FIELDS.lavoroOggetto,
    COMMON_FIELDS.lavoroCitta,
    COMMON_FIELDS.comunicazioneOggetto,
    COMMON_FIELDS.comunicazioneData,
  ],
  blocks: [
    COMMON_BLOCKS.intestazione,
    block("blocco.attestazione", "paragraph", {
      title: "Attestazione",
      content: "Il committente {committente.ragioneSociale}, con sede in {committente.indirizzo}, {committente.citta} ({committente.provincia}), attesta di aver ricevuto in data {comunicazione.data} la documentazione di sicurezza relativa al cantiere di {lavoro.oggetto} sito in {lavoro.citta}, consegnata dal CSE Sig./Sig.ra {responsabile.nome} {responsabile.cognome}.",
      fields: ["committente.ragioneSociale", "committente.indirizzo", "committente.citta", "committente.provincia", "comunicazione.data", "lavoro.oggetto", "lavoro.citta", "responsabile.nome", "responsabile.cognome"],
    }),
    block("blocco.oggettoAttestazione", "paragraph", {
      title: "Oggetto",
      content: "{comunicazione.oggetto}",
      fields: ["comunicazione.oggetto"],
    }),
    COMMON_BLOCKS.firmaResponsabile,
  ],
  provenanceNotes: ["Dati committente, CSE e lavoro estratti automaticamente dal file .dsf2 aperto.", "Oggetto comunicazione e data inseriti manualmente dall'utente."],
  authoritativeSources: [],
};

// ========================================================================
// REGISTRO CATALOGO
// ========================================================================

/**
 * Tutte le definizioni di template per tipo di documento.
 */
export const TEMPLATE_DEFINITIONS: Record<string, TemplateDefinition> = {
  "RLV-001": TMPL_RLV_001,
  "CSP-001": TMPL_CSP_001,
  "CSE-001": TMPL_CSE_001,
  "PSC-001": TMPL_PSC_001,
  "VERB-CSE-001": TMPL_VERB_CSE_001,
  "NOM-CSE-001": TMPL_NOM_CSE_001,
  "TRAS-DOC-001": TMPL_TRAS_DOC_001,
  "VERB-COORD-001": TMPL_VERB_COORD_001,
  "RICH-DOC-001": TMPL_RICH_DOC_001,
  "COMM-NC-001": TMPL_COMM_NC_001,
  "REG-VERIF-001": TMPL_REG_VERIF_001,
  "VERB-SOSP-001": TMPL_VERB_SOSP_001,
  "COMM-COMM-001": TMPL_COMM_COMM_001,
  "ATT-REC-001": TMPL_ATT_REC_001,
};

/**
 * Entrate del catalogo per tutti i template.
 */
export const CATALOG_ENTRIES: CatalogEntry[] = Object.values(TEMPLATE_DEFINITIONS).map(
  (tpl) => ({
    id: tpl.id,
    code: tpl.id,
    title: tpl.title,
    role: tpl.authorRole,
    category: tpl.category,
    description: tpl.purpose,
    version: tpl.version,
    status: tpl.status,
    authorRole: tpl.authorRole,
    recipientRole: tpl.recipientRole,
    purpose: tpl.purpose,
    fieldCount: tpl.fields.length,
    requiredFieldCount: tpl.fields.filter((f) => f.category === "required").length,
  }),
);

/**
 * Restituisce la definizione di template per un dato ID.
 */
export function getTemplateDefinition(id: string): TemplateDefinition | undefined {
  return TEMPLATE_DEFINITIONS[id];
}

/**
 * Restituisce tutte le definizioni di template.
 */
export function getAllTemplateDefinitions(): TemplateDefinition[] {
  return Object.values(TEMPLATE_DEFINITIONS);
}

/**
 * Restituisce tutte le entrate del catalogo.
 */
export function getAllCatalogEntries(): CatalogEntry[] {
  return CATALOG_ENTRIES;
}

/**
 * Restituisce le entrate del catalogo filtrate per categoria.
 */
export function getCatalogEntriesByCategory(category: string): CatalogEntry[] {
  return CATALOG_ENTRIES.filter((e) => e.category === category);
}

/**
 * Restituisce le entrate del catalogo filtrate per stato.
 */
export function getCatalogEntriesByStatus(status: "draft" | "published" | "archived"): CatalogEntry[] {
  return CATALOG_ENTRIES.filter((e) => e.status === status);
}

/**
 * Restituisce le categorie disponibili nel catalogo.
 */
export function getCatalogCategories(): string[] {
  return [...new Set(CATALOG_ENTRIES.map((e) => e.category))];
}

/**
 * Restituisce i ruoli autore disponibili nel catalogo.
 */
export function getCatalogAuthorRoles(): string[] {
  return [...new Set(CATALOG_ENTRIES.map((e) => e.authorRole))];
}