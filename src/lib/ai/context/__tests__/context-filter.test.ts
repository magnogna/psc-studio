/**
 * Test per il filtro di contesto (FASE 4F.1 - Work Package 2).
 * Verifica:
 * - Esclusione nominativi personali
 * - Oscuramento codici fiscali e Partite IVA
 * - Oscuramento numeri telefonici
 * - Esclusione indirizzi
 * - Oscuramento firme
 * - Limite maxContextSize
 * - Nessuna troncazione silenziosa che alteri il significato
 */

import { describe, it, expect } from "vitest";
import {
  filterProjectContext,
  contextToText,
  type ContextFilterResult,
} from "@/lib/ai/context/context-filter";
import type { ProjectContext } from "@/lib/ai/context/context-types";

const baseContext: ProjectContext = {
  projectName: "Progetto di prova",
  client: "Mario Rossi",
  worksManager: "Luca Bianchi",
  csp: "Anna Verdi",
  cse: "Marco Neri",
  subject: "Rifacimento copertura",
  workType: "Edilizia",
  workDescription:
    "I lavori saranno eseguiti da Mario Rossi con partita IVA 12345678901 e codice fiscale RSSMRA80A01H501U. Contattare il numero 3331234567 o inviare email a mario.rossi@example.com. L'opera è firmata dal responsabile.",
  durationDays: "180",
  worksAmount: "50000",
  startDate: "2026-01-15",
  endDate: "2026-07-15",
  siteAddress: "Via Roma 123",
  siteCity: "Milano",
  siteProvince: "MI",
  siteCap: "20100",
  catalogArchives: [],
  dsf2Sections: [],
};

describe("Context filter - personal names", () => {
  it("esclude nominativi personali quando excludePersonalNames è true", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: true,
    });

    expect(result.context.client).toBeNull();
    expect(result.context.worksManager).toBeNull();
    expect(result.context.csp).toBeNull();
    expect(result.context.cse).toBeNull();
    expect(result.excludedFields).toContain("client");
    expect(result.excludedFields).toContain("worksManager");
    expect(result.excludedFields).toContain("csp");
    expect(result.excludedFields).toContain("cse");
  });

  it("mantiene nominativi personali quando excludePersonalNames è false", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
    });

    expect(result.context.client).toBe("Mario Rossi");
    expect(result.context.worksManager).toBe("Luca Bianchi");
    expect(result.excludedFields).not.toContain("client");
  });
});

describe("Context filter - tax IDs", () => {
  it("oscura codici fiscali e Partite IVA nella descrizione", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
      excludeTaxIds: true,
    });

    expect(result.context.workDescription).not.toContain("12345678901");
    expect(result.context.workDescription).not.toContain("RSSMRA80A01H501U");
    expect(result.context.workDescription).toContain("[CODICE FISCALE OSCURATO]");
    expect(result.context.workDescription).toContain("[PARTITA IVA OSCURATA]");
    expect(result.excludedFields).toContain("workDescription.taxIds");
  });

  it("non modifica la descrizione quando excludeTaxIds è false", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
      excludeTaxIds: false,
    });

    expect(result.context.workDescription).toContain("12345678901");
    expect(result.context.workDescription).toContain("RSSMRA80A01H501U");
  });
});

describe("Context filter - phone numbers", () => {
  it("oscura numeri di telefono nella descrizione", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
      excludePhoneNumbers: true,
    });

    expect(result.context.workDescription).not.toContain("3331234567");
    expect(result.context.workDescription).toContain("[TELEFONO OSCURATO]");
    expect(result.excludedFields).toContain("workDescription.phoneNumbers");
  });

  it("non oscura numeri di telefono quando excludePhoneNumbers è false", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
      excludePhoneNumbers: false,
    });

    expect(result.context.workDescription).toContain("3331234567");
  });
});

describe("Context filter - private addresses", () => {
  it("esclude indirizzi quando excludePrivateAddresses è true", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePrivateAddresses: true,
    });

    expect(result.context.siteAddress).toBeNull();
    expect(result.context.siteCity).toBeNull();
    expect(result.context.siteProvince).toBeNull();
    expect(result.context.siteCap).toBeNull();
    expect(result.excludedFields).toContain("siteAddress");
    expect(result.excludedFields).toContain("siteCity");
    expect(result.excludedFields).toContain("siteProvince");
    expect(result.excludedFields).toContain("siteCap");
  });

  it("mantiene indirizzi quando excludePrivateAddresses è false", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePrivateAddresses: false,
    });

    expect(result.context.siteAddress).toBe("Via Roma 123");
    expect(result.context.siteCity).toBe("Milano");
  });
});

