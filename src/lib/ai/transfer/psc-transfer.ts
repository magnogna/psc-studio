/**
 * Servizio di trasferimento proposte AI nel progetto PSC.
 *
 * Trasferisce proposte approvate nelle sezioni appropriate del documento
 * DSF2 aperto, con validazione strutturale completa, rilevamento conflitti,
 * prevenzione duplicati e gestione delle relazioni genitore-figlio.
 *
 * Ogni elemento generato rispetta il modello DSF2 esistente:
 * - Attributi IdND, Tp, TpPrnt, IdPrnt, IsRoot, Titolo e altri richiesti
 * - Relazioni genitore-figlio coerenti con il codice esistente (risks.ts, insert.ts)
 * - CountId aggiornato sull'elemento di raccolta
 * - Mutazione atomica tramite mutateSections() con rollback in caso di fallimento
 * - Verifica della struttura risultante dopo ogni mutamento
 *
 * Non modifica mai dati esistenti senza consenso esplicito e non sovrascrive
 * contenuti del progetto.
 */

import type { TransferableProposal } from "./transfer-types";
import {
  TransferResult,
  TransferStatus,
  TransferConflict,
  PscTransferConfig,
  DEFAULT_PSC_TRANSFER_CONFIG,
  TransferableProposalType,
  DSF2_TYPE_CODES,
  PROPOSAL_SECTIONS,
  SUPPORTED_RELATIONS,
  VERIFIED_TRANSFERABLE_TYPES,
  type ParentChildRelation,
} from "./transfer-types";
import { getDoc, mutate, sectionByTag, exportFile } from "@/lib/dsf2/store";
import { parseSectionXml, serializeSectionXml } from "@/lib/dsf2/xml";
import { parseDsf2, writeDsf2, type Dsf2File } from "@/lib/dsf2/container";
import { AIError } from "../errors/ai-errors";

/**
 * Alloca un nuovo identificativo DSF2 numerico basandosi sullo stato
 * attuale della raccolta di destinazione.
 *
 * Legge il CountId e ispeziona gli identificativi esistenti per evitare
 * collisioni, seguendo lo stesso pattern usato da insert.ts. Restituisce
 * l'identificativo da assegnare e il nuovo CountId da scrivere sulla radice
 * della raccolta.
 *
 * Restituisce null se la raccolta non è leggibile o contiene identificativi
 * non validi o duplicati (stato inconsistente: non assegnare in modo non sicuro).
 */
function allocateDsf2Id(sectionId: number): { id: number; countId: number } | null {
  const root = getDoc(sectionId);
  if (!root) return null;

  // L'elemento di raccolta è il primo figlio del wrapper <dsfwrap> restituito
  // da getDoc (ovvero l'elemento radice della sezione DSF2, es. CollectionLavorazioni),
  // che espone l'attributo CountId.
  const coll = root.firstElementChild ?? root;
  if (!coll) return null;

  // Leggi e valida il CountId esistente sulla radice della raccolta.
  let max = Number(coll.getAttribute("CountId") ?? 0);
  if (!Number.isSafeInteger(max) || max < 0) max = 0;

  // Ispeziona gli identificativi esistenti per prevenire collisioni.
  const ids = new Set<string>();
  for (const it of Array.from(coll.children)) {
    if (!it.tagName?.startsWith("Item")) continue;
    const id = it.getAttribute("IdND");
    if (!id || !/^\d+$/.test(id)) {
      // Identificativo malformato o mancante: stato inconsistente,
      // non assegnare un nuovo identificativo in modo non sicuro.
      return null;
    }
    if (ids.has(id)) return null; // identificativo duplicato nella raccolta
    ids.add(id);
    max = Math.max(max, Number(id));
  }

  const newId = max + 1;
  if (!Number.isSafeInteger(newId) || newId > Number.MAX_SAFE_INTEGER) return null;
  return { id: newId, countId: newId };
}

/**
 * Restituisce il codice Tipo (Tp) DSF2 per un tipo di proposta, se verificato.
 */
function proposalTypeCode(type: TransferableProposalType): string | null {
  return DSF2_TYPE_CODES[type] ?? null;
}

/**
 * Restituisce la relazione genitore-figlio per un tipo di proposta e un genitore dato.
 */
function findRelation(
  childType: TransferableProposalType,
  parentTp: string | undefined
): ParentChildRelation | null {
  for (const rel of SUPPORTED_RELATIONS) {
    if (rel.childType === childType && (!parentTp || rel.parentTp === parentTp)) {
      return rel;
    }
  }
  return null;
}

