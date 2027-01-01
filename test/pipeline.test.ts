import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { calibration } from "../src/calibration.ts";
import { ChatLlm, FallbackLlm, QuotaError, TooLargeError, type Llm, type LlmRequest } from "../src/pipeline/llm.ts";
import { evaluate } from "../src/pipeline/formula.ts";
import { buildSession, fromFormulas, fromSort, testQuestions } from "../src/pipeline/pipeline.ts";
import { testUser } from "../src/pipeline/prompts.ts";
import { isCorrect, parseNumber } from "../src/pipeline/score.ts";
import { cleanPages, languageOf, selectPassages } from "../src/pipeline/text.ts";
import type { Part, Question } from "../src/pipeline/types.ts";
import { validateQuestion } from "../src/pipeline/validate.ts";

const good = calibration[2]!.question;
const quote = "Server memakai ACK kumulatif untuk segmen yang sampai.";
const make = (prompt: string): Question => ({ ...structuredClone(good), prompt, sourceQuote: quote });

/** Answers each side with the key, or with junk, as `right` decides. */
function fake(question: () => Question, right: (q: Question, side: string, call: number) => boolean) {
  const calls: LlmRequest[] = [];
  const llm: Llm = {
    async json(req) {
      calls.push(req);
      if (req.purpose === "generate") { const q = question(); return { ...q, cardB: [...q.cardB, { text: "Jedanya 5 detik." }], parts: q.parts.map((p, i) => ({ label: p.label, type: "number", formula: ["1001 + 200 + 300 + 5 - 5", "100"][i], decimals: 0 })) }; }
      const asked = [...req.user.matchAll(/^Question (\d+): (.*)$/gm)];
      return {
        answers: asked.flatMap(([, n, prompt]) => {
          const q = known.get(prompt!)!;
          const ok = right(q, req.purpose.slice(5), calls.length);
          return q.parts.map((p) => ({ id: `${n}.${p.id}`, value: ok ? p.key : ["0"] }));
        }),
      };
    },
  };
  const known = new Map<string, Question>();
  return { llm, calls, know: (...qs: Question[]) => qs.forEach((q) => known.set(q.prompt, q)) };
}

test("numbers are read in Indonesian and English notation", () => {
  const cases: [string, number | null][] = [["1.200.000", 1200000], ["1,200,000", 1200000], ["−1,57", -1.57], ["-1.57", -1.57], ["Rp540.000", 540000], ["300 byte", 300], ["1.234,5", 1234.5], ["0,125", 0.125], ["1 200", 1200], ["١٬٢٠٠", 1200], ["-١٫٥٧", -1.57], ["tidak tahu", null]];
  for (const [raw, n] of cases) assert.equal(parseNumber(raw), n, raw);
});

test("a set is right only when complete", () => {
  const part: Part = { id: "p", label: "", type: "set", options: ["NIM", "SKS", "Prodi"], key: ["NIM", "SKS"] };
  assert.ok(isCorrect(part, ["sks", "NIM "]));
  assert.ok(!isCorrect(part, ["NIM"]));
  assert.ok(!isCorrect(part, ["NIM", "SKS", "Prodi"]));
});

test("yes/no and rounding", () => {
  const yes: Part = { id: "p", label: "", type: "yesno", options: [], key: ["yes"] };
  assert.ok(isCorrect(yes, ["Ya"]));
  assert.ok(!isCorrect(yes, ["mungkin"]));
  const num: Part = { id: "p", label: "", type: "number", options: [], key: ["-1,57"] };
  assert.ok(isCorrect(num, ["-1.571"]));
  assert.ok(!isCorrect(num, ["-1.25"]));
  assert.ok(!isCorrect({ ...num, key: ["1201"] }, ["1200"]));
});

