# AGENTS.md — BharatByte Engineering & Module Guide

## Core Principles

1. **The AI interprets; our code decides.** Fixed JSON files in `guides/` own all steps, button targets, and localized copy. Never let an LLM generate step instructions or override safety decisions.
2. **Zero required API keys.** The entire app, tests, and evaluation suite must start and work with no `.env` file (`SARVAM_API_KEY`, `LLM_PROVIDER`, and `LLM_API_KEY` are strictly optional and read only on the server).
3. **Privacy by construction.** Always run `redact()` (`lib/redact.ts`) on 4–8 digit numbers before UI display, engine state updates, or optional LLM requests. Never store transcripts, audio, uploaded screenshots, or participant names.
4. **Elder-accessible UI.** Instruction copy >= `24px`, body >= `18px`, buttons >= `56px` tall with icon + visible text + `aria-label`, WCAG AA contrast, and `#D7263D` rose reserved exclusively for safety alerts.
5. **Every TypeScript file starts with a concise top comment.** Preserve unrelated comments and existing guide behavior.

## Module Map

### `app/` (Next.js App Router & API Routes)
- `app/page.tsx`: `/` elder home (title "BharatByte") rendering `<BharatByteApp variant="home" />`.
- `app/practice/page.tsx`: `/practice` practice screens (title "Practice screens - BharatByte") rendering `<BharatByteApp variant="practice" />`.
- `app/family/layout.tsx`: Sets the "BharatByte Family" title for `/family`.
- `app/pilot/page.tsx`: `/pilot` dashboard showing completion rate, average time, recovery rate (`recovered / stuck`), help requests, session table, CSV export, and Clear all data.
- `app/api/health/route.ts`: `GET /api/health` -> `{ ok: true }`.
- `app/api/status/route.ts`: `GET /api/status` -> `{ sarvam, llm, vision }` booleans (never exposes keys).
- `app/api/stt/route.ts`: `POST /api/stt` -> optional Sarvam Saaras transcription + server-side digit redaction (8s timeout).
- `app/api/tts/route.ts`: `POST /api/tts` -> optional Sarvam Bulbul speech synthesis with in-memory cache (`lib/ttsCache.ts`) (8s timeout).
- `app/api/interpret/route.ts`: `POST /api/interpret` -> optional Anthropic/Gemini JSON intent classification validated with `zod` (`lib/interpretSchema.ts`) (5s timeout).
- `app/api/screen/ask/route.ts`: `POST /api/screen/ask` -> optional text-only screen helper (`lib/llm/provider.ts`, 8s timeout, rate-limited 8/min per IP, same-origin + JSON CSRF checks, zero image input, `checkSafety` short-circuit, `target_text` grounded as a substring of redacted `screenLines`).
- `app/api/vision/route.ts`: `POST /api/vision` -> disabled by default (`ALLOW_CLOUD_VISION=true` required); screenshots are read on-device instead.

