import type { Fact, Part, PartAnswer } from "../pipeline/types.ts";
import { isCorrect } from "../pipeline/score.ts";
import type { Lang } from "../lang.ts";
import { demoSession, localize, type Concept, type Session } from "./session.ts";

export type Seat = "A" | "B";
export type Phase = "lobby" | "question" | "reveal" | "merge" | "summary";

export const QUESTION_MS = 180_000;
/** A phone that has not been heard from for this long counts as gone. */
export const OFFLINE_MS = 6_000;
const HELP_IDLE_MS = [90_000, 135_000];
const HELP_WRONG = [2, 3];

export interface Making {
  passed: number;
  total: number;
  failed: string | null;
  /** What the AI does now: writing, or trying to solve with both cards or with one. */
  stage: "write" | "both" | "one";
  /** Roughly how far, 0 to 1. */
  part: number;
}

interface Player { name: string; token: string; seenAt: number; lang: Lang }
interface Proposal { id: number; by: Seat; answers: PartAnswer[] }
interface Result { solved: boolean; help: number; wrong: number }

export interface Room {
  code: string;
  createdAt: number;
  session: Session;
  /** Set while questions are being written from someone's notes. */
  making: Making | null;
  players: Record<Seat, Player | null>;
  phase: Phase;
  /** When this screen began, so both phones can play its animation in step. */
  phaseAt: number;
  ready: Record<Seat, boolean>;
  index: number;
  tickAt: number;
  remaining: number;
  /** Playing time without a proposal on the table. */
  idle: number;
  proposal: Proposal | null;
  proposals: number;
  wrong: number;
  /** 0 none, 1 read your twist aloud, 2 both see who holds it. */
  help: number;
  results: Result[];
}

export type Action =
  | { type: "ready"; phase: Phase; index: number }
  | { type: "propose"; index: number; answers: PartAnswer[] }
  | { type: "agree"; proposal: number }
  /** Gives up on the notes and plays the ready-made questions. */
  | { type: "demo" };

