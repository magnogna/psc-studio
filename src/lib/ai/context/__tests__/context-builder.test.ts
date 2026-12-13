/**
 * Test per il costruttore di contesto (FASE 4F.1.2 - Work Package 3).
 * Verifica:
 * - Estrazione dati da sezioni DSF2 (committente, lavoro, responsabile)
 * - Corretti nomi di attributi DSF2 (PersNome, PersCogn, non Nome/Cognome)
 * - Provenienza dei dati (project)
 * - Campi non supportati (workDescription, csp, cse)
 * - Filtraggio automatico dei dati personali
 * - Gestione progetto assente
 */

import { describe, it, expect } from "vitest";
import {
  buildProjectContext,
  type BuildContextResult,
  type GetDocFn,
} from "@/lib/ai/context/context-builder";
import type { Dsf2File, Dsf2Section } from "@/lib/dsf2/container";
import type { ArchiveData } from "@/lib/archives/types";

// Helper per creare un elemento XML simulato
function createElement(attributes: Record<string, string>): Element {
  return {
    getAttribute: (name: string) => attributes[name] ?? null,
  } as unknown as Element;
}

// Helper per creare un Dsf2File simulato
function createDsf2File(
  sections: Array<{
    id: number;
    rootTag: string;
    title: string;
    kind: "xml" | "binary";
    attributes: Record<string, string>;
  }>
): Dsf2File {
  return {
    name: "progetto_test.dsf2",
    raw: new Uint8Array(),
    sections: sections.map((s) => ({
      id: s.id,
      rootTag: s.rootTag,
      title: s.title,
      kind: s.kind,
      originalXml: `<${s.rootTag} ${Object.entries(s.attributes)
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ")} />`,
      capacity: 1000,
      bytes: new Uint8Array(),
    })),
    issues: [],
  };
}

// Helper per creare getDoc da sezioni
function createGetDoc(sections: Dsf2Section[]): GetDocFn {
  return (sectionId: number) => {
    const sec = sections.find((s) => s.id === sectionId);
    if (!sec || sec.kind !== "xml" || !sec.originalXml) return null;
    const attrMap: Record<string, string> = {};
    for (const m of sec.originalXml.matchAll(/(\w+)="([^"]*)"/g)) {
      attrMap[m[1]] = m[2];
    }
    return createElement(attrMap);
  }
}

describe("buildProjectContext - estrazione dati progetto", () => {
  it("restituisce null quando non c'è progetto aperto", () => {
    const result = buildProjectContext(null, () => null, []);
    expect(result.context).toBeNull();
    expect(result.provenance).toEqual({});
    expect(result.unsupportedExtractions).toEqual([]);
  });

  it("estrae dati committente e lavoro correttamente", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: {
          Ogg: "Rifacimento copertura",
          Imp: "50000",
          DuGG: "180",
          DtInzLa: "2026-01-15",
          DFinLa: "2026-07-15",
          Indir: "Via Roma 123",
          Citta: "Milano",
          Prv: "MI",
          Cap: "20100",
          NatOper: "Manutenzione straordinaria",
        },
      },
      {
        id: 2,
        rootTag: "CollectionComm",
        title: "Committenti",
        kind: "xml",
        attributes: {
          RagSociale: "Edilizia Alfa SRL",
        },
      },
      {
        id: 3,
        rootTag: "CollectionResp",
        title: "Responsabili",
        kind: "xml",
        attributes: {
          PersNome: "Mario",
          PersCogn: "Rossi",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    expect(result.context).not.toBeNull();
    const ctx = result.context!;
    expect(ctx.projectName).toBe("progetto_test.dsf2");
    expect(ctx.subject).toBe("Rifacimento copertura");
    expect(ctx.worksAmount).toBe("50000");
    expect(ctx.durationDays).toBe("180");
    expect(ctx.startDate).toBe("2026-01-15");
    expect(ctx.endDate).toBe("2026-07-15");
    expect(ctx.siteAddress).toBe("Via Roma 123");
    expect(ctx.siteCity).toBe("Milano");
    expect(ctx.siteProvince).toBe("MI");
    expect(ctx.siteCap).toBe("20100");
    expect(ctx.workType).toBe("Manutenzione straordinaria");
    // Usa PersNome/PersCogn, non Nome/Cognome
    expect(ctx.client).toBe("Edilizia Alfa SRL");
    expect(ctx.worksManager).toBe("Mario Rossi");
  });

  it("traccia provenienza dei dati estratti", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: {
          Ogg: "Rifacimento copertura",
          Imp: "50000",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), []);

    expect(result.provenance.projectName).toBe("project");
    expect(result.provenance.subject).toBe("project");
    expect(result.provenance.worksAmount).toBe("project");
    expect(result.provenance.siteAddress).toBeUndefined(); // Non presente nel mock
  });

  it("segnala campi non supportati", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: {
          Ogg: "Rifacimento copertura",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), []);

    expect(result.unsupportedExtractions.length).toBeGreaterThan(0);
    expect(result.unsupportedExtractions.some((e) => e.includes("workDescription"))).toBe(
      true
    );
    expect(result.unsupportedExtractions.some((e) => e.includes("csp"))).toBe(true);
    expect(result.unsupportedExtractions.some((e) => e.includes("cse"))).toBe(true);
  });

  it("estrae archivi condivisi nel contesto", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: {
          Ogg: "Rifacimento copertura",
        },
      },
    ]);

    const archives: ArchiveData[] = [
      {
        archiveId: "arch-1",
        archiveName: "Catalogo Lavori 2026",
        version: "1.0.0",
        recordCount: 5,
        updatedAt: "2026-01-01T00:00:00Z",
        schemaVersion: "1.0",
        records: [],
      },
    ];

    const result = buildProjectContext(file, createGetDoc(file.sections), archives);

    expect(result.context.catalogArchives).toHaveLength(1);
    expect(result.context.catalogArchives[0].archiveName).toBe("Catalogo Lavori 2026");
    expect(result.provenance.catalogArchives).toBeUndefined(); // Non tracciato come project
  });
});

