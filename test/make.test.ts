import assert from "node:assert/strict";
import { test } from "node:test";
import { QuotaError, type Llm, type LlmRequest } from "../src/pipeline/llm.ts";
import { handleApi, type Maker } from "../src/room/api.ts";
import type { Job } from "../src/room/make.ts";
import type { View } from "../src/room/room.ts";
import { MemoryStore } from "../src/room/store.ts";

const notes = "Biaya tetap adalah biaya yang jumlahnya tidak berubah walaupun penjualan berubah. ".repeat(6);
const sort = () => ({
  sourceQuote: "Biaya tetap adalah biaya yang jumlahnya tidak berubah", prompt: `Mana biaya tetap di kedai ini?`, label: "Biaya tetap",
  items: [["Kasir", "A", true, false], ["Internet", "A", true, true], ["Sewa", "B", true, false], ["Listrik", "B", false, true]].map(([name, card, usuallyBelongs, belongsHere]) => ({ name, card, fact: `${name} ditagih dengan cara ${name}.`, usuallyBelongs, belongsHere })),
  explanation: "Lihat faktanya.", name: "TETAP", leftLabel: "Kasir", rightLabel: "Sewa",
});
const compute = () => ({
  sourceQuote: "Biaya tetap adalah biaya yang jumlahnya tidak berubah", plan: "", prompt: "Berapa labanya?", explanation: "Hitung.", name: "LABA", leftLabel: "Harga", rightLabel: "Jumlah",
  cardA: [{ text: "Harga Rp500 per gelas.", twist: false }], cardB: [{ text: "Terjual 30 gelas.", twist: false }, { text: "Rusak 7 gelas.", twist: true }],
  parts: [{ label: "Pemasukan", type: "number", formula: "500*(30-7)", decimals: 0 }],
});

/** Models that behave: both cards solve it, one card does not. */
function models(broken: (n: number) => Error | null = () => null) {
  const calls: LlmRequest[] = [];
  const llm: Llm = {
    async json(req) {
      const e = broken(calls.length);
      if (e) throw e;
      calls.push(req);
      if (req.purpose === "generate") return req.schema && JSON.stringify(req.schema).includes("usuallyBelongs") ? sort() : compute();
      const joint = req.purpose === "test AB";
      return { answers: [...req.user.matchAll(/^Question (\d+): (.*)$/gm)].map(([, n, prompt]) => ({ id: `${n}.p1`, value: !joint ? ["?"] : prompt!.startsWith("Mana") ? ["Internet", "Listrik"] : ["11500"] })) };
    },
  };
  return { calls, models: { writer: llm, tester: llm } };
}
function app(m: ReturnType<typeof models>, address = "1.2.3.4") {
  const store = new MemoryStore();
  let now = 1e12;
  const maker: Maker = { models: m.models, address };
  const call = async (method: string, path: string, token = "", body?: unknown) => {
    const res = await handleApi(new Request(`http://x/api/${path}`, { method, headers: { "x-seat": token, "x-lang": "id" }, ...(body ? { body: JSON.stringify(body) } : {}) }), store, () => now, undefined, maker);
    return { status: res.status, body: (await res.json()) as any };
  };
  return { store, call, skip: (ms: number) => (now += ms), start: () => call("POST", "make", "", { name: "Ayu", text: notes, topic: "biaya" }) };
}

test("notes become a session: one AI call per request, progress for both phones, notes deleted at the end", async () => {
  const m = models(), a = app(m);
  const { code, token, job } = (await a.start()).body;
  const friend = (await a.call("POST", `rooms/${code}/join`, "", { name: "Bima" })).body.token;
  const see = async (t: string) => (await a.call("GET", `rooms/${code}`, t)).body as View;
  assert.deepEqual((await see(friend)).making, { passed: 0, total: 3, failed: null, stage: "write", part: 0 });
  await a.call("POST", `rooms/${code}/act`, token, { type: "ready", phase: "lobby", index: 0 });
  assert.equal((await see(token)).ready.A, false, "nobody can start before the questions exist");
  let steps = 0, done = false;
  while (!done && steps < 40) {
    const before = m.calls.length;
    done = (await a.call("POST", `make/${job}/step`, token)).body.done;
    assert.ok(m.calls.length - before <= 1);
    steps++;
  }
  // Three drafts, three joint runs and six single-card runs; replays cost nothing.
  assert.equal(m.calls.length, 12);
  const v = await see(friend);
  assert.equal(v.making, null);
  assert.equal(v.total, 3);
  const kept = (await a.store.get<Job>(job))!.room;
  assert.deepEqual([kept.material, kept.log], ["", []]);
  for (const t of [token, friend]) await a.call("POST", `rooms/${code}/act`, t, { type: "ready", phase: "lobby", index: 0 });
  const q = (await see(token)).question!;
  assert.match(q.card[0]!.text, /Kasir/);
  assert.ok(!JSON.stringify(q).includes("Sewa ditagih"));
});

test("a short rate limit pauses, a long one keeps what already passed or reports the quota", async () => {
  let limited = true;
  const m = models((n) => (n === 2 && limited ? new QuotaError("", 20) : null)), a = app(m);
  const { token, job } = (await a.start()).body;
  const step = async () => (await a.call("POST", `make/${job}/step`, token)).body;
  await step(); await step();
  assert.deepEqual(await step(), { done: false, wait: 21 });
  limited = false;
  assert.deepEqual(await step(), { done: false, wait: 0 });

  const none = app(models(() => new QuotaError("", 9999)));
  const n = (await none.start()).body;
  assert.equal((await none.call("POST", `make/${n.job}/step`, n.token)).body.done, true);
  assert.equal(((await none.call("GET", `rooms/${n.code}`, n.token)).body as View).making!.failed, "quota");
  const v = (await none.call("POST", `rooms/${n.code}/act`, n.token, { type: "demo" })).body as View;
  assert.deepEqual([v.making, v.total], [null, 3]);
});

test("limits: too little text, strangers, two steps at once, five jobs a day per address", async () => {
  const a = app(models());
  assert.equal((await a.call("POST", "make", "", { text: "pendek" })).body.error, "short");
  const { job, token } = (await a.start()).body;
  assert.equal((await a.call("POST", `make/${job}/step`, "nope")).status, 403);
  const both = await Promise.all([0, 1].map(() => a.call("POST", `make/${job}/step`, token)));
  assert.equal(both.filter((r) => r.body.wait > 0).length, 1);
  for (let i = 0; i < 4; i++) assert.equal((await a.start()).status, 201);
  assert.equal((await a.start()).body.error, "limit");
  a.skip(24 * 3600_000);
  assert.equal((await a.start()).status, 201);
});

test("the students' notes only ever reach the writer, never a tester", async () => {
  const m = models(), a = app(m);
  const { token, job } = (await a.start()).body;
  for (let i = 0; i < 12; i++) await a.call("POST", `make/${job}/step`, token);
  const tests = m.calls.filter((c) => c.purpose.startsWith("test"));
  assert.ok(tests.length > 0);
  assert.ok(tests.every((c) => !`${c.system}${c.user}`.includes("walaupun penjualan berubah")));
  assert.ok(m.calls.some((c) => c.user.includes("walaupun penjualan berubah")));
});
