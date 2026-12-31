import { useState } from "react";
import type { Lang } from "../lang.ts";
import { LangPicker, StartSheet } from "./Home.tsx";
import { useText } from "./i18n.ts";

export function Landing({ lang, setLang, error, onEnter }: { lang: Lang; setLang: (l: Lang) => void; error: string | null; onEnter: (code: string) => void }) {
  const t = useText();
  const [starting, setStarting] = useState(!!error);
  const play = <button onClick={() => setStarting(true)} className="btn btn-ink">{t.play}</button>;
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 md:px-8"><img src="/brand/lockup.svg" alt="HALF" className="h-9 md:h-11" /><LangPicker lang={lang} setLang={setLang} /></header>
      <main>
        <section className="relative h-[max(100svh,46rem)] overflow-hidden bg-[linear-gradient(90deg,var(--color-coral)_50%,var(--color-azure)_50%)] md:h-[max(100svh,62vw)]">
          <div dir="ltr" className="stage">
            <picture><source media="(min-width: 768px)" srcSet="/landing/hero-sky-wide.webp" /><img src="/landing/hero-sky-tall.webp" alt="" className="absolute inset-0 size-full" /></picture>
            <img src="/landing/hero-left.webp" alt="" className="friend friend-a" />
            <img src="/landing/hero-right.webp" alt="" className="friend friend-b" />
          </div>
          <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-6 pt-22 text-center md:pt-24">
            <h1 className="max-w-[17ch] text-[2.7rem] md:text-[clamp(3rem,5.2vw,5rem)]">{t.homeTitle}</h1>
            <p className="mt-4 max-w-[46ch] text-lg leading-snug font-medium">{t.homeText}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-4">{play}<a href="/?both" className="btn btn-sheet hidden items-center lg:inline-flex">{t.both}</a></div>
          </div>
        </section>
        <Alone />
        <section className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="text-4xl md:text-5xl">{t.howTitle}</h2>
          <ol className="mt-10 grid gap-12 md:grid-cols-3 md:gap-8">
            {t.how.map(([title, text], i) => (
              <li key={i} className="flex flex-col">
                <img loading="lazy" src={["/landing/step-split.webp", "/landing/step-talk.webp", "/landing/step-join.webp"][i]} alt="" className="h-56 w-full object-contain md:h-64" />
                <h3 className="mt-5 text-3xl">{title}</h3>
                <p className="mt-2 max-w-[36ch] text-lg leading-snug">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="on-ink bg-ink text-sheet">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 md:grid-cols-2 md:py-20">
            <div>
              <h2 className="text-4xl md:text-5xl">{t.proofTitle}</h2>
              <p className="mt-5 max-w-[48ch] text-lg leading-relaxed">{t.proofText}</p>
            </div>
            <img loading="lazy" src="/landing/proof.webp" alt="" className="w-full" />
          </div>
        </section>
        <section className="overflow-hidden bg-[linear-gradient(90deg,var(--color-coral)_50%,var(--color-azure)_50%)] px-6 py-16 text-center">
          <img loading="lazy" src="/landing/whale.webp" alt="" className="bob mx-auto w-full max-w-3xl" />
          <h2 className="mt-8 text-4xl md:text-6xl">{t.endTitle}</h2>
          <div className="mt-7">{play}</div>
          <p className="mx-auto mt-7 max-w-[52ch] font-medium">{t.now}</p>
        </section>
      </main>
      <footer className="flex flex-wrap justify-between gap-x-8 gap-y-2 px-6 py-8 md:px-8"><p>{t.made}</p><a href="https://github.com/saaandbite/half" className="font-semibold underline underline-offset-4">{t.source}</a></footer>
      <StartSheet open={starting} onClose={() => setStarting(false)} lang={lang} error={error} onEnter={onEnter} />
    </>
  );
}

/** One everyday question that cannot be answered from the visitor's half, until the other half slides in. */
function Alone() {
  const t = useText();
  const [guess, setGuess] = useState("");
  const [joined, setJoined] = useState(false);
  const times = ["08:15", "08:30", "08:45"];
  return (
    <section className="mx-auto max-w-4xl px-6 pt-20">
      <h2 className="text-4xl md:text-5xl">{t.aloneTitle}</h2>
      <p className="mt-3 text-lg">{t.aloneText}</p>
      <div className="mt-8 overflow-hidden rounded-3xl border-3 border-ink">
        <p className="border-b-3 border-ink p-5 font-title text-2xl leading-tight font-semibold md:p-7 md:text-3xl">{t.aloneQ}</p>
        <div dir="ltr" className="grid grid-cols-2">
          <HalfCard title={t.yourHalf} facts={t.aloneA} className="bg-coral" />
          <div className="relative overflow-hidden bg-ink">
            <div aria-hidden={!joined} className={`h-full transition-transform duration-500 ease-out ${joined ? "" : "translate-x-full"}`}><HalfCard title={t.otherHalf} facts={joined ? t.aloneB : ["", ""]} className="h-full bg-azure" /></div>
            {!joined && <p aria-hidden="true" className="absolute inset-0 grid place-items-center font-title text-7xl font-semibold text-sheet">?</p>}
          </div>
        </div>
        <div className="border-t-3 border-ink p-5 md:p-7">
          <div className="flex flex-wrap gap-3">
            {times.map((x) => (
              <button key={x} disabled={joined} aria-pressed={guess === x} onClick={() => setGuess(x)} className={`min-h-12 rounded-full border-2 border-ink px-6 font-title text-xl font-semibold ${joined ? (x === times[0] ? "bg-ink text-sheet" : "opacity-45") : guess === x ? "bg-ink text-sheet" : "bg-sheet"}`}>{x}</button>
            ))}
          </div>
          <div aria-live="polite" className="mt-5 min-h-14">
            {joined ? <p className="rise text-xl leading-snug font-semibold">{t.aloneDone}</p> : guess && (
              <div className="rise flex flex-wrap items-center justify-between gap-4">
                <p className="max-w-[34ch] text-xl leading-snug font-semibold">{guess === times[0] ? t.aloneOk : t.aloneNo}</p>
                <button onClick={() => setJoined(true)} className="btn bg-azure">{t.bring}</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function HalfCard({ title, facts, className }: { title: string; facts: string[]; className: string }) {
  return (
    <div dir="auto" className={`p-5 md:p-7 ${className}`}>
      <h3 className="text-lg">{title}</h3>
      <ul className="mt-3 space-y-3 text-lg leading-snug md:text-xl">{facts.map((f, i) => <li key={i} dir="auto">{f}</li>)}</ul>
    </div>
  );
}
