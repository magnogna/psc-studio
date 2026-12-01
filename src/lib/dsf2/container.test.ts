import { describe, expect, it } from "vitest";
import { BASE, CapacityError, Dsf2ReadError, PAYLOAD, SECTOR, parseDsf2, writeDsf2, type Dsf2File } from "./container";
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

describe("diagnostica e budget DSF2", () => {
  const fixture = () => syntheticDsf2(["<Prima/>", `<Seconda>${"x".repeat(10000)}</Seconda>`]);
  it("reports a corrupt zlib section and preserves its raw sectors on export", () => {
    const bytes = fixture();
    const second = parseDsf2(bytes).sections[1];
    if (!second || second.sectors[0] === undefined) throw new Error("Missing second section");
    bytes[BASE + second.sectors[0] * SECTOR + 0x90] = 0;
    const file = parseDsf2(bytes);
    expect(file.sections).toHaveLength(1);
    expect(file.issues).toEqual([{ sector: second.id, reason: "Blocco zlib non decomprimibile o incompleto" }]);
    const first = file.sections[0];
    if (!first) throw new Error("Missing first section");
    const out = writeDsf2(file, new Map([[first.id, "<Prima Modifica=\"si\"/>"]]));
    for (const sector of [...second.indexes, ...second.sectors]) expect(out.slice(BASE + sector * SECTOR, BASE + (sector + 1) * SECTOR)).toEqual(bytes.slice(BASE + sector * SECTOR, BASE + (sector + 1) * SECTOR));
  });
  it("enforces a configurable section budget", () => {
    const file = parseDsf2(fixture(), "budget.dsf2", { maxSectionBytes: 100 });
    expect(file.sections.map((s) => s.rootTag)).toEqual(["Prima"]);
    expect(file.issues[0]?.reason).toContain("Limite");
  });
  it("enforces the cumulative budget across sections", () => {
    const bytes = syntheticDsf2([`<A>${"a".repeat(70)}</A>`, `<B>${"b".repeat(70)}</B>`]);
    const file = parseDsf2(bytes, "totale.dsf2", { maxTotalBytes: 100 });
    expect(file.sections).toHaveLength(1);
    expect(file.issues).toHaveLength(1);
  });
  it("stops actual inflation with a false declared size", () => {
    const bytes = fixture();
    const second = parseDsf2(bytes).sections[1];
    const sector = second?.sectors[0];
    if (sector === undefined) throw new Error("Missing section");
    new DataView(bytes.buffer).setUint32(BASE + sector * SECTOR + 0x84, 10, true);
    const file = parseDsf2(bytes, "false-size.dsf2", { maxChunkBytes: 100 });
    expect(file.sections).toHaveLength(1);
    expect(file.issues[0]?.reason).toContain("Limite");
  });
  it("reports invalid XML without exposing it as an editable section", () => {
    const file = parseDsf2(syntheticDsf2(["<Valid/>", "<Broken>"]));
    expect(file.sections.map((s) => s.rootTag)).toEqual(["Valid"]);
    expect(file.issues[0]?.reason).toContain("XML non valido");
  });
  it("exposes diagnostics when every section is unreadable", () => {
    try { parseDsf2(syntheticDsf2(["<Broken>"])); throw new Error("Expected rejection"); }
    catch (e) {
      expect(e).toBeInstanceOf(Dsf2ReadError);
      if (!(e instanceof Dsf2ReadError)) throw e;
      expect(e.issues).toHaveLength(1);
    }
  });
  it("rejects invalid budget settings", () => {
    for (const maxTotalBytes of [0, -1, Number.NaN, Infinity, 1.5]) expect(() => parseDsf2(raw, "a.dsf2", { maxTotalBytes })).toThrow("Limiti");
  });
  it("reports an orphan AACS section", () => {
    const bytes = fixture();
    const second = parseDsf2(bytes).sections[1];
    if (!second) throw new Error("Missing section");
    bytes.fill(0, BASE + second.id * SECTOR, BASE + second.id * SECTOR + PAYLOAD);
    const file = parseDsf2(bytes);
    expect(file.issues[0]?.reason).toContain("senza catena indice");
  });
});
