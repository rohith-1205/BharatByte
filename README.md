# BharatByte

[![CI](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml/badge.svg)](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml)

**Fewer "How do I do this?" calls. More "How are you?" calls.** A voice-first web helper that talks elderly Indians through everyday phone tasks in Tamil, Hindi, English, or mixed speech, warns them about scams, and drafts a WhatsApp message to family only when asked.

**Live site:** [https://bharatbyte-gamma.vercel.app](https://bharatbyte-gamma.vercel.app) · **Repository:** [https://github.com/rohith-1205/BharatByte](https://github.com/rohith-1205/BharatByte)

---

## Run it in one command: `docker compose up --build` (no API keys needed)

```bash
git clone https://github.com/rohith-1205/BharatByte.git
cd BharatByte
docker compose up --build
```

Open **http://localhost:3000** in **Google Chrome**. Works out of the box **with no `.env` file and no API keys**.

- **Home (`/`):** tap the big **Tap to speak** button and say what you need, or use **Show my screen**, **Tell my family** and **What can you help with?**.
- **Practice screens (`/practice`):** simulated Swiggy, WhatsApp and Uber screens with the floating helper bubble. Tap the bubble, tap **Speak**, and say `"Swiggy address maathanum"`, `"पता बदलना है"`, `"Amma-ku video call pannanum"`, or `"Uber cab book"`.
- **Local dev without Docker:** `npm ci && npm run dev` (`npm test` for tests, `npm run eval` for automated text evaluation).

---

## Evaluation

### Automated Text Accuracy (`npm run eval` -> [`eval/results.md`](eval/results.md))

Measured automatically by running the deterministic rule engine (`lib/engine.ts`) across 156 labelled text phrases ([`eval/phrases.json`](eval/phrases.json)): 78 commands (English, Tamil, Hindi, Tanglish/Hinglish, and misspellings), 30 guide-routing queries across all 3 guides, and 48 safety phrases (24 risky, 24 harmless).

| Metric | en | ta | hi | mixed | overall |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Command accuracy | 100.0% (18/18) | 100.0% (24/24) | 100.0% (24/24) | 100.0% (12/12) | 100.0% (78/78) |
| Guide detection accuracy | 100.0% (9/9) | 100.0% (9/9) | 100.0% (8/8) | 100.0% (4/4) | 100.0% (30/30) |
| Safety recall | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (24/24) |
| False alarm rate | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/24) |

### Manual Voice Accuracy ([`eval/voice-sheet.md`](eval/voice-sheet.md))

Live microphone speech recognition accuracy across accents, speaker age groups, and background noise is measured **manually** and separately from automated text accuracy: **to be filled after the pilot** (template in [`eval/voice-sheet.md`](eval/voice-sheet.md)).

---

## Safety, Privacy & What Data Is Sent Where

- **OTP / PIN Redaction ([`lib/redact.ts`](lib/redact.ts)):** Any 4–8 digit sequence (including spaced or hyphenated digits) is replaced with `[REDACTED]` before entering the engine, UI captions/transcripts, `/api/stt` response, or optional LLM calls.
- **Situational Scam Rules ([`lib/safety.ts`](lib/safety.ts)):** Deterministic code rules always run before commands or LLM calls, never fire on isolated words, and show a calm rose alert with a one-tap **`tel:1930`** helpline link.
- **What data is sent where:**
  - **Browser Web Speech (default keyless mode):** Speech recognition and `speechSynthesis` run through the browser; no audio or text goes to BharatByte's backend AI/speech routes.
  - **Sarvam AI (only when `SARVAM_API_KEY` is set):** `POST /api/stt` sends recorded microphone audio (`<= 1 MB`) to Saaras; `POST /api/tts` sends redacted guide reply text (`<= 500` chars) to Bulbul. Neither audio nor transcripts are stored.
  - **Anthropic / Gemini (only when `LLM_PROVIDER` & `LLM_API_KEY` are set):**
    - `POST /api/interpret`: receives **already-redacted** utterance text (`<= 500` chars), language, active guide/step IDs, step instruction, and guide summaries; returns schema-validated classification JSON only.
    - `POST /api/vision`: receives one user-chosen screenshot (`<= 2 MB`, `png`/`jpg`/`webp`) only when **Share a screenshot** is clicked, returns redacted `{ visible_words }`, and never stores the image.
  - **Browser `localStorage` (no database):** Stores UI settings (`bharatbyte_prefs_v1`) and anonymous Pilot event counts (`bharatbyte_pilot_sessions_v1`) inside `try/catch`.

---

## Known Limits

