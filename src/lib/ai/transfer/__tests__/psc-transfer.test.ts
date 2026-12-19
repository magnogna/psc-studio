/**
 * Test per PscTransferService - trasferimento proposte approvate nel PSC (FASE 4F.3).
 *
 * Verifica:
 * - Trasferimento proposta approvata
 * - Rifiuto trasferimento se proposta non approvata
 * - Rilevamento conflitti/duplicati
 * - Prevenzione duplicati
 * - Validazione dati proposta
 * - Sezione di destinazione non trovata
 * - Stato esistente del progetto preservato
 * - Sopravvivenza alla serializzazione e ricaricamento DSF2
 *
 * Non utilizza chiamate di rete reali. Utilizza il DSF2 store reale con fixture sintetiche.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { PscTransferService } from "@/lib/ai/transfer/psc-transfer";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";
import type { TransferResult } from "@/lib/ai/transfer/transfer-types";
import {
  closeFile,
  loadFile,
  getDoc,
  sectionByTag,
  exportFile,
} from "@/lib/dsf2/store";
import { parseDsf2 } from "@/lib/dsf2/container";
import { ganttRows } from "@/lib/dsf2/gantt";
import { riskRows } from "@/lib/dsf2/risks";
import { sampleDsf2, sampleXml, syntheticDsf2 } from "@/test/dsf2-fixture";

vi.mock("idb-keyval", () => ({
  get: vi.fn(),
  set: vi.fn().mockResolvedValue(undefined),
  del: vi.fn().mockResolvedValue(undefined),
}));

afterEach(async () => {
  try {
    await closeFile();
  } catch {
    // Ignore close errors - state may already be clean
  }
  vi.restoreAllMocks();
});

beforeEach(async () => {
  try {
    await closeFile();
  } catch {
    // Ignore close errors - state may already be clean
  }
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
    data,
    createdAt: "2026-01-01T00:00:00Z",
    parentId,
    parentTp,
  } as unknown as Proposal;
}

// Helper: ensure a clean DSF2 document is loaded before each test
async function loadTestDoc(xmls: string[] = sampleDsf2()) {
  try {
    await closeFile();
  } catch {
    // Ignore close errors - state may already be clean
  }
  return loadFile(xmls, "test.dsf2");
}

describe("PscTransferService - canTransfer", () => {
  it("consente trasferimento di proposta approvata", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase di prova" });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeNull();
  });

  it("rifiuta trasferimento se proposta non è approvata", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase" });
    (proposal as any).status = "pending";

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("approved");
  });

  it("rifiuta trasferimento se proposta è già stata rifiutata", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase" });
    (proposal as any).status = "rejected";

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
  });

  it("rifiuta trasferimento se proposta è modified", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase" });
    (proposal as any).status = "modified";

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("approved");
  });

  it("rifiuta trasferimento se tipo proposta non supportato", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("unsupported-type" as any, { name: "X" });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("non trasferibile");
  });

  it("rifiuta trasferimento se dati proposta non validi (nome mancante)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", {} as any);

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("name");
  });
});

describe("PscTransferService - trasferimento fase con relazione genitore", () => {
  it("trasferisce una fase con attributi DSF2 corretti", () => {
    loadFile(sampleDsf2(), "test.dsf2");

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
    loadFile(sampleDsf2(), "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const folder = root
      ? Array.from(root.querySelectorAll("ItemLavorazione")).find(
          (el) => el.getAttribute("IsCartella") === "true"
        )
      : null;
    const folderId = folder ? folder.getAttribute("IdND") : undefined;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase con genitore" }, folderId, "31");

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    expect(result.parentElementId).toBe(folderId);
    const root2 = sec ? getDoc(sec.id) : null;
    const el = root2 ? root2.querySelector(`[IdND="${result.createdElementId}"]`) : null;
    expect(el?.getAttribute("IdPrnt")).toBe(folderId);
    expect(el?.getAttribute("TpPrnt")).toBe("31");
  });

  it("aggiorna CountId dopo l'inserimento", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const coll = root ? (root.firstElementChild ?? root) : null;
    const countIdBefore = coll ? Number(coll.getAttribute("CountId") ?? 0) : 0;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase CountId" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    const root2 = sec ? getDoc(sec.id) : null;
    const coll2 = root2 ? (root2.firstElementChild ?? root2) : null;
    const countIdAfter = coll2 ? Number(coll2.getAttribute("CountId") ?? 0) : 0;
    expect(countIdAfter).toBeGreaterThanOrEqual(countIdBefore);
    expect(countIdAfter).toBeGreaterThanOrEqual(Number(result.createdElementId));
  });

  it("il trasferimento sopravvive alla serializzazione e ricaricamento", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase serializzabile" });
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");

    const exported = exportFile();
    const reparsed = parseDsf2(exported);

    const sec = reparsed.sections.find((s) => s.rootTag === "CollectionLavorazioni");
    expect(sec).toBeDefined();
    expect(sec?.originalXml).toContain("Fase serializzabile");
    expect(sec?.originalXml).toContain(result.createdElementId);
  });

  it("rifiuta trasferimento di fase con genitore inesistente", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase genitore inesistente" }, "999999999", "31");

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("failed");
    expect(result.error).toContain("genitore");
    expect(result.createdElementId).toBeNull();
  });

  it("rileva duplicato: stesso titolo e stesso genitore", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const rootItem = root
      ? root.querySelector('ItemLavorazione[IsRoot="true"]')
      : null;
    const rootId = rootItem ? rootItem.getAttribute("IdND") : undefined;
    const rootTp = rootItem ? rootItem.getAttribute("Tp") : undefined;

    const proposal1 = makeApprovedProposal("phase", { name: "Fase Duplicata" }, rootId, rootTp);
    const result1 = service.transferProposal(proposal1);
    expect(result1.status).toBe("transferred");

    const proposal2 = makeApprovedProposal("phase", { name: "Fase Duplicata" }, rootId, rootTp);
    const result2 = service.transferProposal(proposal2);

    expect(result2.status).toBe("conflict");
    expect(result2.duplicatePrevented).toBe(true);
    expect(result2.createdElementId).toBeNull();
  });
});

describe("PscTransferService - trasferimento rischio con relazione genitore", () => {
  it("trasferisce un rischio collegato a una fase come genitore", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const lavSection = sectionByTag("CollectionLavorazioni");
    const lavRoot = lavSection ? getDoc(lavSection.id) : null;
    // Trova una fase (non root, non cartella)
    const phase = lavRoot
      ? Array.from(lavRoot.querySelectorAll("ItemLavorazione")).find(
          (el) =>
            el.getAttribute("IsRoot") !== "true" &&
            el.getAttribute("IsCartella") !== "true"
        )
      : null;
    const phaseId = phase ? phase.getAttribute("IdND") : undefined;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", {
      name: "Rischio collegato",
      description: "Descrizione rischio",
      probability: 2,
      severity: 3,
    }, phaseId, "31");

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
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", { name: "Rischio serializzabile" }, undefined, "31");
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");

    const exported = exportFile();
    const reparsed = parseDsf2(exported);

    const sec = reparsed.sections.find((s) => s.rootTag === "CollectionRischi");
    expect(sec).toBeDefined();
    expect(sec?.originalXml).toContain("Rischio serializzabile");
  });

  it("rifiuta rischio con tipo genitore non corrispondente", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("risk", { name: "Rischio tp errato" }, "3", "32");

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("failed");
    expect(result.error).toContain("non corrisponde");
  });
});

describe("PscTransferService - preservazione dati esistenti", () => {
  it("non sovrascrive elementi esistenti durante il trasferimento", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const existingItems = root ? root.querySelectorAll("ItemLavorazione") : [];
    const countBefore = existingItems.length;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Nuova fase" });
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");

    const root2 = sec ? getDoc(sec.id) : null;
    const itemsAfter = root2 ? root2.querySelectorAll("ItemLavorazione") : [];
    expect(itemsAfter.length).toBe(countBefore + 1);

    const firstExisting = root2 ? root2.querySelector('ItemLavorazione[IdND="2"]') : null;
    expect(firstExisting?.getAttribute("Titolo")).toBe("Cartella sintetica");
  });

  it("il documento esportato mantiene tutte le sezioni non modificate", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase preservazione" });
    service.transferProposal(proposal);

    const exported = exportFile();
    const reparsed = parseDsf2(exported);

    const originalTags = parseDsf2(sampleDsf2()).sections.map((s) => s.rootTag);
    const reparsedTags = reparsed.sections.map((s) => s.rootTag);
    for (const tag of originalTags) {
      expect(reparsedTags).toContain(tag);
    }
  });
});

describe("PscTransferService - idempotenza e ripetizione", () => {
  it("stesso trasferimento ripetuto non crea duplicati", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase idempotente" }, "1", "31");

    const result1 = service.transferProposal(proposal);
    expect(result1.status).toBe("transferred");

    const result2 = service.transferProposal(proposal);
    expect(result2.status).toBe("conflict");
    expect(result2.duplicatePrevented).toBe(true);

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const items = root
      ? root.querySelectorAll('ItemLavorazione[Titolo="Fase idempotente"]')
      : [];
    expect(items.length).toBe(1);
  });

  it("trasferimento dopo fallimento precedente non lascia strutture parziali", () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const service = new PscTransferService();

    const failedProposal = makeApprovedProposal("phase", { name: "Fase fallita" }, "999999999", "31");
    const failedResult = service.transferProposal(failedProposal);
    expect(failedResult.status).toBe("failed");

    const okProposal = makeApprovedProposal("phase", { name: "Fase dopo fallimento" });
    const okResult = service.transferProposal(okProposal);
    expect(okResult.status).toBe("transferred");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const failedEl = root ? root.querySelector('[Titolo="Fase fallita"]') : null;
    expect(failedEl).toBeNull();
  });
});

describe("PscTransferService - gestione errori e rollback", () => {
  it("sezione di destinazione mancante restituisce errore", async () => {
    await closeFile();
    // sampleDsf2 ignora l'argomento e restituisce sempre il fixture completo;
    // usa syntheticDsf2 direttamente per costruire un documento senza CollectionLavorazioni.
    const syntheticRaw = syntheticDsf2([
      sampleXml[0], // CollectionComm
      sampleXml[3], // CollectionRischi
      sampleXml[4], // GanttLavorazioni
    ]);
    loadFile(syntheticRaw, "nostruttura.dsf2");

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", { name: "Fase sezione mancante" });

    const result = service.transferProposal(proposal);
    expect(result.status).toBe("failed");
    expect(result.error).toContain("non trovata");
  });

  it("restituisce risultato dettagliato per ogni trasferimento", () => {
    loadFile(sampleDsf2(), "test.dsf2");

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
    loadFile(sampleDsf2(), "test.dsf2");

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

describe("PscTransferService - ricaricamento completo del progetto e visibilità ai consumer", () => {
  it("la fase trasferita sopravvive a esportazione, parsing e ricaricamento completo del progetto", async () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const sec = sectionByTag("CollectionLavorazioni");
    const root = sec ? getDoc(sec.id) : null;
    const coll = root ? (root.firstElementChild ?? root) : null;
    const countIdBefore = coll ? Number(coll.getAttribute("CountId") ?? 0) : 0;
    const existingCount = root ? root.querySelectorAll("ItemLavorazione").length : 0;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal("phase", {
      name: "Fase reload",
      description: "Descrizione reload",
    });
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");
    expect(result.structureVerified).toBe(true);

    // Round-trip DSF2: esporta, riparsa e verifica che l'elemento sia presente nella sezione ricaricata.
    const exported = exportFile();
    const reparsed = parseDsf2(exported);
    const secRep = reparsed.sections.find((s) => s.rootTag === "CollectionLavorazioni");
    expect(secRep).toBeDefined();
    expect(secRep?.originalXml).toContain("Fase reload");
    expect(secRep?.originalXml).toContain(result.createdElementId);

    // Ricaricamento COMPLETO del progetto (loadFile sostituisce il documento aperto).
    await closeFile();
    loadFile(exported, "reloaded.dsf2");

    // Consumer dell'applicazione: ganttRows legge le fasi da CollectionLavorazioni usando lo store.
    const gantt = ganttRows();
    expect(gantt).toBeDefined();
    const reloadedPhase = gantt?.rows.find((r) => r.title === "Fase reload");
    expect(reloadedPhase).toBeDefined();

    // Verifica diretta tramite lo store (stessa strada usata dai consumer).
    const sec2 = sectionByTag("CollectionLavorazioni");
    const root2 = sec2 ? getDoc(sec2.id) : null;
    const el = root2 ? root2.querySelector(`[IdND="${result.createdElementId}"]`) : null;
    expect(el).toBeDefined();
    expect(el?.getAttribute("Tp")).toBe("31");
    expect(el?.getAttribute("IsRoot")).toBe("false");
    expect(el?.getAttribute("Titolo")).toBe("Fase reload");
    expect(el?.getAttribute("DesAttivita")).toBe("Descrizione reload");

    // CountId consistente dopo il ricaricamento.
    const coll2 = root2 ? (root2.firstElementChild ?? root2) : null;
    const countIdAfter = coll2 ? Number(coll2.getAttribute("CountId") ?? 0) : 0;
    expect(countIdAfter).toBeGreaterThanOrEqual(countIdBefore);
    expect(countIdAfter).toBeGreaterThanOrEqual(Number(result.createdElementId));

    // I dati esistenti del progetto restano intatti: gli elementi originali più la fase nuova.
    const itemsAfter = root2 ? root2.querySelectorAll("ItemLavorazione") : [];
    expect(itemsAfter.length).toBe(existingCount + 1);
    const cartella = root2 ? root2.querySelector('ItemLavorazione[IdND="2"]') : null;
    expect(cartella?.getAttribute("Titolo")).toBe("Cartella sintetica");
  });

  it("il rischio trasferito sopravvive a esportazione, parsing e ricaricamento completo del progetto", async () => {
    loadFile(sampleDsf2(), "test.dsf2");

    const lavSection = sectionByTag("CollectionLavorazioni");
    const lavRoot = lavSection ? getDoc(lavSection.id) : null;
    const phase = lavRoot
      ? Array.from(lavRoot.querySelectorAll("ItemLavorazione")).find(
          (el) =>
            el.getAttribute("IsRoot") !== "true" &&
            el.getAttribute("IsCartella") !== "true"
        )
      : null;
    const phaseId = phase ? phase.getAttribute("IdND") : undefined;

    const service = new PscTransferService();
    const proposal = makeApprovedProposal(
      "risk",
      { name: "Rischio reload", description: "Descrizione rischio", probability: 2, severity: 3 },
      phaseId,
      "31"
    );
    const result = service.transferProposal(proposal);
    expect(result.status).toBe("transferred");
    expect(result.structureVerified).toBe(true);

    const exported = exportFile();
    const reparsed = parseDsf2(exported);
    const secRep = reparsed.sections.find((s) => s.rootTag === "CollectionRischi");
    expect(secRep).toBeDefined();
    expect(secRep?.originalXml).toContain("Rischio reload");
    expect(secRep?.originalXml).toContain(result.createdElementId);

    await closeFile();
    loadFile(exported, "reloaded.dsf2");

    // Consumer dell'applicazione: riskRows legge i rischi e risolve il percorso genitore dopo il reload.
    const rows = riskRows();
    expect(rows).toBeDefined();
    const reloadedRisk = rows?.rows.find((r) => r.title === "Rischio reload");
    expect(reloadedRisk).toBeDefined();
    // Il percorso del consumatore risale fino alla fase genitore trasferita.
    expect(reloadedRisk?.path).toContain("Fase sintetica");

    const sec2 = sectionByTag("CollectionRischi");
    const root2 = sec2 ? getDoc(sec2.id) : null;
    const el = root2 ? root2.querySelector(`[IdND="${result.createdElementId}"]`) : null;
    expect(el).toBeDefined();
    expect(el?.getAttribute("Tp")).toBe("12");
    expect(el?.getAttribute("IdPrnt")).toBe(phaseId);
    expect(el?.getAttribute("TpPrnt")).toBe("31");
    expect(el?.getAttribute("DannoPro")).toBe("2");
    expect(el?.getAttribute("DannoEnt")).toBe("3");

    const coll2 = root2 ? (root2.firstElementChild ?? root2) : null;
    const countIdAfter = coll2 ? Number(coll2.getAttribute("CountId") ?? 0) : 0;
    expect(countIdAfter).toBeGreaterThanOrEqual(3);

    // Il rischio esistente del progetto resta intatto.
    const esistente = root2 ? root2.querySelector('ItemRischio[IdND="2"]') : null;
    expect(esistente?.getAttribute("Titolo")).toBe("Rischio sintetico");
  });
});

describe("PscTransferService - tipi non verificati", () => {
  it("measure non è trasferibile (nessun modello DSF2 verificato)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("measure" as any, { name: "Misura A" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("non trasferibile");
  });

  it("equipment non è trasferibile (nessun modello DSF2 verificato)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("equipment" as any, { name: "Attrezzatura A" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("non trasferibile");
  });

  it("interference non è trasferibile (nessun modello DSF2 verificato)", () => {
    const service = new PscTransferService();
    const proposal = makeApprovedProposal("interference" as any, { name: "Interferenza A" });
    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("non trasferibile");
  });

  it("getVerifiedTransferableTypes restituisce solo phase e risk", () => {
    const service = new PscTransferService();
    const types = service.getVerifiedTransferableTypes();
    expect(types).toEqual(["phase", "risk"]);
  });
});