### `lib/` (Pure Engine, Voice, Privacy, Evaluation Helpers)
- `lib/engine.ts`: Deterministic state machine (`handleUtterance`, `handleUtteranceWithAssist`) and sanitized guide summaries (`buildGuideSummaries`).
- `lib/guides.ts`: Typed loader for all fixed guides (`ALL_GUIDES`, `getGuideById`, `getStep`).
- `lib/commands.ts`: Multilingual rule-based command matcher (`done`, `repeat`, `simplify`, `back`, `stuck`, `help`).
- `lib/router.ts`: Multi-guide intent scorer (`detectGuide`) using `start_phrases` across Swiggy, WhatsApp, and Uber.
- `lib/matcher.ts` & `lib/normalize.ts`: Unicode-preserving normalization (Tamil & Devanagari marks intact) and Levenshtein fuzzy phrase scoring.
- `lib/safety.ts`: Situational scam combination detector (`otp_pin`, `remote_app`, `money_pressure`); never fires on single isolated words.
- `lib/redact.ts`: Replaces 4–8 digit runs (including spaces/dashes) with `[REDACTED]`.
- `lib/messages.ts`: Localized `en`/`ta`/`hi` prompts, confirmations, clarify questions, and safety messages.
- `lib/speech.ts`, `lib/recorder.ts`, `lib/ttsCache.ts`: MediaRecorder silence-gated audio capture (`1.5s` silence / `15s` max), PCM/WAV conversion, browser Web Speech fallback, and in-memory TTS cache.
- `lib/interpretSchema.ts` & `lib/interpretClient.ts`: Shared Zod schema for `/api/interpret` and client fallback caller.
- `lib/llm/provider.ts`: Shared Anthropic (`claude-haiku-5-5`) / Gemini (`gemini-2.5-flash-lite`) text-only JSON helper used by `/api/screen/ask`.
- `lib/screen/`: On-device OCR (`ocr.ts`), blackout (`blackout.ts`), target matching (`findTarget.ts`), step sync (`matchStepScreen.ts`), app/payment helpers (`detectApp.ts`), prioritized zone-tagged line builder (`screenLines.ts`), and text-only ask client (`askClient.ts`).
- `lib/security/password.ts` & `lib/security/familySession.ts`: Family login (scrypt passwords, recovery codes, 30-day sliding sessions, `requireFamilySession` used by every family route); `lib/accountClient.ts` is the browser client; UI in `components/family/FamilyLogin.tsx`, `RecoveryCodeCard.tsx`, `AccountMenu.tsx`, `SetLoginBanner.tsx`.
- `lib/prefs.ts`: Safe `try/catch` `localStorage` preferences helper (`UserPrefs`).
- `lib/pilot.ts`: Anonymous Pilot mode session creator, turn counter (`recordPilotTurn`), summary calculator, and CSV serializer (`bharatbyte_pilot_sessions_v1`).
- `lib/types.ts`: Shared `Lang`, `LocalText`, `ScreenName`, `Guide`, and `GuideStep` types.
- `lib/net.ts`: `fetchJson` (8s timeout; GET and POST `/api/alerts` retry once after 1s, other writes never) and `wakeDatabase()` (background `GET /api/health`).
- `lib/teachRequest.ts`: Cleans "Ask my family to teach me" request text (redact, trim to 80, refuse safety matches); used on the phone and again on the server.
- `lib/pilotObserver.ts`: Observer notes for the exploratory pilot (localStorage only) and per-round "X of Y" results.

### `components/` & `components/screens/`
- App shell: `BharatByteApp.tsx` (all voice/engine wiring for both pages), `AppHeader.tsx` (logo, language picker, Settings, "For families"), `ElderHome.tsx` (big mic, conversation, quick buttons), `HomeSidePanel.tsx` (lg+ only), `SiteFooter.tsx` (lg+ only), `PilotStatusBar.tsx`, `SpeechDebugPanel.tsx` (`?debug=1` only).
- Voice & flow UI: `HelperBubble.tsx`, `BottomSheet.tsx`, `PhoneFrame.tsx`, `SafetyCard.tsx`, `FamilyHandoff.tsx`, `SuccessCard.tsx`, `TranscriptPanel.tsx`, `TextFallbackBar.tsx`, `Onboarding.tsx`, `Settings.tsx`, `PilotConsent.tsx`.
- Teach & reliability UI: `AskFamilyToTeach.tsx` (unknown task -> preview -> teach alert), `SlowActionNotice.tsx` (1.5s "Connecting..."), `OfflineBanner.tsx`, `AlertSendFailed.tsx` (Try again + WhatsApp), `FriendlyErrorScreen.tsx` (used by `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`), `ObserverNotesForm.tsx`.
- Simulated screens (`components/screens/`): `PhoneHome.tsx`, `HighlightWrap.tsx`, Swiggy (`SwiggyHome.tsx`, `AddressList.tsx`, `AddressForm.tsx`, `Saved.tsx`), WhatsApp (`WaChats.tsx`, `WaChat.tsx`, `WaPermission.tsx`, `WaCalling.tsx`), and Uber (`UberHome.tsx`, `UberSearch.tsx`, `UberRides.tsx`, `UberBooked.tsx`).

### `guides/`, `eval/`, `scripts/`, `docs/`, `tests/`
- `guides/`: `swiggy_change_address.json`, `whatsapp_video_call.json`, `uber_book_ride.json`.
- `eval/`: `phrases.json`, `run-eval.ts` (`npm run eval`), `results.md`, and `voice-sheet.md`.
- `scripts/migrate.ts` (`npm run db:migrate`) and `scripts/copy-tesseract.mjs` (postinstall).
- `docs/`: `architecture.md` and `pilot-protocol.md`.
- `tests/`: Vitest unit & Testing Library integration specs.

## Standard Verification Commands

```bash
npx tsc --noEmit
npm run lint
npm test
npm run eval
npm run build
```
