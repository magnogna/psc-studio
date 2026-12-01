import { useEffect, useState, useSyncExternalStore } from "react";
import { del, get, set } from "idb-keyval";
import { toast } from "sonner";
import { parseDsf2, writeDsf2, type Dsf2File, type Dsf2Section } from "./container";
import { parseSectionXml, serializeSectionXml } from "./xml";

interface State {
  file: Dsf2File | null;
  dirty: Set<number>;
  version: number;
  draftError: string | null;
  draftStatus: "idle" | "pending" | "saving" | "saved" | "error";
}

const DRAFT_KEY = "dsf2-draft";
let state: State = { file: null, dirty: new Set(), version: 0, draftError: null, draftStatus: "idle" };
const docs = new Map<number, Element>();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
let closing = false;
let draftQueue: Promise<unknown> = Promise.resolve();

function queued<T>(operation: () => Promise<T>): Promise<T> {
  const result = draftQueue.then(operation);
  draftQueue = result.catch(() => undefined);
  return result;
}
function draftFailure(error: unknown, action: string) {
  const detail = error instanceof Error ? error.message : String(error);
  state = { ...state, draftError: `${action}: ${detail}`, draftStatus: "error" };
  emit(false);
  toast.error(action, { description: `${detail}. Le modifiche aperte restano in memoria: salva anche il file .dsf2.` });
}

function emit(persist = true) {
  if (persist) state = { ...state, draftStatus: "pending" };
  state = { ...state, version: state.version + 1 };
  listeners.forEach((l) => l());
  if (persist) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = undefined; void flushDraft(); }, 600);
  }
}

export function useDoc() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => state,
  );
}

export function loadFile(buf: ArrayBuffer | Uint8Array, name: string) {
  if (closing || state.dirty.size) throw new Error("Salva e chiudi il documento aperto prima di sostituirlo.");
  const file = parseDsf2(buf, name);
  generation++;
  clearTimeout(saveTimer);
  docs.clear();
  state = { file, dirty: new Set(), version: state.version + 1, draftError: null, draftStatus: "idle" };
  emit();
  return file;
}

export async function closeFile(): Promise<boolean> {
  if (closing) return false;
  closing = true;
  clearTimeout(saveTimer);
  saveTimer = undefined;
  try {
    // A modified document remains recoverable after an intentional close.
    if (state.dirty.size) { if (!await flushDraft()) return false; }
    else await queued(() => del(DRAFT_KEY));
    generation++;
    docs.clear();
    state = { file: null, dirty: new Set(), version: state.version + 1, draftError: null, draftStatus: "idle" };
    emit(false);
    return true;
  } catch (e) { draftFailure(e, "Chiusura non riuscita: bozza non eliminata"); return false; }
  finally { closing = false; }
}

export function sectionByTag(tag: string): Dsf2Section | undefined {
  return state.file?.sections.find((s) => s.rootTag === tag);
}

export function getDoc(id: number): Element | null {
  const sec = state.file?.sections.find((s) => s.id === id);
  if (!sec || sec.kind !== "xml" || !sec.originalXml) return null;
  let el = docs.get(id);
  if (!el) {
    el = parseSectionXml(sec.originalXml);
    docs.set(id, el);
  }
  return el;
}

/** Applica una modifica a un elemento della sezione e segna la sezione come modificata. */
export function mutate(id: number, fn: () => void) {
  mutateSections([id], fn);
}

/** One notification/persist request only after a successful multi-section operation. */
export function mutateSections(ids: number[], fn: () => void) {
  if (closing) throw new Error("Salvataggio di chiusura in corso. Attendi prima di modificare il documento.");
  for (const id of ids) if (!getDoc(id)) throw new Error(`Sezione non modificabile: ${id}`);
  fn();
  for (const id of ids) state.dirty.add(id);
  emit();
}

function currentChanges() {
  const changes = new Map<number, string>();
  for (const id of state.dirty) {
    const el = docs.get(id);
    if (el) changes.set(id, serializeSectionXml(el));
  }
  return changes;
}

export function exportFile(): Uint8Array {
  if (!state.file) throw new Error("Nessun documento aperto");
  const out = writeDsf2(state.file, currentChanges());
  // Reopening one readable section is not enough: verify every edited section.
  const reopened = parseDsf2(out);
  for (const [id, xml] of currentChanges()) {
    if (reopened.sections.find((s) => s.id === id)?.originalXml !== xml) throw new Error(`Verifica del salvataggio fallita per la sezione ${id}`);
  }
  return out;
}

export async function flushDraft(): Promise<boolean> {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  if (!state.file) return true;
  const token = generation;
  const version = state.version;
  try {
    const snapshot = { name: state.file.name, raw: state.file.raw, changes: Object.fromEntries(currentChanges()), at: Date.now() };
    state = { ...state, draftStatus: "saving" };
    emit(false);
    await queued(() => set(DRAFT_KEY, snapshot));
    if (token === generation) {
      state = { ...state, draftStatus: state.version === version + 1 ? "saved" : "pending", draftError: null };
      emit(false);
    }
    return true;
  } catch (e) {
    if (token === generation) draftFailure(e, "Bozza non salvata nel browser");
    return false;
  }
}

export async function readDraftInfo(): Promise<{ name: string; at: number } | null> {
  try {
    const d = await queued(() => get(DRAFT_KEY));
    return d ? { name: d.name, at: d.at } : null;
  } catch (e) { draftFailure(e, "Impossibile leggere la bozza"); return null; }
}

export async function restoreDraft() {
  if (state.file || closing) return false;
  const token = generation;
  try {
    const d = await queued(() => get(DRAFT_KEY));
    if (!d || token !== generation || state.file) return false;
    const file = parseDsf2(d.raw, d.name);
    const restored = new Map<number, Element>();
    for (const [k, xml] of Object.entries(d.changes as Record<string, string>)) {
      const id = Number(k);
      if (!file.sections.some((s) => s.id === id && s.kind === "xml") || typeof xml !== "string") throw new Error("Bozza con sezioni non valide");
      const root = parseSectionXml(xml);
      if (root.firstElementChild?.tagName !== file.sections.find((s) => s.id === id)?.rootTag) throw new Error("Sezione della bozza non corrispondente all'originale");
      restored.set(id, root);
    }
    docs.clear();
    for (const [id, root] of restored) docs.set(id, root);
    generation++;
    state = { file, dirty: new Set(restored.keys()), version: state.version + 1, draftError: null, draftStatus: "saved" };
    emit(false);
    return true;
  } catch (e) { if (token === generation) draftFailure(e, "Impossibile ripristinare la bozza"); return false; }
}

export function downloadBytes(bytes: Uint8Array, name: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Riapre automaticamente l'ultima bozza se la pagina viene ricaricata. */
export function useAutoRestore() {
  const s = useDoc();
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (s.file || tried) return;
    void restoreDraft().finally(() => setTried(true));
  }, [s.file, tried]);
  useEffect(() => {
    const protect = (e: BeforeUnloadEvent) => {
      if (!state.dirty.size) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, []);
  return { ...s, ready: !!s.file || tried };
}
