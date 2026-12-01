import { get, set } from "idb-keyval";
import { parseDsf2, type Dsf2File } from "./container";
import { parseSectionXml } from "./xml";
import { getDoc, mutateSections, sectionByTag } from "./store";

export interface ArchiveFileRec { id: string; name: string; raw: Uint8Array; addedAt: number }
const KEY = "certus-archive-files";

export async function listArchiveFiles(): Promise<ArchiveFileRec[]> {
  return ((await get(KEY)) as ArchiveFileRec[] | undefined) ?? [];
}
export async function addArchiveFile(name: string, raw: Uint8Array) {
  parseDsf2(raw, name); // valida
  const all = (await listArchiveFiles()).filter((f) => f.name !== name);
  all.push({ id: crypto.randomUUID(), name, raw, addedAt: Date.now() });
  await set(KEY, all);
}
export async function removeArchiveFile(id: string) {
  await set(KEY, (await listArchiveFiles()).filter((f) => f.id !== id));
}

export interface ArchiveSource { file: Dsf2File; roots: Map<string, Element> }

export function openArchive(rec: ArchiveFileRec): ArchiveSource {
  const file = parseDsf2(rec.raw, rec.name);
  return { file, roots: new Map() };
}

export function archiveRoot(src: ArchiveSource, tag: string): Element | null {
  let r = src.roots.get(tag);
  if (!r) {
    const sec = src.file.sections.find((s) => s.rootTag === tag);
    if (!sec?.originalXml) return null;
    r = parseSectionXml(sec.originalXml);
    src.roots.set(tag, r);
  }
  return r;
}

/** Sezioni che possono contenere figli collegati (fase › lavoratori › attrezzi › rischi › misure). */
const LINKED = ["CollectionLavorazioni", "CollectionLavoratori", "CollectionMacchine", "CollectionAttrezzi", "CollectionRischi", "CollectionPrevenzioni", "CollectionSegnaletica", "CollectionLvCoord"];

const items = (root: Element) => Array.from(root.firstElementChild?.children ?? []).filter((e) => e.tagName.startsWith("Item"));

/**
 * Copia un elemento dell'archivio (con tutti i suoi figli, anche nelle altre sezioni collegate)
 * nel documento aperto, assegnando nuovi identificativi.
 */
