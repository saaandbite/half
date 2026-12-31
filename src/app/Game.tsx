import { useContext, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { Fact } from "../pipeline/types.ts";
import type { Seat, View } from "../room/room.ts";
import { AnswerList, PartInput, isComplete, toDraft, type Draft } from "./Answer.tsx";
import { Picture, keepPicture } from "./Picture.tsx";
import { frame, useAwake, useMaking, useRoom, type Live } from "./client.ts";
import { gsap, inStep, lively, petals, useMotion } from "./motion.ts";
import { LangContext, useText } from "./i18n.ts";

type T = ReturnType<typeof useText>;
const otherSeat = (s: Seat): Seat => (s === "A" ? "B" : "A");
const nameOf = (v: View, s: Seat, t: T) => v.names[s] ?? (s === "A" ? t.left : t.right);

export function Game({ code, onLost, onLeave }: { code: string; onLost: (why: string) => void; onLeave: () => void }) {
  const live = useRoom(code, useContext(LangContext));
  const { view: v, lost } = live;
  const t = useText();
  useAwake();
  useMaking(code, !!v?.making && !v.making.failed);
  useEffect(() => { if (lost) onLost(lost); }, [lost]);
  useEffect(() => { window.scrollTo(0, 0); }, [v?.phase, v?.index]);
  // On the "both phones here" page, the page around us reacts to the final screens.
  useEffect(() => { if (frame && v) window.parent.postMessage({ half: v.phase }, location.origin); }, [v?.phase]);
  if (!v) return <main className="grid min-h-dvh place-items-center">{live.offline ? t.offline : <img src="/brand/mark.svg" alt="" className="w-24 animate-pulse" />}</main>;
  const Screen = { lobby: Lobby, question: Question, reveal: Reveal, merge: Merge, summary: Summary }[v.phase];
  return (
    <div data-seat={v.seat} className="min-h-dvh overflow-x-clip">
      {live.offline && <p role="status" className="fixed inset-x-0 top-0 z-30 bg-ink p-3 text-center font-semibold text-sheet">{t.offline}</p>}
      <Screen key={`${v.phase}${v.index}`} v={v} live={live} t={t} onLeave={onLeave} />
      {(v.phase === "question" || v.phase === "reveal") && !v.partnerOnline && <Paused v={v} t={t} />}
    </div>
  );
}

interface ScreenProps { v: View; live: Live; t: T; onLeave: () => void }

const wide = "btn w-full";

/** Main action pinned to the thumb. Once pressed it says who we are waiting for. */
function ReadyButton({ v, live, t, label, className }: { v: View; live: Live; t: T; label: string; className: string }) {
  const partner = nameOf(v, otherSeat(v.seat), t);
  const waiting = v.ready[v.seat];
  return (
    <div>
      <p aria-live="polite" className="mb-2 min-h-6 text-center font-semibold">{!waiting && v.ready[otherSeat(v.seat)] ? t.isReady(partner) : ""}</p>
      <button disabled={waiting} onClick={() => live.act({ type: "ready", phase: v.phase, index: v.index })} className={`${wide} ${className}`}>
        {waiting ? t.waiting(partner) : label}
      </button>
    </div>
  );
}

function Invite({ code, t }: { code: string; t: T }) {
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);
  const link = `${location.origin}/?r=${code}`;
  useEffect(() => { void QRCode.toString(link, { type: "svg", margin: 0, color: { dark: "#101f43", light: "#0000" } }).then(setSvg); }, [link]);
  return (
    <div className="flex flex-col items-center gap-5 rounded-3xl border-3 border-ink bg-sheet p-5 text-ink">
      <div role="img" aria-label={link} className="aspect-square w-full max-w-60" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="text-center leading-snug">{t.orCode}<strong dir="ltr" className="mt-1 block font-title text-5xl font-semibold tracking-[0.12em]">{code}</strong></p>
      <button onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})} className="min-h-11 px-3 font-semibold underline underline-offset-4">{copied ? t.copied : t.copy}</button>
    </div>
  );
}

