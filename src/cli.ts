import { mkdirSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { calibration } from "./calibration.ts";
import { readMaterial } from "./material.ts";
import { ChatLlm, FallbackLlm, providersFromEnv } from "./pipeline/llm.ts";
import { ROUNDS, buildSession, testQuestions, type PipelineEvent } from "./pipeline/pipeline.ts";
import { selectPassages } from "./pipeline/text.ts";
import type { Lang } from "./lang.ts";
import { demoSession, localize } from "./room/session.ts";
import type { Kind, Run } from "./pipeline/types.ts";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { topic: { type: "string", default: "" }, count: { type: "string", default: "5" }, kinds: { type: "string", default: "concept,calculation,process" }, writer: { type: "string", default: "" }, lang: { type: "string", default: "en" }, only: { type: "string", default: "" }, rounds: { type: "string", default: String(ROUNDS) } } });
const [command, file] = positionals;
if (command !== "calibrate" && command !== "demo" && !(command === "make" && file)) {
  console.log('Usage:\n  npm run half -- calibrate\n  npm run half -- demo --lang en\n  npm run half -- make notes.pdf --topic "normalisasi 2NF" --count 5');
  process.exit(command ? 1 : 0);
}

const clients = providersFromEnv().map((p) => new ChatLlm(p));
const llm = new FallbackLlm(clients);
let writer = llm;
if (values.writer) {
  const client = new ChatLlm({ ...providersFromEnv()[0]!, model: values.writer });
  clients.push(client);
  writer = new FallbackLlm([client]);
}
const rounds = Number(values.rounds);
const start = Date.now();
const show = (runs: Run[]) => runs.map((r) => `${r.side}${r.round}:${Math.round(r.share * 100)}%`).join(" ");
let log: unknown;
let failed = false;
mkdirSync("logs", { recursive: true });
const save = () => writeFileSync(`logs/${command}-${start}.json`, JSON.stringify({ log, usage: clients.flatMap((c) => c.usage) }, null, 2));

try {
  if (command === "calibrate" || command === "demo") {
    // "demo" checks that a translation of the ready-made questions still needs both cards.
    const all = command === "demo" ? demoSession.items.map((item) => { const l = localize(item, values.lang as Lang); return { name: `${values.lang} ${l.concept.name}`, shouldPass: true, question: l.question }; }) : calibration;
    const picked = all.filter((c) => c.name.includes(values.only));
    const verdicts = await testQuestions(llm, picked.map((c) => c.question), { rounds });
    const rows = picked.map((c, i) => ({ name: c.name, expected: c.shouldPass, ...verdicts[i]! }));
    for (const r of rows) console.log(`${r.expected === r.passed ? "agrees   " : "DISAGREES"} ${r.name}: expected ${r.expected ? "pass" : "fail"}, got ${r.passed ? "pass" : "fail"} | ${show(r.runs)}${r.reason ? ` | ${r.reason}` : ""}`);
    failed = rows.some((r) => r.expected !== r.passed);
    log = rows;
  } else {
    const { text, needsOcr } = await readMaterial(file!);
    if (needsOcr.length) console.log(`Pages without text, need OCR: ${needsOcr.join(", ")}`);
    const material = selectPassages(text, values.topic);
    console.log(`Material: ${text.length} characters, sending ${material.length}`);
    const order = values.kinds.split(",") as Kind[];
    const kinds = Array.from({ length: Number(values.count) }, (_, i) => order[i % order.length]!);
    const events: PipelineEvent[] = [];
    log = events;
    const questions = await buildSession(llm, material, {
      kinds,
      writer,
      rounds,
      onEvent: (e) => {
        events.push(e);
        save();
        const where = `Question ${e.slot + 1}`;
        if (e.type === "accepted") console.log(`${where} passed on attempt ${e.attempt} | ${show(e.runs)}`);
        else if (e.type === "rejected") console.log(`${where} rejected (${e.stage}, attempt ${e.attempt}) | ${show(e.runs)} ${e.reasons.join(" ")}`);
        else console.log(`${where} ${e.type}`);
      },
    });
    await writeFile(`logs/session-${start}.json`, JSON.stringify(questions, null, 2));
    console.log(`${questions.length} of ${kinds.length} questions ready: logs/session-${start}.json`);
  }
} finally {
  const usage = clients.flatMap((c) => c.usage);
  const sum = (k: "input" | "cached" | "output") => usage.reduce((n, u) => n + u[k], 0);
  console.log(`${usage.length} calls, ${sum("input")} input tokens (${sum("cached")} cached), ${sum("output")} output, ${Math.round((Date.now() - start) / 1000)} s, of which ${Math.round(clients.reduce((n, c) => n + c.waitedMs, 0) / 1000)} s waiting on limits`);
  for (const c of clients) if (Object.keys(c.limits).length) console.log(c.limits);
  save();
}
process.exitCode = failed ? 1 : 0;