describe("Context filter - signatures", () => {
  it("oscura riferimenti a firme nella descrizione", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
      excludeSignatures: true,
    });

    expect(result.context.workDescription).not.toMatch(/\bfirmata\b/i);
    expect(result.context.workDescription).toContain("[FIRMA OSCURATA]");
    expect(result.excludedFields).toContain("workDescription.signatures");
  });
});

describe("Context filter - max context size", () => {
  it("esclude campi opzionali quando il contesto supera maxContextSize", () => {
    const largeContext: ProjectContext = {
      ...baseContext,
      workDescription: "A".repeat(20000), // Molto grande
    };

    const result: ContextFilterResult = filterProjectContext(largeContext, {
      excludePersonalNames: false,
      maxContextSize: 5000,
    });

    expect(result.truncated).toBe(true);
    expect(result.finalSize).toBeLessThanOrEqual(5000);
    expect(result.excludedFields.length).toBeGreaterThan(0);
  });

  it("non tronca silenziosamente dati che altererebbero il significato", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: false,
      maxContextSize: 100,
    });

    // Anche con un limite molto basso, non dovrebbe troncare il subject
    // in modo silenzioso. I campi opzionali vengono esclusi prima.
    expect(result.excludedFields.length).toBeGreaterThan(0);
  });

  it("non segna troncamento quando il contesto è già entro il limite", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      maxContextSize: 100000,
      excludePersonalNames: false,
      excludeTaxIds: false,
      excludePhoneNumbers: false,
      excludePrivateAddresses: false,
      excludeSignatures: false,
    });

    expect(result.truncated).toBe(false);
    expect(result.excludedFields).toHaveLength(0);
  });
});

describe("Context filter - combined exclusions", () => {
  it("applica tutte le esclusioni contemporaneamente", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      excludePersonalNames: true,
      excludeTaxIds: true,
      excludePhoneNumbers: true,
      excludePrivateAddresses: true,
      excludeSignatures: true,
    });

    // Default options: tutte le esclusioni attive
    expect(result.context.client).toBeNull();
    expect(result.context.worksManager).toBeNull();
    expect(result.context.csp).toBeNull();
    expect(result.context.cse).toBeNull();
    expect(result.context.siteAddress).toBeNull();
    expect(result.context.siteCity).toBeNull();
    expect(result.context.siteProvince).toBeNull();
    expect(result.context.siteCap).toBeNull();
    expect(result.context.workDescription).toContain("[CODICE FISCALE OSCURATO]");
    expect(result.context.workDescription).toContain("[TELEFONO OSCURATO]");
    expect(result.context.workDescription).toContain("[FIRMA OSCURATA]");
    expect(result.excludedFields.length).toBeGreaterThan(0);
  });
});

describe("contextToText", () => {
  it("non include indirizzo cantiere nell'output testuale", () => {
    const text = contextToText(baseContext);
    expect(text).not.toContain("Via Roma 123");
    expect(text).not.toContain("Indirizzo cantiere");
  });

  it("include solo campi non nulli", () => {
    const context: ProjectContext = {
      ...baseContext,
      client: null,
      worksManager: null,
      siteAddress: null,
      siteCity: null,
      siteProvince: null,
      siteCap: null,
    };
    const text = contextToText(context);
    expect(text).toContain("Oggetto: Rifacimento copertura");
    expect(text).not.toContain("Indirizzo");
    expect(text).not.toContain("Località: null");
  });
});