function Lobby({ v, live, t, onLeave }: ScreenProps) {
  const partner = v.names[otherSeat(v.seat)];
  if (!partner)
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 bg-mine p-6 shadow-[0_0_0_100vmax_var(--mine)]">
        <h1 className="text-4xl">{t.scan}</h1>
        <Invite code={v.code} t={t} />
        {v.making && <Making v={v} live={live} t={t} />}
        <button onClick={onLeave} className="min-h-11 self-center px-4 font-semibold underline underline-offset-4">{t.cancel}</button>
      </main>
    );
  return <Table v={v} live={live} t={t} partner={partner} />;
}

function Table({ v, live, t, partner }: { v: View; live: Live; t: T; partner: string }) {
  const left = v.seat === "A";
  const ref = useMotion<HTMLElement>(() => {
    const out = left ? -1 : 1;
    gsap.timeline({ defaults: { ease: "back.out(1.5)" } })
      .from("[data-friend]", { xPercent: out * 100, duration: 0.8 })
      .from("[data-in] > *", { y: 26, autoAlpha: 0, stagger: 0.09, duration: 0.5 }, 0.15);
    gsap.to("[data-friend]", { y: -7, rotation: out * 0.8, transformOrigin: "50% 100%", duration: 1.6, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.9 });
  });
  return (
    <main ref={ref} className="relative flex h-dvh min-h-[34rem] flex-col overflow-hidden bg-mine">
      <div data-in className={`px-6 pt-6 ${left ? "pe-10" : "ps-10"}`}>
        <p className="font-semibold">{left ? t.left : t.right}. {t.here(partner)}</p>
        <h1 className="mt-3 text-[clamp(1.9rem,5.2dvh,2.6rem)]">{t.face}</h1>
        <p className="mt-3 max-w-[38ch] text-lg leading-snug">{t.rules}</p>
      </div>
      {/* Each friend sits on their own side and looks across the seam. */}
      <img data-friend src={left ? "/art/lobby-left.webp" : "/art/lobby-right.webp"} alt="" className={`mt-3 min-h-0 w-full flex-1 object-contain ${left ? "pr-5 object-right-bottom" : "pl-5 object-left-bottom"}`} />
      <div className="relative border-t-3 border-ink bg-sheet px-6 pt-2 pb-6">{v.making ? <div className="pt-4"><Making v={v} live={live} t={t} /></div> : <ReadyButton v={v} live={live} t={t} label={t.ready} className="btn-ink" />}</div>
      <Seam />
    </main>
  );
}

/** How far the questions from someone's notes are, on both phones. */
function Making({ v, live, t }: { v: View; live: Live; t: T }) {
  const { passed, total, failed, stage, part } = v.making!;
  const mine = v.seat === "A";
  const ref = useMotion<HTMLDivElement>(() => {
    if (failed) return;
    // The two halves of the mark keep reaching for each other while the AI works.
    gsap.timeline({ repeat: -1, repeatDelay: 0.35 }).fromTo("[data-l]", { x: -9 }, { x: 0, duration: 0.7, ease: "back.out(3)" }).fromTo("[data-r]", { x: 9 }, { x: 0, duration: 0.7, ease: "back.out(3)" }, 0).to("[data-l]", { x: -9, duration: 0.5, ease: "power2.inOut" }, "+=0.4").to("[data-r]", { x: 9, duration: 0.5, ease: "power2.inOut" }, "<");
  }, [!!failed]);
  if (failed)
    return (
      <div role="alert" className="rounded-3xl border-3 border-ink bg-sheet p-5">
        <p className="mb-4 leading-snug font-semibold">{failed === "quota" ? t.failQuota : failed === "none" ? t.failNone : t.failError}</p>
        <button onClick={() => live.act({ type: "demo" })} className={`${wide} btn-ink`}>{t.useReady}</button>
      </div>
    );
  return (
    <div ref={ref} role="status" className="flex items-center gap-4 rounded-3xl border-3 border-ink bg-sheet p-4">
      <span dir="ltr" aria-hidden="true" className="relative block size-14 shrink-0"><img data-l src="/brand/mark-left.svg" alt="" className="absolute inset-0" /><img data-r src="/brand/mark-right.svg" alt="" className="absolute inset-0" /></span>
      <div className="min-w-0 grow">
        {mine && <p className="font-title text-xl leading-tight font-semibold">{t.making}</p>}
        <div aria-hidden="true" className="my-2 h-4 overflow-hidden rounded-full border-2 border-ink bg-[linear-gradient(90deg,var(--color-coral)_50%,var(--color-azure)_50%)]"><div className="ms-auto h-full bg-sheet transition-[width] duration-1000 ease-out" style={{ width: `${100 - part * 100}%` }} /></div>
        <p className="text-sm font-semibold">{t.stages[stage]}{passed ? `. ${t.madeCount(passed, total)}` : ""}</p>
        <p className="mt-1 text-sm leading-snug">{mine ? t.makingText : t.makingFriend(nameOf(v, "A", t))}</p>
      </div>
    </div>
  );
}