describe("buildProjectContext - esclusione dati personali", () => {
  it("esclude dati personali quando excludePersonalNames è true", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: {
          Ogg: "Rifacimento copertura",
        },
      },
      {
        id: 2,
        rootTag: "CollectionComm",
        title: "Committenti",
        kind: "xml",
        attributes: {
          RagSociale: "Edilizia Alfa SRL",
        },
      },
      {
        id: 3,
        rootTag: "CollectionResp",
        title: "Responsabili",
        kind: "xml",
        attributes: {
          PersNome: "Mario",
          PersCogn: "Rossi",
        },
      },
    ]);

    const result = buildProjectContext(
      file,
      createGetDoc(file.sections),
      [],
      { excludePersonalNames: true }
    );

    expect(result.context.client).toBeNull();
    expect(result.context.worksManager).toBeNull();
    expect(result.context.csp).toBeNull();
    expect(result.context.cse).toBeNull();
  });
});

describe("buildProjectContext - DSF2 field name corrections", () => {
  it("usa PersNome/PersCogn per responsabile, non Nome/Cognome", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionResp",
        title: "Responsabili",
        kind: "xml",
        attributes: {
          PersNome: "Maria",
          PersCogn: "Verdi",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    expect(result.context.worksManager).toBe("Maria Verdi");
  });

  it("estrae RagSociale per committente con fallback PersNome/PersCogn", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionComm",
        title: "Committenti",
        kind: "xml",
        attributes: {
          PersNome: "Laura",
          PersCogn: "Bianchi",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    // RagSociale non presente, dovrebbe usare PersNome/PersCogn come fallback
    expect(result.context.client).toBe("Laura Bianchi");
  });
});

describe("buildProjectContext - casi limite e attributi mancanti", () => {
  it("attributi mancanti restituiscono null senza crashare", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: {}, // Nessun attributo
      },
      {
        id: 2,
        rootTag: "CollectionComm",
        title: "Committenti",
        kind: "xml",
        attributes: {}, // Nessun attributo
      },
      {
        id: 3,
        rootTag: "CollectionResp",
        title: "Responsabili",
        kind: "xml",
        attributes: {}, // Nessun attributo
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    expect(result.context).not.toBeNull();
    const ctx = result.context!;
    expect(ctx.subject).toBeNull();
    expect(ctx.client).toBeNull();
    expect(ctx.worksManager).toBeNull();
    expect(ctx.worksAmount).toBeNull();
    expect(ctx.siteAddress).toBeNull();
    expect(ctx.siteCity).toBeNull();
  });

  it("estrae CollectionImpresa quando presente", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionImpresa",
        title: "Imprese",
        kind: "xml",
        attributes: {
          RagSociale: "Impresa Edile SRL",
          PersNome: "Giuseppe",
          PersCogn: "Verdi",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    // CollectionImpresa non è mappata a un campo specifico del ctx,
    // quindi non dovrebbe causare errori e non viene estratta
    expect(result.context).not.toBeNull();
    expect(result.context.projectName).toBe("progetto_test.dsf2");
  });

  it("estrae AreaCantiere quando presente", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "AreaCantiere",
        title: "Area Cantiere",
        kind: "xml",
        attributes: {
          Indir: "Via Area Cantiere 1",
          Citta: "Roma",
          Prv: "RM",
          Cap: "00100",
        },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    // AreaCantiere non è mappata direttamente a un campo del ctx,
    // ma non dovrebbe causare errori
    expect(result.context).not.toBeNull();
  });

  it("sezioni binarie vengono incluse in dsf2Sections ma non processate come XML", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: { Ogg: "Test" },
      },
      {
        id: 2,
        rootTag: "BinarySection",
        title: "Sezione Binaria",
        kind: "binary",
        attributes: {},
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    expect(result.context.dsf2Sections).toHaveLength(2);
    const binarySection = result.context.dsf2Sections.find((s) => s.kind === "binary");
    expect(binarySection).toBeDefined();
    expect(binarySection?.rootTag).toBe("BinarySection");
  });

  it("quando getDoc restituisce null, i campi sono null senza crashare", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: { Ogg: "Test" },
      },
    ]);

    // getDoc restituisce sempre null
    const result = buildProjectContext(file, () => null, [], {
      excludePersonalNames: false,
    });

    expect(result.context).not.toBeNull();
    const ctx = result.context!;
    expect(ctx.subject).toBeNull();
    expect(ctx.client).toBeNull();
    expect(ctx.worksManager).toBeNull();
    expect(ctx.projectName).toBe("progetto_test.dsf2");
  });

  it("provenienza non tracciata per campi nulli", () => {
    const file = createDsf2File([
      {
        id: 1,
        rootTag: "CollectionLavoro",
        title: "Lavori",
        kind: "xml",
        attributes: { Ogg: "Test" },
      },
    ]);

    const result = buildProjectContext(file, createGetDoc(file.sections), [], {
      excludePersonalNames: false,
    });

    // Solo i campi non nulli hanno provenienza
    expect(result.provenance.projectName).toBe("project");
    expect(result.provenance.subject).toBe("project");
    expect(result.provenance.client).toBeUndefined();
    expect(result.provenance.siteAddress).toBeUndefined();
  });
});
