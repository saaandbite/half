import assert from "node:assert/strict";
import { test } from "node:test";
import { handleApi } from "../src/room/api.ts";
import { QUESTION_MS, type View } from "../src/room/room.ts";
import { demoSession, localize } from "../src/room/session.ts";
import { LANGS } from "../src/lang.ts";
import { isCorrect } from "../src/pipeline/score.ts";
import { validateQuestion } from "../src/pipeline/validate.ts";
import { MemoryStore, type Store } from "../src/room/store.ts";

function world(store: Store = new MemoryStore()) {
  let now = 1_000_000;
  const call = async (method: string, path: string, token = "", body?: unknown, lang = "id") => {
    const res = await handleApi(new Request(`http://x/api/rooms${path}`, { method, headers: { "x-seat": token, "x-lang": lang }, ...(body ? { body: JSON.stringify(body) } : {}) }), store, () => now);
    return { status: res.status, body: (await res.json()) as any };
  };
  return {
    call,
    skip: (ms: number) => (now += ms),
    async start() {
      const a = (await call("POST", "", "", { name: "Ayu" })).body;
      const code = a.code as string;
      const b = (await call("POST", `/${code}/join`, "", { name: "Bima" })).body;
      const see = async (t: string) => (await call("GET", `/${code}`, t)).body as View;
      const act = async (t: string, action: object) => (await call("POST", `/${code}/act`, t, action)).body as View;
      /** Lets time pass with the listed phones polling every second. */
      const play = async (ms: number, ...tokens: string[]) => { for (let i = 0; i < ms; i += 1000) { now += 1000; for (const t of tokens) await see(t); } };
      const ready = async (phase: string, index = 0) => { await act(a.token, { type: "ready", phase, index }); return act(b.token, { type: "ready", phase, index }); };
      return { code, a: a.token as string, b: b.token as string, see, act, play, ready };
    },
  };
}
const keyOf = (i: number) => demoSession.items[i]!.question.parts.map((p) => ({ id: p.id, value: p.key }));
const wrongFor = (i: number) => demoSession.items[i]!.question.parts.map((p) => ({ id: p.id, value: ["0"] }));

test("neither phone is sent the other card or the key while the question is open", async () => {
  const { a, b, see, ready } = await world().start();
  await ready("lobby");
  const q = demoSession.items[0]!.question;
  const [va, vb] = [JSON.stringify(await see(a)), JSON.stringify(await see(b))];
  assert.ok(q.cardA.every((f) => va.includes(f.text) && !vb.includes(f.text)));
  assert.ok(q.cardB.every((f) => vb.includes(f.text) && !va.includes(f.text)));
  for (const v of [va, vb]) {
    assert.ok(!v.includes(q.explanation) && !v.includes('"key"') && !v.includes('"twist":true'));
    assert.ok(!v.includes(a) && !v.includes(b), "seat tokens stay private");
  }
});

test("a whole session: propose, agree, reveal, merge, summary", async () => {
  const { a, b, see, act, ready } = await world().start();
  assert.equal((await act(a, { type: "ready", phase: "lobby", index: 0 })).phase, "lobby");
  assert.equal((await act(b, { type: "ready", phase: "lobby", index: 0 })).phase, "question");
  for (let i = 0; i < 3; i++) {
    const v = await act(i % 2 ? b : a, { type: "propose", index: i, answers: keyOf(i) });
    const id = v.question!.proposal!.id;
    assert.equal((await act(i % 2 ? b : a, { type: "agree", proposal: id })).phase, "question", "you cannot agree with yourself");
    const done = await act(i % 2 ? a : b, { type: "agree", proposal: id });
    assert.equal(done.phase, "reveal");
    assert.ok(done.reveal!.solved);
    await ready("reveal", i);
  }
  assert.equal((await see(a)).phase, "merge");
  const end = await ready("merge", 2);
  assert.equal(end.phase, "summary");
  assert.deepEqual(end.map.map((m) => m.solved), [true, true, true]);
});

