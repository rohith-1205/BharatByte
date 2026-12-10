# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

BharatByte is a voice-first Next.js 15 (App Router, React 19, Tailwind 4) helper that talks elderly Indians through phone tasks (Swiggy, WhatsApp, Uber) in Tamil, Hindi, English or mixed speech, and warns about scams. `AGENTS.md` holds the full module map and engineering principles — read it; this file does not repeat it.

## Project rules

- I am on Windows; use PowerShell-compatible commands.
- Work on the "finale" branch. Never commit or push; I do that myself.
- Never create or edit .env files; never write real keys, passwords or connection strings anywhere.
- Do not change lib/safety.ts rules, the official guides in guides/, or the eval set, unless I explicitly ask.
- Screenshots never leave the device; never call /api/vision from the app.
- The elder's words are only sent to the server when the elder taps Send after seeing a preview.
- After every change run: npm run lint, npm test, npm run eval, npm run build, docker build -t bharatbyte-test .
  Fix every error, then summarise the files changed and each command's result.

## Commands

```bash
npm ci                      # install (postinstall copies tesseract assets)
npm run dev                 # dev server on http://localhost:3000
npx tsc --noEmit            # typecheck
npm run lint                # next lint (ESLint flat config)
npm test                    # vitest run (jsdom)
npx vitest run tests/engine.test.ts      # single test file
npx vitest run -t "name of test"         # single test by name
npm run eval                # rule-engine accuracy over eval/phrases.json -> eval/results.md
npm run build               # production build (standalone output)
docker compose up --build   # full app + Postgres, no keys needed
```

CI (`.github/workflows/ci.yml`) runs typecheck, lint, test, eval, build, and a Docker build.

## Architecture (big picture)

**Core invariant: "the AI interprets; our code decides."** All step text, button targets and localized copy come from fixed guide JSON; scam detection is deterministic code; the LLM may only classify intent.

Utterance pipeline (orchestrated by `lib/engine.ts`, see `docs/architecture.md`):
1. Input from browser Web Speech (default, keyless) or optional Sarvam STT (`/api/stt`).
2. `redact()` (`lib/redact.ts`) replaces 4–8 digit runs with `[REDACTED]` before anything else sees the text.
3. `checkSafety` (`lib/safety.ts`) — situational combos only (`otp_pin`, `remote_app`, `money_pressure`); a hit shows the rose `SafetyCard` and short-circuits.
4. Active-guide command matching (`lib/commands.ts`) and screen-word matching, then `detectGuide` (`lib/router.ts`) across guides; fuzzy matching via `lib/matcher.ts` + Unicode-preserving `lib/normalize.ts`.
5. Only if no rule matches and an LLM is configured: `/api/interpret` (Zod schema in `lib/interpretSchema.ts`) returns a classification the engine then validates.
6. Reply text from guides is spoken via Sarvam TTS (`/api/tts`) or browser `speechSynthesis`.

Other subsystems:
- **Simulated phone** — `components/PhoneFrame.tsx` + `components/screens/` are React simulations of third-party apps; the engine highlights targets via `HighlightWrap`.
- **Screen help** — `lib/screen/` (on-device OCR with tesseract.js, `findTarget`, `matchStepScreen`, `blackout`) maps visible words to guide steps locally.
- **Family & pairing** — optional Postgres (Drizzle, `lib/db/`, migrations in `drizzle/`, run under an advisory lock on first DB access). Family accounts create elders, pair devices via word-based codes, author guides (`/api/guides`, compile via `lib/guides/compileRules.ts` / `compileLLM.ts`, linted by `guideLint.ts`) and receive alerts. Security model (hashed keys, HttpOnly cookies, origin/content-type guards, rate limits) is in `lib/security/` and documented in `docs/family-security.md`. Without `DATABASE_URL`, family features are disabled and the rest still works. Request/response contracts live in `lib/contracts/` (`docs/contracts.md`).
- **Pilot mode** — anonymous turn counts in `localStorage` (`lib/pilot.ts`), dashboard at `/pilot`.

## Conventions

- Zero required keys: app, tests and eval must run with no `.env`. Keys are read only in `app/api/*` route handlers; `/api/status` exposes booleans only.
- Every TypeScript file starts with a concise top comment.
- Elder UI: instruction text ≥ 24px, body ≥ 18px, buttons ≥ 56px with icon + text + `aria-label`; `#D7263D` rose is reserved for safety alerts.
- Tests use `@/` alias to repo root; DB tests inject PGlite instead of Postgres.
- In UI tests, wait for the specific new state before the next action; never wait on a mock that was already called earlier.
