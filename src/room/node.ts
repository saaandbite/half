import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApi } from "./api.ts";
import { supabaseLive } from "./live.ts";
import { MemoryStore, SupabaseStore, type Store } from "./store.ts";

const MAX_BODY = 20_000;

/** The API as a plain Node handler, used by the local server and by Vercel. */
export function nodeHandler(env: NodeJS.ProcessEnv = process.env) {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret, SUPABASE_PUBLISHABLE_KEY: publishable } = env;
  // Serverless copies do not share memory, so two phones would land in different rooms.
  if (env.VERCEL && !(url && secret)) return (_: IncomingMessage, res: ServerResponse) => void res.writeHead(500, { "content-type": "application/json" }).end('{"error":"SUPABASE_URL and SUPABASE_SECRET_KEY are not set"}');
  const store: Store = url && secret ? new SupabaseStore(url, secret) : new MemoryStore();
  const live = url && secret && publishable ? supabaseLive(url, secret, publishable) : undefined;
  return async (req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) if ((size += c.length) <= MAX_BODY) chunks.push(c);
    const out = size > MAX_BODY ? new Response('{"error":"bad_request"}', { status: 413 }) : await handleApi(
      new Request(new URL(req.url ?? "/", "http://half"), {
        method: req.method,
        headers: { "x-seat": String(req.headers["x-seat"] ?? ""), "x-lang": String(req.headers["x-lang"] ?? "") },
        ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
      }),
      store, Date.now, live,
    );
    res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
  };
}