test("agreeing with a proposal that was just replaced does nothing", async () => {
  const { a, b, act, ready } = await world().start();
  await ready("lobby");
  const first = (await act(a, { type: "propose", index: 0, answers: wrongFor(0) })).question!.proposal!.id;
  await act(a, { type: "propose", index: 0, answers: keyOf(0) });
  const v = await act(b, { type: "agree", proposal: first });
  assert.equal(v.phase, "question");
  assert.equal(v.question!.wrong, 0);
});

test("a late tap does not skip the next screen", async () => {
  const { a, b, act, ready } = await world().start();
  await ready("lobby");
  const v = await act(a, { type: "propose", index: 0, answers: keyOf(0) });
  await act(b, { type: "agree", proposal: v.question!.proposal!.id });
  await ready("reveal", 0);
  await act(a, { type: "propose", index: 0, answers: wrongFor(0) });
  const after = await act(b, { type: "ready", phase: "reveal", index: 0 });
  assert.equal(after.index, 1);
  assert.equal(after.question!.proposal, null);
});

test("help: twist holder after two wrong answers, both phones after three, by time after 90 s", async () => {
  const g = await world().start();
  await g.ready("lobby");
  const miss = async () => { const v = await g.act(g.a, { type: "propose", index: 0, answers: wrongFor(0) }); return g.act(g.b, { type: "agree", proposal: v.question!.proposal!.id }); };
  assert.equal((await miss()).question!.help, 0);
  const two = await miss();
  assert.equal(two.question!.help, 1);
  assert.ok(two.question!.card.some((f) => f.twist));
  assert.deepEqual(two.question!.holders, []);
  assert.deepEqual((await miss()).question!.holders, ["A", "B"]);

  const h = await world().start();
  await h.ready("lobby");
  await h.play(88_000, h.a, h.b);
  assert.equal((await h.see(h.a)).question!.help, 0);
  await h.play(4_000, h.a, h.b);
  assert.equal((await h.see(h.a)).question!.help, 1);
});

test("time runs out into a full explanation on both phones", async () => {
  const { a, b, see, play, ready } = await world().start();
  await ready("lobby");
  await play(QUESTION_MS + 1000, a, b);
  for (const t of [a, b]) {
    const v = await see(t);
    assert.equal(v.phase, "reveal");
    assert.equal(v.reveal!.solved, false);
    assert.equal(v.reveal!.cardB.length, 2);
  }
});

test("a dropped phone stops the clock; scanning again gets the same seat and question back", async () => {
  const w = world();
  const { code, a, b, see, play, ready } = await w.start();
  await ready("lobby");
  await play(20_000, a, b);
  await play(60_000, a);
  const alone = await see(a);
  assert.equal(alone.partnerOnline, false);
  assert.equal(alone.running, false);
  assert.ok(alone.remaining >= QUESTION_MS - 27_000, `${alone.remaining}`);
  const again = await w.call("POST", `/${code}/join`, "", {});
  const v = await see(again.body.token);
  assert.deepEqual([v.seat, v.names.B, v.phase, v.index], ["B", "Bima", "question", 0]);
  assert.equal((await w.call("GET", `/${code}`, b)).status, 403, "the old token no longer works");
  await play(10_000, a, again.body.token);
  assert.ok((await see(a)).remaining < alone.remaining - 7_000);
});

test("both phones gone for an hour costs no time", async () => {
  const w = world();
  const { a, b, see, play, ready } = await w.start();
  await ready("lobby");
  await play(10_000, a, b);
  const before = (await see(a)).remaining;
  w.skip(3600_000);
  await see(a); await see(b);
  assert.ok(before - (await see(a)).remaining < 1000);
});

test("bad input", async () => {
  const w = world();
  const { code, a } = await w.start();
  assert.equal((await w.call("POST", `/${code}/join`, "", { name: "C" })).status, 409);
  assert.equal((await w.call("GET", "/ZZZZ", a)).status, 404);
  assert.equal((await w.call("GET", `/${code}`, "nope")).status, 403);
  for (const bad of [{ type: "x" }, { type: "propose", index: 0, answers: [{ id: "p1", value: "NIM" }] }, { type: "propose", index: 0, answers: [{ id: "p1", value: ["x".repeat(99)] }] }])
    assert.equal((await w.call("POST", `/${code}/act`, a, bad)).status, 400);
});

