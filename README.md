# HALF

HALF splits your own lecture notes across two phones, so the lesson only works when you sit down together.

Built for Cosmo Hacks, College+ division. **Status:** the question pipeline is a prototype; the two-phone app is not built yet.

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
npm test
GROQ_API_KEY=... npm run half -- calibrate
GROQ_API_KEY=... npm run half -- make data/normalisasi.txt --topic "2NF" --count 5
```

Results of every run are written to `logs/`. Tests use a fake model and need no key.

## Use of AI

The code was written with Claude Code (Anthropic), directed by the author. The app calls gpt-oss-120b to write and test questions. No code from before the hackathon is included.
