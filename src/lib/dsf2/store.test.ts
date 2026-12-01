import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));
import { del, get, set } from "idb-keyval";
import { closeFile, exportFile, flushDraft, getDoc, loadFile, mutate, readDraftInfo, restoreDraft, sectionByTag } from "./store";
import { sampleDsf2 } from "@/test/dsf2-fixture";

afterEach(async () => {
  vi.mocked(set).mockReset(); vi.mocked(del).mockReset(); vi.mocked(get).mockReset();
  await closeFile(); vi.useRealTimers(); vi.clearAllMocks();
});

function edit(value: string) {
  const sec = sectionByTag("CollectionComm");
  const el = sec ? getDoc(sec.id)?.querySelector('[IdND="2"]') : null;
  if (!sec || !el) throw new Error("Missing committente");
  mutate(sec.id, () => el.setAttribute("Indir", value));
}

describe("bozza locale", () => {
  it("annulla il salvataggio pendente quando il documento viene chiuso", async () => {
    vi.useFakeTimers();
    loadFile(sampleDsf2(), "sintetico.dsf2");
    expect(vi.getTimerCount()).toBe(1);
    await closeFile();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(600);
    expect(set).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith("dsf2-draft");
  });
  it("flushes pending modifications on close and keeps them recoverable", async () => {
    vi.useFakeTimers();
    const raw = sampleDsf2();
    loadFile(raw, "bozza.dsf2");
    edit("Via modificata");
    expect(await closeFile()).toBe(true);
    expect(set).toHaveBeenCalledTimes(1);
    const snapshot = vi.mocked(set).mock.calls[0]?.[1];
    if (!snapshot) throw new Error("Missing saved draft");
    vi.mocked(get).mockResolvedValue(snapshot);
    expect(await restoreDraft()).toBe(true);
    expect(new TextDecoder().decode(getDoc(sectionByTag("CollectionComm")?.id ?? -1)?.ownerDocument ? new TextEncoder().encode(getDoc(sectionByTag("CollectionComm")?.id ?? -1)?.querySelector('[IdND="2"]')?.getAttribute("Indir") ?? "") : new Uint8Array())).toBe("Via modificata");
    expect(vi.getTimerCount()).toBe(0);
  });
  it("orders an in-flight save before clean-close deletion", async () => {
    loadFile(sampleDsf2(), "bozza.dsf2");
    let resolve: (() => void) | undefined;
    vi.mocked(set).mockImplementationOnce(() => new Promise<void>((done) => { resolve = done; }));
    const pending = flushDraft();
    await Promise.resolve();
    const closing = closeFile();
    expect(del).not.toHaveBeenCalled();
    if (!resolve) throw new Error("Save was not started");
    resolve();
    expect(await pending).toBe(true);
    expect(await closing).toBe(true);
    expect(del).toHaveBeenCalledWith("dsf2-draft");
  });
  it("keeps the document open if IndexedDB fails during modified close", async () => {
    loadFile(sampleDsf2(), "bozza.dsf2");
    edit("Via non persa");
    const before = exportFile();
    vi.mocked(set).mockRejectedValueOnce(new Error("quota exceeded"));
    expect(await closeFile()).toBe(false);
    expect(exportFile()).toEqual(before);
    expect(await flushDraft()).toBe(true);
  });
  it("handles read errors and corrupt drafts without partially restoring", async () => {
    vi.mocked(get).mockRejectedValueOnce(new Error("IndexedDB blocked"));
    expect(await readDraftInfo()).toBeNull();
    vi.mocked(get).mockResolvedValueOnce({ raw: sampleDsf2(), name: "bad.dsf2", changes: { 1: "<Broken>" } });
    expect(await restoreDraft()).toBe(false);
    expect(() => exportFile()).toThrow("Nessun documento");
  });
  it("does not overwrite edits with a new file", async () => {
    loadFile(sampleDsf2(), "first.dsf2");
    edit("Via protetta");
    expect(() => loadFile(sampleDsf2(), "second.dsf2")).toThrow("Salva e chiudi");
    expect(getDoc(sectionByTag("CollectionComm")?.id ?? -1)?.querySelector('[IdND="2"]')?.getAttribute("Indir")).toBe("Via protetta");
  });
  it("does not allow a delayed restore to replace a newly opened file", async () => {
    let resolve: ((value: unknown) => void) | undefined;
    vi.mocked(get).mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const restoring = restoreDraft();
    await Promise.resolve();
    loadFile(sampleDsf2(), "new.dsf2");
    if (!resolve) throw new Error("Read was not started");
    resolve({ raw: sampleDsf2(), name: "old.dsf2", changes: {} });
    expect(await restoring).toBe(false);
    expect(sectionByTag("CollectionComm")).toBeDefined();
  });
});