- **Simulated screens:** Swiggy, WhatsApp, and Uber UIs ([`components/PhoneFrame.tsx`](components/PhoneFrame.tsx) and [`components/screens/`](components/screens)) are interactive React simulations—BharatByte does not read or control real third-party Android/iOS apps.
- **User describes the screen:** Outside the optional **Share a screenshot** recovery option, screen recovery depends on the user describing visible button words on their screen.
- **Voice quality varies by device:** Browser Web Speech recognition and `speechSynthesis` voices vary across devices, browsers, and operating systems (Google Chrome recommended; the typed fallback works everywhere).
- **Language scope:** Tested in Tamil (`ta`), Hindi (`hi`), and English (`en`), including mixed Tanglish and Hinglish; native speakers should review Tamil/Hindi copy before wide rollout.

---

## Team

Built for the **India Runs on Voice** hackathon by **Team BharatByte**:

- **Sanjay Krishnaa**
- **Rohith Sivakumar**

Built by voice with Wispr Flow

---

## Supported Tasks (3 Apps)

1. **Swiggy — Change Delivery Address** ([`guides/swiggy_change_address.json`](guides/swiggy_change_address.json)): Tap location header -> select **Add new address** -> enter/confirm address details -> save confirmation.
2. **WhatsApp — Make a Video Call** ([`guides/whatsapp_video_call.json`](guides/whatsapp_video_call.json)): Open contact chat (e.g., Amma) -> tap the video camera button -> tap **Allow** for camera/microphone if asked -> calling screen.
3. **Uber — Book a Ride** ([`guides/uber_book_ride.json`](guides/uber_book_ride.json)): Tap **Where to?** -> pick destination -> select a ride (e.g., **Uber Auto**) -> tap **Confirm** to book.

---

## Keyless Mode vs. Enhanced Mode

| Capability | Keyless Mode (Default — 0 keys) | Enhanced Mode (`SARVAM_API_KEY` + optional `LLM_API_KEY`) |
| :--- | :--- | :--- |
| **Speech-to-Text (STT)** | Browser Web Speech API (`SpeechRecognition`) + typed fallback bar | Adaptive noise-calibrated `MediaRecorder` (`lib/recorder.ts`) -> Sarvam Saaras (`/api/stt`), auto-falls back to browser STT on failure |
| **Text-to-Speech (TTS)** | Browser `speechSynthesis` | Sarvam Bulbul (`/api/tts`) with in-memory cache (`lib/ttsCache.ts`), auto-falls back to browser TTS on failure |
| **Command & Guide Matching** | Deterministic rule engine (`lib/commands.ts`, `lib/router.ts`, `lib/matcher.ts`) | Same rules run **first**; `/api/interpret` (`anthropic` or `gemini`, Zod-validated JSON) helps only if rules cannot decide |
| **Screen Recovery** | User describes buttons -> keyword step matcher + either/or clarify | Same + optional **Share a screenshot** button (`/api/vision`) extracts visible button words into step matching |
| **Safety & Redaction** | Code rules (`lib/safety.ts`) + OTP/PIN redaction (`lib/redact.ts`) | Identical deterministic code rules & redaction always run first; **AI never decides safety or writes instructions** |

---

## Architecture & Pilot Mode

Every turn enforces the invariant: **"the AI interprets; our code decides."** See [`docs/architecture.md`](docs/architecture.md) for the Mermaid data-flow diagram and [`docs/pilot-protocol.md`](docs/pilot-protocol.md) for the anonymous **Pilot test mode** study script (results dashboard at `/pilot`).

---

## Project Structure & Checks

- `app/` — Elder home (`page.tsx`), practice screens (`practice/page.tsx`), family dashboard (`family/`), pairing (`connect/`), screen help (`screen/`), Pilot results dashboard (`pilot/page.tsx`), and API routes (`api/health`, `api/status`, `api/stt`, `api/tts`, `api/interpret`, `api/vision`).
- `components/` — The shared app (`BharatByteApp.tsx`), elder home, top bar, side panel, voice sheet, draggable bubble, onboarding, autosaving settings, safety card, family handoff, pilot consent, debug panel (`?debug=1`), and simulated phone screens (`components/screens/`).
- `lib/` — Deterministic engine, router, commands, safety, redaction, speech/recorder wrappers, audio teardown (`stopAll.ts`), LLM schema/client, TTS cache, preferences, and anonymous pilot logger.
- `guides/` — Fixed JSON guides (`swiggy_change_address.json`, `whatsapp_video_call.json`, `uber_book_ride.json`).
- `eval/` — Automated evaluation corpus (`phrases.json`), runner (`run-eval.ts`), generated results (`results.md`), and manual voice sheet (`voice-sheet.md`).
- `tests/` — Vitest suite (`npm test`).

```bash
npx tsc --noEmit
npm run lint
npm test
npm run eval
npm run build
```
