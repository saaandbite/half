import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LANGS, isLang, type Lang } from "../lang.ts";
import { Both } from "./Both.tsx";
import { Game } from "./Game.tsx";
import { JoinPage } from "./Home.tsx";
import { Landing } from "./Landing.tsx";
import { forgetSeat, frame, savedSeat } from "./client.ts";
import { LangContext, texts } from "./i18n.ts";
import "./style.css";

const query = new URLSearchParams(location.search);
const codeInUrl = () => (query.get("r") ?? "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);

function App() {
  const [lang, setLang] = useState<Lang>(() => [localStorage.getItem("half-lang"), ...navigator.languages.map((l) => l.slice(0, 2))].find(isLang) ?? LANGS[0]);
  const [invited, setInvited] = useState(codeInUrl);
  const [playing, setPlaying] = useState(() => (invited && savedSeat(invited) ? invited : ""));
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    localStorage.setItem("half-lang", lang);
  }, [lang]);
  const show = (code: string) => {
    history.replaceState(null, "", code ? `/?r=${code}` : "/");
    setInvited(code);
    setPlaying(code);
    window.scrollTo(0, 0);
  };
  const leave = () => {
    if (frame) return window.parent.postMessage({ half: "again" }, location.origin);
    forgetSeat(playing);
    show("");
  };
  const lost = (why: string) => {
    forgetSeat(playing);
    // Someone who lost only their seat can still come back with the same code.
    if (why !== "no_room") return setPlaying("");
    setExpired(true);
    show("");
  };
  const enter = (code: string) => { setExpired(false); show(code); };
  return (
    <LangContext value={lang}>
      {query.has("both") ? <Both lang={lang} />
        : playing ? <Game key={playing} code={playing} onLeave={leave} onLost={lost} />
        : invited ? <JoinPage code={invited} lang={lang} setLang={setLang} onEnter={enter} />
        : <Landing lang={lang} setLang={setLang} error={expired ? texts[lang].e_no_room : null} onEnter={enter} />}
    </LangContext>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
