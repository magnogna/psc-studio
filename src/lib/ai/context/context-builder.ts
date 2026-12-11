/**
 * Costruttore di contesto per l'AI.
 *
 * Estrae i dati dal documento PSC aperto e li organizza in una struttura
 * pronta per essere utilizzata come contesto per le richieste a OpenRouter.
 * Applica il principio di minimizzazione: solo i dati strettamente
 * necessari per l'operazione richiesta.
 *
 * I dati personali (nominativi, indirizzi, codici fiscali) vengono estratti
 * ma vengono filtrati da filterProjectContext prima dell'invio.
 *
 * La provenienza di ogni campo è tracciata per distinguere:
 * - Dati estratti dal progetto PSC aperto (source: "project")
 * - Dati forniti dall'utente (source: "user")
 * - Dati derivati dal catalogo condiviso (source: "catalog")
 * - Interpretazioni generate dall'AI (source: "ai")
 */

import type { ProjectContext, ContextFilterOptions } from "./context-types";
import { DEFAULT_CONTEXT_FILTER_OPTIONS } from "./context-types";
import type { Dsf2File } from "@/lib/dsf2/container";
import type { ArchiveData } from "@/lib/archives/types";

/**
 * Funzione per recuperare un elemento DSF2 dall'ID di sezione.
 * Viene fornita dal chiamante (tipicamente dallo store DSF2).
 */
export type GetDocFn = (sectionId: number) => Element | null;

/**
 * Risultato della costruzione del contesto, inclusa la provenienza dei dati.
 */
export interface BuildContextResult {
  context: ProjectContext | null;
  provenance: Record<string, "project" | "user" | "catalog" | "ai">;
  unsupportedExtractions: string[];
}

/**
 * Estrae un attributo da un elemento XML con fallback.
 */
function getAttr(el: Element | null, attr: string): string | null {
  if (!el) return null;
  const v = el.getAttribute(attr);
  return v ?? null;
}

/**
 * Costruisce il contesto del progetto a partire dal documento aperto.
 *
 * @param file Il file DSF2 attualmente aperto (da useDoc().file)
 * @param getDoc Funzione per recuperare elementi dalle sezioni DSF2
 * @param archives Archivi condivisi disponibili (già caricati)
 * @param options Opzioni di filtro per la minimizzazione dei dati
 * @returns Risultato con contesto, provenienza ed eventuali estrazioni non supportate
 */
