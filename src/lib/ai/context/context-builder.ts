/**
 * Costruttore di contesto per l'AI.
 *
 * Estrae i dati dal documento PSC aperto e li organizza in una struttura
 * pronta per essere utilizzata come contesto per le richieste a OpenRouter.
 * Applica il principio di minimizzazione: solo i dati strettamente
 * necessari per l'operazione richiesta.
 *
 * I dati personali (nominativi, indirizzi, codici fiscali) vengono estratti
 * ma non inclusi nel contesto restituito a meno che non siano esplicitamente
 * richiesti. Il filtraggio finale è delegato a filterProjectContext.
 */

import type { ProjectContext, ContextFilterOptions, DEFAULT_CONTEXT_FILTER_OPTIONS } from "./context-types";
import type { Dsf2File } from "@/lib/dsf2/container";
import type { ArchiveData } from "@/lib/archives/types";

/**
 * Funzione per recuperare un elemento DSF2 dall'ID di sezione.
 * Viene fornita dal chiamante (tipicamente dallo store DSF2).
 */
export type GetDocFn = (sectionId: number) => Element | null;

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
 * @returns Contesto del progetto o null se nessun documento aperto
 */
export function buildProjectContext(
  file: Dsf2File | null,
  getDoc: GetDocFn,
  archives: ArchiveData[],
  options: Partial<ContextFilterOptions> = {}
): ProjectContext | null {
  if (!file) return null;

  const opts = { ...DEFAULT_CONTEXT_FILTER_OPTIONS, ...options };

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

  // Estrae i valori grezzi dal documento. I dati personali (nominativi,
  // indirizzi, codici fiscali) sono estratti per completezza del contesto
  // interno ma verranno filtrati da filterProjectContext prima dell'invio.
  const ctx: ProjectContext = {
    projectName: file.name,
    subject: lavoroEl ? getAttr(lavoroEl, "Ogg") : null,
    // Dati personali del committente - soggetti a filtraggio
    client: commEl ? getAttr(commEl, "RagSociale") : null,
    // Dati personali del responsabile - soggetti a filtraggio
    worksManager: respEl
      ? `${getAttr(respEl, "Nome") ?? ""} ${getAttr(respEl, "Cognome") ?? ""}`.trim() || null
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
    workDescription: null, // Richiede analisi delle sezioni descrittive
    catalogArchives: archives,
    dsf2Sections: file.sections.map((s) => ({
      id: s.id,
      rootTag: s.rootTag,
      title: s.title,
      kind: s.kind,
    })),
  };

  // Applica filtri di minimizzazione se richiesti
  if (opts.excludePersonalNames) {
    ctx.client = null;
    ctx.worksManager = null;
    ctx.csp = null;
    ctx.cse = null;
  }

  return ctx;
}

/**
 * Estrae un testo descrittivo da una sezione DSF2.
 * Restringe il testo ai primi N caratteri per minimizzare il contesto.
 *
 * @deprecated Questa funzione è un placeholder. L'estrazione reale richiede
 * l'accesso allo store DSF2 e deve essere implementata nel componente chiamante.
 */
export function extractSectionDescription(
  sectionId: number,
  maxChars: number = 2000
): string | null {
  return null;
}
