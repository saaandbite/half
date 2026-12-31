import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Game } from "./Game.tsx";
import { ApiError, enter, forgetSeat, savedSeat } from "./client.ts";
import { LangContext, errorText, langNames, texts, useText } from "./i18n.ts";
import { LANGS, isLang, type Lang } from "../lang.ts";
import "./style.css";

const codeInUrl = () => (new URLSearchParams(location.search).get("r") ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

function Home({ invited, error, onEnter, lang, setLang }: { invited: string; error: string | null; onEnter: (code: string) => void; lang: Lang; setLang: (l: Lang) => void }) {
  const t = useText();
  const [name, setName] = useState(() => localStorage.getItem("half-name") ?? "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(error);
  const go = async (room?: string) => {
    setBusy(true);
    setProblem(null);
    localStorage.setItem("half-name", name.trim());
    try {
      onEnter(await enter(name, lang, room));
    } catch (e) {
      setProblem(errorText(t, e instanceof ApiError ? e.message : ""));
      setBusy(false);
    }
  };
  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden pt-14 bg-[linear-gradient(90deg,var(--color-coral)_50%,var(--color-azure)_50%)]">
      <select aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="absolute top-3 right-3 z-10 min-h-11 rounded-xl bg-both px-3 font-semibold text-sheet">
        {LANGS.map((l) => <option key={l} value={l} lang={l}>{langNames[l]}</option>)}
      </select>
      {/* One word on two phones: the halves sit out of line until people do too. */}
      <h1 aria-label="HALF" dir="ltr" className="relative my-auto h-[46vw] max-h-72 text-[min(40vw,16rem)] leading-none font-extrabold tracking-[-0.05em] select-none">
        {[["-4%", "inset(0 50% 0 0)"], ["12%", "inset(0 0 0 50%)"]].map(([y, clip]) => (
          <span key={y} aria-hidden="true" className="absolute inset-x-0 text-center" style={{ transform: `translateY(${y})`, clipPath: clip }}>HALF</span>
        ))}
      </h1>
      <form className="mx-auto flex w-full max-w-lg flex-col gap-4 rounded-t-[2rem] bg-both p-6 pb-8 text-sheet" onSubmit={(e) => { e.preventDefault(); void go(invited || undefined); }}>
        <p className="text-xl leading-snug font-semibold text-pretty">{t.tagline}</p>
        <label className="block"><span className="font-semibold">{t.name}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="nickname" className="mt-1 h-14 w-full rounded-2xl bg-sheet px-4 text-xl font-semibold text-both" />
        </label>
        {problem && <p role="alert" className="font-semibold text-coral">{problem}</p>}
        <button disabled={busy} className="min-h-16 rounded-2xl bg-sheet px-6 text-xl font-bold text-both disabled:opacity-45">{invited ? t.joining(invited) : t.start}</button>
        {!invited && (
          <>
            <p className="opacity-85">{t.demoSet}</p>
            <div className="flex items-center gap-3 border-t-2 border-sheet/20 pt-4">
              <label htmlFor="code" className="mr-auto font-semibold">{t.joinCode}</label>
              <input id="code" dir="ltr" value={code} placeholder={t.code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (code.length === 4) void go(code); } }} autoCapitalize="characters" autoComplete="off" className="h-12 w-28 rounded-xl border-2 border-sheet/60 bg-transparent px-3 text-center text-xl font-bold placeholder:font-normal placeholder:text-sheet/70" />
              <button type="button" disabled={busy || code.length !== 4} onClick={() => void go(code)} className="h-12 rounded-xl bg-sheet px-4 font-bold text-both disabled:opacity-45">{t.join}</button>
            </div>
          </>
        )}
      </form>
    </main>
  );
}

function App() {
  const [lang, setLang] = useState<Lang>(() => [localStorage.getItem("half-lang"), ...navigator.languages.map((l) => l.slice(0, 2))].find(isLang) ?? "en");
  const [invited, setInvited] = useState(codeInUrl);
  const [playing, setPlaying] = useState(() => (invited && savedSeat(invited) ? invited : ""));
  const [lost, setLost] = useState<string | null>(null);
  useEffect(() => { document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr"; localStorage.setItem("half-lang", lang); }, [lang]);
  const show = (code: string) => {
    history.replaceState(null, "", code ? `/?r=${code}` : "/");
    setInvited(code);
    setPlaying(code);
  };
  return (
    <LangContext value={lang}>
      {playing ? (
        <Game key={playing} code={playing} onLeave={() => { forgetSeat(playing); setLost(null); show(""); }} onLost={(why) => {
          forgetSeat(playing);
          setLost(why);
          // Someone who lost only their seat can still come back with the same code.
          if (why === "no_room") show("");
          else setPlaying("");
        }} />
      ) : (
        <Home key={invited} invited={invited} error={lost === "no_room" ? texts[lang].e_no_room : null} onEnter={(c) => { setLost(null); show(c); }} lang={lang} setLang={setLang} />
      )}
    </LangContext>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