export function buildProjectContext(
  file: Dsf2File | null,
  getDoc: GetDocFn,
  archives: ArchiveData[],
  options: Partial<ContextFilterOptions> = {}
): BuildContextResult {
  if (!file) {
    return {
      context: null,
      provenance: {},
      unsupportedExtractions: [],
    };
  }

  const opts = { ...DEFAULT_CONTEXT_FILTER_OPTIONS, ...options };

  const provenance: Record<string, "project" | "user" | "catalog" | "ai"> = {};
  const unsupportedExtractions: string[] = [];

  // Raccogli informazioni dalle sezioni principali del documento
  const sezioneByTag = (tag: string) =>
    file.sections.find((s) => s.rootTag === tag);

  const lavoroSec = sezioneByTag("CollectionLavoro");
  const lavoroEl = lavoroSec ? getDoc(lavoroSec.id) : null;

  const commSec = sezioneByTag("CollectionComm");
  const commEl = commSec ? getDoc(commSec.id) : null;

  const respSec = sezioneByTag("CollectionResp");
  const respEl = respSec ? getDoc(respSec.id) : null;

  const impSec = sezioneByTag("CollectionImpresa");
  const impEl = impSec ? getDoc(impSec.id) : null;

  const areaSec = sezioneByTag("AreaCantiere");
  const areaEl = areaSec ? getDoc(areaSec.id) : null;

  // Estrae i valori grezzi dal documento.
  // I dati personali (nominativi, indirizzi, codici fiscali) sono estratti
  // per completezza del contesto interno ma verranno filtrati da
  // filterProjectContext prima dell'invio.
  //
  // NOTA: I nomi degli attributi DSF2 seguono lo schema ACCA:
  // - PersNome / PersCogn: nome e cognome persona fisica
  // - RagSociale: ragione sociale azienda
  // - Ogg: oggetto lavori
  // - Indir: indirizzo
  // - Citta: città
  // - Prv: provincia
  // - Cap: CAP
  // - NatOper: natura opera
  // - Imp: importo
  // - DuGG: durata giorni
  // - DtInzLa: data inizio
  // - DFinLa: data fine
  const ctx: ProjectContext = {
    projectName: file.name,
    subject: lavoroEl ? getAttr(lavoroEl, "Ogg") : null,
    // Dati personali del committente - soggetti a filtraggio
    // Usa RagSociale se disponibile, altrimenti PersNome/PersCogn
    client: commEl
      ? getAttr(commEl, "RagSociale") ||
        `${getAttr(commEl, "PersNome") ?? ""} ${getAttr(commEl, "PersCogn") ?? ""}`.trim() ||
        null
      : null,
    // Dati personali del responsabile - soggetti a filtraggio
    // Usa PersNome/PersCogn (nomi persona fisica) non Nome/Cognome
    worksManager: respEl
      ? `${getAttr(respEl, "PersNome") ?? ""} ${getAttr(respEl, "PersCogn") ?? ""}`.trim() ||
        null
      : null,
    csp: null, // Richiede analisi ulteriore delle sezioni
    cse: null, // Richiede analisi ulteriore delle sezioni
    worksAmount: lavoroEl ? getAttr(lavoroEl, "Imp") : null,
    durationDays: lavoroEl ? getAttr(lavoroEl, "DuGG") : null,
    startDate: lavoroEl ? getAttr(lavoroEl, "DtInzLa") : null,
    endDate: lavoroEl ? getAttr(lavoroEl, "DFinLa") : null,
    // Indirizzo cantiere - dato personale/sensibile, soggetto a filtraggio
    siteAddress: lavoroEl ? getAttr(lavoroEl, "Indir") : null,
    siteCity: lavoroEl ? getAttr(lavoroEl, "Citta") : null,
    siteProvince: lavoroEl ? getAttr(lavoroEl, "Prv") : null,
    siteCap: lavoroEl ? getAttr(lavoroEl, "Cap") : null,
    workType: lavoroEl ? getAttr(lavoroEl, "NatOper") : null,
    workDescription: null, // Richiede analisi delle sezioni descrittive (vedi extractSectionDescription)
    catalogArchives: archives,
    dsf2Sections: file.sections.map((s) => ({
      id: s.id,
      rootTag: s.rootTag,
      title: s.title,
      kind: s.kind,
    })),
  };

  // Traccia la provenienza dei campi estratti dal progetto
  if (ctx.projectName) provenance.projectName = "project";
  if (ctx.subject) provenance.subject = "project";
  if (ctx.client) provenance.client = "project";
  if (ctx.worksManager) provenance.worksManager = "project";
  if (ctx.csp) provenance.csp = "project";
  if (ctx.cse) provenance.cse = "project";
  if (ctx.worksAmount) provenance.worksAmount = "project";
  if (ctx.durationDays) provenance.durationDays = "project";
  if (ctx.startDate) provenance.startDate = "project";
  if (ctx.endDate) provenance.endDate = "project";
  if (ctx.siteAddress) provenance.siteAddress = "project";
  if (ctx.siteCity) provenance.siteCity = "project";
  if (ctx.siteProvince) provenance.siteProvince = "project";
  if (ctx.siteCap) provenance.siteCap = "project";
  if (ctx.workType) provenance.workType = "project";
  if (ctx.workDescription) provenance.workDescription = "project";

  // Segna le estrazioni non supportate
  if (!ctx.workDescription) {
    unsupportedExtractions.push(
      "workDescription: estrazione da sezioni descrittive non implementata"
    );
  }
  if (!ctx.csp) {
    unsupportedExtractions.push("csp: estrazione del CSP non implementata");
  }
  if (!ctx.cse) {
    unsupportedExtractions.push("cse: estrazione del CSE non implementata");
  }

  // Applica filtri di minimizzazione se richiesti
  if (opts.excludePersonalNames) {
    ctx.client = null;
    ctx.worksManager = null;
    ctx.csp = null;
    ctx.cse = null;
  }

  return {
    context: ctx,
    provenance,
    unsupportedExtractions,
  };
}

/**
 * Estrae un testo descrittivo da una sezione DSF2.
 *
 * Questa funzione NON è ancora implementata. Restituisce un risultato
 * che indica esplicitamente che l'estrazione non è supportata, senza
 * inventare dati.
 *
 * @param sectionId ID della sezione DSF2 da cui estrarre
 * @param maxChars Lunghezza massima del testo estratto
 * @returns Risultato con supported: false e motivo, mai dati fabbricati
 */
export function extractSectionDescription(
  sectionId: number,
  maxChars: number = 2000
): { supported: false; reason: string; text: null } | { supported: true; text: string } {
  return {
    supported: false,
    reason:
      "L'estrazione di descrizioni da sezioni DSF2 non è ancora implementata. " +
      "Fornire manualmente la descrizione dell'opera o attendere l'implementazione.",
    text: null,
  };
}