/** The cloud edge where the phones meet. `part` is how much of it is still filled. */
function Seam({ part = 1 }: { part?: number }) {
  return (
    <div aria-hidden="true" className="seam fixed inset-y-0 z-10 bg-ink">
      <div className="absolute inset-x-0 bottom-0 bg-theirs transition-[height] duration-300 ease-linear" style={{ height: `${part * 100}%` }} />
    </div>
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
  const ref = useMotion<HTMLElement>(() => {
    // The card is dealt from the seam and turns face up.
    const from = v.seat === "A" ? 1 : -1;
    gsap.timeline()
      .from("[data-prompt]", { y: -24, autoAlpha: 0, duration: 0.45, ease: "power3.out" })
      .from("[data-card]", { x: from * 260, rotationY: from * 100, transformPerspective: 900, autoAlpha: 0, duration: 0.7, ease: "back.out(1.2)" }, 0.12)
      .from("[data-card] li", { y: 14, autoAlpha: 0, stagger: 0.1, duration: 0.35 }, 0.55);
  });
  const answer = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (q.wrong && lively()) gsap.fromTo(answer.current, { x: -12 }, { x: 0, duration: 0.6, ease: "elastic.out(1.4, 0.2)" }); }, [q.wrong]);
  useEffect(() => { if (p && proposalBox.current && lively()) gsap.from(proposalBox.current, { scale: 0.82, autoAlpha: 0, duration: 0.5, ease: "back.out(1.8)", clearProps: "all" }); }, [p?.id]);
  useEffect(() => { if (s <= 10 && v.running && lively()) gsap.fromTo(clock.current, { scale: 1.45 }, { scale: 1, duration: 0.5, ease: "power2.out" }); }, [s]);
  const proposalBox = useRef<HTMLElement>(null);
  // A suggestion can arrive below the fold on a short phone.
  useEffect(() => { proposalBox.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [p?.id, showForm]);
  return (
    <main ref={ref} className={`min-h-dvh bg-mine ${v.seat === "A" ? "pr-4" : "pl-4"}`}>
      {/* Time left, in the partner's colour. */}
      <Seam part={ms / 180_000} />
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 p-5">
        <header className="flex items-baseline justify-between text-lg font-semibold">
          <span dir="ltr">{v.index + 1}/{v.total}</span>
          <span ref={clock} dir="ltr" role="timer" className="inline-block origin-right font-title text-3xl font-semibold tabular-nums">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>
        </header>
        <h1 data-prompt className="text-[1.75rem]">{q.prompt}</h1>
        {v.index === 0 && !p && !q.wrong && (
          <ol className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
            {t.coach.map((c, i) => <li key={c}><span className="me-1.5 inline-grid size-6 place-items-center rounded-full bg-ink text-sm text-sheet">{i + 1}</span>{c}</li>)}
          </ol>
        )}
        <section data-card className="rounded-3xl border-3 border-ink bg-sheet p-5">
          <h2 className="mb-4 font-semibold opacity-75">{t.only}</h2>
          <CardFacts facts={q.card} />
        </section>
        <div aria-live="polite" className="contents">
          {help && <p className="rise rounded-2xl bg-ink px-5 py-4 text-lg leading-snug font-semibold text-sheet">{help}</p>}
          {q.wrong > 0 && !p && <p className="rise text-lg font-bold" key={q.wrong}>{t.notYet}</p>}
        </div>
        <div ref={answer} className="mt-auto">{showForm ? (
          <form className="flex flex-col gap-5" onSubmit={(e) => {
            e.preventDefault();
            live.act({ type: "propose", index: v.index, answers: q.parts.map((x) => ({ id: x.id, value: draft[x.id] ?? [] })) });
            setEditing(0);
          }}>
            <h2 className="sr-only">{t.answer}</h2>
            {q.parts.map((x) => <PartInput key={x.id} part={x} value={draft[x.id] ?? []} onChange={(val) => setDraft((d) => ({ ...d, [x.id]: val }))} />)}
            <button disabled={!isComplete(q.parts, draft)} className={`${wide} btn-ink mb-2`}>{t.suggest}</button>
          </form>
        ) : (
          <section key={p.id} ref={proposalBox} className="on-ink scroll-mb-5 rounded-3xl bg-ink p-5 text-sheet">
            <h2 className={`mb-4 text-lg font-bold ${p.by === v.seat ? "text-mine" : "text-theirs"}`}>{p.by === v.seat ? t.youProposed : t.proposes(partner)}</h2>
            <AnswerList parts={q.parts} answers={p.answers} />
            {p.by === v.seat ? <p className="mt-5 text-lg leading-snug">{t.needsOther(partner)}</p> : (
              <button onClick={() => live.act({ type: "agree", proposal: p.id })} className={`${wide} mt-6 border-transparent bg-theirs text-ink shadow-[0_5px_0_#fff6]`}>{t.agree}</button>
            )}
            <button onClick={() => { setDraft(toDraft(p.answers)); setEditing(p.id); }} className="mt-2 min-h-12 w-full text-lg font-semibold underline underline-offset-4">{t.change}</button>
          </section>
        )}</div>
      </div>
    </main>
  );
}