export function insertFromArchive(src: ArchiveSource, tag: string, el: Element): number {
  if (src.file.issues.length) throw new Error("Archivio letto solo parzialmente: inserimento bloccato per evitare copie incomplete.");
  const tags = LINKED.includes(tag) ? LINKED : [tag];
  // indice archivio: "TpPrnt:IdPrnt" -> elementi figli
  const children = new Map<string, { tag: string; el: Element }[]>();
  const identities = new Map<string, Element>();
  const keyOf = (item: Element) => `${item.getAttribute("Tp")}:${item.getAttribute("IdND")}`;
  for (const t of tags) {
    const r = archiveRoot(src, t);
    if (!r) continue;
    for (const it of items(r)) {
      const tp = it.getAttribute("Tp");
      const id = it.getAttribute("IdND");
      if (!tp || !id || !/^\d+$/.test(tp) || !/^\d+$/.test(id)) throw new Error(`Identificativo non valido in ${t}`);
      const identity = keyOf(it);
      if (identities.has(identity)) throw new Error(`Identificativo duplicato nell'archivio: ${identity}`);
      identities.set(identity, it);
      if (it.getAttribute("IsRoot") === "true") continue;
      const k = `${it.getAttribute("TpPrnt")}:${it.getAttribute("IdPrnt")}`;
      if (it.getAttribute("TpPrnt") === "0") continue;
      const list = children.get(k) ?? [];
      list.push({ tag: t, el: it });
      children.set(k, list);
    }
  }
  if (identities.get(keyOf(el)) !== el || !items(archiveRoot(src, tag) ?? el).includes(el)) throw new Error("Elemento non appartenente alla sezione selezionata.");
  for (const it of identities.values()) {
    if (it.getAttribute("IsRoot") === "true" || it.getAttribute("TpPrnt") === "0") continue;
    const parent = `${it.getAttribute("TpPrnt")}:${it.getAttribute("IdPrnt")}`;
    if (!identities.has(parent)) throw new Error(`Riferimento padre non trovato: ${parent}`);
  }
  // stato dei target
  const targets = new Map<string, { id: number; coll: Element; next: number }>();
  const target = (t: string) => {
    let x = targets.get(t);
    if (x) return x;
    const sec = sectionByTag(t);
    const root = sec ? getDoc(sec.id) : null;
    const coll = root?.firstElementChild;
    if (!sec || !coll) return null;
    let max = Number(coll.getAttribute("CountId") ?? 0);
    const ids = new Set<string>();
    for (const it of Array.from(coll.children)) {
      const id = it.getAttribute("IdND");
      if (!id || !/^\d+$/.test(id) || ids.has(id)) throw new Error(`Identificativi di destinazione non validi in ${t}`);
      ids.add(id);
      max = Math.max(max, Number(id));
    }
    if (!Number.isSafeInteger(max) || max < 0 || max >= Number.MAX_SAFE_INTEGER) throw new Error(`Contatore non valido in ${t}`);
    x = { id: sec.id, coll, next: max + 1 };
    targets.set(t, x);
    return x;
  };

  const main = target(tag);
  if (!main) throw new Error("Il documento aperto non ha questa sezione.");
  const rootItem = Array.from(main.coll.children).find((e) => e.getAttribute("IsRoot") === "true");
  if (!rootItem?.getAttribute("Tp") || !rootItem.getAttribute("IdND")) throw new Error("Radice della sezione di destinazione non valida.");
  // Validate/prepare all clones without touching the live destination DOMs.
  const plan: { coll: Element; nodes: Node[] }[] = [];
  const active = new Set<string>();
  const visited = new Set<string>();
  type Work = { tag: string; el: Element; parentId: string; parentTp: string; exit?: boolean };
  const stack: Work[] = [{ tag, el, parentId: rootItem.getAttribute("IdND") ?? "", parentTp: rootItem.getAttribute("Tp") ?? "" }];
  while (stack.length) {
    const work = stack.pop();
    if (!work) break;
    const identity = keyOf(work.el);
    if (work.exit) { active.delete(identity); continue; }
    if (active.has(identity)) throw new Error(`Riferimento circolare nell'archivio: ${identity}`);
    if (visited.has(identity)) throw new Error(`Riferimento ripetuto nell'archivio: ${identity}`);
    visited.add(identity);
    active.add(identity);
    const { tag: t, el: srcEl, parentId, parentTp } = work;
    const tg = target(t);
    if (!tg) throw new Error(`Sezione di destinazione mancante: ${t}`);
    if (!Number.isSafeInteger(tg.next + 1)) throw new Error(`Identificativi esauriti in ${t}`);
    const clone = tg.coll.ownerDocument.importNode(srcEl, true) as Element;
    const newId = String(tg.next++);
    clone.setAttribute("IdND", newId);
    clone.setAttribute("IdPrnt", parentId);
    clone.setAttribute("TpPrnt", parentTp);
    clone.setAttribute("IsRoot", "false");
    plan.push({ coll: tg.coll, nodes: [tg.coll.ownerDocument.createTextNode("\t\t"), clone, tg.coll.ownerDocument.createTextNode("\r\n")] });
    stack.push({ ...work, exit: true });
    const kids = children.get(`${srcEl.getAttribute("Tp")}:${srcEl.getAttribute("IdND")}`) ?? [];
    for (const k of [...kids].reverse()) stack.push({ ...k, parentId: newId, parentTp: srcEl.getAttribute("Tp") ?? "0" });
  }
  const counters = [...targets.values()].map((tg) => ({ ...tg, before: tg.coll.getAttribute("CountId") }));
  mutateSections(counters.map((tg) => tg.id), () => {
    try {
      for (const entry of plan) for (const node of entry.nodes) entry.coll.appendChild(node);
      for (const tg of counters) tg.coll.setAttribute("CountId", String(tg.next));
    } catch (error) {
      for (const entry of plan) for (const node of entry.nodes) if (node.parentNode === entry.coll) entry.coll.removeChild(node);
      for (const tg of counters) {
        if (tg.before === null) tg.coll.removeAttribute("CountId");
        else tg.coll.setAttribute("CountId", tg.before);
      }
      throw error;
    }
  });
  return plan.length;
}

/** Figli diretti (stessa sezione) di un elemento dell'archivio, per la navigazione ad albero. */
export function archiveChildren(root: Element, parent: Element | null): Element[] {
  const all = items(root);
  if (!parent) {
    const r = all.find((e) => e.getAttribute("IsRoot") === "true");
    if (!r) return all;
    return all.filter((e) => e.getAttribute("IdPrnt") === r.getAttribute("IdND") && e.getAttribute("TpPrnt") === r.getAttribute("Tp") && e !== r);
  }
  return all.filter((e) => e.getAttribute("IdPrnt") === parent.getAttribute("IdND") && e.getAttribute("TpPrnt") === parent.getAttribute("Tp"));
}
