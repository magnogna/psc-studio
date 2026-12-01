/**
 * Script di copia della directory data/ in dist/data/ dopo la build Vite.
 *
 * Vite non copia automaticamente le directory non importate dai moduli JS.
 * Questa operazione è necessaria per pubblicare gli archivi JSON condivisi
 * e i JSON Schema su Codeberg Pages insieme al frontend statico.
 *
 * Eseguito automaticamente dallo script "build" di package.json:
 *   bun run build  →  vite build && bun scripts/copy-data.mjs
 */

import { mkdir, cp, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const SOURCE = join(process.cwd(), "data");
const DEST = join(process.cwd(), "dist", "data");

async function copyRecursive(src, dest) {
  const entries = await readdir(src, { withFileTypes: true });
  await mkdir(dest, { recursive: true });
  for (const entry of entries) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyRecursive(srcPath, destPath);
    } else {
      await cp(srcPath, destPath, { force: true });
    }
  }
}

async function main() {
  try {
    await stat(SOURCE);
  } catch {
    console.warn("[copy-data] directory 'data/' non trovata, salto la copia.");
    process.exit(0);
  }

  await copyRecursive(SOURCE, DEST);
  console.log(`[copy-data] copiato ${SOURCE} → ${DEST}`);
}

main().catch((err) => {
  console.error("[copy-data] errore durante la copia:", err);
  process.exit(1);
});
