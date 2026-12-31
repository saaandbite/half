# HALF

HALF splits your own lecture notes across two phones, so the lesson only works when you sit down together.

**Play it:** https://half-sooty.vercel.app

Built for Cosmo Hacks, College+ division. **Status:** two phones can play a full session with three ready-made questions. Questions from your own notes still come from a separate command-line prototype.

## Play it on two phones

```
npm install
npm run build && npm run preview
```

Open the *Network* address it prints on two phones on the same wifi. One starts a session, the other scans the code.

## How a session works

- **The server decides.** A phone only receives its own card. The other card and the key are sent when the question is over (`src/room/room.ts`).
- **Two people lock an answer.** One suggests, the other agrees or changes it. Agreeing to a suggestion that was just replaced does nothing.
- **Help comes in steps** after 90 seconds without a suggestion or two wrong answers, and never gives the answer to one person.
- **The clock only runs while both phones are connected.** Scanning the code again returns to the same question.
- **The final picture is one drawing cut at the seam**, so its names are readable only with the phones side by side. The server tells each phone how long a screen has been up, so the high five and the whale play in step on both.
- **Alone at a laptop?** Open `/?both` to play both phones on one screen.

Locally, rooms live in the server's memory and phones ask for changes every 0.8 seconds. Online, rooms live in Supabase for a day, and Supabase Realtime tells the phones when to fetch.

## Put it online (Vercel + Supabase)

1. Run `supabase/schema.sql` in the Supabase SQL editor, then store the SHA-256 of a long random token as the file describes.
2. Import this repository in Vercel. `vercel.json` sets the build.
3. In Vercel, add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `HALF_DB_TOKEN` (the token itself), then deploy again.

HALF never holds the Supabase secret key. Its token opens only its own rooms, so it can share a project with another app.

Secret keys stay on the server: never give one a name that starts with `VITE_`, because Vite copies those into the page. `.env` files are not committed, and the build stops if a secret ends up in a public file.

## Languages

English, Indonesian, Chinese and Arabic (right to left), for the interface and the ready-made questions. Each phone picks its own; answers are exchanged as language-neutral values, so two people can play in different languages. `npm run half -- demo --lang en` runs the one-sided test on a translation. All four passed (31 Dec 2026); the Arabic 2NF question needed one card reworded first. No native speaker has reviewed the Chinese or Arabic yet.

## How the question pipeline works

1. **Read** a text file or PDF in plain code, drop repeated headers and page numbers, and keep only the passages closest to the topic.
2. **Write** questions with an open model (gpt-oss-120b). Each has a shared prompt, two cards, a key, and at least one *twist*: a fact that makes the memorised answer wrong.
3. **Check** the structure in plain code, before spending tokens on testing.
4. **One-sided test.** The model plays a strong student who may guess, three times each with card A, card B and both cards. A set counts as right only when complete. A question passes only if both cards always give the full answer and no single card ever gets more than half of it.
5. **Repair** rejected questions, given the draft, the reason and the tester's answer, at most three times, then drop them.

`src/calibration.ts` holds seven hand-written questions with a known verdict, used to check the test itself. The test agrees with all seven (31 Dec 2026, gpt-oss-120b on Groq, checked over several runs).

**Known gap:** no generated question has passed the full test yet. Common causes are a wrong key, facts leaking into the prompt, and rules that contradict each other.

## Run it

Needs Node 22.18 or newer.

```
npm install
npm test                     # rules and pipeline, no key needed
node e2e/two-phones.mjs      # full session in two browsers, needs Playwright and `npm run dev`
GROQ_API_KEY=... npm run half -- calibrate
GROQ_API_KEY=... npm run half -- make data/normalisasi.txt --topic "2NF" --count 5
```

Results of every run are written to `logs/`. Tests use a fake model and need no key.

## Use of AI

The code was written with Claude Code (Anthropic), directed by the author. The brand and artwork were made with Codex and OpenAI ImageGen; `design/ASSET_LOG.md` lists the prompts and `design/BRIEF.md` is what was asked for. The app calls gpt-oss-120b to write and test questions. No code from before the hackathon is included.
