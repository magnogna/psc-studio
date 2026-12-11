/**
 * Estrazione dati progetto PSC dal file .dsf2 aperto (FASE 4E.1).
 *
 * Legge le sezioni XML del documento DSF2 aperto e le converte in entità
 * tipizzate (PscProject) utilizzabili per il mapping verso i documenti.
 *
 * Non modifica mai il documento .dsf2 originale. Operazioni di sola lettura.
 */

import { getDoc, useDoc, sectionByTag } from "@/lib/dsf2/store";
import type { Dsf2File, Dsf2Section } from "@/lib/dsf2/container";
import type {
  PscProject,
  PscCommittente,
  PscLavoro,
  PscResponsabile,
  PscImpresa,
  PscSectionRef,
} from "./types";

/**
 * Estrae una stringa da un attributo XML, restituendo null se assente o vuota.
 */
function attr(el: Element | null, name: string): string | null {
  if (!el) return null;
  const v = el.getAttribute(name);
  return v && v.trim() !== "" ? v : null;
}

/**
 * Estrae i dati del committente da una sezione CollectionComm.
 */
function extractCommittente(section: Dsf2Section): PscCommittente {
  const el = getDoc(section.id);
  if (!el) return {};
  // ItemCommittenti è l'elemento radice, i figli ItemCommittenti contengono i dati
  const items = Array.from(el.querySelectorAll("ItemCommittenti"));
  if (items.length === 0) return {};
  // Prende il primo elemento committente
  const item = items[0];
  return {
    ragioneSociale: attr(item, "RagSociale"),
    indirizzo: attr(item, "Indir"),
    cap: attr(item, "Cap"),
    citta: attr(item, "Citta"),
    provincia: attr(item, "Prv"),
    telefono: attr(item, "Tel"),
    fax: attr(item, "Fax"),
    email: attr(item, "Email"),
    pec: attr(item, "PEC"),
    partitaIva: attr(item, "PerPI"),
    codiceFiscale: attr(item, "PerCF"),
  };
}

/**
 * Estrae i dati lavoro/cantiere da una sezione CollectionLavoro.
 */
function extractLavoro(section: Dsf2Section): PscLavoro {
  const el = getDoc(section.id);
  if (!el) return {};
  const items = Array.from(el.querySelectorAll("ItemLavoro"));
  if (items.length === 0) return {};
  const item = items[0];
  return {
    naturaOpera: attr(item, "NatOper"),
    oggetto: attr(item, "Ogg"),
    indirizzo: attr(item, "Indir"),
    citta: attr(item, "Citta"),
    provincia: attr(item, "Prv"),
    importo: attr(item, "Imp"),
    dataInizioLavori: attr(item, "DtInzLa"),
    dataFineLavori: attr(item, "DFinLa"),
    durataGiorni: attr(item, "DuGG"),
    uominiGiorno: attr(item, "UoGG"),
    numImprese: attr(item, "NImpr"),
    numLavoratori: attr(item, "NLavo"),
    numLavoratoriAutonomi: attr(item, "NAut"),
  };
}

/**
 * Estrae i dati del responsabile da una sezione CollectionResp.
 */
function extractResponsabile(section: Dsf2Section): PscResponsabile | undefined {
  const el = getDoc(section.id);
  if (!el) return undefined;
  const items = Array.from(el.querySelectorAll("ItemResp"));
  if (items.length === 0) return undefined;
  const item = items[0];
  return {
    nome: attr(item, "PersNome"),
    cognome: attr(item, "PersCogn"),
    qualifica: attr(item, "PersQalif"),
    telefono: attr(item, "PersTel"),
  };
}

/**
 * Estrae i dati dell'impresa esecutrice da una sezione CollectionImpresa.
 */
function extractImpresa(section: Dsf2Section): PscImpresa | undefined {
  const el = getDoc(section.id);
  if (!el) return undefined;
  const items = Array.from(el.querySelectorAll("ItemImpresa"));
  if (items.length === 0) return undefined;
  const item = items[0];
  return {
    ragioneSociale: attr(item, "RagSociale"),
    indirizzo: attr(item, "Indir"),
    cap: attr(item, "Cap"),
    citta: attr(item, "Citta"),
    provincia: attr(item, "Prv"),
    partitaIva: attr(item, "PerPI"),
    codiceFiscale: attr(item, "PerCF"),
  };
}

