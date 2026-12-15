import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

// Setup DOMParser globally for this test file
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
(globalThis as any).DOMParser = dom.window.DOMParser;

describe("DOMParser with local setup", () => {
  it("DOMParser is defined globally", () => {
    expect(typeof DOMParser).toBe("function");
    const parser = new DOMParser();
    const doc = parser.parseFromString("<root><child/></root>", "application/xml");
    expect(doc.documentElement.tagName).toBe("root");
  });
});