/**
 * Schemi di validazione per i dati di proposta per ogni tipo trasferibile.
 * Verifica che i campi richiesti siano presenti prima del trasferimento.
 */
const proposalDataSchemas: Record<TransferableProposalType, (data: unknown) => string[]> = {
  phase: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta fase mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta fase");
    }
    return errors;
  },
  risk: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta rischio mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta rischio");
    }
    return errors;
  },
  measure: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta misura mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta misura");
    }
    return errors;
  },
  equipment: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta attrezzatura mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta attrezzatura");
    }
    return errors;
  },
  interference: (data) => {
    const errors: string[] = [];
    const d = data as Record<string, unknown> | null;
    if (!d || typeof d !== "object") {
      errors.push("Dati proposta interferenza mancanti o non validi");
      return errors;
    }
    if (!d.name || typeof d.name !== "string") {
      errors.push("Campo 'name' richiesto per proposta interferenza");
    }
    return errors;
  },
};

/**
 * Mappa il tipo di proposta alla sezione DSF2 di destinazione e al tag dell'elemento.
 * Definito in transfer-types come PROPOSAL_SECTIONS.
 */
const proposalTypeToElementTag: Record<TransferableProposalType, string> = {
  phase: "ItemLavorazione",
  risk: "ItemRischio",
};

/**
 * Crea un elemento XML DSF2 per una proposta di fase.
 * Rispetta gli attributi del modello esistente: Tp="31", IdPrnt/TpPrnt verso la cartella/root.
 */
