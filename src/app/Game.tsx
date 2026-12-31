import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import type { Fact } from "../pipeline/types.ts";
import type { Seat, View } from "../room/room.ts";
import { AnswerList, PartInput, isComplete, toDraft, type Draft } from "./Answer.tsx";
import { ConceptMap } from "./Map.tsx";
import { useAwake, useRoom, type Live } from "./client.ts";
import { LangContext, useText } from "./i18n.ts";

type T = ReturnType<typeof useText>;
const otherSeat = (s: Seat): Seat => (s === "A" ? "B" : "A");
const nameOf = (v: View, s: Seat, t: T) => v.names[s] ?? (s === "A" ? t.left : t.right);

export function Game({ code, onLost, onLeave }: { code: string; onLost: (why: string) => void; onLeave: () => void }) {
  const live = useRoom(code, useContext(LangContext));
  const { view: v, lost } = live;
  const t = useText();
  useAwake();
  useEffect(() => { if (lost) onLost(lost); }, [lost]);
  useEffect(() => { window.scrollTo(0, 0); }, [v?.phase, v?.index]);
  if (!v) return <main className="grid min-h-dvh place-items-center text-sheet">{live.offline ? t.offline : ""}</main>;
  const Screen = { lobby: Lobby, question: Question, reveal: Reveal, merge: Merge, summary: Summary }[v.phase];
  return (
    <div data-seat={v.seat} className="min-h-dvh overflow-x-clip">
      {live.offline && <p role="status" className="fixed inset-x-0 top-0 z-30 bg-both p-3 text-center font-semibold text-sheet">{t.offline}</p>}
      <Screen key={`${v.phase}${v.index}`} v={v} live={live} t={t} onLeave={onLeave} />
      {(v.phase === "question" || v.phase === "reveal") && !v.partnerOnline && <Paused v={v} t={t} />}
    </div>
  );
}

interface ScreenProps { v: View; live: Live; t: T; onLeave: () => void }

const big = "min-h-16 w-full rounded-2xl px-6 py-4 text-xl font-bold disabled:opacity-45";

/** Main action pinned to the thumb. Once pressed it says who we are waiting for. */
function ReadyButton({ v, live, t, label, className }: { v: View; live: Live; t: T; label: string; className: string }) {
  const waiting = v.ready[v.seat];
  return (
    <button disabled={waiting} onClick={() => live.act({ type: "ready", phase: v.phase, index: v.index })} className={`${big} ${className}`}>
      {waiting ? t.waiting(nameOf(v, otherSeat(v.seat), t)) : label}
    </button>
  );
}

