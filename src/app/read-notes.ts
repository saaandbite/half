import type { Lang } from "../lang.ts";

const MAX_PAGES = 40;
const MAX_SCANS = 8;
/** Wide enough for small print, small enough for a phone: about 215 MB at most while reading. */
const SCAN_WIDTH = 1600;
const SCRIPTS: Record<Lang, string> = { en: "eng", id: "ind+eng", zh: "chi_sim+eng", ar: "ara+eng" };

export type Progress = (part: number, scanning: boolean) => void;

/** Gets the text out of a file without sending the file anywhere. Pages are read one by one and released at once. */
export async function readNotes(file: File, lang: Lang, onProgress: Progress): Promise<string> {
  if (/^image\//.test(file.type)) {
    const picture = await createImageBitmap(file);
    const canvas = draw(picture.width, picture.height, (c, w, h) => c.drawImage(picture, 0, 0, w, h));
    picture.close();
    return scan([async () => canvas], lang, onProgress);
  }
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return file.text();

  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    const pages: string[] = [], blank: number[] = [];
    const count = Math.min(doc.numPages, MAX_PAGES);
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      const text = items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("");
      pages.push(text);
      if (text.replace(/\s/g, "").length < 20) blank.push(n);
      page.cleanup();
      onProgress(n / count, false);
    }
    // Slides saved as pictures have no text layer.
    if (blank.length > pages.length / 2) {
      const render = blank.slice(0, MAX_SCANS).map((n) => async () => {
        const page = await doc.getPage(n);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: SCAN_WIDTH / size.width });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        page.cleanup();
        return canvas;
      });
      pages.push(await scan(render, lang, onProgress));
    }
    return pages.join("\f");
  } finally {
    await task.destroy();
  }
}

function draw(width: number, height: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): HTMLCanvasElement {
  const scale = Math.min(1, SCAN_WIDTH / Math.min(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  paint(canvas.getContext("2d")!, canvas.width, canvas.height);
  return canvas;
}

async function scan(pages: (() => Promise<HTMLCanvasElement>)[], lang: Lang, onProgress: Progress): Promise<string> {
  onProgress(0, true);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker(SCRIPTS[lang].split("+"));
  try {
    const out: string[] = [];
    for (const [i, page] of pages.entries()) {
      const canvas = await page();
      out.push((await worker.recognize(canvas)).data.text);
      // Frees the pixels now instead of whenever the browser gets to it.
      canvas.width = canvas.height = 0;
      onProgress((i + 1) / pages.length, true);
    }
    return out.join("\f");
  } finally {
    await worker.terminate();
  }
}
