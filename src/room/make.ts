import { createHash } from "node:crypto";
import { ChatLlm, FallbackLlm, QuotaError, TooLargeError, type Llm, type LlmRequest } from "../pipeline/llm.ts";
import { buildSession } from "../pipeline/pipeline.ts";
import { cleanPages, selectPassages } from "../pipeline/text.ts";
import type { Kind, Question } from "../pipeline/types.ts";
import type { Item } from "./session.ts";
import type { Row } from "./store.ts";

export const KINDS: Kind[] = ["concept", "calculation", "process"];
export const MIN_TEXT = 300;
export const MAX_TEXT = 60_000;
/** Enough for three questions with several rewrites; stops a hopeless text from burning the day's quota. */
const MAX_CALLS = 45;

type Entry = ({ ok: unknown } | { tooLarge: true }) & { purpose: string };

/** Writing questions takes minutes, a web request seconds. The job records every AI answer and continues from there. */
export interface Job extends Row {
  room: string;
  token: string;
  material: string;
  log: Entry[];
  passed: number;
  /** While set, a phone is running a step; another one must wait. */
  busyUntil: number;
}

class Pause extends Error {}

/** Hands out recorded answers first, then makes at most one real call and stops the run. */
class Replay implements Llm {
  private at = 0;
  private called = false;
  private log: Entry[];
  private models: { writer: Llm; tester: Llm };
  constructor(log: Entry[], models: { writer: Llm; tester: Llm }) {
    this.log = log;
    this.models = models;
  }
  async json(req: LlmRequest): Promise<unknown> {
    let entry = this.log[this.at];
    if (!entry) {
      if (this.called || this.log.length >= MAX_CALLS) throw new Pause();
      this.called = true;
      try {
        entry = { purpose: req.purpose, ok: await (req.purpose.startsWith("test") ? this.models.tester : this.models.writer).json(req) };
      } catch (e) {
        if (!(e instanceof TooLargeError)) throw e;
        entry = { purpose: req.purpose, tooLarge: true };
      }
      this.log.push(entry);
    }
    this.at++;
    if ("tooLarge" in entry) throw new TooLargeError();
    // The pipeline may edit what it gets; the record must stay as it was.
    return structuredClone(entry.ok);
  }
}

export interface Step { questions: Question[]; done: boolean; wait: number }

/** Runs the pipeline up to the next unanswered AI call. Same record in, same path taken. */
export async function step(job: Job, models: { writer: Llm; tester: Llm }): Promise<Step> {
  const accepted = new Map<number, Question>();
  try {
    await buildSession(new Replay(job.log, models), job.material, {
      kinds: KINDS,
      onEvent: (e) => { if (e.type === "accepted") accepted.set(e.slot, e.question); },
    });
    return { questions: inOrder(accepted), done: true, wait: 0 };
  } catch (e) {
    if (e instanceof Pause) return { questions: inOrder(accepted), done: job.log.length >= MAX_CALLS, wait: 0 };
    if (e instanceof QuotaError && e.retryAfter <= 90) return { questions: inOrder(accepted), done: false, wait: Math.ceil(e.retryAfter) + 1 };
    // Out of quota for today: play with what passed rather than lose it.
    if (accepted.size) return { questions: inOrder(accepted), done: true, wait: 0 };
    throw e;
  }
}
/** Three drafts and nine test calls if all goes well; rewrites slow the bar down instead of overshooting. */
export const progress = (log: Entry[]): number => 1 - 0.86 ** log.length;
export const stage = (log: Entry[]): "write" | "both" | "one" => {
  const last = log.at(-1)?.purpose ?? "";
  return last === "test AB" ? "both" : last.startsWith("test") ? "one" : "write";
};

const inOrder = (m: Map<number, Question>) => [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, q]) => q);

export const prepare = (text: string, topic: string): string => selectPassages(cleanPages(text.slice(0, MAX_TEXT).split("\f")), topic || text.slice(0, 200), 5000);

const clip = (s: string | undefined, n: number, or: string) => (s?.trim() ? s.trim().slice(0, n) : or);
export const toItem = (question: Question, i: number): Item => ({
  question,
  concept: { name: clip(question.name, 10, String(i + 1)), left: clip(question.leftLabel, 28, "A"), right: clip(question.rightLabel, 28, "B") },
});

/**
 * One model writes, others try to break it. Each has its own free quota, so when the first
 * choice has to rest the next one steps in instead of making the phones wait.
 */
export function groqModels(apiKey: string): { writer: Llm; tester: Llm } {
  // Waiting is the phone's job: a web request must not sit through a rate limit.
  const use = (...names: string[]) => new FallbackLlm(names.map((model) => new ChatLlm({ name: "groq", url: "https://api.groq.com/openai/v1/chat/completions", apiKey, model }, 0)));
  return { writer: use("qwen/qwen3.8-27b", "openai/gpt-oss-120b"), tester: use("openai/gpt-oss-120b", "openai/gpt-oss-20b") };
}

/** Counter record for one address and day. Room codes have no vowels, so "A…" can never be one. */
export const limitCode = (address: string, day: string): string =>
  "A" + [...createHash("sha256").update(`${address}|${day}|half`).digest().subarray(0, 3)].map((b) => String.fromCharCode(65 + (b % 26))).join("");