test("good paper questions pass the free checks; broken ones do not", () => {
  for (const c of calibration.filter((c) => c.shouldPass)) assert.deepEqual(validateQuestion(c.question), [], c.name);
  const broken = make("x");
  broken.keyFacts = ["A2"];
  broken.cardB[1]!.twist = false;
  broken.parts[0]!.key = ["banyak"];
  assert.equal(validateQuestion(broken).length, 3);
  assert.deepEqual(validateQuestion(make("Tabel 2NF ini punya 200 baris. Berapa sisanya?")), ["The prompt repeats numbers from the cards: 200."]);
  // Same sentence pattern, different fact: this once rejected a sound question.
  const alike = make("x");
  alike.cardA[0]!.text = "Credits dicatat per pengambilan, sehingga Credits bergantung pada kombinasi StudentID dan CourseID.";
  alike.cardB[0]!.text = "Advisor ditetapkan per pengambilan, sehingga Advisor bergantung pada kombinasi StudentID dan CourseID.";
  assert.deepEqual(validateQuestion(alike), []);
  assert.match(validateQuestion({ ...good, sourceQuote: "Ini kalimat karangan yang jelas tidak pernah tertulis" }, quote)[0]!, /sourceQuote/);
});

test("a one-sided prompt never contains the other card", () => {
  for (const { question: q } of calibration) {
    assert.ok(q.cardB.every((f) => !testUser([q], "A").includes(f.text)));
    assert.ok(q.cardA.every((f) => !testUser([q], "B").includes(f.text)));
    assert.ok([...q.cardA, ...q.cardB].every((f) => testUser([q], "AB").includes(f.text)));
    assert.ok(!testUser([q], "AB").includes(q.explanation));
  }
});

test("five sound questions cost nine calls", async () => {
  const qs = [1, 2, 3, 4, 5].map((n) => make(`soal ${n}`));
  const f = fake(() => good, (_, side) => side === "AB");
  f.know(...qs);
  const verdicts = await testQuestions(f.llm, qs);
  assert.ok(verdicts.every((v) => v.passed && v.runs.length === 9));
  assert.equal(f.calls.length, 9);
});

test("one lucky solo run or one failed joint run disqualifies, and stops testing that question", async () => {
  const [solo, joint, fine] = [make("solo"), make("joint"), make("fine")];
  const f = fake(() => good, (q, side, call) => (q === solo && side === "B" && call > 3 ? true : q === joint && side === "AB" && call === 3 ? false : side === "AB"));
  f.know(solo, joint, fine);
  const v = await testQuestions(f.llm, [solo, joint, fine]);
  assert.deepEqual(v.map((x) => x.passed), [false, false, true]);
  assert.deepEqual(v.map((x) => x.runs.length), [5, 3, 9]);
});

test("a tester that gives no usable answer fails the question instead of counting as wrong", async () => {
  for (const reply of [{ answers: [{ id: "1.p1", value: [] }] }, { parts: [] }, {}]) {
    const llm: Llm = { json: async (r) => (r.purpose === "test AB" ? { answers: good.parts.map((p) => ({ id: `1.${p.id}`, value: p.key })) } : reply) };
    const [v] = await testQuestions(llm, [make("skip")]);
    assert.equal(v!.passed, false);
    assert.match(v!.reason, /could not answer/);
  }
});

test("rejected questions are rewritten with the reason, then dropped after three rewrites", async () => {
  let n = 0;
  const f = fake(() => { const q = make(`v${n++}`); f.know(q); return q; }, (q, side) => side === "AB" || q.prompt !== "v1");
  const types: string[] = [];
  const out = await buildSession(f.llm, quote, { kinds: ["process", "process"], onEvent: (e) => types.push(e.type) });
  const generated = f.calls.filter((c) => c.purpose === "generate");
  assert.deepEqual(out.map((q) => q.prompt), ["v1"]);
  assert.equal(generated.length, 5);
  assert.match(generated[2]!.user, /Card A alone answered 100%/);
  assert.equal(types.at(-1), "dropped");
});

test("a batch that does not fit is split", async () => {
  const qs = [make("a"), make("b"), make("c")];
  const f = fake(() => good, (_, side) => side === "AB");
  f.know(...qs);
  const llm: Llm = { json: async (r) => { if ((r.user.match(/^Question/gm) ?? []).length > 1) throw new TooLargeError(); return f.llm.json(r); } };
  assert.ok((await testQuestions(llm, qs, { rounds: 1 })).every((v) => v.passed));
});

