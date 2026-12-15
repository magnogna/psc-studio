import "@testing-library/jest-dom/vitest";

// Inizializza jsdom per fornire globals (document, window, ecc.)
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
(globalThis as any).document = dom.window.document;
(globalThis as any).window = dom.window;
(globalThis as any).DOMParser = dom.window.DOMParser;
(globalThis as any).getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

console.log("SETUP.TS LOADED - DOMParser:", typeof (globalThis as any).DOMParser);

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});
