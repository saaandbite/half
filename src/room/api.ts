import { randomInt, randomUUID } from "node:crypto";
import { isLang, type Lang } from "../lang.ts";
import { QuotaError } from "../pipeline/llm.ts";
import { RoomError, act, createRoom, join, seatOf, tick, view, type Action, type Room } from "./room.ts";
import { demoSession } from "./session.ts";
import type { Live } from "./live.ts";
import { KINDS, MIN_TEXT, limitCode, prepare, progress, stage, step, toItem, type Job } from "./make.ts";
import type { Llm } from "../pipeline/llm.ts";
import type { Row, Store } from "./store.ts";

// No vowels or look-alikes: codes stay easy to read aloud and never spell a word.
const LETTERS = "BCDFGHJKMNPQRSTVWXZ";
const newCode = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
const SEEN_EVERY_MS = 2_000;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const cleanName = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 20) : "");

function parseAction(b: any): Action {
  if (b?.type === "ready" && typeof b.phase === "string" && Number.isInteger(b.index)) return { type: "ready", phase: b.phase, index: b.index };
  if (b?.type === "demo") return { type: "demo" };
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

/** What writes and tests questions from notes, and who is asking (for the daily limit). */
export interface Maker { models: { writer: Llm; tester: Llm }; address: string }

const JOBS_PER_DAY = 5;
const STEP_MS = 55_000;

async function insertNew(store: Store, build: (code: string) => Row): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const row = build(newCode());
    if (await store.insert(row)) return row.code;
  }
  throw new RoomError(503, "busy");
}

/** Counts one more job for this address today. The address itself is never stored. */
async function countJob(store: Store, address: string, now: number) {
  const code = limitCode(address, new Date(now).toISOString().slice(0, 10));
  for (let i = 0; i < 4; i++) {
    const row = await store.get<Row & { used: number }>(code);
    if (row && row.room.used >= JOBS_PER_DAY) throw new RoomError(429, "limit");
    if (row ? await store.update({ ...row.room, used: row.room.used + 1 } as Row, row.version) : await store.insert({ code, createdAt: now, used: 1 } as Row)) return;
  }
}

async function startJob(store: Store, maker: Maker, body: any, lang: Lang, now: number) {
  const material = typeof body?.text === "string" ? prepare(body.text, typeof body.topic === "string" ? body.topic.slice(0, 200) : "") : "";
  if (material.length < MIN_TEXT) throw new RoomError(400, "short");
  await countJob(store, maker.address, now);
  const token = randomUUID();
  const code = await insertNew(store, (c) => {
    const room = createRoom(c, { items: [] }, now);
    room.making = { passed: 0, total: KINDS.length, failed: null, stage: "write", part: 0 };
    join(room, cleanName(body?.name), token, now, lang);
    return room;
  });
  const job = await insertNew(store, (c): Job => ({ code: c, createdAt: now, room: code, token, material, log: [], passed: 0, busyUntil: 0 }));
  return { code, token, job };
}

/** One AI call further. The phone that uploaded the notes keeps calling this until it is done. */
async function stepJob(store: Store, maker: Maker, code: string, token: string, now: () => number, live?: Live) {
  const row = await store.get<Job>(code);
  if (!row) throw new RoomError(404, "no_room");
  const job = row.room;
  if (job.token !== token) throw new RoomError(403, "not_in_room");
  if (!job.material) return { done: true, wait: 0 };
  if (job.busyUntil > now()) return { done: false, wait: 3 };
  job.busyUntil = now() + STEP_MS;
  if (!(await store.update(job, row.version))) return { done: false, wait: 1 };
  let result: Awaited<ReturnType<typeof step>> | null = null;
  let failed: string | null = null;
  try {
    result = await step(job, maker.models);
  } catch (e) {
    console.error("Writing questions stopped:", e instanceof Error ? e.message : e);
    failed = e instanceof QuotaError ? "quota" : "error";
  }
  const done = !result || result.done;
  const questions = result?.questions ?? [];
  // The notes are not needed any more, so they do not stay.
  await store.update({ ...job, busyUntil: 0, ...(done ? { material: "", log: [] } : {}) } as Job, row.version + 1);
  await change(store, job.room, (r) => {
    if (r.making) {
      Object.assign(r.making, { passed: questions.length, stage: stage(job.log), part: progress(job.log) });
      if (done) {
        if (questions.length) Object.assign(r, { session: { items: questions.map(toItem) }, making: null });
        else r.making.failed = failed ?? "none";
      }
    }
    return { save: true, result: null };
  });
  if (done || questions.length > job.passed) await live?.ping(job.room);
  return { done, wait: result?.wait ?? 0 };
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

export async function handleApi(req: Request, store: Store, now: () => number = Date.now, live?: Live, maker?: Maker): Promise<Response> {
  try {
    if (new URL(req.url).pathname === "/api/live") return reply(200, { ...live?.client, notes: !!maker });
    const [area, code = "", verb = ""] = new URL(req.url).pathname.replace(/^\/api\//, "").toUpperCase().split("/");
    const body: any = req.method === "POST" ? await req.json().catch(() => null) : null;
    const token = req.headers.get("x-seat") ?? "";
    const asked = req.headers.get("x-lang");
    const lang = isLang(asked) ? asked : "en";

    if (area === "MAKE") {
      if (!maker) throw new RoomError(503, "off");
      if (req.method === "POST" && !code) return reply(201, await startJob(store, maker, body, lang, now()));
      if (req.method === "POST" && verb === "STEP") return reply(200, await stepJob(store, maker, code, token, now, live));
      throw new RoomError(404, "not_found");
    }
    if (area !== "ROOMS") throw new RoomError(404, "not_found");
    if (req.method === "POST" && !code) {
      const mine = randomUUID();
      const made = await insertNew(store, (c) => {
        const room = createRoom(c, demoSession, now());
        join(room, cleanName(body?.name), mine, now(), lang);
        return room;
      });
      return reply(201, { code: made, token: mine });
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
