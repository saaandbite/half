import type { Seat, View } from "../room/room.ts";

const HALF = 320;
const ROW = 118;

/**
 * The closing concept map is one drawing, 640 wide, centred on the seam between
 * the phones. Each phone shows only its own 320, so names are readable once both lie together.
 */
export function ConceptMap({ rows, seat, only }: { rows: View["map"]; seat: Seat; only?: number }) {
  const shown = only === undefined ? rows : rows.slice(only, only + 1);
  const height = shown.length * ROW + 24;
  const left = seat === "A";
  return (
    <svg viewBox={`${left ? 0 : HALF} 0 ${HALF} ${height}`} width={HALF} height={height} aria-hidden="true" direction="ltr" className={`block shrink-0 ${left ? "ml-auto" : "mr-auto"}`}>
      <line x1={HALF} x2={HALF} y1={0} y2={height} stroke="var(--color-sheet)" strokeWidth={6} />
      {shown.map(({ concept, solved }, i) => {
        const y = i * ROW + ROW / 2 + 12;
        const ink = (c: string) => (solved ? { fill: c } : { fill: "var(--color-both)", stroke: c, strokeWidth: 3, strokeDasharray: "7 6" });
        return (
          <g key={i}>
            <path d={`M${HALF - 60} ${y} H${HALF - 92}`} stroke="var(--color-coral)" strokeWidth={4} />
            <path d={`M${HALF + 60} ${y} H${HALF + 92}`} stroke="var(--color-azure)" strokeWidth={4} />
            <path d={`M${HALF} ${y - 52} H${HALF - 66} a52 52 0 0 0 0 104 H${HALF}z`} {...ink("var(--color-coral)")} />
            <path d={`M${HALF} ${y - 52} H${HALF + 66} a52 52 0 0 1 0 104 H${HALF}z`} {...ink("var(--color-azure)")} />
            <text x={HALF} y={y + 17} textAnchor="middle" fontSize={50} fontWeight={800} textLength={concept.name.length > 7 ? 200 : undefined} lengthAdjust="spacingAndGlyphs" fill={solved ? "var(--color-both)" : "var(--color-sheet)"}>{concept.name}</text>
            <Side x={HALF - 128} y={y} anchor="end" text={concept.left} />
            <Side x={HALF + 128} y={y} anchor="start" text={concept.right} />
          </g>
        );
      })}
    </svg>
  );
}

/** Wraps a short label to lines of about 14 characters. */
function Side({ x, y, anchor, text }: { x: number; y: number; anchor: "start" | "end"; text: string }) {
  const lines = text.split(" ").reduce<string[]>((l, w) => (l.length && `${l.at(-1)} ${w}`.length <= 14 ? [...l.slice(0, -1), `${l.at(-1)} ${w}`] : [...l, w]), []);
  return (
    <text textAnchor={anchor} fontSize={19} fontWeight={600} fill="var(--color-sheet)">
      {lines.map((l, i) => <tspan key={i} x={x} y={y + 6 + (i - (lines.length - 1) / 2) * 23}>{l}</tspan>)}
    </text>
  );
}
