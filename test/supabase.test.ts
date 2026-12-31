import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import { after, before, test } from "node:test";
import { handleApi } from "../src/room/api.ts";
import { supabaseLive } from "../src/room/live.ts";
import { createRoom } from "../src/room/room.ts";
import { demoSession } from "../src/room/session.ts";
import { ROOM_TTL_MS, SupabaseStore } from "../src/room/store.ts";

/** Stands in for the few Supabase endpoints we use; the real service is checked after deploying. */
const rows = new Map<string, { data: any; version: number; created_at: string }>();
const pings: any[] = [];
const body = async (req: IncomingMessage) => { let s = ""; for await (const c of req) s += c; return JSON.parse(s); };
const server = createServer(async (req, res) => {
  const url = new URL(req.url!, "http://x");
  const send = (status: number, v?: unknown) => res.writeHead(status).end(v === undefined ? "" : JSON.stringify(v));
  if (req.headers.apikey !== "secret") return send(401, {});
  if (url.pathname === "/realtime/v1/api/broadcast") { pings.push(...(await body(req)).messages); return send(202); }
  const code = url.searchParams.get("code")?.slice(3) ?? "";
  if (req.method === "GET") return send(200, rows.has(code) ? [rows.get(code)] : []);
  if (req.method === "POST") { const b = await body(req); if (rows.has(b.code)) return send(409, {}); rows.set(b.code, { version: 1, ...b }); return send(201); }
  if (req.method === "DELETE") { const t = url.searchParams.get("created_at")!.slice(3); for (const [k, r] of rows) if (r.created_at < t) rows.delete(k); return send(204); }
  const b = await body(req), row = rows.get(code);
  if (row?.version !== Number(url.searchParams.get("version")!.slice(3))) return send(200, []);
  rows.set(code, { ...row!, ...b });
  send(200, [{ code }]);
});
let base = "";
before(async () => { await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as { port: number }).port}`; });
after(() => server.close());

test("store: insert, clash, versioned update, expiry", async () => {
  const s = new SupabaseStore(`${base}/`, "secret");
  const room = createRoom("BCDF", demoSession, 1e12);
  assert.ok(await s.insert(room));
  assert.ok(!(await s.insert(room)));
  assert.ok(await s.update({ ...room, index: 1 }, 1));
  assert.ok(!(await s.update(room, 1)), "an old version cannot overwrite a new one");
  assert.deepEqual([(await s.get("BCDF"))!.room.index, (await s.get("BCDF"))!.version], [1, 2]);
  await s.insert(createRoom("GHJK", demoSession, 1e12 + ROOM_TTL_MS + 1));
  assert.equal(await s.get("BCDF"), null);
  await assert.rejects(new SupabaseStore(base, "wrong").get("GHJK"), /401/);
});

test("phones are pinged on joins and actions, not on polling, and the ping holds no data", async () => {
  const store = new SupabaseStore(base, "secret"), live = supabaseLive(base, "secret", "public");
  const call = async (method: string, path: string, token = "", b?: unknown) => (await handleApi(new Request(`http://x/api/${path}`, { method, headers: { "x-seat": token }, ...(b ? { body: JSON.stringify(b) } : {}) }), store, Date.now, live)).json() as any;
  const a = await call("POST", "rooms", "", { name: "A" });
  await call("POST", `rooms/${a.code}/join`, "", { name: "B" });
  assert.equal(pings.length, 1);
  await call("GET", `rooms/${a.code}`, a.token);
  assert.equal(pings.length, 1);
  await call("POST", `rooms/${a.code}/act`, a.token, { type: "ready", phase: "lobby", index: 0 });
  assert.deepEqual(pings[1], { topic: `room-${a.code}`, event: "change", payload: {}, private: false });
  assert.deepEqual(await call("GET", "live"), { url: base, key: "public" });
});
