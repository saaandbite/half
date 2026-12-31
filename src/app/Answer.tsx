import type { PartAnswer } from "../pipeline/types.ts";
import type { ShownPart } from "../room/room.ts";
import { useText } from "./i18n.ts";

export type Draft = Record<string, string[]>;

export const toDraft = (answers: PartAnswer[]): Draft => Object.fromEntries(answers.map((a) => [a.id, a.value]));
export const isComplete = (parts: ShownPart[], d: Draft) => parts.every((p) => d[p.id]?.some((v) => (p.type === "number" ? /\p{Nd}/u.test(v) : v.trim())));

const chip = (on: boolean) => `min-h-12 rounded-full border-2 border-ink px-5 py-2 text-lg font-semibold ${on ? "bg-ink text-sheet" : "bg-sheet"}`;

export function PartInput({ part, value, onChange }: { part: ShownPart; value: string[]; onChange: (v: string[]) => void }) {
  const t = useText();
  if (part.type === "number") {
    const v = value[0] ?? "";
    return (
      <label className="block">
        <span className="font-semibold">{part.label}</span>
        <span dir="ltr" className="mt-2 flex gap-2">
          {/* Phone number pads have no minus key. */}
          <button type="button" aria-label={t.minus} onClick={() => onChange([v.startsWith("-") ? v.slice(1) : `-${v}`])} className="h-14 w-14 shrink-0 rounded-2xl border-2 border-ink bg-sheet text-2xl font-bold">±</button>
          <input dir="ltr" inputMode="decimal" autoComplete="off" maxLength={20} value={v} onChange={(e) => onChange([e.target.value])} className="h-14 w-full min-w-0 rounded-2xl border-2 border-ink bg-sheet px-4 text-2xl font-bold tabular-nums" />
        </span>
      </label>
    );
  }
  const options = part.type === "yesno" ? ["yes", "no"] : part.options;
  const multi = part.type === "set";
  return (
    <fieldset>
      <legend className="font-semibold">{part.label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o, i) => {
          const on = value.includes(o);
          return (
            <button key={o} type="button" aria-pressed={on} onClick={() => onChange(!multi ? [o] : on ? value.filter((v) => v !== o) : [...value, o])} className={chip(on)}>
              {part.type === "yesno" ? (o === "yes" ? t.yes : t.no) : part.optionLabels[i]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function AnswerList({ parts, answers }: { parts: ShownPart[]; answers: PartAnswer[] }) {
  const t = useText();
  return (
    <dl className="space-y-3">
      {parts.map((p) => {
        const v = answers.find((a) => a.id === p.id)?.value ?? [];
        return (
          <div key={p.id}>
            <dt className="text-base leading-snug opacity-80">{p.label}</dt>
            <dd className="font-title text-2xl leading-tight font-semibold break-words">{p.type === "yesno" ? (/^(yes|ya)$/i.test(v[0] ?? "") ? t.yes : t.no) : <bdi>{v.map((x) => p.optionLabels[p.options.indexOf(x)] ?? x).join(", ")}</bdi>}</dd>
          </div>
        );
      })}
    </dl>
  );
}
