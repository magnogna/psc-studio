import { describe, expect, it } from "vitest";

describe("DOMParser global check", () => {
  it("DOMParser is defined globally", () => {
    expect(typeof DOMParser).toBe("function");
    const parser = new DOMParser();
    const doc = parser.parseFromString("<root><child/></root>", "application/xml");
    expect(doc.documentElement.tagName).toBe("root");
  });
});
