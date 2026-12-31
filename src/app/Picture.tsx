import type { Seat, View } from "../room/room.ts";

const BAND = 236;

/** Size of one half on screen. Both phones use the same one, so the halves always line up. */
export const halfWidth = (bands: number) => (bands <= 3 ? 380 : bands === 4 ? 300 : 250);

/**
 * This phone's half of the finished picture (public/art/merge.webp, one band per question).
 * The concept name is centred on the cut, so each phone shows half of the word.
 */
export function Picture({ rows, seat, only, label }: { rows: View["map"]; seat: Seat; only?: number; label: string }) {
  const half = halfWidth(only === undefined ? rows.length : 1);
  const scale = half / 640;
  const left = seat === "A";
  return (
    <div dir="ltr" role="img" aria-label={label} className={`flex overflow-hidden ${only === undefined ? "" : "bg-mine"} ${left ? "justify-end" : "justify-start"}`}>
      <div className="shrink-0" style={{ width: half }}>
        {rows.map(({ concept, solved }, i) =>
          only !== undefined && i !== only ? null : (
            <div key={i} data-band className="join sync relative overflow-hidden" style={{ height: BAND * scale, "--at": `${(only === undefined ? i * 0.18 : 0.75) + 0.1}s` } as React.CSSProperties}>
              <div className={`absolute inset-0 ${solved ? "" : "opacity-60 grayscale"}`} style={{ backgroundImage: "url(/art/merge.webp)", backgroundSize: `${half * 2}px auto`, backgroundPosition: `${left ? 0 : -half}px ${-BAND * i * scale}px` }} />
              <div className="absolute grid place-items-center font-title text-[2rem] text-ink font-semibold whitespace-nowrap" style={{ top: 48 * scale, height: 140 * scale, [left ? "right" : "left"]: 0, transform: `translateX(${left ? 50 : -50}%)` }}>{concept.name}</div>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

const load = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

/** Draws the whole picture with both names, then opens the share sheet or downloads it. */
export async function keepPicture(rows: View["map"], names: [string, string], date: string) {
  const W = 1280, art = rows.length * BAND, foot = 200;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = art + foot;
  const c = canvas.getContext("2d")!;
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-title");
  const [picture, logo] = await Promise.all([load("/art/merge.webp"), load("/brand/lockup.svg"), document.fonts.load(`600 60px ${font}`)]);
  c.fillStyle = "#f6faff";
  c.fillRect(0, 0, W, canvas.height);
  c.drawImage(picture, 0, 0, W, art, 0, 0, W, art);
  c.fillStyle = "#101f43";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `600 68px ${font}`;
  rows.forEach((r, i) => c.fillText(r.concept.name, W / 2, i * BAND + 118, 440));
  c.drawImage(logo, W - 60 - 266, art + 65, 266, 70);
  c.textAlign = "left";
  c.font = `600 52px ${font}`;
  c.fillText(names.join(" + "), 60, art + 82, 820);
  c.font = `400 32px ${font}`;
  c.fillText(date, 60, art + 140);
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("no image"))), "image/png"));
  const file = new File([blob], "half.png", { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {});
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
