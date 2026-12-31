import { readFile } from "node:fs/promises";
import { cleanPages } from "./pipeline/text.ts";

/** Reads .txt, .md or .pdf. Pages without a text layer are reported for OCR, which runs in the browser. */
export async function readMaterial(path: string): Promise<{ text: string; needsOcr: number[] }> {
  if (!/\.pdf$/i.test(path)) return { text: cleanPages((await readFile(path, "utf8")).split("\f")), needsOcr: [] };
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(await readFile(path)), verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  const needsOcr: number[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const text = items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("");
    if (text.replace(/\s/g, "").length < 20) needsOcr.push(n);
    pages.push(text);
    page.cleanup();
  }
  await task.destroy();
  return { text: cleanPages(pages), needsOcr };
}