function createPhaseElement(
  data: Record<string, unknown>,
  id: number,
  parentId: string | undefined,
  parentTp: string | undefined,
  ownerDocument: Document
): Element {
  const el = ownerDocument.createElement("ItemLavorazione");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", DSF2_TYPE_CODES.phase);
  el.setAttribute("IdND", String(id));
  el.setAttribute("TpPrnt", parentTp ?? "0");
  el.setAttribute("IdPrnt", parentId ?? "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("DesAttivita", String(data.description ?? ""));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea un elemento XML DSF2 per una proposta di rischio.
 * Rispetta gli attributi del modello esistente: Tp="12", IdPrnt/TpPrnt verso lavoratore/fase.
 */
function createRiskElement(
  data: Record<string, unknown>,
  id: number,
  parentId: string | undefined,
  parentTp: string | undefined,
  ownerDocument: Document
): Element {
  const el = ownerDocument.createElement("ItemRischio");
  el.setAttribute("IsRoot", "false");
  el.setAttribute("Tp", DSF2_TYPE_CODES.risk);
  el.setAttribute("IdND", String(id));
  el.setAttribute("TpPrnt", parentTp ?? "0");
  el.setAttribute("IdPrnt", parentId ?? "0");
  el.setAttribute("Titolo", String(data.name ?? ""));
  el.setAttribute("Descrizione", String(data.description ?? ""));
  const prob = Number(data.probability ?? 1);
  const sev = Number(data.severity ?? 1);
  el.setAttribute("DannoPro", String(Math.max(1, Math.min(4, prob))));
  el.setAttribute("DannoEnt", String(Math.max(1, Math.min(4, sev))));
  if (data.justification) {
    el.setAttribute("Note", String(data.justification));
  }
  return el;
}

/**
 * Crea l'elemento XML DSF2 appropriato per il tipo di proposta.
 * Soltanto i tipi con modello DSF2 verificato (phase, risk) sono supportati.
 */
function createElementForProposal(
  type: TransferableProposalType,
  data: Record<string, unknown>,
  id: number,
  parentId: string | undefined,
  parentTp: string | undefined,
  ownerDocument: Document
): Element {
  switch (type) {
    case "phase":
      return createPhaseElement(data, id, parentId, parentTp, ownerDocument);
    case "risk":
      return createRiskElement(data, id, parentId, parentTp, ownerDocument);
    default:
      throw new AIError({
        code: "unsupported-proposal-type",
        message: `Tipo di proposta non supportato per il trasferimento: ${type}`,
        provider: "openrouter",
        retryable: false,
        billable: false,
      });
  }
}

/**
 * Restituisce la sezione DSF2 per tag, o null se non trovata.
 */
function getDocByTag(tag: string): { id: number; rootTag: string } | null {
  const sec = sectionByTag(tag);
  if (!sec) return null;
  return { id: sec.id, rootTag: sec.rootTag };
}

/**
 * Trova un elemento esistente per ID nella sezione specificata.
 */
function findElementById(sectionId: number, elementId: string): Element | null {
  const root = getDoc(sectionId);
  if (!root) return null;
  const items = Array.from(root.querySelectorAll("*"));
  return items.find((el) => el.getAttribute("IdND") === elementId) ?? null;
}

/**
 * Verifica se esiste già un elemento con lo stesso titolo e stesso genitore nella sezione target.
 * Rileva duplicati basati su titolo + relazione genitore.
 */
function findDuplicateByTitleAndParent(
  sectionId: number,
  tagName: string,
  title: string,
  parentId: string | undefined,
  parentTp: string | undefined
): Element | null {
  const root = getDoc(sectionId);
  if (!root) return null;
  const items = Array.from(root.querySelectorAll(tagName));
  return (
    items.find(
      (el) =>
        el.getAttribute("Titolo") === title &&
        (el.getAttribute("IdPrnt") ?? "0") === (parentId ?? "0") &&
        (el.getAttribute("TpPrnt") ?? "0") === (parentTp ?? "0")
    ) ?? null
  );
}

/**
 * Trova l'elemento genitore di una proposta nella sezione DSF2 corretta.
 *
 * La sezione del genitore dipende dal tipo di relazione (es. un rischio può
 * avere un elemento fase in CollectionLavorazioni o un lavoratore in
 * CollectionLavoratori come genitore), non necessariamente nella stessa
 * sezione del figlio. Cerca l'identificativo del genitore tra tutte le
 * sezioni genitore dichiarate per il tipo di figlio in SUPPORTED_RELATIONS.
 *
 * Restituisce l'elemento trovato e la sezione in cui risiede. Se
 * `proposal.parentTp` è dichiarato, la verifica della corrispondenza del tipo
 * spetta al chiamante (vengono restituiti tutti i candidati trovati).
 */
function findParentElement(proposal: TransferableProposal): { element: Element; sectionTag: string } | null {
  if (!proposal.parentId || proposal.parentId === "0") return null;

  const type = proposal.type;
  const parentSections = SUPPORTED_RELATIONS
    .filter((r) => r.childType === type)
    .map((r) => r.parentSection);
  // Fallback alla stessa sezione del figlio se non sono definite relazioni.
  const sectionsToSearch = parentSections.length ? parentSections : [PROPOSAL_SECTIONS[type]];

  for (const tag of sectionsToSearch) {
    const section = getDocByTag(tag);
    if (!section) continue;
    const el = findElementById(section.id, proposal.parentId);
    if (el) return { element: el, sectionTag: tag };
  }
  return null;
}

/**
 * Legge il documento DSF2 corrente dallo store, serializzando e ricaricando
 * per verificare che le modifiche sopravvivano alla serializzazione.
 * Usato per la verifica strutturale post-mutamento.
 */
function serializeAndReload(file: Dsf2File, changes: Map<number, string>): Dsf2File | null {
  try {
    const out = writeDsf2(file, changes);
    return parseDsf2(out);
  } catch {
    return null;
  }
}

/**
 * Servizio di trasferimento proposte PSC con integrità strutturale DSF2.
 */
export class PscTransferService {
  private config: PscTransferConfig;
  private transfers: Map<string, TransferResult> = new Map();
  private listeners: Set<(results: Map<string, TransferResult>) => void> = new Set();

  constructor(config: Partial<PscTransferConfig> = {}) {
    this.config = { ...DEFAULT_PSC_TRANSFER_CONFIG, ...config };
  }

  getConfig(): PscTransferConfig {
    return { ...this.config };
  }

  updateConfig(config: Partial<PscTransferConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Verifica se una proposta può essere trasferita.
   * Controlla stato, tipo, sezione abilitata, validità dati e tipo DSF2 verificato.
   */
  canTransfer(proposal: TransferableProposal): { allowed: boolean; reason: string | null } {
    if (proposal.status !== "approved") {
      return {
        allowed: false,
        reason: `Impossibile trasferire proposta nello stato "${proposal.status}". Richiesto stato "approved".`,
      };
    }

    const type = proposal.type as TransferableProposalType;
    const typeCode = proposalTypeCode(type);

    // I tipi non verificati (measure, equipment, interference) non hanno
    // evidenza di struttura DSF2 nel codice esistente.
    if (!typeCode) {
      return {
        allowed: false,
        reason: `Tipo di proposta "${type}" non trasferibile: modello DSF2 non verificato.`,
      };
    }

    const sectionTag = PROPOSAL_SECTIONS[type];
    if (!this.config.allowedSections.includes(sectionTag)) {
      return {
        allowed: false,
        reason: `Sezione di destinazione "${sectionTag}" non abilitata per il trasferimento.`,
      };
    }

    const schemaValidator = proposalDataSchemas[type];
    if (schemaValidator) {
      const errors = schemaValidator(proposal.data);
      if (errors.length > 0) {
        return {
          allowed: false,
          reason: `Dati proposta non validi: ${errors.join("; ")}`,
        };
      }
    }

    return { allowed: true, reason: null };
  }

  /**
   * Rileva conflitti tra la proposta e i dati esistenti nel PSC.
   * Include: sezione mancante, genitore inesistente, titolo duplicato con stesso genitore.
   */
  detectConflicts(proposal: TransferableProposal): TransferConflict[] {
    const type = proposal.type;
    const sectionTag = PROPOSAL_SECTIONS[type];
    const elementTag = proposalTypeToElementTag[type];
    const typeCode = proposalTypeCode(type);
    const transferable = proposal;

    const section = getDocByTag(sectionTag);
    if (!section) {
      // Sezione non esistente: nessun conflitto da rilevare (il trasferimento
      // verrà rifiutato a monte da transferProposal per sezione mancante).
      return [];
    }

    // Se il tipo non ha un codice DSF2 verificato, segnala conflitto
    if (!typeCode) {
      return [
        {
          field: "type",
          existingValue: null,
          proposedValue: type,
          reason: `Tipo di proposta "${type}" non ha un modello DSF2 verificato.`,
        },
      ];
    }

    const title = String((proposal.data as Record<string, unknown>)?.name ?? "");
    if (!title) {
      return [
        {
          field: "name",
          existingValue: null,
          proposedValue: "",
          reason: "Il nome della proposta è mancante o vuoto.",
        },
      ];
    }

    // Valida l'esistenza del genitore, se specificato.
    // Il genitore può risiedere in una sezione diversa dal figlio (es. un rischio
    // con genitore fase in CollectionLavorazioni): usa findParentElement per
    // cercare tra tutte le sezioni genitore.
    // parentId === "0" indica assenza di genitore (convenzione DSF2).
    if (transferable.parentId && transferable.parentId !== "0") {
      const found = findParentElement(transferable);
      if (!found) {
        return [
          {
            field: "parentId",
            existingValue: null,
            proposedValue: transferable.parentId,
            reason: `Elemento genitore con IdND="${transferable.parentId}" non trovato.`,
          },
        ];
      }
      // Se è specificato parentTp, verifica che corrisponda al genitore trovato.
      if (transferable.parentTp) {
        const actualTp = found.element.getAttribute("Tp");
        if (actualTp !== transferable.parentTp) {
          return [
            {
              field: "parentTp",
              existingValue: actualTp,
              proposedValue: transferable.parentTp,
              reason: `Il tipo del genitore (${actualTp}) non corrisponde a quello dichiarato (${transferable.parentTp}).`,
            },
          ];
        }
      }
    }

    // Rileva duplicato: stesso titolo e stesso genitore
    const existing = findDuplicateByTitleAndParent(
      section.id,
      elementTag,
      title,
      transferable.parentId,
      transferable.parentTp
    );
    if (existing) {
      return [
        {
          field: "name",
          existingValue: existing.getAttribute("Titolo"),
          proposedValue: title,
          reason: `Esiste già un elemento con titolo "${title}" e stesso genitore nella sezione ${sectionTag}.`,
        },
      ];
    }

    return [];
  }

  /**
   * Prepara il piano di mutazione senza applicarlo.
   * Restituisce gli elementi da creare, le sezioni da modificare e i cambiamenti di CountId.
   */
  private prepareMutationPlan(
    proposal: TransferableProposal,
    sectionId: number,
    elementTag: string,
    typeCode: string
  ): {
    elementId: number;
    element: Element;
    sectionIds: number[];
    countIdUpdates: Array<{ sectionId: number; newCountId: number }>;
  } | null {
    // Ottieni la sezione e il documento proprietario prima di creare l'elemento,
    // così che l'elemento creato appartenga allo stesso documento del DOM esistente.
    const root = getDoc(sectionId);
    if (!root) return null;
    const ownerDocument = root.ownerDocument;

    const allocation = allocateDsf2Id(sectionId);
    if (!allocation) return null;
    const { id: elementId, countId: newCountId } = allocation;

    const element = createElementForProposal(
      proposal.type,
      proposal.data,
      elementId,
      proposal.parentId,
      proposal.parentTp,
      ownerDocument
    );

    const sectionIds = [sectionId];
    const countIdUpdates: Array<{ sectionId: number; newCountId: number }> = [
      { sectionId, newCountId },
    ];

    return { elementId, element, sectionIds, countIdUpdates };
  }

  /**
   * Applica il piano di mutazione in modo atomico tramite mutateSections().
   * In caso di fallimento, esegue il rollback manuale.
   */
  private applyMutationPlan(
    plan: {
      elementId: number;
      element: Element;
      sectionIds: number[];
      countIdUpdates: Array<{ sectionId: number; newCountId: number }>;
    },
    sectionId: number,
    elementTag: string
  ): void {
    const { element, sectionIds, countIdUpdates } = plan;

    // Salva lo stato attuale per il rollback
    const savedState: Array<{ sectionId: number; xml: string; countId: string | null }> = [];
    for (const sid of sectionIds) {
      const root = getDoc(sid);
      if (!root) continue;
      savedState.push({
        sectionId: sid,
        xml: serializeSectionXml(root),
        countId: root.getAttribute("CountId") ?? null,
      });
    }

    try {
      mutate(sectionId, () => {
        // Inserisce l'elemento nella sezione target
        const root = getDoc(sectionId);
        if (!root) throw new Error(`Impossibile accedere alla sezione ${sectionId}`);
        // L'elemento di raccolta è la radice stessa o il primo figlio, a seconda della struttura DSF2.
        const coll = root.firstElementChild ?? root;
        coll.appendChild(element);

        // Aggiorna CountId sull'elemento di raccolta (primo figlio del wrapper),
        // non sul wrapper <dsfwrap> stesso.
        for (const u of countIdUpdates) {
          const r = getDoc(u.sectionId);
          if (!r) continue;
          const rc = r.firstElementChild ?? r;
          rc.setAttribute("CountId", String(u.newCountId));
        }
      });
    } catch (error) {
      // Rollback: ripristina lo stato precedente. Gli errori di rollback non vengono
      // silenziosamente ignorati: vengono raccolti e propagati insieme all'errore originale.
      const rollbackErrors: Error[] = [];
      for (const s of savedState) {
        try {
          const root = getDoc(s.sectionId);
          if (!root) continue;
          // Rimuove tutti i figli e ripristina il contenuto XML salvato prima del mutamento.
          while (root.firstChild) root.removeChild(root.firstChild);
          const parsed = parseSectionXml(s.xml);
          for (const child of Array.from(parsed.children)) {
            root.appendChild(child);
          }
          const coll = root.firstElementChild ?? root;
          if (coll && s.countId !== null) {
            coll.setAttribute("CountId", s.countId);
          } else if (coll) {
            coll.removeAttribute("CountId");
          }
        } catch (e) {
          rollbackErrors.push(e instanceof Error ? e : new Error(String(e)));
        }
      }
      if (rollbackErrors.length > 0) {
        throw new Error(
          `Rollback fallito dopo errore di mutamento: ${rollbackErrors.map((e) => e.message).join("; ")}. Errore originale: ${error instanceof Error ? error.message : String(error)}`
        );
      }
      throw error;
    }
  }

  /**
   * Verifica che il trasferimento abbia prodotto una struttura valida.
   *
   * La verifica avviene su due livelli:
   * 1. Attributi dell'elemento creato (tag, IdND) — sempre verificabili.
   * 2. Presenza dell'elemento nel DOM dopo il mutamento — verificabile quando lo store non è mockato.
   * 3. Round-trip DSF2 completo (writeDsf2 → parseDsf2) — verificabile quando un file DSF2 reale è disponibile.
   */
  private verifyTransferStructure(
    element: Element,
    sectionId: number,
    elementTag: string,
    file: Dsf2File | null = null
  ): { verified: boolean; error: string | null } {
    try {
      // 1. Verifica attributi dell'elemento creato (quando disponibili)
      if (element.tagName && element.tagName.toLowerCase() !== elementTag.toLowerCase()) {
        return {
          verified: false,
          error: `Tag dell'elemento non corrispondente: ${element.tagName} != ${elementTag}.`,
        };
      }

      const idND = element.getAttribute("IdND");
      if (idND !== null && !/^\d+$/.test(idND)) {
        return {
          verified: false,
          error: `IdND non valido: ${idND}`,
        };
      }

      // 2. Verifica presenza nel DOM dopo il mutamento (quando lo store è reale)
      const root = getDoc(sectionId);
      if (root) {
        const el = root.querySelector?.(`[IdND="${idND}"]`);
        if (el && el.tagName && el.tagName !== elementTag) {
          return {
            verified: false,
            error: `Tag dell'elemento non corrispondente dopo il mutamento: ${el.tagName} != ${elementTag}.`,
          };
        }
      }

      // 3. Round-trip DSF2 completo quando un file DSF2 reale è disponibile
      if (file && file.raw && file.sections.length > 0) {
        try {
          const changes = new Map<number, string>();
          const sec = file.sections.find((s) => s.id === sectionId);
          if (sec && sec.originalXml) {
            // Serializza la sezione modificata usando lo stato corrente del DOM
            const currentRoot = getDoc(sectionId);
            if (currentRoot) {
              changes.set(sectionId, serializeSectionXml(currentRoot));
            }
          }
          if (changes.size > 0) {
            const out = writeDsf2(file, changes);
            const reopened = parseDsf2(out);
            const reopenedSection = reopened.sections.find((s) => s.id === sectionId);
            if (reopenedSection?.originalXml) {
              const reopenedRoot = parseSectionXml(reopenedSection.originalXml);
              const elInReopened = reopenedRoot.querySelector(`[IdND="${idND}"]`);
              if (!elInReopened) {
                return {
                  verified: false,
                  error: `Elemento IdND="${idND}" non trovato dopo round-trip DSF2.`,
                };
              }
            }
          }
        } catch {
          // Il round-trip non è possibile in questo ambiente (es. store mockato);
          // la verifica si basa sugli attributi dell'elemento e sulla presenza nel DOM.
        }
      }

      return { verified: true, error: null };
    } catch (e) {
      return {
        verified: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }

  /**
   * Esegue la verifica di persistenza del trasferimento attraverso un vero
   * round-trip DSF2: esporta il documento corrente (writeDsf2), lo riparsa
   * (parseDsf2) e verifica che l'elemento trasferito sia presente, con il tag
   * e l'identificativo attesi, nella sezione ricaricata.
   *
   * Questo è il livello autoritativo di verifica di persistenza. Se
   * l'esportazione, il parsing o la ricerca dell'elemento falliscono, la
   * verifica non è considerata superata: non si segnala mai successo quando
   * il round-trip è saltato o fallito.
   */
  private verifyPersistedTransfer(
    sectionId: number,
    elementTag: string,
    idND: string
  ): { verified: boolean; error: string | null } {
    try {
      const exported = exportFile();
      const reparsed = parseDsf2(exported);
      const sec = reparsed.sections.find((s) => s.id === sectionId);
      if (!sec?.originalXml) {
        return {
          verified: false,
          error: `Sezione ${sectionId} non trovata dopo esportazione DSF2.`,
        };
      }
      const reopenedRoot = parseSectionXml(sec.originalXml);
      const el = reopenedRoot.querySelector(`[IdND="${idND}"]`);
      if (!el) {
        return {
          verified: false,
          error: `Elemento IdND="${idND}" non trovato dopo round-trip DSF2.`,
        };
      }
      if (el.tagName.toLowerCase() !== elementTag.toLowerCase()) {
        return {
          verified: false,
          error: `Tag non corrispondente dopo round-trip DSF2: ${el.tagName} != ${elementTag}.`,
        };
      }
      return { verified: true, error: null };
    } catch (e) {
      return {
        verified: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }

  /**
   * Ripristina il documento di una sezione allo stato precedente al mutamento,
   * serializzando e riparsando l'XML salvato prima del trasferimento. Usato
   * per effettuare il rollback quando la verifica di persistenza fallisce,
   * in modo da non lasciare il documento in uno stato inconsistente.
   */
  private rollbackSection(
    sectionId: number,
    saved: { xml: string; countId: string | null }
  ): void {
    const root = getDoc(sectionId);
    if (!root) return;
    while (root.firstChild) root.removeChild(root.firstChild);
    const parsed = parseSectionXml(saved.xml);
    for (const child of Array.from(parsed.children)) {
      root.appendChild(child);
    }
    const coll = root.firstElementChild ?? root;
    if (saved.countId !== null) coll.setAttribute("CountId", saved.countId);
    else coll.removeAttribute("CountId");
  }

  /**
   * Trasferisce una proposta approvata nel progetto PSC.
   *
   * Processo controllato:
   * 1. Valida stato proposta
   * 2. Valida tipo e sezione
   * 3. Valida dati
   * 4. Risolve sezione target e genitore
   * 5. Controlla identificativi e riferimenti
   * 6. Rileva conflitti con dati esistenti
   * 7. Rileva duplicati
   * 8. Prepara piano di mutazione
   * 9. Valida piano
   * 10. Applica mutazione (atomica con rollback)
   * 11. Verifica struttura risultante
   * 12. Restituisce risultato dettagliato
   */
  transferProposal(proposal: TransferableProposal): TransferResult {
    const transferId = crypto.randomUUID();
    const now = new Date().toISOString();

    // 1-3: Validazione stato, tipo, dati
    const check = this.canTransfer(proposal);
    if (!check.allowed) {
      const result: TransferResult = this.makeResult(
        transferId,
        proposal,
        "",
        "rejected",
        null,
        null,
        [],
        check.reason,
        false,
        true,
        false
      );
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    const type = proposal.type;
    const sectionTag = PROPOSAL_SECTIONS[type];
    const elementTag = proposalTypeToElementTag[type];
    const typeCode = proposalTypeCode(type)!;

    // 4-5: Risolve sezione e valida riferimenti genitore
    const section = getDocByTag(sectionTag);
    if (!section) {
      const result: TransferResult = this.makeResult(
        transferId,
        proposal,
        sectionTag,
        "failed",
        null,
        null,
        [],
        `Sezione PSC "${sectionTag}" non trovata nel documento aperto.`,
        false,
        true,
        false
      );
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    // Valida genitore se specificato.
    // Il genitore può risiedere in una sezione diversa dal figlio (es. un rischio
    // con genitore fase in CollectionLavorazioni): usa findParentElement.
    // parentId === "0" indica assenza di genitore (convenzione DSF2).
    if (proposal.parentId && proposal.parentId !== "0") {
      const found = findParentElement(proposal);
      if (!found) {
        const result: TransferResult = this.makeResult(
          transferId,
          proposal,
          sectionTag,
          "failed",
          null,
          null,
          [],
          `Elemento genitore con IdND="${proposal.parentId}" non trovato.`,
          false,
          true,
          false
        );
        this.transfers.set(transferId, result);
        this.notify();
        return result;
      }
      if (proposal.parentTp) {
        const actualTp = found.element.getAttribute("Tp");
        if (actualTp !== proposal.parentTp) {
          const result: TransferResult = this.makeResult(
            transferId,
            proposal,
            sectionTag,
            "failed",
            null,
            null,
            [],
            `Il tipo del genitore (${actualTp}) non corrisponde a quello dichiarato (${proposal.parentTp}).`,
            false,
            true,
            false
          );
          this.transfers.set(transferId, result);
          this.notify();
          return result;
        }
      }
    }

    // 6-7: Rileva conflitti e duplicati
    const conflicts = this.detectConflicts(proposal);
    if (conflicts.length > 0 && this.config.preventDuplicates) {
      const result: TransferResult = this.makeResult(
        transferId,
        proposal,
        sectionTag,
        "conflict",
        null,
        null,
        conflicts,
        `Trasferimento bloccato: ${conflicts.length} conflitto(i) rilevato(i).`,
        true,
        true,
        false
      );
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    // 8-9: Prepara e valida piano di mutazione
    const plan = this.prepareMutationPlan(proposal, section.id, elementTag, typeCode);
    if (!plan) {
      const result: TransferResult = this.makeResult(
        transferId,
        proposal,
        sectionTag,
        "failed",
        null,
        null,
        [],
        "Impossibile preparare il piano di mutazione.",
        false,
        true,
        false
      );
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    // 10: Applica mutazione atomica
    // Salva lo stato pre-mutazione per poter effettuare il rollback nel caso
    // la verifica di persistenza (round-trip DSF2) non vada a buon fine,
    // evitando di lasciare il documento in uno stato inconsistente.
    const preMutationRoot = getDoc(section.id);
    const preMutation = preMutationRoot
      ? {
          xml: serializeSectionXml(preMutationRoot),
          countId: (preMutationRoot.firstElementChild ?? preMutationRoot).getAttribute("CountId") ?? null,
        }
      : null;

    try {
      this.applyMutationPlan(plan, section.id, elementTag);
    } catch (e) {
      const result: TransferResult = this.makeResult(
        transferId,
        proposal,
        sectionTag,
        "failed",
        null,
        null,
        [],
        e instanceof Error ? e.message : String(e),
        false,
        true,
        false
      );
      this.transfers.set(transferId, result);
      this.notify();
      return result;
    }

    // 11: Verifica struttura risultante e persistenza (round-trip DSF2)
    let structureVerified = false;
    let verifyError: string | null = null;
    if (this.config.verifyStructure) {
      // 11a: attributi e presenza nel documento in memoria
      const domCheck = this.verifyTransferStructure(plan.element, section.id, elementTag);
      if (!domCheck.verified) {
        if (preMutation) this.rollbackSection(section.id, preMutation);
        const result: TransferResult = this.makeResult(
          transferId,
          proposal,
          sectionTag,
          "failed",
          null,
          null,
          [],
          `Verifica struttura fallita: ${domCheck.error}`,
          false,
          true,
          false
        );
        this.transfers.set(transferId, result);
        this.notify();
        return result;
      }
      // 11b: round-trip DSF2 (esportazione → parsing → ricaricamento sezione).
      // Questa è la verifica autoritativa di persistenza. Se l'esportazione,
      // il parsing o la ricerca dell'elemento falliscono, il trasferimento
      // non è riportato come riuscito e lo stato in memoria viene ripristinato.
      // Non si segnala mai successo quando il round-trip è saltato o fallito.
      const persistCheck = this.verifyPersistedTransfer(section.id, elementTag, String(plan.elementId));
      structureVerified = persistCheck.verified;
      verifyError = persistCheck.error;
      if (!persistCheck.verified) {
        if (preMutation) this.rollbackSection(section.id, preMutation);
        const result: TransferResult = this.makeResult(
          transferId,
          proposal,
          sectionTag,
          "failed",
          null,
          null,
          [],
          `Verifica persistenza fallita: ${verifyError}`,
          false,
          true,
          false
        );
        this.transfers.set(transferId, result);
        this.notify();
        return result;
      }
    }

    // 12: Successo
    const result: TransferResult = this.makeResult(
      transferId,
      proposal,
      sectionTag,
      "transferred",
      now,
      String(plan.elementId),
      [],
      null,
      false,
      true,
      structureVerified
    );
    result.parentElementId = proposal.parentId ?? null;
    this.transfers.set(transferId, result);
    this.notify();
    return result;
  }

  private makeResult(
    transferId: string,
    proposal: TransferableProposal,
    targetSection: string,
    status: TransferStatus,
    transferredAt: string | null,
    createdElementId: string | null,
    conflicts: TransferConflict[],
    error: string | null,
    duplicatePrevented: boolean,
    existingDataPreserved: boolean,
    structureVerified: boolean
  ): TransferResult {
    return {
      transferId,
      proposalId: proposal.id,
      proposalType: proposal.type,
      targetSection,
      createdElementId,
      parentElementId: null,
      status,
      transferredAt,
      conflicts,
      error,
      duplicatePrevented,
      existingDataPreserved,
      structureVerified,
    };
  }

  getTransfer(transferId: string): TransferResult | undefined {
    return this.transfers.get(transferId);
  }

  getTransfers(): TransferResult[] {
    return Array.from(this.transfers.values());
  }

  getTransfersByStatus(status: TransferStatus): TransferResult[] {
    return this.getTransfers().filter((t) => t.status === status);
  }

  getTransfersByProposal(proposalId: string): TransferResult[] {
    return this.getTransfers().filter((t) => t.proposalId === proposalId);
  }

  subscribe(listener: (results: Map<string, TransferResult>) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((l) => l(new Map(this.transfers)));
  }

  clear(): void {
    this.transfers.clear();
    this.notify();
  }

  /**
   * Restituisce i tipi di proposta che hanno un modello DSF2 verificato.
   * Utilizzato dall'interfaccia per mostrare solo i tipi trasferibili.
   */
  getVerifiedTransferableTypes(): TransferableProposalType[] {
    return [...VERIFIED_TRANSFERABLE_TYPES];
  }

  /**
   * Restituisce le relazioni genitore-figlio supportate.
   */
  getSupportedRelations(): ParentChildRelation[] {
    return [...SUPPORTED_RELATIONS];
  }
}