function Invite({ code, t }: { code: string; t: T }) {
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/?r=${code}`;
  useEffect(() => { void QRCode.toString(link, { type: "svg", margin: 0, color: { dark: "#28123a", light: "#0000" } }).then(setSvg); }, [link]);
  return (
    <div className="flex flex-col items-center gap-5 rounded-3xl bg-sheet p-6 text-both">
      <div role="img" aria-label={link} className="aspect-square w-full max-w-60" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="text-center leading-snug">{t.orCode}<strong dir="ltr" className="mt-1 block text-5xl font-extrabold tracking-[0.12em]">{code}</strong></p>
      <button onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})} className="min-h-11 px-3 font-semibold underline underline-offset-4">{copied ? t.copied : t.copy}</button>
    </div>
  );
}

function Lobby({ v, live, t }: ScreenProps) {
  const partner = v.names[otherSeat(v.seat)];
  if (!partner)
    return (
      <main className="flex min-h-dvh flex-col justify-center gap-6 bg-mine p-6">
        <h1 className="text-4xl leading-none font-extrabold text-balance">{t.scan}</h1>
        <Invite code={v.code} t={t} />
      </main>
    );
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-mine p-6">
      <p className="text-lg font-semibold">{v.seat === "A" ? t.left : t.right}</p>
      <p className="text-lg">{t.here(partner)}</p>
      <div className="my-auto py-8">
        <h1 className="text-5xl leading-[0.95] font-extrabold text-balance">{t.face}</h1>
        <p className="mt-6 max-w-[34ch] text-xl leading-snug">{t.rules}</p>
      </div>
      <ReadyButton v={v} live={live} t={t} label={t.ready} className="bg-both text-sheet" />
    </main>
  );
}

function useClock(live: Live) {
  const v = live.view!;
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => { const i = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(i); }, []);
  return Math.max(0, v.remaining - (v.running ? Math.max(0, now - live.receivedAt) : 0));
}

function CardFacts({ facts, showIds }: { facts: Fact[]; showIds?: boolean }) {
  return (
    <ul className="space-y-4">
      {facts.map((f) => (
        <li key={f.id} className={`flex gap-3 text-xl leading-snug ${f.twist ? "font-bold" : ""}`}>
          {(showIds || f.twist) && <span dir="ltr" className="shrink-0 font-bold">{f.twist ? "★" : ""}{showIds ? f.id : ""}</span>}
          <span className="min-w-0 break-words">{f.text}</span>
        </li>
      ))}
    </ul>
  );
}

function helpText(v: View, t: T): string | null {
  const q = v.question!;
  if (!q.help) return null;
  const mine = q.card.some((f) => f.twist);
  const partner = nameOf(v, otherSeat(v.seat), t);
  if (q.help === 1) return mine ? t.help1Mine : t.help1Theirs(partner);
  return q.holders.length === 2 ? t.help2Both : mine ? t.help2You : t.help2One(partner);
}

function Question({ v, live, t }: ScreenProps) {
  const q = v.question!;
  const [draft, setDraft] = useState<Draft>({});
  /** The proposal being edited instead of answered. */
  const [editing, setEditing] = useState(0);
  const ms = useClock(live);
  const s = Math.ceil(ms / 1000);
  const partner = nameOf(v, otherSeat(v.seat), t);
  const p = q.proposal;
  const help = helpText(v, t);
  const showForm = !p || editing === p.id;
  const proposalBox = useRef<HTMLElement>(null);
  // A suggestion can arrive below the fold on a short phone.
  useEffect(() => { proposalBox.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [p?.id, showForm]);
  return (
    <main className={`min-h-dvh bg-mine ${v.seat === "A" ? "pr-3" : "pl-3"}`}>
      {/* Time left, in the partner's ink, on the edge where the phones would meet. */}
      <div aria-hidden="true" className={`fixed inset-y-0 z-10 w-3 bg-both ${v.seat === "A" ? "right-0" : "left-0"}`}>
        <div className="absolute inset-x-0 bottom-0 bg-theirs transition-[height] duration-300 ease-linear" style={{ height: `${(ms / 180_000) * 100}%` }} />
      </div>
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 p-5">
        <header className="flex items-baseline justify-between text-lg font-semibold">
          <span dir="ltr">{v.index + 1}/{v.total}</span>
          <span dir="ltr" role="timer" className="text-3xl font-extrabold tabular-nums">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>
        </header>
        <h1 className="text-[1.7rem] leading-[1.12] font-extrabold text-pretty">{q.prompt}</h1>
        <section className="rounded-3xl bg-sheet p-5">
          <h2 className="mb-4 font-semibold opacity-75">{t.only}</h2>
          <CardFacts facts={q.card} />
        </section>
        <div aria-live="polite" className="contents">
          {help && <p className="rise-now rounded-2xl bg-both px-5 py-4 text-lg leading-snug font-semibold text-sheet">{help}</p>}
          {q.wrong > 0 && !p && <p className="rise-now text-lg font-bold" key={q.wrong}>{t.notYet}</p>}
        </div>
        {showForm ? (
          <form className="mt-auto flex flex-col gap-5" onSubmit={(e) => {
            e.preventDefault();
            live.act({ type: "propose", index: v.index, answers: q.parts.map((x) => ({ id: x.id, value: draft[x.id] ?? [] })) });
            setEditing(0);
          }}>
            <h2 className="sr-only">{t.answer}</h2>
            {q.parts.map((x) => <PartInput key={x.id} part={x} value={draft[x.id] ?? []} onChange={(val) => setDraft((d) => ({ ...d, [x.id]: val }))} />)}
            <button disabled={!isComplete(q.parts, draft)} className={`${big} bg-both text-sheet`}>{t.suggest}</button>
          </form>
        ) : (
          <section key={p.id} ref={proposalBox} className="rise-now mt-auto scroll-mb-5 rounded-3xl bg-both p-5 text-sheet">
            <h2 className={`mb-4 text-lg font-bold ${p.by === v.seat ? "text-mine" : "text-theirs"}`}>{p.by === v.seat ? t.youProposed : t.proposes(partner)}</h2>
            <AnswerList parts={q.parts} answers={p.answers} />
            {p.by === v.seat ? <p className="mt-5 text-lg leading-snug">{t.needsOther(partner)}</p> : (
              <button onClick={() => live.act({ type: "agree", proposal: p.id })} className={`${big} mt-6 bg-theirs text-both`}>{t.agree}</button>
            )}
            <button onClick={() => { setDraft(toDraft(p.answers)); setEditing(p.id); }} className="mt-2 min-h-12 w-full text-lg font-semibold underline underline-offset-4">{t.change}</button>
          </section>
        )}
      </div>
    </main>
  );
}

function Reveal({ v, live, t }: ScreenProps) {
  const r = v.reveal!;
  useEffect(() => { if (r.solved) navigator.vibrate?.([60, 60, 120]); }, []);
  const last = v.index + 1 === v.total;
  return (
    <main className="relative min-h-dvh bg-mine">
      <div className="flood absolute inset-0 bg-theirs" />
      <div className="flood flood-late absolute inset-0 bg-both" />
      <div className="rise relative flex min-h-dvh flex-col gap-7 py-7 text-sheet">
        <h1 className={`px-6 leading-[0.95] font-extrabold text-balance ${r.solved ? "text-5xl" : "text-3xl"}`}>{r.solved ? t.solved : t.timeUp}</h1>
        <figure>
          <ConceptMap rows={v.map} only={v.index} seat={v.seat} />
          <figcaption className="px-6 text-base opacity-85">{t.piece}</figcaption>
        </figure>
        <section className="px-6"><AnswerList parts={r.parts} answers={r.key} /></section>
        <section className="px-6"><h2 className="mb-1 text-lg font-bold">{t.why}</h2><p className="text-lg leading-relaxed text-pretty">{r.explanation}</p></section>
        <section className="px-6">
          <h2 className="mb-3 text-lg font-bold">{t.allFacts}</h2>
          <div className="space-y-3 text-both">
            <div className="rounded-3xl bg-coral p-5"><CardFacts facts={r.cardA} showIds /></div>
            <div className="rounded-3xl bg-azure p-5"><CardFacts facts={r.cardB} showIds /></div>
          </div>
        </section>
        <div className="sticky bottom-0 mt-auto bg-both px-6 py-3"><ReadyButton v={v} live={live} t={t} label={last ? t.toMap : t.next} className="bg-sheet text-both" /></div>
      </div>
    </main>
  );
}

function Merge({ v, live, t }: ScreenProps) {
  const left = v.seat === "A";
  return (
    <main className={`flex min-h-dvh flex-col bg-both text-sheet ${left ? "text-left" : "text-right"}`}>
      {/* The drawing hangs from the bottom edge, so phones of different heights still line up. */}
      <header className="grow p-6">
        <h1 className="text-3xl leading-none font-extrabold text-balance">{t.merge}</h1>
        <p className="mt-3 text-lg leading-snug"><strong className="text-mine">{t.mergeSide(left)}</strong> {t.line}</p>
      </header>
      <ConceptMap rows={v.map} seat={v.seat} />
      <div className="p-6"><ReadyButton v={v} live={live} t={t} label={t.itFits} className="bg-mine text-both" /></div>
    </main>
  );
}

function Summary({ v, t, onLeave }: ScreenProps) {
  const groups: [string, View["map"]][] = [
    [t.gotIt, v.map.filter((m) => m.solved && !m.help)],
    [t.withHelp, v.map.filter((m) => m.solved && m.help)],
    [t.review, v.map.filter((m) => !m.solved)],
  ];
  return (
    <main className="flex min-h-dvh flex-col gap-8 bg-both p-6 text-sheet">
      <h1 className="pt-6 text-4xl leading-none font-extrabold text-balance">{t.done(nameOf(v, "A", t), nameOf(v, "B", t))}</h1>
      {groups.filter(([, m]) => m.length).map(([title, m]): ReactNode => (
        <section key={title}>
          <h2 className="text-lg font-bold text-mine">{title}</h2>
          <ul className="mt-2 divide-y-2 divide-sheet/20">
            {m.map(({ concept: c }) => <li key={c.name} className="py-3"><strong className="text-2xl font-extrabold">{c.name}</strong><span className="block text-lg opacity-85">{c.left} + {c.right}</span></li>)}
          </ul>
        </section>
      ))}
      <button onClick={onLeave} className={`${big} mt-auto bg-sheet text-both`}>{t.again}</button>
    </main>
  );
}

function Paused({ v, t }: { v: View; t: T }) {
  return (
    <div role="alertdialog" aria-labelledby="paused" className="fixed inset-0 z-20 flex flex-col justify-center gap-5 overflow-auto bg-both p-6 text-sheet">
      <h2 id="paused" className="text-4xl leading-none font-extrabold">{t.paused(nameOf(v, otherSeat(v.seat), t))}</h2>
      <p className="text-xl leading-snug">{t.pausedText}</p>
      <Invite code={v.code} t={t} />
    </div>
  );
}