test("text: repeated headers, page numbers and hyphenation go; the topic's passage is kept", () => {
  const out = cleanPages(["Kuliah BD\nTabel di-\npecah\n1", "Kuliah BD\nisi dua\nHalaman 2", "Kuliah BD\nisi tiga\n3 / 9"]);
  assert.equal(out, "Tabel dipecah\n\nisi dua\n\nisi tiga");
  const filler = Array.from({ length: 40 }, (_, i) => `Paragraf ${i} ${"tentang hal lain ".repeat(20)}`);
  const picked = selectPassages([...filler, "Ketergantungan parsial melanggar 2NF.", ...filler].join("\n\n"), "2NF parsial", 1500);
  assert.match(picked, /melanggar 2NF/);
  assert.ok(picked.length <= 1500);
});

test("client: waits out a short limit, splits cut answers, falls back on a long one", async () => {
  const rescued = { error: { code: "json_validate_failed", failed_generation: '{"kind":"concept"}' } };
  const replies: [number, Record<string, string>, unknown][] = [
    [429, { "retry-after": "0" }, {}],
    [200, {}, { choices: [{ finish_reason: "stop", message: { content: '{"ok":1}' } }], usage: { prompt_tokens: 9, completion_tokens: 2 } }],
    [200, {}, { choices: [{ finish_reason: "length", message: { content: "{" } }] }],
    [400, {}, rescued],
    [429, { "retry-after": "3600" }, {}],
  ];
  const server = createServer((_, res) => { const [s, h, b] = replies.shift()!; res.writeHead(s, h).end(JSON.stringify(b)); }).listen(0);
  await new Promise((r) => server.once("listening", r));
  const llm = new ChatLlm({ name: "test", url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, apiKey: "x", model: "m" });
  const req: LlmRequest = { purpose: "t", system: "", user: "", schemaName: "s", schema: {}, effort: "low", maxTokens: 9 };
  assert.deepEqual(await llm.json(req), { ok: 1 });
  assert.equal(llm.usage[0]!.input, 9);
  await assert.rejects(llm.json(req), TooLargeError);
  assert.deepEqual(await llm.json(req), { kind: "concept" }, "an answer with a field missing is still handed over");
  assert.equal(await new FallbackLlm([llm, { json: async () => "second" }]).json(req), "second");
  await assert.rejects(new FallbackLlm([{ json: async () => { throw new QuotaError(); } }]).json(req), QuotaError);
  server.close();
});

test("solvers holding both cards settle the key: unanimous corrects it, split rejects it", async () => {
  const wrong = make("wrong key"), split = make("split");
  wrong.parts = wrong.parts.map((p) => ({ ...p, key: ["7"] }));
  let n = 0;
  const llm: Llm = {
    async json(req) {
      const joint = req.purpose === "test AB";
      if (joint) n++;
      return { answers: [...req.user.matchAll(/^Question (\d+): (.*)$/gm)].flatMap(([, i, prompt]) => good.parts.map((p) => ({ id: `${i}.${p.id}`, value: !joint ? ["0"] : prompt === "split" && n === 2 ? ["5"] : p.key }))) };
    },
  };
  const [a, b] = await testQuestions(llm, [wrong, split], { settleKey: true });
  assert.ok(a!.passed && a!.keyChanged);
  assert.deepEqual(a!.question.parts.map((p) => p.key), good.parts.map((p) => p.key));
  assert.ok(a!.runs.filter((r) => r.side === "AB").every((r) => r.share === 1));
  assert.ok(!b!.passed);
  assert.match(b!.reason, /disagree/);
});

test("formulas: arithmetic and comparison only", () => {
  const cases: [string, number | boolean | null][] = [["((90-120)/((90+120)/2))/((12000-10000)/((12000+10000)/2))", -11 / 7], ["90*(12000-6000) > 120*(10000-6000)", true], ["-3 − 2 × 2", -7], ["5 * 2^(20/10)", 20], ["2^3^2", 512], ["8 / 0", null], ["2 +", null], ["alert(1)", null], ["1 < 2 < 3", null]];
  for (const [f, v] of cases) { const got = evaluate(f); typeof v === "number" ? assert.ok(Math.abs((got as number) - v) < 1e-9, f) : assert.equal(got, v, f); }
});

