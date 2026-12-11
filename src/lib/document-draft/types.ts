/**
 * Tipi per l'integrazione tra dati progetto PSC e generazione documenti (FASE 4E.1).
 *
 * Definisce il modello dati per:
 * - Entità progetto estratte dal file .dsf2 aperto
 * * Mapping tra campi progetto e campi documento
 * - Bozze documentali con provenienza e stato
 * - Inserimento in Vault per dati sensibili
 *
 * Tutti i tipi sono in inglese (codice), l'interfaccia utente sarà in italiano.
 */

import type { Dsf2File, Dsf2Section } from "@/lib/dsf2/container";
import type { VaultStatus } from "@/lib/vault/types";

// ========================================================================
// 1. ENTITÀ PROGETTO (estratte dal file .dsf2 aperto)
// ========================================================================

/**
 * Anagrafica committente (da sezione CollectionComm).
 */
export interface PscCommittente {
  ragioneSociale?: string;
  indirizzo?: string;
  cap?: string;
  citta?: string;
  provincia?: string;
  telefono?: string;
  fax?: string;
  email?: string;
  pec?: string;
  partitaIva?: string;
  codiceFiscale?: string;
}

/**
 * Dati lavoro/cantiere (da sezione CollectionLavoro).
 */
export interface PscLavoro {
  naturaOpera?: string;
  oggetto?: string;
  indirizzo?: string;
  citta?: string;
  provincia?: string;
  importo?: string;
  dataInizioLavori?: string;
  dataFineLavori?: string;
  durataGiorni?: string;
  uominiGiorno?: string;
  numImprese?: string;
  numLavoratori?: string;
  numLavoratoriAutonomi?: string;
}

/**
 * Persona responsabile (da sezione CollectionResp).
 */
export interface PscResponsabile {
  nome?: string;
  cognome?: string;
  qualifica?: string;
  telefono?: string;
}

/**
 * Impresa esecutrice (da sezione CollectionImpresa).
 */
export interface PscImpresa {
  ragioneSociale?: string;
  indirizzo?: string;
  cap?: string;
  citta?: string;
  provincia?: string;
  partitaIva?: string;
  codiceFiscale?: string;
}

/**
 * Progetto PSC completo estratto dal file .dsf2 aperto.
 */
export interface PscProject {
  id: string;                     // Nome del file .dsf2 oppure identificativo derivato
  name: string;                   // Nome visuale del progetto (nome file)
  committente: PscCommittente;
  lavoro: PscLavoro;
  responsabile?: PscResponsabile;
  impresaEsecutrice?: PscImpresa;
  sections: PscSectionRef[];      // Riferimenti alle sezioni DSF2 di origine
  extractedAt: string;            // Timestamp estrazione (ISO 8601)
}

/**
 * Riferimento a una sezione DSF2 di origine per un dato progetto.
 */
export interface PscSectionRef {
  sectionId: number;
  rootTag: string;
  title?: string;
  fields: string[];               // Nomi degli attributi estratti
}

// ========================================================================
// 2. TIPI DOCUMENTO E MAPPING
// ========================================================================

/**
 * Tipo di documento supportato.
 */
export type DocumentType =
  | "RLV-001"   // Incarico RLV
  | "CSP-001"   // Designazione CSP
  | "CSE-001"   // Designazione CSE
  | "PSC-001"   // Trasmissione PSC
  | "VERB-CSE-001"; // Verbale di visita

/**
 * Campo mappato da progetto a documento.
 */
export interface MappedField {
  /** Nome del campo nel documento di destinazione. */
  documentField: string;
  /** Proprietà sorgente nel progetto PSC (punto nel path annidato). */
  sourcePath: string;
  /** Se il campo è obbligatorio per questo tipo di documento. */
  required: boolean;
  /** Se richiede conferma esplicita dell'utente prima dell'uso. */
  manualConfirmation: boolean;
  /** Valore predefinito opzionale (non inventato, solo se presente nel progetto). */
  defaultValue?: string;
  /** Descrizione italiana del campo per l'interfaccia utente. */
  label: string;
}

/**
 * Definizione completa di mapping per un tipo di documento.
 */
export interface DocumentTypeMapping {
  type: DocumentType;
  title: string;
  role: string;
  category: string;
  version: string;
  fields: MappedField[];
}

/**
 * Stato di un campo dopo il mapping.
 */
export type FieldMappingStatus =
  | "mapped"      // Valore trovato nel progetto
  | "missing"     // Campo obbligatorio non presente nel progetto
  | "optional";   // Campo opzionale non presente

/**
 * Risultato del mapping di un singolo campo.
 */
