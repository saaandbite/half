import { randomInt, randomUUID } from "node:crypto";
import { isLang } from "../lang.ts";
import { RoomError, act, createRoom, join, seatOf, tick, view, type Action, type Room } from "./room.ts";
import { demoSession } from "./session.ts";
import type { Live } from "./live.ts";
import type { Store } from "./store.ts";

// No vowels or look-alikes: codes stay easy to read aloud and never spell a word.
const LETTERS = "BCDFGHJKMNPQRSTVWXZ";
const newCode = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
const SEEN_EVERY_MS = 2_000;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const cleanName = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 20) : "");

function parseAction(b: any): Action {
  if (b?.type === "ready" && typeof b.phase === "string" && Number.isInteger(b.index)) return { type: "ready", phase: b.phase, index: b.index };
  if (b?.type === "agree" && Number.isInteger(b.proposal)) return { type: "agree", proposal: b.proposal };
  if (b?.type === "propose" && Number.isInteger(b.index) && Array.isArray(b.answers) && b.answers.length <= 10) {
    const answers = b.answers.map((a: any) => {
      if (typeof a?.id !== "string" || !Array.isArray(a.value) || a.value.length > 20 || a.value.some((x: unknown) => typeof x !== "string" || x.length > 80)) throw new RoomError(400, "bad_request");
      return { id: a.id, value: a.value.map((x: string) => x.trim()).filter(Boolean) };
    });
    return { type: "propose", index: b.index, answers };
  }
  throw new RoomError(400, "bad_request");
}

/** Read, change, save; starts over when both phones write at the same moment. */
async function change<T>(store: Store, code: string, fn: (room: Room) => { save: boolean; result: T }): Promise<T> {
  for (let i = 0; i < 6; i++) {
    const row = await store.get(code);
    if (!row) throw new RoomError(404, "no_room");
    const { save, result } = fn(row.room);
    if (!save || (await store.update(row.room, row.version))) return result;
  }
  throw new RoomError(503, "busy");
}

export async function handleApi(req: Request, store: Store, now: () => number = Date.now, live?: Live): Promise<Response> {
  try {
    if (new URL(req.url).pathname === "/api/live") return reply(200, live?.client ?? {});
    const [, code = "", verb = ""] = new URL(req.url).pathname.replace(/^\/api\//, "").toUpperCase().split("/");
    const body: any = req.method === "POST" ? await req.json().catch(() => null) : null;
    const token = req.headers.get("x-seat") ?? "";
    const asked = req.headers.get("x-lang");
    const lang = isLang(asked) ? asked : "en";

    if (req.method === "POST" && !code) {
      const mine = randomUUID();
      for (let i = 0; i < 10; i++) {
        const room = createRoom(newCode(), demoSession, now());
        join(room, cleanName(body?.name), mine, now(), lang);
        if (await store.insert(room)) return reply(201, { code: room.code, token: mine });
      }
      throw new RoomError(503, "busy");
    }
    if (req.method === "POST" && verb === "JOIN") {
      const mine = randomUUID();
      await change(store, code, (r) => {
        tick(r, now());
        return { save: true, result: join(r, cleanName(body?.name), mine, now(), lang) };
      });
      await live?.ping(code);
      return reply(200, { code, token: mine });
    }
    if ((req.method === "GET" && !verb) || (req.method === "POST" && verb === "ACT")) {
      const action = req.method === "POST" ? parseAction(body) : null;
      const { v, moved } = await change(store, code, (r) => {
        const seat = seatOf(r, token);
        const t = now();
        const before = `${r.phase}${r.index}`;
        tick(r, t);
        const me = r.players[seat]!;
        const stale = t - me.seenAt >= SEEN_EVERY_MS || me.lang !== lang;
        me.lang = lang;
        if (action || stale) me.seenAt = t;
        if (action) act(r, seat, action);
        const moved = `${r.phase}${r.index}` !== before;
        if (moved) r.phaseAt = t;
        return { save: !!action || stale || moved, result: { v: view(r, seat, t, lang), moved: !!action || moved } };
      });
      if (moved) await live?.ping(code);
      return reply(200, v);
    }
    throw new RoomError(404, "not_found");
  } catch (e) {
    if (e instanceof RoomError) return reply(e.status, { error: e.message });
    console.error(e);
    return reply(500, { error: "server" });
  }
}
