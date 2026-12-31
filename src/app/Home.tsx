import { useEffect, useRef, useState, type ReactNode } from "react";
import { LANGS, type Lang } from "../lang.ts";
import { ApiError, enter } from "./client.ts";
import { errorText, langNames, useText } from "./i18n.ts";

export function LangPicker({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const t = useText();
  return (
    <select aria-label={t.language} value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="min-h-11 rounded-xl border-2 border-ink bg-sheet px-2 font-semibold">
      {LANGS.map((l) => <option key={l} value={l} lang={l}>{langNames[l]}</option>)}
    </select>
  );
}

const field = "h-14 w-full rounded-2xl border-2 border-ink bg-white px-4 text-xl font-semibold";

/** Nickname and the one button that matters. With `invited`, it joins that session. */
function EnterForm({ lang, invited, onEnter, error, children }: { lang: Lang; invited?: string; onEnter: (code: string) => void; error?: string | null; children?: ReactNode }) {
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
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void go(invited); }}>
      <label className="block"><span className="font-semibold">{t.name}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} autoComplete="nickname" className={`${field} mt-1`} />
      </label>
      {problem && <p role="alert" className="rounded-xl bg-coral px-4 py-3 font-semibold">{problem}</p>}
      <button disabled={busy} className="btn btn-ink w-full">{invited ? t.joining(invited) : t.start}</button>
      {!invited && (
        <>
          <p>{t.demoSet}</p>
          <div className="flex items-center gap-3 border-t-2 border-ink/15 pt-4">
            <label htmlFor="code" className="me-auto font-semibold">{t.joinCode}</label>
            <input id="code" dir="ltr" value={code} placeholder={t.code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (code.length === 4) void go(code); } }} autoCapitalize="characters" autoComplete="off" className="h-12 w-28 rounded-xl border-2 border-ink bg-white px-2 text-center text-xl font-bold placeholder:font-normal placeholder:text-ink/65" />
            <button type="button" disabled={busy || code.length !== 4} onClick={() => void go(code)} className="h-12 rounded-xl bg-ink px-4 font-bold text-sheet disabled:opacity-45">{t.join}</button>
          </div>
        </>
      )}
      {children}
    </form>
  );
}

/** Where the QR code leads: no landing page, just a name and in. */
export function JoinPage({ code, lang, setLang, onEnter }: { code: string; lang: Lang; setLang: (l: Lang) => void; onEnter: (code: string) => void }) {
  const t = useText();
  return (
    <main data-seat="B" className="flex h-dvh min-h-[34rem] flex-col overflow-hidden bg-mine">
      <div className="flex items-center justify-between p-4"><img src="/brand/lockup.svg" alt="HALF" className="h-9" /><LangPicker lang={lang} setLang={setLang} /></div>
      <h1 className="px-6 pt-2 text-5xl">{t.inviteTitle}</h1>
      <img src="/art/lobby-right.webp" alt="" className="mx-auto mt-3 min-h-0 w-full flex-1 object-contain object-bottom" />
      <div className="border-t-3 border-ink bg-sheet p-6 pb-8"><div className="mx-auto max-w-lg"><EnterForm lang={lang} invited={code} onEnter={onEnter} /></div></div>
    </main>
  );
}

export function StartSheet({ open, onClose, lang, error, onEnter }: { open: boolean; onClose: () => void; lang: Lang; error: string | null; onEnter: (code: string) => void }) {
  const t = useText();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) ref.current?.showModal(); else ref.current?.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-label={t.play} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border-3 border-ink bg-sheet text-ink">
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-3xl">{t.play}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="-mt-1 -me-2 grid size-11 shrink-0 place-items-center text-3xl leading-none">×</button>
        </div>
        <EnterForm lang={lang} error={error} onEnter={onEnter} />
      </div>
    </dialog>
  );
}