export interface FieldResult {
  field: MappedField;
  value: string | null;
  status: FieldMappingStatus;
  sourceSection?: string;         // Sezione DSF2 da cui proviene il valore
  userModified: boolean;          // Se l'utente ha modificato il valore
  userValue?: string;             // Valore modificato dall'utente (sovrascrive value)
}

/**
 * Risultato completo del mapping per un tipo di documento.
 */
export interface MappingResult {
  type: DocumentType;
  projectId: string;
  fields: FieldResult[];
  missingRequired: string[];      // Nomi dei campi obbligatori mancanti
  canGenerate: boolean;           // true se tutti i campi obbligatori sono presenti
  mappedAt: string;               // Timestamp del mapping
}

// ========================================================================
// 3. BOZZA DOCUMENTO
// ========================================================================

/**
 * Stato della bozza documento.
 */
export type DraftStatus =
  | "draft"       // In compilazione
  | "reviewed"    // Revisionata dall'utente
  | "completed"   // Completa e pronta (non firmata)
  | "archived";   // Archiviata

/**
 * Provenienza della bozza.
 */
export interface DraftProvenance {
  projectId: string;
  projectName: string;
  documentType: DocumentType;
  mappingSchemaVersion: string;   // Versione dello schema di mapping usato
  sourceSections: PscSectionRef[]; // Sezioni DSF2 di origine
  createdAt: string;              // Timestamp creazione bozza
  updatedAt: string;              // Timestamp ultimo aggiornamento
}

/**
 * Bozza documento con tutte le informazioni di provenienza.
 */
export interface DocumentDraft {
  id: string;                     // UUID locale della bozza
  provenance: DraftProvenance;
  status: DraftStatus;
  fields: FieldResult[];          // Campi con valori (inclusi eventuali modifiche utente)
  missingRequired: string[];      // Campi obbligatori ancora mancanti
  vaultStored: boolean;           // Se la bozza è stata salvata nel Vault
  vaultKey?: string;              // Chiave di memorizzazione nel Vault (se salvata)
}

/**
 * Parametri per la creazione di una nuova bozza.
 */
export interface CreateDraftParams {
  projectId: string;
  documentType: DocumentType;
}

/**
 * Parametri per l'aggiornamento di una bozza esistente.
 */
export interface UpdateDraftParams {
  draftId: string;
  fieldUpdates: Record<string, string>; // Nome campo -> nuovo valore utente
  status?: DraftStatus;
}

// ========================================================================
// 4. ERRORE E STATI VAULT
// ========================================================================

/**
 * Esito di un'operazione Vault per le bozze documenti.
 */
export interface VaultOperationResult {
  success: boolean;
  error?: string;
  vaultStatus?: VaultStatus;
}

/**
 * Errore specifico per operazioni documento-Vault.
 */
export class DocumentDraftError extends Error {
  constructor(
    message: string,
    public readonly code: "vault-locked" | "vault-not-initialized" | "storage-error" | "draft-not-found" | "invalid-mapping",
    public readonly recoverable: boolean = true,
  ) {
    super(message);
    this.name = "DocumentDraftError";
  }
}

// ========================================================================
// 4. TEMPLATE ARCHITECTURE (FASE 4E.2)
// ========================================================================

/**
 * Categoria di un campo: obbligatorio, opzionale o condizionale.
 */
export type FieldCategory = "required" | "optional" | "conditional";

/**
 * Tipo di blocco di template.
 */
export type TemplateBlockType =
  | "section"
  | "paragraph"
  | "placeholder"
  | "list"
  | "table"
  | "signature"
  | "footer";

/**
 * Regola condizionale: un campo è richiesto solo quando la condizione è soddisfatta.
 */
export interface ConditionalRule {
  /** ID del campo di riferimento che attiva la condizione. */
  dependsOn: string;
  /** Valore che attiva la condizione (se il campo ha questo valore, la condizione è vera). */
  equals?: string;
  /** Se true, la condizione è vera quando il campo di riferimento è vuoto/mancante. */
  isEmpty?: boolean;
}

/**
 * Campo di template con classificazione e validazione.
 */
export interface TemplateField {
  /** Identificatore stabile del campo. */
  id: string;
  /** Etichetta italiana per l'interfaccia utente. */
  label: string;
  /** Tipo di campo (testo, data, numero, ecc.). */
  type: "text" | "date" | "number" | "textarea" | "select";
  /** Descrizione o testo di aiuto. */
  helpText?: string;
  /** Mappatura verso i dati progetto, se disponibile. */
  sourcePath?: string | null;
  /** Classificazione: obbligatorio, opzionale o condizionale. */
  category: FieldCategory;
  /** Vincoli di validazione. */
  validation?: {
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    customMessage?: string;
  };
  /** Se true, richiede conferma esplicita dell'utente prima dell'uso. */
  manualConfirmation: boolean;
  /** Regola condizionale, se applicabile. */
  conditional?: ConditionalRule;
  /** Metadati di provenienza. */
  provenance?: {
    source: "project" | "user" | "template";
    extractedFrom?: string;
  };
}

