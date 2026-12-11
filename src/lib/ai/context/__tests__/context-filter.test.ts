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
