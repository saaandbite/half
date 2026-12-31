import type { IncomingMessage, ServerResponse } from "node:http";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { handleApi } from "./src/room/api.ts";
import { MemoryStore } from "./src/room/store.ts";

/** Serves /api from this process, so two phones on the same wifi can play without any hosting. */
function localApi(): Plugin {
  const store = new MemoryStore();
  const serve = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (!req.url?.startsWith("/api/")) return next();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) if ((size += c.length) <= 20_000) chunks.push(c);
    const out = await handleApi(
      new Request(`http://local${req.url}`, {
        method: req.method,
        headers: { "x-seat": String(req.headers["x-seat"] ?? ""), "x-lang": String(req.headers["x-lang"] ?? "") },
        ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
      }),
      store,
    );
    res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
  };
  return {
    name: "half-local-api",
    configureServer: (s) => void s.middlewares.use(serve),
    configurePreviewServer: (s) => void s.middlewares.use(serve),
  };
}

export default defineConfig({ plugins: [react(), tailwindcss(), localApi()] });
