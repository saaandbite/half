// Plays a whole session with two separate browsers. Usage: node e2e/two-phones.mjs [url] [screenshot folder]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const url = process.argv[2] ?? "http://localhost:5173";
const shots = process.argv[3];
const browser = await chromium.launch();
const phone = async (size) => {
  const ctx = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, locale: "id-ID" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("response", (r) => { if (r.status() >= 400) console.error(r.status(), r.url()); });
  page.on("pageerror", (e) => { console.error("page error:", e.message); process.exitCode = 1; });
  page.on("console", (m) => { if (m.type() === "error") console.error("console:", m.text()); });
  return page;
};
const [a, b] = [await phone({ width: 390, height: 844 }), await phone({ width: 360, height: 740 })];
const shot = async (name) => {
  if (!shots) return;
  await a.waitForTimeout(1400);
  await Promise.all([a.screenshot({ path: `${shots}/${name}-a.png` }), b.screenshot({ path: `${shots}/${name}-b.png` })]);
};
const tap = (p, name) => p.getByRole("button", { name, exact: true }).click();
const fits = async (name) => { for (const p of [a, b]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: sideways scroll`); };

try {
  await a.goto(url);
  await shot("1-home");
  await a.getByRole("button", { name: "Main bareng teman" }).first().click();
  await a.getByLabel("Nama panggilanmu").fill("Ayu");
  await tap(a, "Mulai sesi");
  await a.getByText("Minta temanmu memindai ini").waitFor();
  const code = new URL(a.url()).searchParams.get("r");
  await b.goto(`${url}/?r=${code}`);
  await shot("2-invite");
  await b.getByLabel("Nama panggilanmu").fill("Bima");
  await tap(b, `Gabung sesi ${code}`);
  await a.getByText("Bima sudah masuk").waitFor();
  await shot("3-lobby");
  for (const p of [a, b]) assert.ok(await p.getByRole("button", { name: "Aku siap" }).evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight), "ready button is on screen");
  await tap(a, "Aku siap"); await tap(b, "Aku siap");

  // Question 1: a wrong try, then the right set.
  await a.getByText("SKS dicatat per pengambilan").waitFor();
  assert.equal(await b.getByText("SKS dicatat per pengambilan").count(), 0);
  await fits("question");
  await shot("4-question");
  const set = async (p, names) => { for (const n of names) await tap(p, n); };
  await set(a, ["NIM", "KodeMK", "SKS", "Nilai"]);
  await tap(a, "Usulkan jawaban ini");
  await b.getByText("Usulan Ayu").waitFor();
  await b.waitForTimeout(900);
  assert.ok(await b.getByRole("button", { name: "Setuju, kunci jawaban" }).evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight), "agree button is on screen");
  await shot("5-proposal");
  await tap(b, "Setuju, kunci jawaban");
  await b.getByText("Belum tepat").waitFor();
  await tap(a, "Prodi");
  await tap(a, "Usulkan jawaban ini");
  await tap(b, "Setuju, kunci jawaban");
  for (const p of [a, b]) await p.getByText("Kalian berhasil").waitFor();
  await fits("reveal");
  await shot("6-reveal");
  await tap(a, "Soal berikutnya"); await tap(b, "Soal berikutnya");

  // Question 2: B proposes, A edits it; then B's phone drops and returns through the link.
  await b.getByRole("textbox").fill("1,57");
  await tap(b, "Ya");
  await tap(b, "Usulkan jawaban ini");
  await a.getByText("Usulan Bima").waitFor();
  await tap(a, "Ubah");
  await tap(a, "Ganti tanda");
  await tap(a, "Usulkan jawaban ini");
  await b.getByText("Usulan Ayu").waitFor();
  await b.goto("about:blank");
  await a.getByText("Bima terputus").waitFor({ timeout: 12000 });
  await shot("7-paused");
  await b.goto(`${url}/?r=${code}`);
  await b.getByText("Usulan Ayu").waitFor();
  await a.getByText("Bima terputus").waitFor({ state: "detached" });
  await tap(b, "Setuju, kunci jawaban");
  await tap(a, "Soal berikutnya"); await tap(b, "Soal berikutnya");

  // Question 3: wrong twice, so help appears, then right.
  const tcp = async (ack, bytes) => {
    await a.getByRole("textbox").nth(0).fill(ack); await a.getByRole("textbox").nth(1).fill(bytes);
    await tap(a, "Usulkan jawaban ini"); await tap(b, "Setuju, kunci jawaban");
  };
  await tcp("1851", "0"); await a.getByText("Belum tepat").waitFor();
  await tcp("1851", "250");
  await b.getByText("Bacakan fakta bertanda ★").waitFor();
  await shot("8-help");
  await tcp("1.501", "100");
  await tap(a, "Satukan gambarnya"); await tap(b, "Satukan gambarnya");
  for (const p of [a, b]) await p.getByText("Taruh dua HP berdampingan").waitFor();
  await a.waitForTimeout(1500);
  await fits("merge");
  const seam = (p) => p.locator("[data-band]").last().evaluate((e) => innerHeight - e.getBoundingClientRect().bottom);
  assert.equal(await seam(a), await seam(b), "halves line up from the bottom edge");
  await shot("9-merge");
  await tap(a, "Sudah menyatu"); await tap(b, "Sudah menyatu");
  await Promise.all([a, b].map((p) => p.locator("[data-whale]").waitFor()));
  await a.waitForTimeout(1500);
  // Distance from the seam: the same on both phones, or the whale would jump between them.
  const whale = (p, side) => p.locator("[data-whale]").evaluate((e, s) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2 - (s === "A" ? innerWidth : 0); }, side);
  const [wa, wb] = await Promise.all([whale(a, "A"), whale(b, "B")]);
  assert.ok(Math.abs(wa) < 850 && Math.abs(wa - wb) < 120, `whale at ${wa} and ${wb}`);
  console.log(`Whale offset between phones: ${Math.round(Math.abs(wa - wb))} px`);
  if (shots) await Promise.all([a.screenshot({ path: `${shots}/10-whale-a.png` }), b.screenshot({ path: `${shots}/10-whale-b.png` })]);
  await a.waitForTimeout(3800);
  assert.ok(await a.locator("[data-sky]").evaluate((e) => getComputedStyle(e).visibility === "hidden"), "the whale clears the screen");
  await a.getByText("Ayu dan Bima, selesai!").waitFor();
  const [download] = await Promise.all([a.waitForEvent("download"), tap(a, "Simpan gambarnya")]).catch(() => []);
  if (shots && download) await download.saveAs(`${shots}/12-kept.png`);
  await shot("11-summary");
  await tap(a, "Sesi baru");
  await a.getByText("Coba sendirian dulu").waitFor();
  console.log("Two-phone session: ok");
} catch (e) {
  if (shots) await shot("failed");
  throw e;
} finally {
  await browser.close();
}
