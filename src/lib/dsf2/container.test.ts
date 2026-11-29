import { describe, expect, it } from "vitest";
import { BASE, CapacityError, PAYLOAD, SECTOR, parseDsf2, writeDsf2, type Dsf2File } from "./container";
import { sampleDsf2, syntheticDsf2 } from "@/test/dsf2-fixture";

const raw = sampleDsf2();
const section = (file: Dsf2File, tag: string) => {
  const sec = file.sections.find((s) => s.rootTag === tag);
  if (!sec?.originalXml) throw new Error(`Missing synthetic section: ${tag}`);
  return { ...sec, originalXml: sec.originalXml };
};

describe("dsf2 container", () => {
  it("reads all XML sections of the sample, including multi-sector ones", () => {
    const f = parseDsf2(raw);
    const tags = f.sections.map((s) => s.rootTag);
    expect(tags).toContain("CollectionComm");
    expect(tags).toContain("CollectionLavorazioni");
    expect(tags).toContain("CollectionRischi");
    expect(tags).toContain("GanttLavorazioni");
  });

  it("writes an edit and reads it back unchanged elsewhere", () => {
    const f = parseDsf2(raw);
    const comm = section(f, "CollectionComm");
    const edited = comm.originalXml.replace("Via Sintetica 1", "Via Sintetica 2");
    const out = writeDsf2(f, new Map([[comm.id, edited]]));
    const g = parseDsf2(out);
    expect(section(g, "CollectionComm").originalXml).toBe(edited);
    for (const s of f.sections) {
      if (s.id === comm.id) continue;
      expect(g.sections.find((x) => x.id === s.id)?.bytes).toEqual(s.bytes);
      for (const sector of [...s.indexes, ...s.sectors]) {
        const offset = BASE + sector * SECTOR;
        expect(out.slice(offset, offset + SECTOR)).toEqual(raw.slice(offset, offset + SECTOR));
      }
    }
  });

  it("grows a section beyond its allocated sectors and reads it back", () => {
    const f = parseDsf2(raw);
    const comm = section(f, "CollectionComm");
    let noise = "";
    for (let i = 0; i < 4000; i++) noise += ((i * 7919) % 100003).toString(36);
    const edited = comm.originalXml.replace('Fax=""', `Fax="${noise}"`);
    const out = writeDsf2(f, new Map([[comm.id, edited]]));
    expect(out.length).toBeGreaterThan(raw.length);
    const g = parseDsf2(out);
    expect(section(g, "CollectionComm").originalXml).toBe(edited);
    expect(g.sections.length).toBe(f.sections.length);
  });

  it("preserves every byte when no section is changed", () => {
    expect(writeDsf2(parseDsf2(raw), new Map())).toEqual(raw);
  });

  it("rejects invalid and header-only files", () => {
    expect(() => parseDsf2(new TextEncoder().encode("not a dsf2"))).toThrow();
    expect(() => parseDsf2(new TextEncoder().encode("AAMVHFSS"))).toThrow("Nessuna sezione leggibile");
  });

  it("reports the existing index-chain capacity without modifying the source", () => {
    const f = parseDsf2(raw);
    const comm = section(f, "CollectionComm");
    let seed = 123456789;
    const noise = Array.from({ length: 1_500_000 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return String.fromCharCode(33 + (seed >>> 16) % 90);
    }).join("");
    let error: unknown;
    try { writeDsf2(f, new Map([[comm.id, `<CollectionComm>${noise}</CollectionComm>`]])); }
    catch (caught) { error = caught; }
    expect(error).toBeInstanceOf(CapacityError);
    if (!(error instanceof CapacityError)) throw new Error("Expected capacity error");
    expect(error.have).toBe(504 * PAYLOAD);
    expect(error.need).toBeGreaterThan(error.have);
    expect(f.raw).toEqual(raw);
  });
});

describe("archivi grandi (sezioni oltre 1 MB)", () => {
  it("legge per intero le lavorazioni di un archivio multi-blocco", () => {
    const xml = `<CollectionLavorazioni Titolo="LAVORAZIONI">${"Dati sintetici di prova. ".repeat(50000)}</CollectionLavorazioni>`;
    const buf = syntheticDsf2([xml]);
    const f = parseDsf2(buf);
    const lav = section(f, "CollectionLavorazioni");
    expect(lav.bytes.length).toBeGreaterThan(1048576);
    expect(lav.originalXml).toBe(xml);
    const edited = lav.originalXml.replace("LAVORAZIONI", "LAVORAZIONI ");
    const out = writeDsf2(f, new Map([[lav.id, edited]]));
    const g = parseDsf2(out);
    expect(section(g, "CollectionLavorazioni").originalXml).toBe(edited);
  }, 120000);
});
