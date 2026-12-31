import type { IncomingMessage, ServerResponse } from "node:http";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { nodeHandler } from "./src/room/node.ts";

/** Serves /api from this process, so two phones on the same wifi can play without any hosting. */
function localApi(): Plugin {
  let handler: ReturnType<typeof nodeHandler>;
  const serve = (req: IncomingMessage, res: ServerResponse, next: () => void) => (req.url?.startsWith("/api/") ? void (handler ??= nodeHandler())(req, res) : next());
  return {
    name: "half-local-api",
    configureServer: (s) => void s.middlewares.use(serve),
    configurePreviewServer: (s) => void s.middlewares.use(serve),
  };
}

export default defineConfig({ plugins: [react(), tailwindcss(), localApi()] });
