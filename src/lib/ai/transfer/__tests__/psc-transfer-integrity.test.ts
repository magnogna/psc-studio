/**
 * Test per PscTransferService - integrità strutturale DSF2 (FASE 4F.3.1).
 *
 * Verifica che gli elementi trasferiti rispettino il modello DSF2 esistente:
 * - Attributi corretti (IdND, Tp, TpPrnt, IdPrnt, IsRoot, CountId)
 * - Relazioni genitore-figlio coerenti (risks.ts, insert.ts)
 * - Mutazione atomica con rollback
 * - Verifica struttura post-mutamento
 * - Serializzazione e ricaricamento compatibili
 *
 * Utilizza i fixture di test esistenti (dsf2-fixture.ts) e i servizi DSF2 reali.
 * Non utilizza chiamate di rete reali.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { closeFile, loadFile, getDoc, sectionByTag, exportFile } from "@/lib/dsf2/store";
import { parseDsf2, writeDsf2 } from "@/lib/dsf2/container";
import { PscTransferService } from "@/lib/ai/transfer/psc-transfer";
import { DSF2_TYPE_CODES, VERIFIED_TRANSFERABLE_TYPES } from "@/lib/ai/transfer/transfer-types";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";
import { sampleDsf2, sampleXml } from "@/test/dsf2-fixture";

vi.mock("idb-keyval", () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));

afterEach(async () => {
  await closeFile();
  vi.restoreAllMocks();
});

function makeApprovedProposal(
  type: "phase" | "risk",
  data: Record<string, unknown>,
  parentId?: string,
  parentTp?: string
): Proposal {
  return {
    id: `prop-${type}-${Date.now()}`,
    type,
    status: "approved",
    source: "ai",
    data: { ...data, parentId, parentTp },
    createdAt: "2026-01-01T00:00:00Z",
  } as unknown as Proposal;
}

function countElements(xml: string, tagName: string): number {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<wrap>${xml}</wrap>`, "application/xml");
  return doc.querySelectorAll(`${tagName}`).length;
}

function getElementAttr(xml: string, tagName: string, attr: string): string | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<wrap>${xml}</wrap>`, "application/xml");
  const el = doc.querySelector(tagName);
  return el ? el.getAttribute(attr) : null;
}

describe("DSF2 data model - type codes and sections", () => {
  it("DSF2_TYPE_CODES contiene i codici verificati dal fixture", () => {
    expect(DSF2_TYPE_CODES.phase).toBe("31");
    expect(DSF2_TYPE_CODES.risk).toBe("12");
    expect(DSF2_TYPE_CODES.worker).toBe("32");
  });

  it("VERIFIED_TRANSFERABLE_TYPES include solo phase e risk", () => {
    expect(VERIFIED_TRANSFERABLE_TYPES).toContain("phase");
    expect(VERIFIED_TRANSFERABLE_TYPES).toContain("risk");
    expect(VERIFIED_TRANSFERABLE_TYPES.length).toBe(2);
  });

  it("il fixture sampleXml contiene le sezioni attese", () => {
    const tags = sampleXml.map((xml) => {
      const m = /<([\w\-]+)/.exec(xml);
      return m?.[1] ?? "";
    });
    expect(tags).toContain("CollectionLavorazioni");
    expect(tags).toContain("CollectionRischi");
    expect(tags).toContain("CollectionLavoratori");
    expect(tags).toContain("CollectionComm");
  });
});

describe("PscTransferService - canTransfer con integrità DSF2", () => {
  it("consente trasferimento di proposta phase approvata", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase A" });
    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeNull();
  });

  it("consente trasferimento di proposta risk approvata", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", { name: "Rischio A" });
    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeNull();
  });

  it("rifiuta proposta non approvata", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase A" });
    (proposal as any).status = "pending";
    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("approved");
  });

  it("rifiuta tipo non verificato (measure)", () => {
    const service = new PscTransferService();
    const proposal = {
      id: "prop-m",
      type: "measure",
      status: "approved",
      source: "ai",
      data: { name: "Misura A" },
      createdAt: "2026-01-01T00:00:00Z",
    } as unknown as Proposal;
    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("non ha un modello DSF2 verificato");
  });

  it("rifiuta proposta con dati non validi (nome mancante)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", {} as any);
    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("name");
  });
});

describe("PscTransferService - trasferimento fase con relazione genitore", () => {
  it("trasferisce una fase con attributi DSF2 corretti", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", {
      name: "Fase trasferita",
      description: "Descrizione fase trasferita",
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    expect(result.targetSection).toBe("CollectionLavorazioni");
    expect(result.createdElementId).toBeDefined();
    expect(result.structureVerified).toBe(true);
    expect(result.existingDataPreserved).toBe(true);

    // Verifica che l'elemento sia leggibile nel documento
    const sec = sectionByTag("CollectionLavorazioni");
    expect(sec).toBeDefined();
    const root = sec ? getDoc(sec.id) : null;
    expect(root).toBeDefined();
    const el = root ? root.querySelector(`[IdND="${result.createdElementId}"]`) : null;
    expect(el).toBeDefined();
    expect(el?.getAttribute("Tp")).toBe("31");
    expect(el?.getAttribute("IsRoot")).toBe("false");
    expect(el?.getAttribute("Titolo")).toBe("Fase trasferita");
    expect(el?.getAttribute("DesAttivita")).toBe("Descrizione fase trasferita");
  });

  it("collega la fase alla cartella genitore se presente", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const folder = root
      ? root.querySelector('ItemLavorazione[IsCartella="true"]')
      : null;
    const folderId = folder ? folder.getAttribute("IdND") : undefined;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", {
      name: "Fase con genitore",
      parentId: folderId,
      parentTp: "31",
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    expect(result.parentElementId).toBe(folderId);
    const root2 = sec ? getDoc(sec.id) : null;
    const el = root2 ? root2.querySelector(`[IdND="${result.createdElementId}"]`) : null;
    expect(el?.getAttribute("IdPrnt")).toBe(folderId);
    expect(el?.getAttribute("TpPrnt")).toBe("31");
  });

  it("aggiorna CountId dopo l'inserimento", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const coll = root?.firstElementChild;
    const countIdBefore = coll ? Number(coll.getAttribute("CountId") ?? 0) : 0;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase CountId" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    const root2 = sec ? getDoc(sec.id) : null;
    const coll2 = root2?.firstElementChild;
    const countIdAfter = coll2 ? Number(coll2.getAttribute("CountId") ?? 0) : 0;
    expect(countIdAfter).toBeGreaterThanOrEqual(countIdBefore);
    expect(countIdAfter).toBeGreaterThanOrEqual(Number(result.createdElementId));
  });

  it("il trasferimento sopravvive alla serializzazione e ricaricamento", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase serializzabile" });
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");

    // Esporta e riimporta il documento
    const exported = exportFile();
    const reparsed = parseDsf2(exported);

    const sec = reparsed.sections.find((s) => s.rootTag === "CollectionLavorazioni");
    expect(sec).toBeDefined();
    expect(sec?.originalXml).toContain("Fase serializzabile");
    expect(sec?.originalXml).toContain(result.createdElementId);
  });

  it("rifiuta trasferimento di fase con genitore inesistente", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", {
      name: "Fase genitore inesistente",
      parentId: "99999",
      parentTp: "31",
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("failed");
    expect(result.error).toContain("genitore");
    expect(result.createdElementId).toBeNull();
  });

  it("rileva duplicato: stesso titolo e stesso genitore", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal1 = makeApprovedProposal("phase", {
      name: "Fase Duplicata",
    });
    const result1 = service.transferProposal(proposal1);
    expect(result1.status).toBe("transferred");

    // Trova l'ID del genitore usato per il primo trasferimento
    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const el = root ? root.querySelector(`[IdND="${result1.createdElementId}"]`) : null;
    const parentId = el ? el.getAttribute("IdPrnt") : undefined;
    const parentTp = el ? el.getAttribute("TpPrnt") : undefined;

    // Secondo trasferimento con stesso titolo e stesso genitore
    const proposal2 = makeApprovedProposal("phase", {
      name: "Fase Duplicata",
      parentId,
      parentTp,
    });
    const result2 = service.transferProposal(proposal2);

    expect(result2.status).toBe("conflict");
    expect(result2.duplicatePrevented).toBe(true);
    expect(result2.createdElementId).toBeNull();
  });
});

describe("PscTransferService - trasferimento rischio con relazione genitore", () => {
  it("trasferisce un rischio collegato a una fase come genitore", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    // Trova una fase esistente da usare come genitore del rischio
    const lavSection = sectionByTag("CollectionLavorazioni");
    const lavRoot = lavSection ? getDoc(lavSection.id) : null;
    const phase = lavRoot
      ? lavRoot.querySelector('ItemLavorazione[IsCartella!="true"][IsRoot!="true"]')
      : null;
    const phaseId = phase ? phase.getAttribute("IdND") : undefined;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", {
      name: "Rischio collegato",
      description: "Descrizione rischio",
      probability: 2,
      severity: 3,
      parentId: phaseId,
      parentTp: "31",
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    expect(result.targetSection).toBe("CollectionRischi");
    expect(result.createdElementId).toBeDefined();
    expect(result.structureVerified).toBe(true);

    const rischiSection = sectionByTag("CollectionRischi");
    const rischiRoot = rischiSection ? getDoc(rischiSection.id) : null;
    const el = rischiRoot ? rischiRoot.querySelector(`[IdND="${result.createdElementId}"]`) : null;
    expect(el).toBeDefined();
    expect(el?.getAttribute("Tp")).toBe("12");
    expect(el?.getAttribute("IdPrnt")).toBe(phaseId);
    expect(el?.getAttribute("TpPrnt")).toBe("31");
    expect(el?.getAttribute("DannoPro")).toBe("2");
    expect(el?.getAttribute("DannoEnt")).toBe("3");
  });

  it("rischio sopravvive alla serializzazione e ricaricamento", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", {
      name: "Rischio serializzabile",
      parentTp: "31",
    });
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");

    const exported = exportFile();
    const reparsed = parseDsf2(exported);

    const sec = reparsed.sections.find((s) => s.rootTag === "CollectionRischi");
    expect(sec).toBeDefined();
    expect(sec?.originalXml).toContain("Rischio serializzabile");
  });

  it("rifiuta rischio con tipo genitore non corrispondente", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", {
      name: "Rischio tp errato",
      parentId: "2", // IdND=2 è una cartella con Tp="31", ma dichiariamo TpPrnt="32"
      parentTp: "32",
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("failed");
    expect(result.error).toContain("non corrisponde");
  });
});

describe("PscTransferService - preservazione dati esistenti", () => {
  it("non sovrascrive elementi esistenti durante il trasferimento", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const existingItems = root
      ? root.querySelectorAll("ItemLavorazione")
      : [];
    const countBefore = existingItems.length;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Nuova fase" });
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");

    const root2 = sec ? getDoc(sec.id) : null;
    const itemsAfter = root2 ? root2.querySelectorAll("ItemLavorazione") : [];
    expect(itemsAfter.length).toBe(countBefore + 1);

    // Verifica che gli elementi esistenti abbiano gli stessi attributi
    const firstExisting = root2 ? root2.querySelector('ItemLavorazione[IdND="2"]') : null;
    expect(firstExisting?.getAttribute("Titolo")).toBe("Cartella sintetica");
  });

  it("il documento esportato mantiene tutte le sezioni non modificate", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase preservazione" });
    service.transferProposal(proposal);

    const exported = exportFile();
    const reparsed = parseDsf2(exported);

    // Tutte le sezioni originali devono essere presenti
    const originalTags = sampleXml.map((xml) => {
      const m = /<([\w\-]+)/.exec(xml);
      return m?.[1] ?? "";
    });
    const reparsedTags = reparsed.sections.map((s) => s.rootTag);
    for (const tag of originalTags) {
      expect(reparsedTags).toContain(tag);
    }
  });
});

describe("PscTransferService - idempotenza e ripetizione", () => {
  it("stesso trasferimento ripetuto non crea duplicati", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase idempotente" });

    const result1 = service.transferProposal(proposal);
    expect(result1.status).toBe("transferred");

    const result2 = service.transferProposal(proposal);
    expect(result2.status).toBe("conflict");
    expect(result2.duplicatePrevented).toBe(true);

    // Il documento deve avere esattamente un elemento con quel titolo
    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const items = root
      ? root.querySelectorAll('ItemLavorazione[Titolo="Fase idempotente"]')
      : [];
    expect(items.length).toBe(1);
  });

  it("trasferimento dopo fallimento precedente non lascia strutture parziali", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();

    // Primo tentativo: genitore inesistente -> fallisce
    const failedProposal = makeApprovedProposal("phase", {
      name: "Fase fallita",
      parentId: "99999",
      parentTp: "31",
    });
    const failedResult = service.transferProposal(failedProposal);
    expect(failedResult.status).toBe("failed");

    // Secondo tentativo: valido -> deve riuscire
    const okProposal = makeApprovedProposal("phase", { name: "Fase dopo fallimento" });
    const okResult = service.transferProposal(okProposal);
    expect(okResult.status).toBe("transferred");

    // Il documento non deve contenere tracce del tentativo fallito
    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const failedEl = root ? root.querySelector('[Titolo="Fase fallita"]') : null;
    expect(failedEl).toBeNull();
  });
});

describe("PscTransferService - gestione errori e rollback", () => {
  it("fallimento di mutate non lascia il documento inconsistente", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const before = exportFile();

    // Simula un fallimento di DOM durante il mutamento
    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    if (root) {
      const spy = vi.spyOn(root, "appendChild").mockImplementationOnce(() => {
        throw new Error("DOM failure simulato");
      });
      const proposal = makeApprovedProposal("phase", { name: "Fase rollback" });
      const result = service.transferProposal(proposal);
      expect(result.status).toBe("failed");
      spy.mockRestore();
    }

    const after = exportFile();
    expect(after).toEqual(before);
  });

  it("sezione di destinazione mancante restituisce errore", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase sezione mancante" });

    // Carica un documento senza CollectionLavorazioni
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");
    closeFile();

    // Ora carica un documento sintetico senza la sezione
    const syntheticRaw = sampleDsf2([
      sampleXml[0], // CollectionComm
      sampleXml[3], // CollectionRischi
      sampleXml[4], // GanttLavorazioni
    ]);
    loadFile(syntheticRaw, "nostruttura.dsf2");

    const result = service.transferProposal(proposal);
    expect(result.status).toBe("failed");
    expect(result.error).toContain("non trovata");
  });

  it("restituisce risultato dettagliato per ogni trasferimento", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase dettagliato" });
    const result = service.transferProposal(proposal);

    expect(result.transferId).toBeDefined();
    expect(result.proposalId).toBe(proposal.id);
    expect(result.proposalType).toBe("phase");
    expect(result.transferredAt).toBeDefined();
    expect(Array.isArray(result.conflicts)).toBe(true);
    expect(result.conflicts.length).toBe(0);
    expect(result.error).toBeNull();
  });

  it("recupera trasferimenti per stato e per proposta", () => {
    const raw = sampleDsf2();
    loadFile(raw, "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase recupero" });
    const result = service.transferProposal(proposal);

    const byId = service.getTransfer(result.transferId);
    expect(byId).toEqual(result);

    const byProposal = service.getTransfersByProposal(proposal.id);
    expect(byProposal.length).toBe(1);
    expect(byProposal[0].transferId).toBe(result.transferId);

    const transferred = service.getTransfersByStatus("transferred");
    expect(transferred.length).toBe(1);
  });
});

describe("PscTransferService - tipi non verificati", () => {
  it("measure non è trasferibile (nessun modello DSF2 verificato)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("measure" as any, { name: "Misura A" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("non ha un modello DSF2 verificato");
  });

  it("equipment non è trasferibile (nessun modello DSF2 verificato)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("equipment" as any, { name: "Attrezzatura A" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("non ha un modello DSF2 verificato");
  });

  it("interference non è trasferibile (nessun modello DSF2 verificato)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("interference" as any, { name: "Interferenza A" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("non ha un modello DSF2 verificato");
  });

  it("getVerifiedTransferableTypes restituisce solo phase e risk", () => {
    const service = new PscTransferService();
    const types = service.getVerifiedTransferableTypes();
    expect(types).toEqual(["phase", "risk"]);
  });
});
