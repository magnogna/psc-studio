import { describe, expect, it } from "vitest";
import { JSDOM } from "jsdom";

describe("jsdom DOMParser check", () => {
  it("DOMParser available on window", () => {
    const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
    expect(typeof dom.window.DOMParser).toBe("function");
    const parser = new dom.window.DOMParser();
    const doc = parser.parseFromString("<root><child/></root>", "application/xml");
    expect(doc.documentElement.tagName).toBe("root");
  });

  it("DOMParser available globally", () => {
    const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
    (globalThis as any).DOMParser = dom.window.DOMParser;
    expect(typeof (globalThis as any).DOMParser).toBe("function");
    const parser = new (globalThis as any).DOMParser();
    const doc = parser.parseFromString("<root><child/></root>", "application/xml");
    expect(doc.documentElement.tagName).toBe("root");
  });
});
