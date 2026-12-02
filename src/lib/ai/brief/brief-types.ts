/**
 * Tipi per il brief di intervento e i dati estratti.
 */

export interface BriefData {
  /** Descrizione testuale dell'intervento fornita dall'utente */
  description: string;
  /** Tipologia di intervento estratta */
  interventionType: string | null;
  /** Descrizione dell'opera */
  workDescription: string | null;
  /** Ubicazione (senza indirizzo preciso per privacy) */
  location: string | null;
  /** Tipologia del fabbricato */
  buildingType: string | null;
  /** Contesto circostante */
  surroundingContext: string | null;
  /** Accessi e viabilità */
  access: string | null;
  /** Presenza di traffico */
  traffic: string | null;
  /** Durata complessiva prevista (giorni) */
  durationDays: string | null;
  /** Numero di imprese coinvolte */
  companiesCount: string | null;
  /** Importo lavori (euro) */
  worksAmount: string | null;
  /** Lavorazioni dichiarate */
  declaredWorks: string[];
  /** Vincoli dichiarati */
  constraints: string[];
  /** Interferenze note */
  knownInterferences: string[];
  /** Informazioni mancanti identificate */
  missingInfo: MissingInfoItem[];
  /** Interpretazioni AI (ipotesi non confermate) */
  aiInterpretations: string[];
  /** Provenienza dei dati */
  provenance: Record<string, "user" | "ai" | "catalog">;
}

export interface MissingInfoItem {
  field: string;
  label: string;
  description: string;
  importance: "critical" | "important" | "optional";
  suggestedQuestion: string;
}

export interface BriefExtractionResult {
  brief: BriefData;
  confidence: number; // 0-1
  missingInfo: MissingInfoItem[];
  suggestions: string[];
}
