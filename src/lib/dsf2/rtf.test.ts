import { describe, expect, it } from "vitest";
import { editedRtf, rtfToText, textToRtf } from "./rtf";

describe("rtf", () => {
  it("round-trips Italian text with accents and paragraphs", () => {
    const t = "Attività di cantiere\nCaduta dall'alto: è vietato";
    expect(rtfToText(textToRtf(t))).toBe(t);
  });
  it("decodes cp1252 escapes and skips the font table", () => {
    expect(rtfToText("{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\f0 Unit\\'e0\\par fine}")).toBe("Unità\nfine");
  });
  const formatted = "{\\rtf1\\ansi \\b Grassetto\\b0  e \\i corsivo\\i0}";
  it("preserves original RTF byte-for-byte if text is unchanged", () => {
    expect(editedRtf(formatted, rtfToText(formatted), () => { throw new Error("Should not ask"); })).toBe(formatted);
  });
  it("does not replace RTF when formatting-loss confirmation is refused", () => {
    expect(editedRtf(formatted, "Testo diverso", () => false)).toBe(formatted);
  });
  it("applies the plain-text conversion only with explicit confirmation", () => {
    const result = editedRtf(formatted, "Testo diverso", () => true);
    expect(rtfToText(result)).toBe("Testo diverso");
    expect(result).not.toBe(formatted);
  });
});
