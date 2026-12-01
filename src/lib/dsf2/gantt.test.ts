import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, diffDays, fmtIt, ganttRows, parseDuration, parseIt, setGanttDuration, setGanttStart } from "./gantt";
import { closeFile, loadFile } from "./store";
import { sampleDsf2, sampleXml, syntheticDsf2 } from "@/test/dsf2-fixture";

vi.mock("idb-keyval", () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));
afterEach(async () => { await closeFile(); });

describe("date e Gantt", () => {
  it.each(["31/02/2026", "29/02/2026", "31/04/2026", "00/01/2026", "01/00/2026", "01/13/2026", "01/01/0000", "1/1/2026", "", "2026-01-01"])("rejects impossible/malformed date %s", (value) => {
    expect(parseIt(value)).toBeNull();
  });
  it("accepts leap day and low years without JS year normalization", () => {
    expect(parseIt("29/02/2024")?.toISOString()).toBe("2024-02-29T00:00:00.000Z");
    expect(parseIt("01/01/0099")?.getUTCFullYear()).toBe(99);
  });
  it("keeps UTC day arithmetic across month/year and daylight-saving boundaries", () => {
    const date = parseIt("31/12/2026");
    const dst = parseIt("28/03/2026");
    if (!date || !dst) throw new Error("Missing valid date");
    expect(fmtIt(addDays(date, 1))).toBe("01/01/2027");
    expect(fmtIt(addDays(dst, 2))).toBe("30/03/2026");
    expect(diffDays(dst, addDays(dst, 2))).toBe(2);
  });
  it("preserves existing valid start dates and inclusive duration", () => {
    loadFile(sampleDsf2(), "gantt.dsf2");
    const row = ganttRows()?.rows.find((r) => r.title === "Fase sintetica");
    if (!row?.start) throw new Error("Missing phase");
    expect(fmtIt(row.start)).toBe("01/01/2026");
    expect(row.days).toBe(2);
    expect(fmtIt(addDays(row.start, row.days - 1))).toBe("02/01/2026");
  });
  it("does not silently normalize invalid imported dates/durations", () => {
    loadFile(syntheticDsf2(sampleXml.map((xml) => xml.replace("01/01/2026", "31/02/2026").replace('Durata="2"', 'Durata="-2"'))), "bad.dsf2");
    const row = ganttRows()?.rows.find((r) => r.title === "Fase sintetica");
    expect(row?.start).toBeNull();
    expect(row?.days).toBeNaN();
    expect(row?.task?.getAttribute("DtInizio")).toBe("31/02/2026");
    expect(row?.task?.getAttribute("Durata")).toBe("-2");
  });
  it.each(["", "0", "-1", "1.5", "NaN", "Infinity", "9007199254740992"])("rejects invalid duration %s", (value) => {
    expect(parseDuration(value)).toBeNull();
  });
  it("rejects impossible edits without changing the original task", () => {
    const task = new DOMParser().parseFromString('<Task DtInizio="01/01/2026" Durata="2"/>', "application/xml").documentElement;
    expect(() => setGanttStart(task, "2026-02-31")).toThrow("Data non valida");
    expect(() => setGanttDuration(task, "0")).toThrow("Durata non valida");
    expect(task.getAttribute("DtInizio")).toBe("01/01/2026");
    expect(task.getAttribute("Durata")).toBe("2");
    setGanttStart(task, "2024-02-29");
    setGanttDuration(task, "3");
    expect(task.getAttribute("DtInizio")).toBe("29/02/2024");
    expect(task.getAttribute("Durata")).toBe("3");
  });
});