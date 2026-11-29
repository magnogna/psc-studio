import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("idb-keyval", () => ({ get: vi.fn(), set: vi.fn(), del: vi.fn() }));
import { del, set } from "idb-keyval";
import { closeFile, loadFile } from "./store";
import { sampleDsf2 } from "@/test/dsf2-fixture";

afterEach(() => { closeFile(); vi.useRealTimers(); vi.clearAllMocks(); });

describe("bozza locale", () => {
  it("annulla il salvataggio pendente quando il documento viene chiuso", async () => {
    vi.useFakeTimers();
    loadFile(sampleDsf2(), "sintetico.dsf2");
    expect(vi.getTimerCount()).toBe(1);
    closeFile();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(600);
    expect(set).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledWith("dsf2-draft");
  });
});