# SAT drill

A single-student SAT practice app. Claude writes questions targeted at known weak spots, the student has to write one line of reasoning before checking, and every attempt (answer, reasoning, time, coaching) is logged to a parent dashboard.

- `/` — student drill (passcode)
- `/parent` — progress dashboard (separate passcode)

## How it works

- `src/lib/skills.ts` — the skill list. Each skill has the student's known error pattern and generation instructions. Edit this as the pattern changes.
- `src/lib/ai.ts` — question generation and reasoning feedback via the Anthropic API. The answer key never leaves the server.
- `src/lib/store.ts` — Postgres when `DATABASE_URL` is set; a local JSON file otherwise.
- `src/lib/stats.ts` — daily minutes, streak, per-skill accuracy and trend, sessions, recent misses.

Active time = seconds from question shown to Check, plus seconds from Check to Next. Time with the tab idle isn't counted.

## Run locally

```
npm install
cp .env.example .env.local   # fill in at least the two passcodes
npm run dev
```

Without `ANTHROPIC_API_KEY` (or with `MOCK_AI=1`) the app serves two canned questions so you can test the flow for free. Local data goes to `data/store.json`.

## Personalizing for your student

Out of the box the app drills common SAT mistakes. It works best once you tell it what *your* student actually gets wrong. Keep this information in your own copy, ideally a private repo, and not in a public fork.

- **Known error patterns:** `src/lib/skills.ts`, the `knownPattern` field on each skill. Replace the generic "Common errors: …" text with what you've seen your student do, in plain sentences. Concrete examples work best, such as "Chose 'beneficial' in a sentence ending 'useless to me'" or "Gives x when the question asks for y". This text goes to Claude when it writes a question, so distractors target those exact mistakes, and to the coaching feedback. Update it as patterns change.
- **Skill priorities:** `priority` in the same file (1 = highest within a section). Use the practice-test sections where your student loses the most points. For week-to-week changes, use the **Focus for this week** panel on `/parent` instead of editing code.
- **New skills:** add an entry to `SKILLS` in `src/lib/skills.ts` with a unique `id`, a `label`, a `section` (`rw` or `math`), a `blurb`, a `knownPattern` and `generation` instructions. It appears in the picker and the dashboard automatically.
- **Test date:** set the `TEST_DATE` environment variable (`YYYY-MM-DD`) in `.env.local` and in Vercel. The weekly review then shows days remaining. If it's unset, that line is left out.
- **Passcodes:** set `STUDENT_PASSCODE` and `PARENT_PASSCODE` in env vars only. Never commit them. `.env*` files are gitignored, except `.env.example`.

Student data (attempts, reasoning, coaching) lives in Postgres or in `data/store.json`, and both stay out of git.

## Deploy to Vercel

1. **Put the code on GitHub.** Fork this repo, or clone it and push it to a new repo of your own. Make your copy **private** once you've personalized it (see below): `skills.ts` will describe your student's mistakes.

2. **Import into Vercel.** vercel.com → Add New → Project → pick the repo → keep the defaults (Framework: Next.js). Don't deploy yet — open *Environment Variables* first.

3. **Add environment variables:**
   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | from console.anthropic.com → API Keys |
   | `STUDENT_PASSCODE` | anything the student will remember |
   | `PARENT_PASSCODE` | different, and not something the student would guess |
   | `SESSION_SECRET` | any long random string |

4. **Add a database.** In the Vercel project: *Storage* tab → Create → **Neon** (Postgres) → accept defaults → Connect to project. This adds `DATABASE_URL` automatically. Tables are created on first use; no migration step.

5. **Deploy.** Deployments tab → Redeploy (needed so the new env vars are picked up). You get a `something.vercel.app` URL. Send the student the URL and the student passcode; bookmark `/parent` for yourself.

Any later `git push` redeploys automatically.

## Costs

Vercel Hobby and Neon's free tier cover this comfortably. API usage is roughly two calls per question: question writing runs on Opus, coaching on Sonnet. A 10-question session is a few cents.

## Adjusting

- Change session length: `SESSION_LENGTH` in `src/app/page.tsx`.
- Change how skills are picked: `src/lib/recommend.ts`.
- Add a skill or update a known pattern: `src/lib/skills.ts`. New skills appear in the picker and dashboard automatically.
- Change how often a skill comes up: the **Focus for this week** panel on `/parent`. Off / maintenance / normal / heavy, saved to the database; `src/lib/focus.ts` holds the multipliers.
- Export the week for review: the **Weekly review** panel on `/parent`, or `GET /api/export?days=7&format=txt`. The text it builds lives in `src/lib/export.ts`. Set the `TEST_DATE` env var to show days until the exam.
- Switch models: `ANTHROPIC_MODEL_GENERATE` (default `claude-opus-5`) and `ANTHROPIC_MODEL_COACH` (default `claude-sonnet-5`).

## License

Copyright 2026 Vinay Kapoor. Licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

You may use, modify and share this app for any **noncommercial** purpose: personal study, helping your own kids, teaching, or use by schools, charities and public institutions. Any **commercial** use is not permitted under this license. That includes selling it, offering it as a paid service, or using it inside a for-profit business.

If you're interested in commercial use, [open an issue](https://github.com/vinay-kapoor/sat-drill-public/issues) to ask about a commercial license.

If you redistribute this software, you must include the license terms and the `Required Notice:` line from `LICENSE.md`.