test("a formula question gets its key from code, and must draw on both cards", () => {
  const draft = { cardA: [{ text: "Harga Rp10.000 per gelas.", twist: false }], cardB: [{ text: "Terjual 120 gelas.", twist: false }, { text: "Setiap 10 gelas, satu gratis.", twist: true }], prompt: "Berapa omzetnya?", parts: [{ label: "Omzet", type: "number" as const, formula: "10000 * (120 - 120/10)", decimals: 0 }] };
  const ok = fromFormulas(draft, "calculation");
  assert.deepEqual([ok.problems, ok.question.parts[0]!.key], [[], ["1080000"]]);
  const alone = fromFormulas({ ...draft, cardB: [{ text: "Buka setiap hari.", twist: false }], parts: [{ ...draft.parts[0]!, formula: "10000 * 7" }] }, "calculation");
  assert.match(alone.problems.join(" "), /uses 7.*no number from card B/);
});

test("a sorting question builds both cards and the key from its items", () => {
  const item = (name: string, card: "A" | "B", usuallyBelongs: boolean, belongsHere: boolean) => ({ name, card, fact: `${name} begini.`, usuallyBelongs, belongsHere });
  const items = [item("Kasir", "A", true, false), item("Internet", "A", true, true), item("Sewa", "B", true, false), item("Listrik", "B", false, true)];
  const { question, problems } = fromSort({ prompt: "Mana biaya tetap?", label: "Biaya tetap", items });
  assert.deepEqual(problems, []);
  assert.deepEqual(question.parts[0]!.key, ["Internet", "Listrik"]);
  assert.deepEqual(question.parts[0]!.options, ["Internet", "Kasir", "Listrik", "Sewa"]);
  assert.ok(question.cardA.every((f) => !question.cardB.some((g) => g.text === f.text)));
  assert.match(fromSort({ prompt: "x", items: items.map((i) => ({ ...i, usuallyBelongs: i.belongsHere })) }).problems.join(), /no unusual item/);
});

test("client: reads Gemini's wait from the message, and an outage or refused key moves on to the next provider", async () => {
  const replies: [number, string][] = [
    [429, '{"error":{"details":[{"quotaId":"GenerateRequestsPerMinutePerProject"},{"retryDelay":"17.5s"}]}}'],
    [429, '{"error":{"details":[{"quotaId":"GenerateRequestsPerDayPerProject"},{"retryDelay":"9s"}]}}'],
    [403, "{}"],
  ];
  const server = createServer((_, res) => { const [s, b] = replies.shift()!; res.writeHead(s).end(b); }).listen(0);
  await new Promise((r) => server.once("listening", r));
  const llm = new ChatLlm({ name: "gemini", url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, apiKey: "x", model: "gemini-x" }, 0);
  const req: LlmRequest = { purpose: "t", system: "", user: "", schemaName: "s", schema: {}, effort: "low", maxTokens: 9 };
  await assert.rejects(llm.json(req), { retryAfter: 17.5 });
  await assert.rejects(llm.json(req), { retryAfter: 3600 });
  assert.equal(await new FallbackLlm([llm, { json: async () => "next" }]).json(req), "next");
  server.close();
});

test("a question in another language than the notes is sent back", () => {
  const notes = "An enzyme is a protein that speeds up a reaction in the cell. It works on a substrate that fits the active site, and it is not used up by the reaction.";
  assert.equal(languageOf(notes), "English");
  assert.equal(languageOf("Enzim adalah protein yang mempercepat reaksi di dalam sel dan tidak habis dipakai oleh reaksi itu."), "Indonesian");
  assert.equal(languageOf("酶是一种蛋白质,可以加快细胞中的化学反应。"), "Chinese");
  assert.equal(languageOf("الإنزيم بروتين يسرّع التفاعل داخل الخلية."), "Arabic");
  assert.equal(languageOf("NIM KodeMK SKS"), null);
  assert.match(validateQuestion({ ...good, sourceQuote: "a protein that speeds up a reaction in the cell" }, notes).join(), /in Indonesian, but the material is in English/);
});
