import { TooLargeError, type Llm } from "./llm.ts";
import { GENERATE, TEST, answersSchema, generateUser, questionsSchema, testUser } from "./prompts.ts";
import { runFailure, scoreRun } from "./score.ts";
import type { Kind, PartAnswer, Question, Run, Side, Verdict } from "./types.ts";
import { validateQuestion } from "./validate.ts";

export const ROUNDS = 3;
export const MAX_REWRITES = 3;
const SIDES: Side[] = ["A", "B", "AB"];

export type PipelineEvent =
  | { type: "rejected"; slot: number; attempt: number; stage: "check" | "one-sided test"; reasons: string[]; question: Question; runs: Run[] }
  | { type: "accepted"; slot: number; attempt: number; question: Question; runs: Run[] }
  | { type: "dropped"; slot: number }
  | { type: "missing"; slot: number; attempt: number };

async function answer(llm: Llm, questions: Question[], side: Side): Promise<PartAnswer[][]> {
  try {
    const out = (await llm.json({ purpose: `test ${side}`, system: TEST, user: testUser(questions, side), schemaName: "answers", schema: answersSchema, effort: "medium", maxTokens: 5000 })) as {
      answers: { question: number; parts: PartAnswer[] }[];
    };
    const found = questions.map((_, i) => out.answers.find((a) => a.question === i + 1)?.parts);
    // A skipped question would look like a wrong answer and let a bad question pass, so ask again.
    const skipped = found.flatMap((a, i) => (a && questions[i]!.parts.every((p) => a.some((x) => x.id === p.id && x.value.length)) ? [] : [i]));
    if (skipped.length) {
      if (questions.length === 1) throw new Error("The tester left parts unanswered.");
      for (const i of skipped) found[i] = (await answer(llm, [questions[i]!], side))[0];
    }
    return found as PartAnswer[][];
  } catch (e) {
    if (!(e instanceof TooLargeError) || questions.length === 1) throw e;
    const half = Math.ceil(questions.length / 2);
    return [...(await answer(llm, questions.slice(0, half), side)), ...(await answer(llm, questions.slice(half), side))];
  }
}

/**
 * The one-sided test. Each round asks for answers from card A, card B and both.
 * All questions share one call per side, and a question leaves after its first
 * disqualifying run, so nothing more is spent on it.
 */
export async function testQuestions(llm: Llm, questions: Question[], rounds = ROUNDS): Promise<Verdict[]> {
  const verdicts: Verdict[] = questions.map(() => ({ passed: true, reason: "", runs: [] }));
  for (let round = 1; round <= rounds; round++)
    for (const side of SIDES) {
      const alive = questions.map((_, i) => i).filter((i) => verdicts[i]!.passed);
      if (!alive.length) return verdicts;
      const answers = await answer(llm, alive.map((i) => questions[i]!), side);
      alive.forEach((i, n) => {
        const run = scoreRun(questions[i]!, side, round, answers[n]!);
        const v = verdicts[i]!;
        v.runs.push(run);
        const why = runFailure(run);
        if (why) Object.assign(v, { passed: false, reason: why });
      });
    }
  return verdicts;
}

async function generate(llm: Llm, material: string, kinds: Kind[], avoid: string[], feedback: string[]): Promise<Question[]> {
  try {
    const out = (await llm.json({ purpose: "generate", system: GENERATE, user: generateUser(material, kinds, avoid, feedback), schemaName: "questions", schema: questionsSchema, effort: "medium", maxTokens: 5000 })) as { questions: Question[] };
    return out.questions.slice(0, kinds.length);
  } catch (e) {
    if (!(e instanceof TooLargeError) || kinds.length === 1) throw e;
    const first = await generate(llm, material, kinds.slice(0, 1), avoid, feedback);
    return [...first, ...(await generate(llm, material, kinds.slice(1), [...avoid, ...first.map((q) => q.prompt)], feedback))];
  }
}

export interface PipelineOptions {
  kinds: Kind[];
  rounds?: number;
  onEvent?: (e: PipelineEvent) => void;
}

/** Writes one question per requested kind, rewriting rejected ones up to MAX_REWRITES times. */
export async function buildSession(llm: Llm, material: string, { kinds, rounds = ROUNDS, onEvent = () => {} }: PipelineOptions): Promise<Question[]> {
  const accepted = new Map<number, Question>();
  const feedback = new Map<number, string[]>();
  let open = kinds.map((_, slot) => slot);
  for (let attempt = 1; attempt <= MAX_REWRITES + 1 && open.length; attempt++) {
    const drafts: { slot: number; q: Question }[] = [];
    // Two per call keeps each request inside the free per-minute token limit.
    for (let i = 0; i < open.length; i += 2) {
      const slots = open.slice(i, i + 2);
      const avoid = [...accepted.values(), ...drafts.map((d) => d.q)].map((q) => q.prompt);
      const reasons = [...new Set(slots.flatMap((s) => feedback.get(s) ?? []))];
      const written = await generate(llm, material, slots.map((s) => kinds[s]!), avoid, reasons);
      slots.forEach((slot, n) => {
        const q = written[n];
        if (!q) return onEvent({ type: "missing", slot, attempt });
        const problems = validateQuestion(q, material);
        if (problems.length) {
          feedback.set(slot, problems);
          onEvent({ type: "rejected", slot, attempt, stage: "check", reasons: problems, question: q, runs: [] });
        } else drafts.push({ slot, q });
      });
    }
    const verdicts = await testQuestions(llm, drafts.map((d) => d.q), rounds);
    drafts.forEach(({ slot, q }, i) => {
      const v = verdicts[i]!;
      if (v.passed) {
        accepted.set(slot, q);
        onEvent({ type: "accepted", slot, attempt, question: q, runs: v.runs });
      } else {
        feedback.set(slot, [`"${q.prompt}" ${v.reason}`]);
        onEvent({ type: "rejected", slot, attempt, stage: "one-sided test", reasons: [v.reason], question: q, runs: v.runs });
      }
    });
    open = open.filter((s) => !accepted.has(s));
  }
  for (const slot of open) onEvent({ type: "dropped", slot });
  return [...accepted.entries()].sort((a, b) => a[0] - b[0]).map(([, q]) => q);
}