test("two phones saving at once both count", async () => {
  const inner = new MemoryStore();
  let clash = 0;
  const store: Store = { get: (c) => inner.get(c), insert: (r) => inner.insert(r), update: async (r, v) => { await new Promise((f) => setTimeout(f, 1)); const ok = await inner.update(r, v); if (!ok) clash++; return ok; } };
  const { a, b, see, act } = await world(store).start();
  await Promise.all([a, b].map((t) => act(t, { type: "ready", phase: "lobby", index: 0 })));
  assert.equal((await see(a)).phase, "question");
  assert.ok(clash > 0);
});

test("every demo question is complete in every language, with the same numbers and answers", () => {
  const numbers = (s: string) => (s.match(/\d[\d.,]*/g) ?? []).map((n) => n.replace(/\D/g, "")).sort();
  for (const item of demoSession.items)
    for (const lang of LANGS) {
      const { question: q, concept } = localize(item, lang);
      assert.deepEqual(validateQuestion(q), [], lang);
      if (lang !== "id") assert.notEqual(q.prompt, item.question.prompt);
      for (const card of ["cardA", "cardB"] as const) q[card].forEach((f, i) => assert.deepEqual(numbers(f.text), numbers(item.question[card][i]!.text), `${lang} ${f.id}`));
      q.parts.forEach((p, i) => { assert.equal(p.options.length, item.question.parts[i]!.options.length); if (p.type === "number") assert.ok(isCorrect(item.question.parts[i]!, p.key)); });
      assert.ok(concept.name && concept.left && concept.right);
    }
});

test("two languages in one room: each phone reads its own, answers still match", async () => {
  const w = world();
  const { code, a, b, ready } = await w.start();
  await ready("lobby");
  const view = async (t: string, lang: string) => (await w.call("GET", `/${code}`, t, undefined, lang)).body as View;
  const [va, vb] = [await view(a, "ar"), await view(b, "zh")];
  assert.match(va.question!.prompt, /الأعمدة/);
  assert.match(vb.question!.prompt, /哪些列/);
  assert.ok(!JSON.stringify(va).includes("double degree"));
  const pick = ["StudentID", "CourseID", "Credits", "Grade", "Major"].map((l) => va.question!.parts[0]!.options[va.question!.parts[0]!.optionLabels.indexOf(l)]!);
  const p = (await w.call("POST", `/${code}/act`, a, { type: "propose", index: 0, answers: [{ id: "p1", value: pick }] }, "ar")).body.question.proposal;
  const done = (await w.call("POST", `/${code}/act`, b, { type: "agree", proposal: p.id }, "zh")).body as View;
  assert.ok(done.reveal!.solved);
  for (const t of [a, b]) await w.call("POST", `/${code}/act`, t, { type: "ready", phase: "reveal", index: 0 }, t === a ? "ar" : "zh");
  const q2 = (await w.call("POST", `/${code}/act`, a, { type: "propose", index: 1, answers: keyOf(1) }, "ar")).body.question.proposal;
  await w.call("POST", `/${code}/act`, b, { type: "agree", proposal: q2.id }, "zh");
  const names = [(await view(a, "ar")).map[1]!.concept, (await view(b, "zh")).map[1]!.concept];
  assert.equal(names[0]!.name, names[1]!.name, "a name cut in two is one word");
  assert.notEqual(names[0]!.right, names[1]!.right);
});

test("both phones learn how long the screen has been up", async () => {
  const w = world();
  const { a, b, see, ready } = await w.start();
  w.skip(3000);
  await ready("lobby");
  w.skip(700);
  assert.deepEqual([(await see(a)).since, (await see(b)).since], [700, 700]);
});
