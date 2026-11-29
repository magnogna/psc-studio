import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArchiveEntry } from "./archive";

const storage = vi.hoisted(() => new Map<string, unknown>());
vi.mock("idb-keyval", () => ({
  get: async (key: string) => structuredClone(storage.get(key)),
  set: async (key: string, value: unknown) => { storage.set(key, structuredClone(value)); },
  update: async (key: string, change: (value: unknown) => unknown) => {
    storage.set(key, structuredClone(change(structuredClone(storage.get(key)))));
  },
}));

import { addToArchive, listArchive, removeFromArchive, updateArchive } from "./archive";

beforeEach(() => storage.clear());

describe("archivio locale", () => {
  it("conserva entrambe le modifiche quando si aggiornano due campi separatamente", async () => {
    await addToArchive({ kind: "impresa", name: "Impresa sintetica", fields: { Citta: "Roma", Indir: "Via Uno" } });
    const entry = (await listArchive())[0];
    if (!entry) throw new Error("Elemento di prova non creato");
    await updateArchive({ id: entry.id, fields: { Citta: "Milano" } });
    await updateArchive({ id: entry.id, fields: { Indir: "Via Due" } });
    expect((await listArchive())[0]).toEqual({ ...entry, fields: { Citta: "Milano", Indir: "Via Due" } });
  });

  it("non perde elementi aggiunti contemporaneamente", async () => {
    await Promise.all([
      addToArchive({ kind: "persona", name: "Persona A", fields: {} }),
      addToArchive({ kind: "persona", name: "Persona B", fields: {} }),
    ]);
    expect((await listArchive()).map((entry) => entry.name).sort()).toEqual(["Persona A", "Persona B"]);
  });

  it("non ricrea un elemento eliminato quando arriva un aggiornamento tardivo", async () => {
    await addToArchive({ kind: "fase", name: "Fase sintetica", fields: { Titolo: "Fase A" } });
    const entry = (await listArchive())[0];
    if (!entry) throw new Error("Elemento di prova non creato");
    await removeFromArchive(entry.id);
    await updateArchive({ id: entry.id, fields: { Titolo: "Fase B" } });
    expect(await listArchive()).toEqual([]);
  });

  it("mantiene metadati e campi non modificati", async () => {
    const entry: ArchiveEntry = { id: "sintetico", kind: "persona", name: "Persona sintetica", createdAt: 123, fields: { Citta: "Roma", Tel: "numero sintetico" } };
    storage.set("certus-archive", [entry]);
    await updateArchive({ id: entry.id, fields: { Citta: "Milano" } });
    expect((await listArchive())[0]).toEqual({ ...entry, fields: { Citta: "Milano", Tel: "numero sintetico" } });
  });
});