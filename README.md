# HALF

HALF splits your own lecture notes across two phones, so the lesson only works when you sit down together.

**Play it:** https://half-sooty.vercel.app

[![Short silent clips from the HALF film: two friends at a cafe, the same question on two phones, a high five, and a whale crossing both screens](public/film/preview.webp)](https://half-sooty.vercel.app/film/half-film.mp4)

**[Watch the film with sound](https://half-sooty.vercel.app/film/half-film.mp4)** (2 min 10 s, [English subtitles](public/film/half-film.srt))

Built for Cosmo Hacks, College+ division. **Status:** two phones can play a full session with three ready-made questions or with questions made from your own notes.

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
3. In Vercel, add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `HALF_DB_TOKEN` (the token itself). Add `GROQ_API_KEY` to turn on questions from notes, and `GEMINI_API_KEY` so they do not depend on Groq's small quota for testing. Then deploy again.

HALF never holds the Supabase secret key. Its token opens only its own rooms, so it can share a project with another app.

Secret keys stay on the server: never give one a name that starts with `VITE_`, because Vite copies those into the page. `.env` files are not committed, and the build stops if a secret ends up in a public file.

## Languages

English, Indonesian, Chinese and Arabic (right to left), for the interface and the ready-made questions. Each phone picks its own; answers are exchanged as language-neutral values, so two people can play in different languages. `npm run half -- demo --lang en` runs the one-sided test on a translation. All four passed (31 Dec 2026); the Arabic 2NF question needed one card reworded first. No native speaker has reviewed the Chinese or Arabic yet.

## How questions are made from notes

1. **Read on the phone.** PDF text comes from pdf.js; photos and scanned slides are read by Tesseract in the browser, one page at a time. The file itself is never uploaded.
2. **Pick.** Plain code drops repeated headers and page numbers and keeps the passages closest to the topic.
3. **Write.** A model on Groq fills in a frame. For sorting questions (Qwen 3.8 27B) it describes items, each on exactly one card, with an unusual one on each side. For questions with numbers (gpt-oss-120b) it gives formulas. Each stands in for the other when a free limit is reached.
4. **Build and check in code.** Code makes the cards and works out the key, then checks that every number comes from a card or the material and that both cards are needed. Broken drafts stop here at no cost.
5. **Break.** Different models (Gemini 3.5 and 3.1 Flash-Lite, then gpt-oss-20b) act as strong students. Three runs with both cards must agree, and if they agree on something other than the written key, theirs becomes the key. Then each card is tried alone three times. More than half right with one card and the question is out.
6. **Repair.** A rejected draft goes back with the reason, at most three times. After two misses a question with numbers becomes a sorting question, since not every subject has numbers.

Gemini's free plan lets Google use what it is sent, so Gemini only sees the invented questions. The notes go to Groq alone; a test enforces this.

The work takes minutes but a web request only seconds, so a job records every AI answer and each request replays the record and adds one call (`src/room/make.ts`). The notes and the record are deleted when the questions are ready. Each address can make five sets a day.

`src/calibration.ts` holds seven hand-written questions with a known verdict, used to check the test itself.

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

The code was written with Claude Code (Anthropic), directed by the author. The brand and artwork were made with Codex and OpenAI ImageGen; `design/ASSET_LOG.md` lists the prompts and `design/BRIEF.md` is what was asked for. The film was built in code with Remotion and the open-source Cinetic kit, from recordings of the real app; its voices are synthetic (Kokoro) and its music is generated by a script. The app calls Qwen 3.8 27B and gpt-oss through Groq to write questions, and Gemini Flash-Lite to test them. No code from before the hackathon is included.
