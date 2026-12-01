import { afterEach, describe, expect, it, vi } from "vitest";
import { closeFile, loadFile, getDoc, sectionByTag, exportFile } from "./store";
import { archiveChildren, archiveRoot, insertFromArchive } from "./insert";
import { parseDsf2 } from "./container";
import { sampleDsf2, sampleXml, syntheticDsf2 } from "@/test/dsf2-fixture";

const raw = sampleDsf2();
vi.mock("idb-keyval", () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));
afterEach(async () => { await closeFile(); vi.restoreAllMocks(); });

function source(xmls = sampleXml) {
  const src = { file: parseDsf2(syntheticDsf2(xmls)), roots: new Map<string, Element>() };
  const el = archiveRoot(src, "CollectionLavorazioni")?.querySelector('[IdND="3"]');
  if (!el) throw new Error("Missing phase");
  return { src, el };
}

describe("inserimento da archivio", () => {
  it("copia una fase con i figli collegati e il file si riapre", () => {
    // usa lo stesso PSC come archivio
    loadFile(raw, "a.dsf2");
    const src = { file: parseDsf2(raw), roots: new Map<string, Element>() };
    const root = archiveRoot(src, "CollectionLavorazioni");
    if (!root) throw new Error("Missing synthetic archive root");
    const folders = archiveChildren(root, null);
    const folder = folders[0];
    if (!folder) throw new Error("Missing synthetic folder");
    const phase = archiveChildren(root, folder)[0];
    const target = sectionByTag("CollectionLavorazioni");
    const doc = target ? getDoc(target.id) : null;
    if (!phase || !doc) throw new Error("Missing synthetic phase or target");
    const before = doc.querySelectorAll("CollectionLavorazioni > ItemLavorazione").length;
    const n = insertFromArchive(src, "CollectionLavorazioni", phase);
    expect(n).toBe(3);
    const after = doc.querySelectorAll("CollectionLavorazioni > ItemLavorazione").length;
    expect(after).toBe(before + 1);
    const out = exportFile();
    const g = parseDsf2(out);
    expect(g.sections.find((s) => s.rootTag === "CollectionLavorazioni")?.originalXml).toContain("Fase sintetica");
  });
});

describe("inserimento atomico", () => {
  it("rejects missing linked destinations without changing any byte", () => {
    loadFile(syntheticDsf2(sampleXml.filter((s) => !s.startsWith("<CollectionRischi"))), "target.dsf2");
    const before = exportFile();
    const { src, el } = source();
    expect(() => insertFromArchive(src, "CollectionLavorazioni", el)).toThrow("Sezione di destinazione mancante");
    expect(exportFile()).toEqual(before);
  });
  it("detects a cycle across sections before mutating the target", () => {
    loadFile(raw, "target.dsf2");
    const { src, el } = source(sampleXml.map((xml) => xml.replace('IdND="3" Tp="31" IdPrnt="2" TpPrnt="31"', 'IdND="3" Tp="31" IdPrnt="2" TpPrnt="12"')));
    const before = exportFile();
    expect(() => insertFromArchive(src, "CollectionLavorazioni", el)).toThrow("circolare");
    expect(exportFile()).toEqual(before);
  });
  it("rejects broken parent references", () => {
    loadFile(raw, "target.dsf2");
    const { src, el } = source(sampleXml.map((xml) => xml.replace('IdPrnt="3" TpPrnt="31"', 'IdPrnt="999" TpPrnt="31"')));
    const before = exportFile();
    expect(() => insertFromArchive(src, "CollectionLavorazioni", el)).toThrow("Riferimento padre");
    expect(exportFile()).toEqual(before);
  });
  it("rejects duplicate identifiers", () => {
    loadFile(raw, "target.dsf2");
    const { src, el } = source(sampleXml.map((xml) => xml.replace('</CollectionLavoratori>', '<ItemLavoratore IdND="2" Tp="32" IdPrnt="3" TpPrnt="31"/></CollectionLavoratori>')));
    expect(() => insertFromArchive(src, "CollectionLavorazioni", el)).toThrow("duplicato");
    expect(exportFile()).toEqual(raw);
  });
  it("rolls back nodes and counters after a commit-time DOM failure", () => {
    loadFile(raw, "target.dsf2");
    const { src, el } = source();
    const sec = sectionByTag("CollectionRischi");
    const root = sec ? getDoc(sec.id)?.firstElementChild : null;
    if (!root) throw new Error("Missing target");
    const before = exportFile();
    vi.spyOn(root, "appendChild").mockImplementationOnce(() => { throw new Error("DOM failure"); });
    expect(() => insertFromArchive(src, "CollectionLavorazioni", el)).toThrow("DOM failure");
    expect(exportFile()).toEqual(before);
    expect(sectionByTag("CollectionLavorazioni")?.originalXml).toBe(sampleXml[1]);
    // Cached DOM, not only original bytes, must also be restored.
    const phases = sectionByTag("CollectionLavorazioni");
    expect(phases ? getDoc(phases.id)?.querySelectorAll("ItemLavorazione").length : 0).toBe(3);
  });
  it("blocks insertion from an archive with invalid XML sections", () => {
    loadFile(raw, "target.dsf2");
    const { src, el } = source([...sampleXml, "<Broken>"]);
    expect(() => insertFromArchive(src, "CollectionLavorazioni", el)).toThrow("parzialmente");
    expect(exportFile()).toEqual(raw);
  });
});
