import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import { after, before, test } from "node:test";
import { handleApi } from "../src/room/api.ts";
import { supabaseLive } from "../src/room/live.ts";
import { createRoom } from "../src/room/room.ts";
import { demoSession } from "../src/room/session.ts";
import { SupabaseStore } from "../src/room/store.ts";

/** Stands in for the endpoints we use, with the same rules as supabase/schema.sql. */
const rows = new Map<string, { room: any; version: number }>();
const pings: any[] = [];
const server = createServer(async (req: IncomingMessage, res) => {
  let s = "";
  for await (const c of req) s += c;
  const b = JSON.parse(s);
  const send = (status: number, v?: unknown) => res.writeHead(status).end(v === undefined ? "" : JSON.stringify(v));
  if (req.headers.apikey !== "public") return send(401, {});
  if (req.url === "/realtime/v1/api/broadcast") { pings.push(...b.messages); return send(202); }
  if (b.token !== "token") return send(401, { code: "42501" });
  const row = rows.get(b.room_code);
  if (req.url === "/rest/v1/rpc/half_room_get") return send(200, row ?? null);
  if (req.url === "/rest/v1/rpc/half_room_insert") { if (!row) rows.set(b.room_code, { room: b.room, version: 1 }); return send(200, !row); }
  if (req.url === "/rest/v1/rpc/half_room_update") { const ok = row?.version === b.read_version; if (ok) rows.set(b.room_code, { room: b.room, version: b.read_version + 1 }); return send(200, ok); }
  send(404, {});
});
let base = "";
before(async () => { await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as { port: number }).port}`; });
after(() => server.close());

test("store: insert, clash, versioned update, wrong token", async () => {
  const s = new SupabaseStore(`${base}/`, "public", "token");
  const room = createRoom("BCDF", demoSession, 1e12);
  assert.ok(await s.insert(room));
  assert.ok(!(await s.insert(room)));
  assert.ok(await s.update({ ...room, index: 1 } as typeof room, 1));
  assert.ok(!(await s.update(room, 1)), "an old version cannot overwrite a new one");
  assert.deepEqual([(await s.get("BCDF"))!.room.index, (await s.get("BCDF"))!.version], [1, 2]);
  assert.equal(await s.get("GHJK"), null);
  await assert.rejects(new SupabaseStore(base, "public", "wrong").get("BCDF"), /401/);
});

test("phones are pinged on joins and actions, not on polling, and the ping holds no data", async () => {
  const store = new SupabaseStore(base, "public", "token"), live = supabaseLive(base, "public");
  const call = async (method: string, path: string, token = "", b?: unknown) => (await handleApi(new Request(`http://x/api/${path}`, { method, headers: { "x-seat": token }, ...(b ? { body: JSON.stringify(b) } : {}) }), store, Date.now, live)).json() as any;
  const a = await call("POST", "rooms", "", { name: "A" });
  await call("POST", `rooms/${a.code}/join`, "", { name: "B" });
  assert.equal(pings.length, 1);
  await call("GET", `rooms/${a.code}`, a.token);
  assert.equal(pings.length, 1);
  await call("POST", `rooms/${a.code}/act`, a.token, { type: "ready", phase: "lobby", index: 0 });
  assert.deepEqual(pings[1], { topic: `room-${a.code}`, event: "change", payload: {}, private: false });
  assert.deepEqual(await call("GET", "live"), { url: base, key: "public", notes: false });
});