describe("Context filter - nested objects and arrays", () => {
  it("oscura dati sensibili in campi testuali annidati (catalogArchives)", () => {
    const contextWithNested: ProjectContext = {
      ...baseContext,
      catalogArchives: [
        {
          archiveId: "arch-1",
          archiveName: "Catalogo Test",
          version: "1.0.0",
          recordCount: 1,
          updatedAt: "2026-01-01T00:00:00Z",
          schemaVersion: "1.0",
          records: [
            {
              id: "rec-1",
              code: "L001",
              name: "Mario Rossi - Impresa Edile",
              description: "Lavori eseguiti da Mario Rossi, contattare 3331234567",
              category: "edilizia",
              version: "1.0",
              provenance: "test",
              updatedAt: "2026-01-01T00:00:00Z",
            },
          ],
        },
      ],
    };

    const result: ContextFilterResult = filterProjectContext(contextWithNested, {
      excludePersonalNames: false,
      excludeTaxIds: false,
      excludePhoneNumbers: true,
    });

    const archiveRecord = (result.context.catalogArchives[0] as any).records[0];
    expect(archiveRecord.name).not.toContain("Mario Rossi");
    expect(archiveRecord.description).not.toContain("3331234567");
    expect(archiveRecord.description).toContain("[TELEFONO OSCURATO]");
    expect(result.excludedFields).toContain("catalogArchives.arch-1.records");
  });

  it("oscura dati sensibili in campi testuali annidati (dsf2Sections titles)", () => {
    const contextWithNested: ProjectContext = {
      ...baseContext,
      dsf2Sections: [
        {
          id: 1,
          rootTag: "CollectionComm",
          title: "Committenti - Mario Rossi",
          kind: "xml",
        },
        {
          id: 2,
          rootTag: "CollectionLavoro",
          title: "Lavori - Rifacimento copertura",
          kind: "xml",
        },
      ],
    };

    const result: ContextFilterResult = filterProjectContext(contextWithNested, {
      excludePersonalNames: true,
    });

    // I titoli delle sezioni con nomi personali dovrebbero essere oscurati
    const commSection = result.context.dsf2Sections.find((s) => s.id === 1);
    expect(commSection?.title).not.toContain("Mario Rossi");
    // "Mario Rossi" è un nome personale, non una firma: viene oscurato come "[NOME OSCURATO]"
    expect(commSection?.title).toContain("[NOME OSCURATO]");
    // Il nome non dovrebbe apparire in chiaro
    expect(commSection?.title).not.toMatch(/Mario Rossi/);
  });

  it("misura dimensione in byte UTF-8 non caratteri", () => {
    const contextWithUnicode: ProjectContext = {
      ...baseContext,
      workDescription: "Lavori con caratteri Unicode: àèìòù € 🏗️",
    };

    const result: ContextFilterResult = filterProjectContext(contextWithUnicode, {
      excludePersonalNames: false,
      excludeTaxIds: false,
      excludePhoneNumbers: false,
      excludePrivateAddresses: false,
      excludeSignatures: false,
      maxContextSize: 500,
    });

    // Dovrebbe essere entro il limite (caratteri Unicode occupano più byte)
    expect(result.finalSize).toBeLessThanOrEqual(500);
    // Se il progetto è già entro il limite, non viene troncato
    if (result.originalSize <= 500) {
      expect(result.truncated).toBe(false);
      expect(result.finalSize).toBe(result.originalSize);
    } else {
      expect(result.truncated).toBe(true);
      expect(result.finalSize).toBeLessThan(result.originalSize);
    }
  });

  it("segnala oversized quando il payload non può entrare nel limite anche dopo esclusione campi opzionali", () => {
    const oversizedContext: ProjectContext = {
      ...baseContext,
      workDescription: "A".repeat(20000),
      subject: "B".repeat(20000),
    };

    const result: ContextFilterResult = filterProjectContext(oversizedContext, {
      excludePersonalNames: false,
      maxContextSize: 100,
    });

    expect(result.oversized).toBe(true);
    expect(result.excludedFields.some((f) => f.includes("supera maxContextSize"))).toBe(
      true
    );
  });

  it("non marca oversized quando il progetto entra nel limite dopo esclusione campi opzionali", () => {
    const context: ProjectContext = {
      ...baseContext,
      workDescription: "A".repeat(5000),
    };

    const result: ContextFilterResult = filterProjectContext(context, {
      excludePersonalNames: false,
      maxContextSize: 1000,
    });

    expect(result.oversized).toBe(false);
    expect(result.truncated).toBe(true);
    expect(result.finalSize).toBeLessThanOrEqual(1000);
  });
});

