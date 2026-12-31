import { useEffect, useState } from "react";
import type { Lang } from "../lang.ts";
import { enter } from "./client.ts";
import { useText } from "./i18n.ts";

const W = 390, H = 780;

/** Both phones on one screen, for someone looking at HALF alone. Each frame is the real app in its own seat. */
export function Both({ lang }: { lang: Lang }) {
  const t = useText();
  const [round, setRound] = useState(0);
  const [code, setCode] = useState("");
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState("");
  const [scale, setScale] = useState(1);
  useEffect(() => {
    let stop = false;
    setCode("");
    setPhase("");
    void (async () => {
      try {
        const c = await enter("Ayu", lang, undefined, "left");
        await enter("Bima", lang, c, "right");
        if (!stop) setCode(c);
      } catch { if (!stop) setFailed(true); }
    })();
    return () => { stop = true; };
  }, [round]);
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.origin !== location.origin || typeof e.data?.half !== "string") return;
      if (e.data.half === "again") setRound((r) => r + 1);
      else setPhase(e.data.half);
    };
    const fit = () => setScale(Math.min(1, (innerHeight - 130) / (H + 20), (innerWidth - 40) / (W * 2 + 100)));
    fit();
    addEventListener("message", hear);
    addEventListener("resize", fit);
    return () => { removeEventListener("message", hear); removeEventListener("resize", fit); };
  }, []);
  const touching = phase === "merge" || phase === "summary";
  return (
    <main className="flex min-h-dvh flex-col items-center gap-3 overflow-hidden bg-[linear-gradient(90deg,var(--color-coral)_50%,var(--color-azure)_50%)] px-5 py-4">
      <header className="flex w-full items-center justify-between gap-6">
        <a href="/"><img src="/brand/lockup.svg" alt="HALF" className="h-10" /></a>
        <div className="text-center"><h1 className="text-2xl">{t.soloTitle}</h1><p className="font-medium">{touching ? t.soloEnd : t.soloText}</p></div>
        <a href="/" className="min-h-11 content-center font-semibold underline underline-offset-4">{t.back}</a>
      </header>
      {failed && <p role="alert" className="rounded-xl bg-sheet px-5 py-3 font-semibold">{t.e_other}</p>}
      <div dir="ltr" style={{ height: (H + 20) * scale, width: (W * 2 + 100) * scale }}>
        <div className="flex origin-top-left justify-center transition-[gap] duration-700 ease-out" style={{ width: W * 2 + 100, transform: `scale(${scale})`, gap: touching ? 0 : 56 }}>
          {[["left", t.left], ["right", t.right]].map(([as, label]) => (
            <div key={as} className={`shrink-0 overflow-hidden border-ink bg-ink transition-[border-radius] duration-700 ${as === "left" ? `border-y-10 border-l-10 ${touching ? "rounded-l-[2.6rem]" : "rounded-[2.6rem] border-r-10"}` : `border-y-10 border-r-10 ${touching ? "rounded-r-[2.6rem]" : "rounded-[2.6rem] border-l-10"}`}`}>
              {code && <iframe key={code} title={label} src={`/?r=${code}&as=${as}`} width={W} height={H} className="block" />}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