function Reveal({ v, live, t }: ScreenProps) {
  const r = v.reveal!;
  const [since] = useState(v.since);
  const side = v.seat === "A" ? -1 : 1;
  const ref = useMotion<HTMLElement>((root) => {
    const tl = gsap.timeline();
    if (r.solved) {
      // Wind up, smack at 0.62 s, recoil. Both phones shake at the same instant.
      tl.fromTo("[data-hand]", { xPercent: side * 95, rotation: side * -10 }, { xPercent: side * 34, rotation: side * -26, duration: 0.42, ease: "power2.out" })
        .to("[data-hand]", { xPercent: 0, rotation: 0, duration: 0.2, ease: "power4.in" })
        .addLabel("hit")
        .to("[data-hand]", { xPercent: side * 7, rotation: side * -5, duration: 0.14, ease: "power2.out" })
        .to("[data-hand]", { xPercent: 0, rotation: 0, duration: 0.7, ease: "elastic.out(1, 0.4)" })
        .fromTo("[data-top]", { x: side * 14 }, { x: 0, duration: 0.6, ease: "elastic.out(1.6, 0.18)" }, "hit")
        .fromTo("[data-ring]", { scale: 0, autoAlpha: 1 }, { scale: 1.5, autoAlpha: 0, duration: 0.8, stagger: 0.12, ease: "power2.out" }, "hit")
        .from("h1", { scale: 0.4, autoAlpha: 0, duration: 0.55, ease: "back.out(2.4)", transformOrigin: "30% 50%" }, "hit");
      petals(root.querySelector<HTMLElement>("[data-burst]")!, side, tl, 0.62);
    } else tl.from("h1, [data-clock]", { y: 30, autoAlpha: 0, stagger: 0.12, duration: 0.5, ease: "power3.out" });
    tl.from("[data-band]", { xPercent: side * 100, duration: 0.7, ease: "power4.out" }, r.solved ? 1 : 0.4)
      .from("[data-rest] > *", { y: 24, autoAlpha: 0, stagger: 0.08, duration: 0.45, ease: "power3.out" }, "<0.25");
    inStep(tl, since);
  });
  useEffect(() => { if (r.solved) navigator.vibrate?.([60, 60, 120]); }, []);
  const last = v.index + 1 === v.total;
  const left = v.seat === "A";
  const concept = v.map[v.index]!.concept;
  return (
    <main ref={ref} className="flex min-h-dvh flex-col">
      <div className="overflow-hidden bg-mine"><div data-top className="relative">
        <h1 className="relative z-10 px-6 pt-7 text-[2.6rem]">{r.solved ? t.solved : t.timeUp}</h1>
        {r.solved ? (
          // A high five that only lands if the phones are next to each other.
          <div dir="ltr" className={`relative -mt-6 flex ${left ? "justify-end" : "justify-start"}`}>
            {[0, 1].map((i) => <span key={i} data-ring aria-hidden="true" className={`invisible absolute top-2 size-72 rounded-full border-[12px] border-sheet ${left ? "-right-36" : "-left-36"}`} />)}
            <span data-burst aria-hidden="true" className={`absolute top-28 z-10 ${left ? "right-0" : "left-0"}`} />
            <img data-hand src={left ? "/art/solved-left.webp" : "/art/solved-right.webp"} alt="" className="-mb-3 w-88 max-w-none" style={{ transformOrigin: left ? "0% 100%" : "100% 100%" }} />
          </div>
        ) : <img data-clock src="/art/time-up.webp" alt="" className="mx-auto mt-4 mb-6 w-60" />}
      </div></div>
      <Picture rows={v.map} only={v.index} seat={v.seat} label={t.yourPart} />
      <div data-rest className="mx-auto w-full max-w-lg space-y-7 px-6 pt-4 pb-7">
        <p className="font-semibold">{t.yourPart}: {left ? concept.left : concept.right}</p>
        <section><h2 className="mb-3 text-2xl">{t.solution}</h2><AnswerList parts={r.parts} answers={r.key} /></section>
        <section><h2 className="mb-2 text-2xl">{t.why}</h2><p className="text-lg leading-relaxed text-pretty">{r.explanation}</p></section>
        <section>
          <h2 className="mb-3 text-2xl">{t.allFacts}</h2>
          <div className="space-y-3">
            <div className="rounded-3xl bg-coral p-5"><CardFacts facts={r.cardA} showIds /></div>
            <div className="rounded-3xl bg-azure p-5"><CardFacts facts={r.cardB} showIds /></div>
          </div>
        </section>
      </div>
      <div className="sticky bottom-0 z-10 mt-auto border-t-3 border-ink bg-sheet px-6 pt-2 pb-5"><ReadyButton v={v} live={live} t={t} label={last ? t.toMap : t.next} className="btn-ink" /></div>
    </main>
  );
}