/**
 * Costruisce i riferimenti alle sezioni DSF2 di origine.
 */
function buildSectionRefs(file: Dsf2File): PscSectionRef[] {
  const refs: PscSectionRef[] = [];
  for (const sec of file.sections) {
    if (sec.kind !== "xml") continue;
    const fields: string[] = [];
    const el = getDoc(sec.id);
    if (el) {
      // Raccoglie i nomi degli attributi presenti
      for (let i = 0; i < el.attributes.length; i++) {
        fields.push(el.attributes[i]!.name);
      }
      // Raccoglie anche attributi dai figli Item*
      for (const item of el.querySelectorAll("Item*")) {
        for (let i = 0; i < item.attributes.length; i++) {
          const name = item.attributes[i]!.name;
          if (!fields.includes(name)) fields.push(name);
        }
      }
    }
    refs.push({
      sectionId: sec.id,
      rootTag: sec.rootTag,
      title: sec.title,
      fields,
    });
  }
  return refs;
}

/**
 * Estrae l'intero progetto PSC dal documento .dsf2 attualmente aperto.
 *
 * @param file - Il file DSF2 aperto (dal store).
 * @returns PscProject con tutti i dati estratti, oppure null se nessun file è aperto.
 */
export function extractProjectFromDsf2(file: Dsf2File | null): PscProject | null {
  if (!file) return null;

  // Trova le sezioni rilevanti per tipo
  const lavoroSection = file.sections.find((s) => s.rootTag === "CollectionLavoro");
  const commSection = file.sections.find((s) => s.rootTag === "CollectionComm");
  const respSection = file.sections.find((s) => s.rootTag === "CollectionResp");
  const impSection = file.sections.find((s) => s.rootTag === "CollectionImpresa");

  const lavoro = lavoroSection ? extractLavoro(lavoroSection) : {};
  const committente = commSection ? extractCommittente(commSection) : {};
  const responsabile = respSection ? extractResponsabile(respSection) : undefined;
  const impresaEsecutrice = impSection ? extractImpresa(impSection) : undefined;

  // Usa il nome del file come identificativo del progetto
  const projectId = file.name.replace(/\.dsf2$/i, "");
  const projectName = file.name;

  return {
    id: projectId,
    name: projectName,
    committente,
    lavoro,
    responsabile,
    impresaEsecutrice,
    sections: buildSectionRefs(file),
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Hook React per estrarre i dati progetto dal documento aperto.
 * Si aggiorna automaticamente quando il documento .dsf2 cambia.
 */
export function usePscProject(): PscProject | null {
  const { file } = useDoc();
  return extractProjectFromDsf2(file);
}

/**
 * Verifica se esistono dati progetto sufficienti per generare una bozza.
 * Restituisce true se almeno il committente ha una ragione sociale.
 */
export function hasMinimalProjectData(project: PscProject | null): boolean {
  if (!project) return false;
  return !!(
    project.committente.ragioneSociale ||
    project.lavoro.oggetto ||
    project.lavoro.naturaOpera
  );
}

/**
 * Ottiene un riepilogo leggibile dei dati progetto per l'interfaccia utente.
 */
export function getProjectSummary(project: PscProject): string[] {
  const lines: string[] = [];
  if (project.committente.ragioneSociale) {
    lines.push(`Committente: ${project.committente.ragioneSociale}`);
  }
  if (project.lavoro.oggetto) {
    lines.push(`Oggetto: ${project.lavoro.oggetto}`);
  }
  if (project.lavoro.importo) {
    lines.push(`Importo: €${project.lavoro.importo}`);
  }
  if (project.lavoro.dataInizioLavori) {
    lines.push(`Inizio lavori: ${project.lavoro.dataInizioLavori}`);
  }
  if (project.lavoro.citta) {
    lines.push(`Località: ${project.lavoro.citta}`);
  }
  return lines;
}
