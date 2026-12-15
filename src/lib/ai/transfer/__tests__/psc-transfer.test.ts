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
 *
 * Non utilizza chiamate di rete reali. Mock del DSF2 store.
 */

import { describe, beforeEach, afterEach, it, expect, vi } from "vitest";
import { PscTransferService } from "@/lib/ai/transfer/psc-transfer";
import type { Proposal } from "@/lib/ai/proposals/proposal-types";
import type { TransferResult } from "@/lib/ai/transfer/transfer-types";

// Mock document per consentire document.createElement nel servizio di trasferimento
Object.defineProperty(globalThis, "document", {
  writable: true,
  value: {
    createElement: (tag: string) => ({
      setAttribute: () => {},
      getAttribute: () => null,
      appendChild: () => {},
      children: [],
    }),
  },
});

// Mock del DSF2 store
const mockGetDoc = vi.fn();
const mockMutate = vi.fn();
const mockSectionByTag = vi.fn();

vi.mock("@/lib/dsf2/store", () => ({
  getDoc: (...args: any[]) => mockGetDoc(...args),
  mutate: (...args: any[]) => mockMutate(...args),
  sectionByTag: (...args: any[]) => mockSectionByTag(...args),
}));

function makeProposal(overrides: Partial<Proposal> = {}): Proposal {
  return {
    id: "prop-test",
    type: "phase",
    status: "approved",
    source: "ai",
    data: { name: "Fase di prova", description: "Descrizione fase" },
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function mockSection(id: number, rootTag: string): any {
  return { id, rootTag };
}

function mockElementWithTitle(title: string): any {
  return {
    querySelectorAll: () => [mockElementWithTitle(title)],
    firstElementChild: null,
    appendChild: () => {},
    setAttribute: () => {},
    getAttribute: (attr: string) => (attr === "Titolo" ? title : null),
    children: [],
  };
}

function mockEmptyElement(): any {
  return {
    querySelectorAll: () => [],
    firstElementChild: null,
    appendChild: () => {},
    setAttribute: () => {},
    getAttribute: () => null,
    children: [],
  };
}

describe("PscTransferService - canTransfer", () => {
  beforeEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  afterEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  it("consente trasferimento di proposta approvata", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ status: "approved", type: "phase" });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeNull();
  });

  it("rifiuta trasferimento se proposta non è approvata", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ status: "pending" });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("approved");
  });

  it("rifiuta trasferimento se proposta è già stata rifiutata", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ status: "rejected" });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
  });

  it("rifiuta trasferimento se proposta è modified", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ status: "modified" });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("approved");
  });

  it("rifiuta trasferimento se tipo proposta non supportato", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ type: "unsupported-type" as any });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("non trasferibile");
  });

  it("rifiuta trasferimento se dati proposta non validi (nome mancante)", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ data: {} as any });

    const result = service.canTransfer(proposal);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("name");
  });
});

describe("PscTransferService - detectConflicts", () => {
  beforeEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  afterEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  it("nessun conflitto se sezione non esiste", () => {
    mockSectionByTag.mockReturnValue(undefined);
    const service = new PscTransferService();
    const proposal = makeProposal({ type: "phase" });

    const conflicts = service.detectConflicts(proposal);
    expect(conflicts).toEqual([]);
  });

  it("nessun conflitto se nessun elemento esistente con stesso titolo", () => {
    mockGetDoc.mockReturnValue(mockEmptyElement());
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));

    const service = new PscTransferService();
    const proposal = makeProposal({ type: "phase", data: { name: "Nuova Fase" } });

    const conflicts = service.detectConflicts(proposal);
    expect(conflicts).toEqual([]);
  });

  it("rilevato conflitto se elemento esistente con stesso titolo", () => {
    mockGetDoc.mockReturnValue(mockElementWithTitle("Fase Esistente"));
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));

    const service = new PscTransferService();
    const proposal = makeProposal({
      type: "phase",
      data: { name: "Fase Esistente" },
    });

    const conflicts = service.detectConflicts(proposal);
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].field).toBe("name");
    expect(conflicts[0].proposedValue).toBe("Fase Esistente");
  });
});

