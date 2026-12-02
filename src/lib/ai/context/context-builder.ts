/**
 * Costruttore di contesto per l'AI.
 *
 * Estrae i dati dal documento PSC aperto e li organizza in una struttura
 * pronta per essere utilizzata come contesto per le richieste a OpenRouter.
 * Applica il principio di minimizzazione: solo i dati strettamente
 * necessari per l'operazione richiesta.
 */

import { type ProjectContext, type ContextFilterOptions, DEFAULT_CONTEXT_FILTER_OPTIONS } from "./context-types";
import { getDoc, sectionByTag, useDoc } from "@/lib/dsf2/store";
import { attrLabel } from "@/lib/dsf2/catalog";
import { TP } from "@/lib/dsf2/report";
import type { ArchiveData } from "@/lib/archives/types";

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
 * @param archives Archivi condivisi disponibili (già caricati)
 * @param options Opzioni di filtro per la minimizzazione dei dati
 * @returns Contesto del progetto o null se nessun documento aperto
 */
export function buildProjectContext(
  archives: ArchiveData[],
  options: Partial<ContextFilterOptions> = {}
): ProjectContext | null {
  const { useDoc } = require("@/lib/dsf2/store");
  const state = useDoc.getState?.() ?? null;
  if (!state?.file) return null;

  const opts = { ...DEFAULT_CONTEXT_FILTER_OPTIONS, ...options };
  const file = state.file;

  // Raccogli informazioni dalle sezioni principali del documento
  const lavoroSec = sectionByTag("CollectionLavoro");
  const lavoroEl = lavoroSec ? getDoc(lavoroSec.id)?.querySelector("ItemLavoro") : null;

  const commSec = sectionByTag("CollectionComm");
  const commEl = commSec ? getDoc(commSec.id)?.querySelector("ItemCommittenti[IsRoot='false']") : null;

  const respSec = sectionByTag("CollectionResp");
  const respEl = respSec ? getDoc(respSec.id)?.querySelector("ItemResponsabili[IsRoot='false']") : null;

  const impSec = sectionByTag("CollectionImpresa");
  const impEl = impSec ? getDoc(impSec.id)?.querySelector("ItemImpresa[IsRoot='false']") : null;

  const areaSec = sectionByTag("AreaCantiere");
  const areaEl = areaSec ? getDoc(areaSec.id)?.querySelector("ItemCarAreaCnt[IsRoot='false']") : null;

  const ctx: ProjectContext = {
    projectName: file.name,
    subject: getAttr(lavoroEl, "Ogg"),
    client: getAttr(commEl, "RagSociale") || `${getAttr(commEl, "PersNome") ?? ""} ${getAttr(commEl, "PersCogn") ?? ""}`.trim() || null,
    worksManager: getAttr(respEl, "Nome") ? `${getAttr(respEl, "Nome")} ${getAttr(respEl, "Cognome")}` : null,
    csp: null, // Richiede analisi ulteriore
    cse: null, // Richiede analisi ulteriore
    worksAmount: getAttr(lavoroEl, "Imp"),
    durationDays: getAttr(lavoroEl, "DuGG"),
    startDate: getAttr(lavoroEl, "DtInzLa"),
    endDate: getAttr(lavoroEl, "DFinLa"),
    siteAddress: getAttr(lavoroEl, "Indir"),
    siteCity: getAttr(lavoroEl, "Citta"),
    siteProvince: getAttr(lavoroEl, "Prv"),
    siteCap: getAttr(lavoroEl, "Cap"),
    workType: getAttr(lavoroEl, "NatOper"),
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
  }

  return ctx;
}

/**
 * Estrae un testo descrittivo da una sezione DSF2.
 * Restringe il testo ai primi N caratteri per minimizzare il contesto.
 */
export function extractSectionDescription(
  sectionId: number,
  maxChars: number = 2000
): string | null {
  const sec = sectionByTag(""); // Placeholder - richiede sezione specifica
  // Questa funzione è un placeholder; l'estrazione reale richiede l'accesso allo store
  return null;
}