function Merge({ v, live, t }: ScreenProps) {
  const left = v.seat === "A";
  const [since] = useState(v.since);
  const side = left ? -1 : 1;
  const ref = useMotion<HTMLElement>(() => {
    inStep(gsap.timeline()
      .from("header > *", { y: 24, autoAlpha: 0, stagger: 0.1, duration: 0.5, ease: "power3.out" })
      .from("[data-band]", { xPercent: side * 105, duration: 0.8, stagger: 0.16, ease: "back.out(1.1)" }, 0.25), since);
  });
  return (
    <main ref={ref} className={`overflow-x-clip on-ink flex min-h-dvh flex-col bg-ink text-sheet ${left ? "text-left" : "text-right"}`}>
      {/* The picture hangs from the bottom edge, so phones of different heights still line up. */}
      <header className="grow p-6">
        <h1 className="text-3xl">{t.merge}</h1>
        <p className="mt-2 text-lg leading-snug"><strong className="text-mine">{t.mergeSide(left)}</strong> {t.line}</p>
      </header>
      <Picture rows={v.map} seat={v.seat} label={t.yourPart} />
      <div className="px-6 pt-1 pb-6"><ReadyButton v={v} live={live} t={t} label={t.itFits} className="border-transparent bg-mine text-ink shadow-[0_5px_0_#fff6]" /></div>
    </main>
  );
}

