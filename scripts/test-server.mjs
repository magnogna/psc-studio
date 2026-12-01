/**
 * Server statico di test per verificare la distribuzione compilata di PSC Studio.
 * Serve i file dalla directory dist/ e consente di testare il caricamento
 * del manifest, degli schemi e degli archivi via HTTP.
 */

import { serve } from "bun";

const PORT = 8765;
const ROOT = "dist";

function getContentType(filePath) {
  const ext = filePath.split(".").pop()?.toLowerCase();
  const types = {
    html: "text/html",
    css: "text/css",
    js: "application/javascript",
    json: "application/json",
    ico: "image/x-icon",
    txt: "text/plain",
  };
  return types[ext] || "application/octet-stream";
}

const server = serve({
  port: PORT,
  fetch(req) {
    const url = new URL(req.url);
    let path = url.pathname === "/" ? "/index.html" : url.pathname;

    if (path.includes("..")) {
      return new Response("Forbidden", { status: 403 });
    }

    const filePath = ROOT + path;

    try {
      const file = Bun.file(filePath);
      if (file.exists()) {
        const contentType = getContentType(filePath);
        return new Response(file.stream(), {
          headers: { "content-type": contentType },
        });
      }
      return new Response("Not Found", { status: 404 });
    } catch {
      return new Response("Internal Server Error", { status: 500 });
    }
  },
});

console.log(`Server di test in ascolto su http://localhost:${PORT}`);
console.log(`Servendo file da: ${ROOT}/`);
console.log(`Premi Ctrl+C per fermare.`);
