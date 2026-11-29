import { describe, expect, it } from "vitest";
import { loadFile, getDoc, sectionByTag, exportFile } from "./store";
import { archiveChildren, archiveRoot, insertFromArchive } from "./insert";
import { parseDsf2 } from "./container";
import { sampleDsf2 } from "@/test/dsf2-fixture";

const raw = sampleDsf2();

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
