import { getDoc, sectionByTag } from "./store";

export interface GanttRow {
  lav: Element;
  task: Element | null;
  title: string;
  folder: boolean;
  depth: number;
  start: Date | null;
  days: number;
  color: string;
}

export function parseIt(d: string | null): Date | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d ?? "");
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}
export function parseDuration(value: string | null): number | null {
  if (value === null) return 1;
  if (!/^\d+$/.test(value)) return null;
  const days = Number(value);
  return Number.isSafeInteger(days) && days >= 1 ? days : null;
}
export function setGanttStart(task: Element, iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const value = m ? `${m[3]}/${m[2]}/${m[1]}` : "";
  if (!parseIt(value)) throw new Error("Data non valida: usa una data esistente.");
  task.setAttribute("DtInizio", value);
}
export function setGanttDuration(task: Element, value: string) {
  const days = parseDuration(value);
  if (days === null) throw new Error("Durata non valida: usa un numero intero positivo.");
  task.setAttribute("Durata", String(days));
}
export function fmtIt(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
export const diffDays = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000);

export function ganttRows(): { id: number; rows: GanttRow[] } | null {
  const sec = sectionByTag("CollectionLavorazioni");
  if (!sec) return null;
  const root = getDoc(sec.id);
  if (!root) return null;
  const items = Array.from(root.querySelectorAll("CollectionLavorazioni > ItemLavorazione"));
  const byId = new Map(items.map((i) => [i.getAttribute("IdND"), i]));
  const depthOf = (el: Element): number => {
    let d = 0;
    let p = byId.get(el.getAttribute("IdPrnt"));
    while (p && p.getAttribute("IsRoot") !== "true" && d < 10) { d++; p = byId.get(p.getAttribute("IdPrnt")); }
    return d;
  };
  const rows: GanttRow[] = items
    .filter((i) => i.getAttribute("IsRoot") !== "true")
    .map((lav) => {
      const task = lav.querySelector(":scope > CollectionLvTaskGantt > ItemLvTaskGantt");
      return {
        lav,
        task,
        title: lav.getAttribute("Titolo") ?? "",
        folder: lav.getAttribute("IsCartella") === "true",
        depth: depthOf(lav),
        start: parseIt(task?.getAttribute("DtInizio") ?? null),
        days: parseDuration(task?.getAttribute("Durata") ?? null) ?? Number.NaN,
        color: task?.getAttribute("Colore") || "",
      };
    });
  return { id: sec.id, rows };
}
