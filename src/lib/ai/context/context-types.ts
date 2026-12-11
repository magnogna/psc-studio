/**
 * Tipi per il contesto del progetto PSC utilizzato dall'AI.
 *
 * Il contesto è costruito dai dati del progetto corrente e filtrato
 * prima di essere inviato a OpenRouter, per applicare il principio
 * di minimizzazione dei dati.
 */

import type { ArchiveData } from "@/lib/archives/types";

export interface ProjectContext {
  /** Nome del progetto/cantiere */
  projectName: string | null;
  /** Oggetto dell'intervento */
  subject: string | null;
  /** Committente */
  client: string | null;
  /** Responsabile dei lavori */
  worksManager: string | null;
  /** CSP */
  csp: string | null;
  /** CSE */
  cse: string | null;
  /** Importo lavori */
  worksAmount: string | null;
  /** Durata prevista (giorni) */
  durationDays: string | null;
  /** Data inizio */
  startDate: string | null;
  /** Data fine */
  endDate: string | null;
  /** Indirizzo cantiere */
  siteAddress: string | null;
  /** Città cantiere */
  siteCity: string | null;
  /** Provincia cantiere */
  siteProvince: string | null;
  /** CAP cantiere */
  siteCap: string | null;
  /** Tipologia opera */
  workType: string | null;
  /** Descrizione opera */
  workDescription: string | null;
  /** Archivio dati condivisi disponibili */
  catalogArchives: ArchiveData[];
  /** Sezioni DSF2 disponibili nel documento aperto */
  dsf2Sections: DSF2SectionInfo[];
}

/** Informazione su una sezione DSF2 disponibile */
export interface DSF2SectionInfo {
  id: number;
  rootTag: string;
  title: string;
  kind: "xml" | "binary";
}

/** Stato del contesto */
export interface ContextState {
  context: ProjectContext | null;
  loading: boolean;
  error: string | null;
}

export interface ContextFilterOptions {
  /** Escludi nominativi personali */
  excludePersonalNames: boolean;
  /** Escludi codici fiscali/Partite IVA */
  excludeTaxIds: boolean;
  /** Escludi numeri telefonici */
  excludePhoneNumbers: boolean;
  /** Escludi indirizzi privati */
  excludePrivateAddresses: boolean;
  /** Escludi firme */
  excludeSignatures: boolean;
  /** Limita dimensione massima contesto (byte UTF-8) */
  maxContextSize?: number;
  /** Campi consentiti nell'allowlist per l'operazione specifica.
   * Se non specificato, tutti i campi del contesto sono considerati eleggibili
   * (salvo le esclusioni di privacy sottostanti). */
  allowedFields?: (keyof ProjectContext)[];
}

export const DEFAULT_CONTEXT_FILTER_OPTIONS: ContextFilterOptions = {
  excludePersonalNames: true,
  excludeTaxIds: true,
  excludePhoneNumbers: true,
  excludePrivateAddresses: true,
  excludeSignatures: true,
  maxContextSize: 12000,
};