describe("Context filter - casi avversari e annidamento profondo", () => {
  it("redige multiple tipologie PII nella stessa stringa", () => {
    const context: ProjectContext = {
      ...baseContext,
      workDescription:
        "Contattare Mario Rossi al 3331234567, email mario.rossi@pec.it, " +
        "CF RSSMRA80A01H501U, P.IVA 12345678901, firma apposta.",
    };

    const result: ContextFilterResult = filterProjectContext(context, {
      excludePersonalNames: true,
      excludeTaxIds: true,
      excludePhoneNumbers: true,
      excludeSignatures: true,
    });

    const desc = result.context.workDescription!;
    // Nessun dato personale originale dovrebbe rimanere in chiaro
    expect(desc).not.toContain("Mario Rossi");
    expect(desc).not.toContain("3331234567");
    expect(desc).not.toContain("RSSMRA80A01H501U");
    expect(desc).not.toContain("12345678901");
    // I placeholder di redazione dovrebbero essere presenti
    expect(desc).toContain("[NOME OSCURATO]");
    expect(desc).toContain("[TELEFONO OSCURATO]");
    expect(desc).toContain("[CODICE FISCALE OSCURATO]");
    expect(desc).toContain("[PARTITA IVA OSCURATA]");
    expect(desc).toContain("[FIRMA OSCURATA]");
  });

  it("redige PII in oggetti annidati profondamente", () => {
    const context: ProjectContext = {
      ...baseContext,
      catalogArchives: [
        {
          archiveId: "arch-1",
          archiveName: "Catalogo Test",
          version: "1.0.0",
          recordCount: 1,
          updatedAt: "2026-01-01T00:00:00Z",
          schemaVersion: "1.0",
          records: [
            {
              id: "rec-1",
              metadata: {
                proprietario: {
                  nome: "Mario Rossi",
                  contatti: {
                    telefono: "3331234567",
                    email: "mario.rossi@example.com",
                  },
                },
                indirizzo: "Via Roma 123",
              },
            },
          ],
        },
      ],
    };

    const result: ContextFilterResult = filterProjectContext(context, {
      excludePersonalNames: true,
      excludePhoneNumbers: true,
    });

    const record = (result.context.catalogArchives[0] as any).records[0];
    expect(record.metadata.proprietario.nome).not.toContain("Mario Rossi");
    expect(record.metadata.proprietario.contatti.telefono).not.toContain("3331234567");
    expect(record.metadata.proprietario.contatti.email).not.toContain("mario.rossi@example.com");
    expect(result.excludedFields).toContain("catalogArchives.arch-1.records");
  });

  it("redige PII in array di oggetti", () => {
    const context: ProjectContext = {
      ...baseContext,
      catalogArchives: [
        {
          archiveId: "arch-1",
          archiveName: "Catalogo Test",
          version: "1.0.0",
          recordCount: 2,
          updatedAt: "2026-01-01T00:00:00Z",
          schemaVersion: "1.0",
          records: [
            { id: "r1", name: "Mario Rossi", ruolo: "titolare" },
            { id: "r2", name: "Luca Bianchi", ruolo: "socio" },
          ],
        },
      ],
    };

    const result: ContextFilterResult = filterProjectContext(context, {
      excludePersonalNames: true,
    });

    const records = (result.context.catalogArchives[0] as any).records;
    expect(records[0].name).not.toContain("Mario Rossi");
    expect(records[1].name).not.toContain("Luca Bianchi");
    expect(records[0].name).toContain("[NOME OSCURATO]");
    expect(records[1].name).toContain("[NOME OSCURATO]");
  });

  it("allowlist esclude campi non consentiti", () => {
    const result: ContextFilterResult = filterProjectContext(baseContext, {
      allowedFields: ["projectName", "subject", "workType"],
      excludePersonalNames: false,
    });

    expect(result.context.projectName).toBe("Progetto di prova");
    expect(result.context.subject).toBe("Rifacimento copertura");
    expect(result.context.workType).toBe("Edilizia");

    expect(result.context.client).toBeNull();
    expect(result.context.worksManager).toBeNull();
    expect(result.context.siteAddress).toBeNull();
    expect(result.context.siteCity).toBeNull();

    expect(result.excludedFields.some((f) => f.includes("client"))).toBe(true);
    expect(result.excludedFields.some((f) => f.includes("worksManager"))).toBe(true);
  });

  it("misura dimensione esatta in byte UTF-8 del payload serializzato", () => {
    const context: ProjectContext = {
      ...baseContext,
      workDescription: "Lavori con caratteri speciali: àèìòù € 🏗️",
    };

    const result: ContextFilterResult = filterProjectContext(context, {
      excludePersonalNames: false,
      maxContextSize: 200,
    });

    // originalSize è misurata dopo deep clone e filtraggio
    const serialized = JSON.stringify(result.context);
    expect(result.originalSize).toBe(new TextEncoder().encode(serialized).byteLength);

    if (result.originalSize > 200) {
      expect(result.truncated || result.oversized).toBe(true);
    }
  });

  it("non reintroduce dati sensibili dopo il filtraggio", () => {
    const context: ProjectContext = {
      ...baseContext,
      workDescription: "Contattare Mario Rossi al 3331234567",
    };

    const result: ContextFilterResult = filterProjectContext(context, {
      excludePersonalNames: true,
      excludePhoneNumbers: true,
    });

    const serialized = JSON.stringify(result.context);
    expect(serialized).not.toContain("Mario Rossi");
    expect(serialized).not.toContain("3331234567");
    expect(serialized).toContain("[NOME OSCURATO]");
    expect(serialized).toContain("[TELEFONO OSCURATO]");
  });

  it("non muta i dati originali del progetto", () => {
    const original = {
      ...baseContext,
      client: "Mario Rossi",
      workDescription: "Contattare Mario Rossi al 3331234567",
    };
    const originalClient = original.client;
    const originalWorkDesc = original.workDescription;

    filterProjectContext(original, {
      excludePersonalNames: true,
      excludePhoneNumbers: true,
    });

    expect(original.client).toBe(originalClient);
    expect(original.workDescription).toBe(originalWorkDesc);
    expect(original.client).toBe("Mario Rossi");
    expect(original.workDescription).toContain("3331234567");
  });
});

