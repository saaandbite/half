import { useEffect, useState } from "react";
import type { Lang } from "../lang.ts";
import { LangPicker, StartSheet } from "./Home.tsx";
import { canUseNotes } from "./client.ts";
import { useText } from "./i18n.ts";
import { gsap, petals, useMotion } from "./motion.ts";

export function Landing({ lang, setLang, error, onEnter }: { lang: Lang; setLang: (l: Lang) => void; error: string | null; onEnter: (code: string) => void }) {
  const t = useText();
  const [starting, setStarting] = useState(!!error);
  const [notesOn, setNotesOn] = useState(false);
  useEffect(() => { void canUseNotes().then(setNotesOn); }, []);
  const play = <button onClick={() => setStarting(true)} className="btn btn-ink">{t.play}</button>;
  const hero = useMotion<HTMLElement>((root) => {
    // The two friends slide in from their own side and everything starts when they meet.
    const tl = gsap.timeline({ defaults: { ease: "power4.out" } });
    tl.from("[data-a]", { xPercent: -110, duration: 1 }, 0)
      .from("[data-b]", { xPercent: 110, duration: 1 }, 0)
      .fromTo("[data-ring]", { scale: 0, autoAlpha: 0.9 }, { scale: 1, autoAlpha: 0, duration: 1.1, stagger: 0.14, ease: "power2.out" }, 0.62);
    petals(root.querySelector<HTMLElement>("[data-burst]")!, 1, tl, 0.66, 10);
    petals(root.querySelector<HTMLElement>("[data-burst]")!, -1, tl, 0.66, 10);
    tl.from(".table", { scaleX: 0, duration: 0.5, ease: "back.out(1.3)" }, 0.55);
    // A light breeze: petals keep drifting across the table.
    root.querySelectorAll<HTMLElement>("[data-drift]").forEach((p, i) => {
      gsap.fromTo(p, { x: -60, y: () => root.offsetHeight * gsap.utils.random(0.3, 0.6), autoAlpha: 1, rotation: 0 }, { x: () => innerWidth + 60, y: "+=" + gsap.utils.random(120, 320), rotation: gsap.utils.random(400, 1100), duration: gsap.utils.random(9, 16), delay: 1.4 + i * 1.7, ease: "none", repeat: -1, repeatDelay: gsap.utils.random(0, 3) });
    });
    // Leaving the page pulls them apart again.
    const away = { trigger: root, start: "top top", end: "bottom 20%", scrub: 0.6 };
    gsap.to("[data-pull-a]", { xPercent: -45, ease: "none", scrollTrigger: away });
    gsap.to("[data-pull-b]", { xPercent: 45, ease: "none", scrollTrigger: away });
    if (!matchMedia("(hover: hover)").matches) return;
    // The whole scene leans toward the pointer as one piece, so the table never comes apart.
    const x = gsap.quickTo("[data-scene]", "x", { duration: 0.9, ease: "power3" }), y = gsap.quickTo("[data-scene]", "y", { duration: 0.9, ease: "power3" });
    const move = (e: PointerEvent) => { x((e.clientX / innerWidth - 0.5) * -26); y((e.clientY / innerHeight) * -12 + 12); };
    root.addEventListener("pointermove", move);
    return () => root.removeEventListener("pointermove", move);
  });
  const words = useMotion<HTMLDivElement>(() => {
    gsap.timeline()
      .from("[data-word]", { yPercent: 120, rotation: 7, autoAlpha: 0, stagger: 0.055, duration: 0.65, ease: "back.out(1.7)" }, 0.25)
      .from("[data-after]", { y: 22, autoAlpha: 0, stagger: 0.1, duration: 0.5, ease: "power3.out" }, 0.75);
  }, [lang]);
  return (
    <>
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between p-4 md:px-8"><img src="/brand/lockup.svg" alt="HALF" className="h-8 md:h-11" /><LangPicker lang={lang} setLang={setLang} /></header>
      <main>
        <section ref={hero} className="relative min-h-svh overflow-hidden pb-[73vw] bg-[linear-gradient(90deg,var(--color-coral)_50%,var(--color-azure)_50%)] md:h-[max(100svh,62vw)] md:pb-0">
          <div data-scene dir="ltr" className="stage scale-[1.02]">
            <picture><source media="(min-width: 768px)" srcSet="/landing/hero-sky-wide.webp" /><img src="/landing/hero-sky-tall.webp" alt="" className="absolute inset-0 size-full" /></picture>
            <span data-ring className="invisible absolute bottom-[8%] left-1/4 aspect-square w-1/2 rounded-full border-[14px] border-sheet" /><span data-ring className="invisible absolute bottom-[8%] left-1/4 aspect-square w-1/2 rounded-full border-[8px] border-sheet" />
            <span data-burst className="absolute bottom-[26%] left-1/2" />
            <img src="/landing/hero-table.webp" alt="" className="table" />
            <div data-pull-a className="friend friend-a"><div data-a><img src="/landing/hero-left.webp" alt="" className="w-full" /></div></div>
            <div data-pull-b className="friend friend-b"><div data-b><img src="/landing/hero-right.webp" alt="" className="w-full" /></div></div>
          </div>
          <div dir="ltr" aria-hidden="true" className="pointer-events-none absolute inset-0">{Array.from({ length: 7 }, (_, i) => <i key={i} data-drift className="petal bg-[#ff9db0]" />)}</div>
          <div ref={words} key={lang} className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-6 pt-22 pb-6 text-center md:pt-24">
            <h1 className="max-w-[17ch] text-[2.7rem] md:text-[clamp(3rem,5.2vw,5rem)]">{t.homeTitle.split(" ").map((w, i) => <span key={i}><span data-word className="inline-block">{w}</span> </span>)}</h1>
            <p data-after className="mt-4 max-w-[46ch] text-lg leading-snug font-medium">{t.homeText}</p>
            <div data-after className="mt-6 flex flex-wrap justify-center gap-4">{play}<a href="/?both" className="btn btn-sheet hidden items-center lg:inline-flex">{t.both}</a></div>
          </div>
        </section>
        <Alone />
        <Steps />
        <Join />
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
          <Swim />
          <h2 className="mt-8 text-4xl md:text-6xl">{t.endTitle}</h2>
          <div className="mt-7">{play}</div>
          {notesOn && <p className="mx-auto mt-7 max-w-[52ch] font-medium">{t.now}</p>}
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

function Steps() {
  const t = useText();
  const ref = useMotion<HTMLElement>((root) => {
    root.querySelectorAll("li").forEach((li, i) => {
      gsap.timeline({ scrollTrigger: { trigger: li, start: "top 78%" } })
        .from(li.querySelector("img"), { x: i ? 120 : -120, rotation: i ? 8 : -8, autoAlpha: 0, duration: 0.8, ease: "back.out(1.4)" })
        .from(li.querySelectorAll("h3, p"), { y: 24, autoAlpha: 0, stagger: 0.1, duration: 0.45, ease: "power3.out" }, 0.25);
    });
  });
  return (
    <section ref={ref} className="mx-auto max-w-5xl overflow-x-clip px-6 pt-24 pb-10">
      <h2 className="text-4xl md:text-5xl">{t.howTitle}</h2>
      <ol className="mt-10 grid gap-14 md:grid-cols-2">
        {t.how.slice(0, 2).map(([title, text], i) => (
          <li key={i}>
            <img src={["/landing/step-split.webp", "/landing/step-talk.webp"][i]} alt="" className="h-60 w-full object-contain md:h-80" />
            <h3 className="mt-6 text-3xl md:text-4xl">{title}</h3>
            <p className="mt-2 max-w-[36ch] text-lg leading-snug">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Scrolling pushes two phones together until the whale is whole. */
function Join() {
  const t = useText();
  const [title, text] = t.how[2]!;
  const ref = useMotion<HTMLElement>((root) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: root, start: "top top", end: "+=130%", pin: true, scrub: 0.5 } });
    tl.fromTo("[data-left]", { x: () => -innerWidth * 0.3, rotation: -14, y: 60 }, { x: 0, rotation: 0, y: 0, duration: 1, ease: "power2.inOut" }, 0)
      .fromTo("[data-right]", { x: () => innerWidth * 0.3, rotation: 14, y: 60 }, { x: 0, rotation: 0, y: 0, duration: 1, ease: "power2.inOut" }, 0)
      .fromTo("[data-ring]", { scale: 0, autoAlpha: 1 }, { scale: 1, autoAlpha: 0, duration: 0.4, ease: "power2.out" }, 0.97)
      .from("[data-says]", { y: 30, autoAlpha: 0, stagger: 0.06, duration: 0.25, ease: "power2.out" }, 0.95)
      .to("[data-both]", { scale: 1.05, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.out" }, 0.98)
      .to({}, { duration: 0.35 });
    petals(root.querySelector<HTMLElement>("[data-burst]")!, 1, tl, 0.98, 12);
    petals(root.querySelector<HTMLElement>("[data-burst]")!, -1, tl, 0.98, 12);
  });
  const phone = "relative h-[min(56svh,30rem)] w-[min(44vw,15rem)] overflow-hidden rounded-[2.2rem] border-8 border-ink";
  return (
    <section ref={ref} className="flex h-svh min-h-[36rem] flex-col items-center justify-center overflow-hidden px-6 text-center">
      <div dir="ltr" data-both className="relative flex">
        <span data-ring aria-hidden="true" className="invisible absolute top-1/2 left-1/2 -mt-72 -ml-72 size-[36rem] rounded-full border-[14px] border-azure" />
        <div data-left className={`${phone} bg-coral`}><img src="/landing/whale-left.webp" alt="" className="absolute top-1/2 right-0 h-1/2 max-w-none -translate-y-1/2" /></div>
        <div data-right className={`${phone} bg-azure`}><img src="/landing/whale-right.webp" alt="" className="absolute top-1/2 left-0 h-1/2 max-w-none -translate-y-1/2" /></div>
        <span data-burst aria-hidden="true" className="absolute top-1/2 left-1/2 z-10" />
      </div>
      <h3 data-says className="mt-8 text-4xl md:text-5xl">{title}</h3>
      <p data-says className="mt-2 max-w-[40ch] text-lg leading-snug">{text}</p>
    </section>
  );
}

function Swim() {
  const ref = useMotion<HTMLDivElement>((root) => {
    gsap.from("img", { xPercent: -75, rotation: 7, ease: "none", scrollTrigger: { trigger: root, start: "top bottom", end: "center 45%", scrub: 0.8 } });
    gsap.to(root, { y: -14, rotation: -1.5, duration: 2, ease: "sine.inOut", yoyo: true, repeat: -1 });
  });
  return <div ref={ref} dir="ltr"><img src="/landing/whale.webp" alt="" className="mx-auto w-full max-w-3xl" /></div>;
}