/**
 * Blocco di template strutturato.
 */
export interface TemplateBlock {
  /** Identificatore univoco del blocco. */
  id: string;
  /** Tipo di blocco. */
  type: TemplateBlockType;
  /** Titolo del blocco (opzionale per blocchi non-sezione). */
  title?: string;
  /** Contenuto testuale o placeholder. */
  content?: string;
  /** Campi associati a questo blocco. */
  fields?: string[]; // IDs di TemplateField
  /** Blocchi figlio (per annidamento). */
  children?: string[]; // IDs di TemplateBlock
  /** Se true, il blocco è opzionale e può essere omesso. */
  optional?: boolean;
  /** Condizione per visualizzare questo blocco. */
  conditional?: ConditionalRule;
}

/**
 * Definizione completa di un template documento.
 */
export interface TemplateDefinition {
  /** Identificatore univoco del template. */
  id: string;
  /** Titolo italiano. */
  title: string;
  /** Sottotitolo. */
  subtitle?: string;
  /** Autore/intestatario previsto. */
  authorRole: string;
  /** Destinatario previsto. */
  recipientRole?: string;
  /** Scopo del documento. */
  purpose: string;
  /** Categoria. */
  category: string;
  /** Versione del template. */
  version: string;
  /** Stato del template. */
  status: "draft" | "published" | "archived";
  /** Campi del template. */
  fields: TemplateField[];
  /** Blocchi strutturali. */
  blocks: TemplateBlock[];
  /** Note sulla provenienza e sulle fonti. */
  provenanceNotes?: string[];
  /** Fonti autoritative (se applicabile). */
  authoritativeSources?: string[];
}

/**
 * Risultato della validazione di un singolo campo.
 */
export interface FieldValidationResult {
  fieldId: string;
  valid: boolean;
  error?: string;
}

/**
 * Risultato della validazione dell'intero template.
 */
export interface TemplateValidationResult {
  valid: boolean;
  fieldResults: FieldValidationResult[];
  missingRequired: string[];
  missingConfirmation: string[];
}

/**
 * Stato di conferma di un campo.
 */
export interface FieldConfirmationStatus {
  fieldId: string;
  confirmed: boolean;
  userValue?: string;
}

/**
 * Entrata del catalogo documenti.
 */
export interface CatalogEntry {
  id: string;
  code: string;
  title: string;
  role: string;
  category: string;
  description: string;
  version: string;
  status: "draft" | "published" | "archived";
  authorRole: string;
  recipientRole?: string;
  purpose: string;
  fieldCount: number;
  requiredFieldCount: number;
}

/**
 * Provenienza di un dato nel documento.
 */
export type DataProvenance = "project" | "user" | "modified" | "missing";

/**
 * Valore di un campo con provenienza e stato di conferma.
 */
export interface FieldValueWithProvenance {
  fieldId: string;
  label: string;
  value: string | null;
  provenance: DataProvenance;
  category: FieldCategory;
  confirmed: boolean;
  validationResult?: FieldValidationResult;
  sourcePath?: string | null;
  helpText?: string;
}

/**
 * Blocco renderizzato per l'anteprima del documento.
 */
export interface RenderedBlock {
  blockId: string;
  type: TemplateBlockType;
  title?: string;
  content: string;
  fields: FieldValueWithProvenance[];
  children?: RenderedBlock[];
  optional?: boolean;
}

/**
 * Anteprima completa del documento.
 */
export interface DocumentPreview {
  documentId: string;
  templateId: string;
  templateVersion: string;
  projectId: string;
  projectName: string;
  createdAt: string;
  updatedAt: string;
  status: DraftStatus;
  blocks: RenderedBlock[];
  validation: TemplateValidationResult;
  canPreview: boolean;
}

/**
 * Parametri per la generazione dell'anteprima.
 */
export interface PreviewParams {
  templateId: string;
  projectId: string;
  projectName: string;
  /** Dati progetto completi (opzionale, se omesso si crea un oggetto minimo). */
  project?: any;
  draft: DocumentDraft | null;
  fieldValues: Record<string, string>;
  fieldConfirmations: Record<string, boolean>;
}

/**
 * Errore di validazione template.
 */
export class TemplateValidationError extends Error {
  constructor(
    message: string,
    public readonly fieldResults: FieldValidationResult[],
  ) {
    super(message);
    this.name = "TemplateValidationError";
  }
}