export class RoomError extends Error {
  readonly status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

const other = (s: Seat): Seat => (s === "A" ? "B" : "A");
const online = (p: Player | null, now: number) => !!p && now - p.seenAt < OFFLINE_MS;
const bothOnline = (r: Room, now: number) => online(r.players.A, now) && online(r.players.B, now);

export function createRoom(code: string, session: Session, now: number): Room {
  return {
    code, createdAt: now, session, making: null, players: { A: null, B: null }, phase: "lobby", phaseAt: now, ready: { A: false, B: false },
    index: 0, tickAt: now, remaining: QUESTION_MS, idle: 0, proposal: null, proposals: 0, wrong: 0, help: 0, results: [],
  };
}

/** Takes a free seat, or the seat of a phone that dropped out (its owner scanning the code again). */
export function join(r: Room, name: string, token: string, now: number, lang: Lang): Seat {
  const seat = !r.players.A ? "A" : !r.players.B ? "B" : !online(r.players.B, now) ? "B" : !online(r.players.A, now) ? "A" : null;
  if (!seat) throw new RoomError(409, "full");
  r.players[seat] = { name: name || r.players[seat]?.name || (seat === "A" ? "Kiri" : "Kanan"), token, seenAt: now, lang };
  return seat;
}

export function seatOf(r: Room, token: string): Seat {
  const seat = (["A", "B"] as const).find((s) => r.players[s]?.token === token);
  if (!seat) throw new RoomError(403, "not_in_room");
  return seat;
}

function startQuestion(r: Room) {
  Object.assign(r, { phase: "question", remaining: QUESTION_MS, idle: 0, proposal: null, wrong: 0, help: 0 });
}

function finishQuestion(r: Room, solved: boolean) {
  r.results.push({ solved, help: r.help, wrong: r.wrong });
  r.phase = "reveal";
  r.proposal = null;
}

function raiseHelp(r: Room) {
  for (const level of [1, 2]) if (r.idle >= HELP_IDLE_MS[level - 1]! || r.wrong >= HELP_WRONG[level - 1]!) r.help = Math.max(r.help, level);
}

/** Moves the clock. Time only passes while both phones are present. */
export function tick(r: Room, now: number) {
  const dt = Math.min(Math.max(0, now - r.tickAt), OFFLINE_MS);
  r.tickAt = now;
  if (r.phase !== "question" || !bothOnline(r, now)) return;
  r.remaining = Math.max(0, r.remaining - dt);
  if (!r.proposal) r.idle += dt;
  raiseHelp(r);
  if (r.remaining === 0) finishQuestion(r, false);
}

export function act(r: Room, seat: Seat, action: Action) {
  if (action.type === "demo") {
    if (r.phase === "lobby" && r.making?.failed) Object.assign(r, { session: demoSession, making: null });
    return;
  }
  // A tap that arrives after the room moved on is dropped, not applied to the next screen.
  if (action.type === "ready") {
    if (action.phase !== r.phase || action.index !== r.index || r.phase === "question" || r.phase === "summary") return;
    if (!r.players.A || !r.players.B || r.making) return;
    r.ready[seat] = true;
    if (!r.ready.A || !r.ready.B) return;
    r.ready = { A: false, B: false };
    if (r.phase === "lobby") startQuestion(r);
    else if (r.phase === "merge") r.phase = "summary";
    else if (r.index + 1 < r.session.items.length) {
      r.index++;
      startQuestion(r);
    } else r.phase = "merge";
    return;
  }
  if (r.phase !== "question") return;
  const { parts } = r.session.items[r.index]!.question;
  if (action.type === "propose") {
    if (action.index !== r.index) return;
    const answers = parts.map((p) => ({ id: p.id, value: action.answers.find((a) => a.id === p.id)?.value ?? [] }));
    if (answers.some((a) => !a.value.length)) throw new RoomError(400, "incomplete");
    r.proposal = { id: ++r.proposals, by: seat, answers };
    r.idle = 0;
    return;
  }
  // Proposing counts as agreeing, so only the other person can lock the answer.
  const p = r.proposal;
  if (!p || p.id !== action.proposal || p.by === seat) return;
  if (parts.every((part) => isCorrect(part, p.answers.find((a) => a.id === part.id)!.value))) return finishQuestion(r, true);
  r.wrong++;
  r.proposal = null;
  raiseHelp(r);
}

/** `options` are the values phones send back; `optionLabels` is what this phone shows for them. */
export type ShownPart = Omit<Part, "key"> & { optionLabels: string[] };

export interface View {
  code: string;
  seat: Seat;
  phase: Phase;
  /** Milliseconds this screen has been up. */
  since: number;
  index: number;
  total: number;
  names: Record<Seat, string | null>;
  partnerOnline: boolean;
  ready: Record<Seat, boolean>;
  remaining: number;
  running: boolean;
  question?: { prompt: string; card: Fact[]; parts: ShownPart[]; proposal: Proposal | null; wrong: number; help: number; holders: Seat[] };
  reveal?: { solved: boolean; prompt: string; cardA: Fact[]; cardB: Fact[]; parts: ShownPart[]; key: PartAnswer[]; explanation: string };
  making: Making | null;
  /** Finished rows of the concept map. */
  map: { concept: Concept; solved: boolean; help: number; wrong: number }[];
}

/** What one phone may know. The other card and the key stay on the server until the question is over. */
export function view(r: Room, seat: Seat, now: number, lang: Lang): View {
  const item = r.session.items[r.index];
  const q = item && localize(item, lang).question;
  const parts = q?.parts.map(({ id, label, type, options }, i): ShownPart => ({ id, label, type, options: item!.question.parts[i]!.options, optionLabels: options }));
  const v: View = {
    code: r.code, seat, phase: r.phase, since: Math.max(0, now - r.phaseAt), index: r.index, total: r.session.items.length,
    names: { A: r.players.A?.name ?? null, B: r.players.B?.name ?? null },
    partnerOnline: online(r.players[other(seat)], now),
    ready: r.ready, making: r.making ?? null, remaining: r.remaining, running: r.phase === "question" && bothOnline(r, now),
    // The name is split across both phones, so both must draw it in one language: the left phone's.
    map: r.results.map((res, i) => ({ ...res, concept: { ...localize(r.session.items[i]!, lang).concept, name: localize(r.session.items[i]!, r.players.A?.lang ?? lang).concept.name } })),
  };
  if (!q || !parts) return v;
  if (r.phase === "question") {
    const holds = (card: Fact[]) => card.some((f) => f.twist);
    v.question = {
      prompt: q.prompt,
      card: (seat === "A" ? q.cardA : q.cardB).map((f) => ({ ...f, twist: r.help > 0 && f.twist })),
      parts,
      proposal: r.proposal, wrong: r.wrong, help: r.help,
      holders: r.help > 1 ? (["A", "B"] as const).filter((s) => holds(s === "A" ? q.cardA : q.cardB)) : [],
    };
  }
  if (r.phase === "reveal") v.reveal = { solved: r.results.at(-1)!.solved, prompt: q.prompt, cardA: q.cardA, cardB: q.cardB, parts, key: item!.question.parts.map((p, i) => ({ id: p.id, value: p.type === "number" ? q.parts[i]!.key : p.key })), explanation: q.explanation };
  return v;
}