describe("PscTransferService - transferProposal", () => {
  beforeEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  afterEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  it("trasferisce proposta approvata con successo", () => {
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));
    mockGetDoc.mockReturnValue(mockEmptyElement());
    mockMutate.mockImplementation((id: number, fn: () => void) => {
      fn();
    });

    const service = new PscTransferService();
    const proposal = makeProposal({ status: "approved", type: "phase" });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    expect(result.proposalId).toBe(proposal.id);
    expect(result.targetSection).toBe("CollectionLavorazioni");
    expect(result.transferredAt).toBeDefined();
    expect(result.error).toBeNull();
    expect(result.duplicatePrevented).toBe(false);
    expect(result.existingDataPreserved).toBe(true);
    expect(mockMutate).toHaveBeenCalledWith(1, expect.any(Function));
  });

  it("rifiuta trasferimento se proposta non approvata", () => {
    const service = new PscTransferService();
    const proposal = makeProposal({ status: "pending" });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("rejected");
    expect(result.error).toContain("approved");
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("blocca trasferimento se conflitto rilevato e duplicati prevenuti", () => {
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));
    mockGetDoc.mockReturnValue(mockElementWithTitle("Fase Duplicata"));

    const service = new PscTransferService();
    const proposal = makeProposal({
      status: "approved",
      type: "phase",
      data: { name: "Fase Duplicata" },
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("conflict");
    expect(result.duplicatePrevented).toBe(true);
    expect(result.error).toContain("conflitto");
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("fallisce se sezione di destinazione non trovata", () => {
    mockSectionByTag.mockReturnValue(undefined);

    const service = new PscTransferService();
    const proposal = makeProposal({ status: "approved", type: "phase" });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("failed");
    expect(result.error).toContain("non trovata");
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("usa mutate per persistere (non sovrascrive l'intera sezione)", () => {
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));
    mockGetDoc.mockReturnValue(mockEmptyElement());
    mockMutate.mockImplementation((id: number, fn: () => void) => {
      fn();
    });

    const service = new PscTransferService();
    const proposal = makeProposal({ status: "approved", type: "phase" });

    service.transferProposal(proposal);

    expect(mockMutate).toHaveBeenCalledWith(1, expect.any(Function));
  });

  it("accetta trasferimento duplicato se preventDuplicates è disabilitato", () => {
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));
    mockGetDoc.mockReturnValue(mockElementWithTitle("Fase Duplicata"));
    mockMutate.mockImplementation((id: number, fn: () => void) => {
      fn();
    });

    const service = new PscTransferService({ preventDuplicates: false });
    const proposal = makeProposal({
      status: "approved",
      type: "phase",
      data: { name: "Fase Duplicata" },
    });

    const result = service.transferProposal(proposal);

    expect(result.status).toBe("transferred");
    expect(result.duplicatePrevented).toBe(false);
    expect(mockMutate).toHaveBeenCalled();
  });
});

describe("PscTransferService - gestione risultati", () => {
  beforeEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  afterEach(() => {
    mockGetDoc.mockReset();
    mockMutate.mockReset();
    mockSectionByTag.mockReset();
  });

  it("restituisce risultato per ID trasferimento", () => {
    const service = new PscTransferService();
    const result: TransferResult = {
      transferId: "transfer-1",
      proposalId: "prop-1",
      proposalType: "phase",
      targetSection: "CollectionLavorazioni",
      status: "transferred",
      transferredAt: "2026-01-01T00:00:00Z",
      conflicts: [],
      error: null,
      duplicatePrevented: false,
      existingDataPreserved: true,
    };
    (service as any).transfers.set("transfer-1", result);

    expect(service.getTransfer("transfer-1")).toEqual(result);
    expect(service.getTransfer("inesistente")).toBeUndefined();
  });

  it("restituisce trasferimenti filtrati per stato", () => {
    const service = new PscTransferService();
    const r1: TransferResult = {
      transferId: "t1",
      proposalId: "p1",
      proposalType: "phase",
      targetSection: "CollectionLavorazioni",
      status: "transferred",
      transferredAt: "2026-01-01T00:00:00Z",
      conflicts: [],
      error: null,
      duplicatePrevented: false,
      existingDataPreserved: true,
    };
    const r2: TransferResult = {
      transferId: "t2",
      proposalId: "p2",
      proposalType: "risk",
      targetSection: "CollectionRischi",
      status: "failed",
      transferredAt: null,
      conflicts: [],
      error: "Sezione non trovata",
      duplicatePrevented: false,
      existingDataPreserved: true,
    };
    (service as any).transfers.set("t1", r1);
    (service as any).transfers.set("t2", r2);

    expect(service.getTransfers().length).toBe(2);
    expect(service.getTransfersByStatus("transferred").length).toBe(1);
    expect(service.getTransfersByStatus("failed").length).toBe(1);
    expect(service.getTransfersByProposal("p1").length).toBe(1);
  });

  it("notifica i listener dopo un trasferimento", () => {
    mockSectionByTag.mockReturnValue(mockSection(1, "CollectionLavorazioni"));
    mockGetDoc.mockReturnValue(mockEmptyElement());
    mockMutate.mockImplementation((id: number, fn: () => void) => {
      fn();
    });

    const service = new PscTransferService();
    const listener = vi.fn();
    service.subscribe(listener);

    const proposal = makeProposal({ status: "approved", type: "phase" });
    service.transferProposal(proposal);

    expect(listener).toHaveBeenCalled();
  });
});
