import { get, update } from "idb-keyval";

export type ArchiveKind = "impresa" | "persona" | "fase";
export interface ArchiveEntry {
  id: string;
  kind: ArchiveKind;
  name: string;
  fields: Record<string, string>;
  createdAt: number;
}
const KEY = "certus-archive";

export async function listArchive(): Promise<ArchiveEntry[]> {
  return ((await get(KEY)) as ArchiveEntry[] | undefined) ?? [];
}
export async function addToArchive(e: Omit<ArchiveEntry, "id" | "createdAt">) {
  const entry = { ...e, id: crypto.randomUUID(), createdAt: Date.now() };
  await update<ArchiveEntry[]>(KEY, (all = []) => [entry, ...all]);
}
export async function removeFromArchive(id: string) {
  await update<ArchiveEntry[]>(KEY, (all = []) => all.filter((e) => e.id !== id));
}
export async function updateArchive(entry: Pick<ArchiveEntry, "id"> & Partial<Omit<ArchiveEntry, "id">>) {
  await update<ArchiveEntry[]>(KEY, (all = []) => all.map((e) => e.id === entry.id
    ? { ...e, ...entry, fields: { ...e.fields, ...entry.fields } }
    : e));
}

export const KIND_FOR_TAG: Record<string, ArchiveKind> = {
  ItemCommittenti: "persona",
  ItemResponsabili: "persona",
  ItemImpresa: "impresa",
  ItemLavorazione: "fase",
};
export const KIND_LABEL: Record<ArchiveKind, string> = { impresa: "Imprese", persona: "Persone e committenti", fase: "Fasi di lavoro" };