function Summary({ v, t, onLeave }: ScreenProps) {
  const [since] = useState(v.since);
  const names: [string, string] = [nameOf(v, "A", t), nameOf(v, "B", t)];
  const left = v.seat === "A";
  const note = (m: View["map"][number]) => (!m.solved ? t.review : m.help ? t.withHelp : t.gotIt);
  const ref = useMotion<HTMLDivElement>((root) => {
    // Positions are measured from the seam, so the whale is in one place across both phones.
    const tl = gsap.timeline();
    tl.fromTo("[data-whale]", { xPercent: -50, x: -900 }, { x: 900, duration: 5, ease: "sine.inOut" }, 0)
      .to("[data-whale]", { keyframes: { y: [40, -34, 14, -46, -110], rotation: [5, -5, 3, -4, -9] }, duration: 5, ease: "none" }, 0)
      .to("[data-sky]", { autoAlpha: 0, duration: 0.5 }, 4.7)
      .from("[data-end] > *", { y: 34, autoAlpha: 0, stagger: 0.1, duration: 0.55, ease: "back.out(1.4)" }, 4.75);
    petals(root.querySelector<HTMLElement>("[data-burst]")!, left ? -1 : 1, tl, 2.4, 20);
    inStep(tl, since);
  });
  return (
    <div ref={ref}>
      {/* The whale leaves the left phone and arrives on the right one. */}
      <div data-sky aria-hidden="true" className="pointer-events-none fixed -inset-1 z-20 overflow-hidden bg-mine motion-reduce:hidden">
        {/* One cloud edge is enough while the phones touch. */}
        {left && <Seam />}
        <span data-burst className="absolute top-[42%] z-10" style={{ left: left ? "calc(100% - 4px)" : 4 }} />
        <img data-whale src="/landing/whale.webp" alt="" className="absolute top-1/3 z-20 w-[44rem] max-w-none" style={{ left: left ? "calc(100% - 4px)" : 4 }} />
      </div>
      <main data-end className="mx-auto flex min-h-dvh max-w-lg flex-col gap-6 p-6">
        <img src="/art/finished.webp" alt="" className="mx-auto w-72" />
        <h1 className="text-center text-4xl">{t.done(...names)}</h1>
        <ul className="divide-y-2 divide-ink/15">
          {v.map.map((m) => (
            <li key={m.concept.name} className="flex items-baseline justify-between gap-4 py-3">
              <span><strong className="font-title text-2xl font-semibold">{m.concept.name}</strong><span className="block">{m.concept.left} + {m.concept.right}</span></span>
              <span className="text-end font-semibold">{note(m)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-auto space-y-4 pb-2">
          <button onClick={() => void keepPicture(v.map, names, new Date().toLocaleDateString(document.documentElement.lang, { dateStyle: "long" }))} className={`${wide} btn-ink`}>{t.save}</button>
          <button onClick={onLeave} className={`${wide} btn-sheet`}>{t.again}</button>
        </div>
      </main>
    </div>
  );
}

function Paused({ v, t }: { v: View; t: T }) {
  return (
    <div role="alertdialog" aria-labelledby="paused" className="fixed inset-0 z-20 overflow-auto bg-sheet p-6">
      <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-4">
        <img src="/art/paused.webp" alt="" className="mx-auto w-44" />
        <h2 id="paused" className="text-3xl">{t.paused(nameOf(v, otherSeat(v.seat), t))}</h2>
        <p className="text-lg leading-snug">{t.pausedText}</p>
        <Invite code={v.code} t={t} />
      </div>
    </div>
  );
}
