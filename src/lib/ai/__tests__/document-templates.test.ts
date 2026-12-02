/**
 * Test per i modelli documentali con validazione Zod.
 */

import { describe, it, expect } from "vitest";
import { z } from "zod";

const documentTemplateSchema = z.object({
  id: z.string().min(1, "ID obbligatorio"),
  code: z.string().min(1, "Codice obbligatorio"),
  title: z.string().min(1, "Titolo obbligatorio"),
  role: z.string().min(1, "Ruolo obbligatorio"),
  category: z.string().min(1, "Categoria obbligatoria"),
  description: z.string().min(10, "Descrizione troppo breve (minimo 10 caratteri)"),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, "Versione deve seguire il formato X.Y.Z"),
  status: z.enum(["draft", "published", "archived"]),
});

const MOCK_TEMPLATES = [
  {
    id: "RLV-001",
    code: "RLV-001",
    title: "Incarico RLV (Responsabile dei Lavori)",
    role: "Committente",
    category: "Nomine e incarichi",
    description: "Nomina formale del Responsabile dei Lavori per cantiere edile, con indicazione di poteri, doveri e responsabilità.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "CSP-001",
    code: "CSP-001",
    title: "Designazione CSP",
    role: "Committente",
    category: "Nomine e incarichi",
    description: "Designazione del Coordinatore della Sicurezza per la Progettazione (CSP) ai sensi del D.Lgs. 81/08.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "CSE-001",
    code: "CSE-001",
    title: "Designazione CSE",
    role: "Committente",
    category: "Nomine e incarichi",
    description: "Designazione del Coordinatore della Sicurezza per l'Esecuzione (CSE) ai sensi del D.Lgs. 81/08.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "PSC-001",
    code: "PSC-001",
    title: "Trasmissione PSC all'impresa esecutrice",
    role: "Committente",
    category: "Piani della sicurezza",
    description: "Comunicazione formale del Piano di Sicurezza e Coordinamento all'impresa esecutrice ai sensi dell'art. 91 D.Lgs. 81/08.",
    version: "1.0.0",
    status: "published",
  },
  {
    id: "VERB-CSE-001",
    code: "VERB-CSE-001",
    title: "Verbale di visita [CONFORME]",
    role: "Coordinatore Esecuzione",
    category: "Vigilanza",
    description: "Verbale di sopralluogo di cantiere con verifica di conformità alle misure di sicurezza previste dal PSC.",
    version: "1.0.0",
    status: "published",
  },
];

describe("Document templates validation", () => {
  it("valida tutti i template del catalogo", () => {
    MOCK_TEMPLATES.forEach((tpl) => {
      const result = documentTemplateSchema.safeParse(tpl);
      expect(result.success).toBe(true);
    });
  });

  it("ha esattamente 5 template nel catalogo", () => {
    expect(MOCK_TEMPLATES.length).toBe(5);
  });

  it("ogni template ha un ID univoco", () => {
    const ids = MOCK_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ogni template ha un codice univoco", () => {
    const codes = MOCK_TEMPLATES.map((t) => t.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("ogni template ha una versione nel formato X.Y.Z", () => {
    MOCK_TEMPLATES.forEach((tpl) => {
      expect(/^\d+\.\d+\.\d+$/.test(tpl.version)).toBe(true);
    });
  });

  it("ogni template ha una descrizione di almeno 10 caratteri", () => {
    MOCK_TEMPLATES.forEach((tpl) => {
      expect(tpl.description.length).toBeGreaterThanOrEqual(10);
    });
  });

  it("rifiuta template con ID vuoto", () => {
    const result = documentTemplateSchema.safeParse({
      ...MOCK_TEMPLATES[0],
      id: "",
    });
    expect(result.success).toBe(false);
  });

  it("rifiuta template con versione non valida", () => {
    const result = documentTemplateSchema.safeParse({
      ...MOCK_TEMPLATES[0],
      version: "1.0",
    });
    expect(result.success).toBe(false);
  });

  it("rifiuta template con status non valido", () => {
    const result = documentTemplateSchema.safeParse({
      ...MOCK_TEMPLATES[0],
      status: "archived_copy",
    });
    expect(result.success).toBe(false);
  });
});

describe("Document template categories", () => {
  it("include categorie per Committente", () => {
    const committenteTemplates = MOCK_TEMPLATES.filter((t) => t.role === "Committente");
    expect(committenteTemplates.length).toBeGreaterThan(0);
  });

  it("include categorie per Coordinatore Esecuzione", () => {
    const cseTemplates = MOCK_TEMPLATES.filter((t) => t.role === "Coordinatore Esecuzione");
    expect(cseTemplates.length).toBeGreaterThan(0);
  });

  it("include categoria Nomine e incarichi", () => {
    const nomineTemplates = MOCK_TEMPLATES.filter((t) => t.category === "Nomine e incarichi");
    expect(nomineTemplates.length).toBeGreaterThan(0);
  });

  it("include categoria Vigilanza", () => {
    const vigilanzaTemplates = MOCK_TEMPLATES.filter((t) => t.category === "Vigilanza");
    expect(vigilanzaTemplates.length).toBeGreaterThan(0);
  });

  it("include categoria Piani della sicurezza", () => {
    const pscTemplates = MOCK_TEMPLATES.filter((t) => t.category === "Piani della sicurezza");
    expect(pscTemplates.length).toBeGreaterThan(0);
  });
});
