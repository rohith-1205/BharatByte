# BharatByte

[![CI](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml/badge.svg)](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml)

**Fewer "How do I do this?" calls. More "How are you?" calls.**

Millions of elderly Indians get stuck inside everyday smartphone apps—a moved button, an unexpected popup, or a confusing form—and end up either waiting for family to pick up the phone or trusting a stranger who asks for an OTP. **BharatByte** is a voice-first web prototype for the *"India Runs on Voice"* hackathon that guides elders step by step across **Swiggy**, **WhatsApp**, and **Uber** in Tamil, Hindi, English, or mixed speech, recovers calmly when the screen looks different, warns against common phone scams, and can draft a WhatsApp message to family when real human help is needed.

**Live demo:** Open [http://localhost:3000](http://localhost:3000) after `docker compose up` (no microphone or API keys needed with **Try demo**). Repository: [https://github.com/rohith-1205/BharatByte](https://github.com/rohith-1205/BharatByte).

---

## Supported Tasks (3 Apps)

1. **Swiggy — Change Delivery Address** ([`guides/swiggy_change_address.json`](guides/swiggy_change_address.json)): Tap location header -> select **Add new address** -> enter/confirm address details -> save confirmation.
2. **WhatsApp — Make a Video Call** ([`guides/whatsapp_video_call.json`](guides/whatsapp_video_call.json)): Open contact chat (e.g., Amma) -> tap the video camera button -> tap **Allow** for camera/microphone if asked -> calling screen.
3. **Uber — Book a Ride** ([`guides/uber_book_ride.json`](guides/uber_book_ride.json)): Tap **Where to?** -> pick destination -> select a ride (e.g., **Uber Auto**) -> tap **Confirm** to book.

---

## Run it in one command

```bash
git clone https://github.com/rohith-1205/BharatByte.git
cd BharatByte
docker compose up --build
```

Then open **http://localhost:3000** in **Google Chrome**. Works out of the box **with no `.env` file and no API keys**.

- **Try it in 60 seconds:** Click **Try demo** in the header (or enable **Demo mode** in Settings) to play pre-recorded sample utterances in **Tamil**, **Hindi**, **Mixed English**, or **Scam**, OR tap the floating saffron helper bubble, tap the mic, and say `"Swiggy address maathanum"`, `"पता बदलना है"`, `"Amma-ku video call pannanum"`, or `"Uber cab book"`.
- **Pre-generated demo audio:** Demo reply lines were pre-generated with Sarvam Bulbul via `npm run demo:audio` (`scripts/generate-demo-audio.ts`) into `public/demo/audio/` with a `manifest.json` index so Demo mode sounds natural offline/without keys.
- **Local dev without Docker:** `npm ci && npm run dev` (`npm test` for tests, `npm run eval` for text evaluation).

---

## Keyless Mode vs. Enhanced Mode

| Capability | Keyless Mode (Default — 0 keys) | Enhanced Mode (`SARVAM_API_KEY` + optional `LLM_API_KEY`) |
| :--- | :--- | :--- |
| **Speech-to-Text (STT)** | Browser Web Speech API (`SpeechRecognition`) + typed fallback bar | `MediaRecorder` silence detection (`lib/recorder.ts`) -> Sarvam Saaras (`/api/stt`), auto-falls back to browser STT on error |
| **Text-to-Speech (TTS)** | Browser `speechSynthesis` + pre-generated Sarvam demo audio | Sarvam Bulbul (`/api/tts`) with in-memory cache (`lib/ttsCache.ts`), auto-falls back to browser TTS on error |
| **Command & Guide Matching** | Deterministic rule engine (`lib/commands.ts`, `lib/router.ts`, `lib/matcher.ts`) | Same rules run **first**; `/api/interpret` (`anthropic` or `gemini`, Zod-validated JSON) helps only if rules cannot decide |
| **Screen Recovery** | User describes buttons -> keyword step matcher + either/or clarify | Same + optional **Share a screenshot** button (`/api/vision`) extracts visible button words into step matching |
| **Safety & Redaction** | Code rules (`lib/safety.ts`) + OTP/PIN redaction (`lib/redact.ts`) | Identical deterministic code rules & redaction always run first; **AI never decides safety or writes instructions** |

---

## How it works & Architecture

Every turn follows the deterministic core invariant: **"the AI interprets; our code decides."**

```text
user ──▶ recorder ──▶ STT (Sarvam or browser) ──▶ redact ──▶ safety ──▶ commands/router ──▶ [optional LLM assist] ──▶ engine ──▶ guide JSON ──▶ TTS ──▶ UI
```

See [`docs/architecture.md`](docs/architecture.md) for the full Mermaid data-flow diagram and module responsibilities.

---

## Safety, Privacy & What Is Sent Where

- **OTP / PIN Redaction ([`lib/redact.ts`](lib/redact.ts)):** Any 4–8 digit sequence (including spaced or hyphenated digits) is replaced with `[REDACTED]` before entering the engine, UI transcript, or `/api/stt` response, and before any optional `/api/interpret` call.
- **Situational Scam Rules ([`lib/safety.ts`](lib/safety.ts)):** Never triggers on an isolated word like `"OTP"` or `"KYC"`; triggers only on dangerous combinations (`otp_pin`, `remote_app`, `money_pressure`) and shows a rose alert with a one-tap **`tel:1930`** helpline link for reporting financial fraud in India.
- **What data goes to each service:**
  - **Browser Web Speech (default keyless):** Audio & TTS are handled locally/by your browser's speech engine; nothing is sent to BharatByte's backend LLM or STT routes.
  - **Sarvam AI (only when `SARVAM_API_KEY` is set):** `POST /api/stt` sends recorded microphone audio to Saaras (`POST /api/tts` sends guide reply text to Bulbul). Audio is not saved.
  - **Anthropic / Gemini (only when `LLM_PROVIDER` & `LLM_API_KEY` are set):**
    - `POST /api/interpret`: receives **already-redacted** utterance text, language, active guide/step IDs, and step keywords; returns schema-validated classification JSON only.
    - `POST /api/vision`: receives one user-chosen screenshot (`<= 4 MB`, `png`/`jpg`/`webp`) only when **Share a screenshot** is clicked, returns redacted `{ visible_words }`, and never stores the image.
  - **Browser `localStorage` (no database):** Stores UI settings (`bharatbyte_prefs_v1`) and anonymous Pilot mode counts (`bharatbyte_pilot_sessions_v1`) inside `try/catch`.

---

## Pilot Mode (Testing with Real Elders)

Enable **Pilot test mode** in **Settings** when running user studies:
1. Displays a localized consent dialog ([`components/PilotConsent.tsx`](components/PilotConsent.tsx)) in English, Tamil, or Hindi explaining what counts are logged, confirming zero audio/transcripts/names are saved, and allowing the participant to stop anytime.
2. Logs only anonymous event counts (`P1`, `P2`..., language, `guide_id`, start/end times, completion, stuck/recovered counts, command counts, safety triggers, text fallback usage) in [`lib/pilot.ts`](lib/pilot.ts).
3. View aggregated completion rate, average time, recovery rate (`recovered / stuck`), help requests, **Export CSV**, and **Clear all data** at **`/pilot`** ([`app/pilot/page.tsx`](app/pilot/page.tsx)).
4. Follow the one-page tester script in [`docs/pilot-protocol.md`](docs/pilot-protocol.md).

---

## Evaluation

### Automated Text Accuracy (`npm run eval` -> [`eval/results.md`](eval/results.md))

Measured automatically by running the deterministic rule engine (`lib/engine.ts`) across 156 labelled text phrases ([`eval/phrases.json`](eval/phrases.json)): 78 commands (English, Tamil, Hindi, Tanglish/Hinglish, and misspellings), 30 guide-routing queries across all 3 guides, and 48 safety phrases (24 risky, 24 harmless).

| Metric | en | ta | hi | mixed | overall |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Command accuracy | 100.0% (18/18) | 100.0% (24/24) | 100.0% (24/24) | 100.0% (12/12) | 100.0% (78/78) |
| Guide detection accuracy | 100.0% (9/9) | 100.0% (9/9) | 100.0% (8/8) | 100.0% (4/4) | 100.0% (30/30) |
| Safety recall | 100.0% (6/6) | 100.0% (6/6) | 83.3% (5/6) | 100.0% (6/6) | 95.8% (23/24) |
| False alarm rate | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/24) |

### Manual Voice Accuracy ([`eval/voice-sheet.md`](eval/voice-sheet.md))

Live microphone / ASR speech accuracy depends on speaker accent, age group, background noise, and speech backend (Browser Web Speech vs. Sarvam Saaras) and is measured **manually** and separately from automated text accuracy: **TBD** (template ready in [`eval/voice-sheet.md`](eval/voice-sheet.md)).

---

## Languages & Limitations

- **Languages:** Tested in Tamil (`ta`), Hindi (`hi`), and English (`en`), including mixed-language utterances (Tanglish and Hinglish). Other Indian languages are not yet validated; native speakers should review Tamil/Hindi guide text before production rollout.
- **Simulated screens:** Swiggy, WhatsApp, and Uber UIs (`components/PhoneFrame.tsx` and `components/screens/`) are interactive React simulations—BharatByte does not read or control real third-party Android/iOS apps.
- **Self-reported screen recovery:** Outside the optional **Share a screenshot** step, recovery depends on the user describing button words they see on screen.
- **Device voice variance:** Browser speech recognition and `speechSynthesis` quality vary across OS/browsers (Chrome recommended; typed fallback and Demo mode remain available everywhere).

---

## Project Structure & Checks

- `app/` — Main UI (`page.tsx`), Pilot results dashboard (`pilot/page.tsx`), and API routes (`api/health`, `api/status`, `api/stt`, `api/tts`, `api/interpret`, `api/vision`).
- `components/` — Voice sheet, draggable bubble, onboarding, settings, safety card, family handoff, demo panel, pilot consent, and simulated Swiggy/WhatsApp/Uber phone screens (`components/screens/`).
- `lib/` — Deterministic engine, router, commands, safety, redaction, speech/recorder wrappers, LLM schema/client, TTS cache, demo audio manifest, preferences, and anonymous pilot logger.
- `guides/` — Fixed JSON guides (`swiggy_change_address.json`, `whatsapp_video_call.json`, `uber_book_ride.json`).
- `eval/` — Automated evaluation corpus (`phrases.json`), runner (`run-eval.ts`), generated results (`results.md`), and manual voice sheet (`voice-sheet.md`).
- `docs/` — Architecture diagram (`architecture.md`) and tester script (`pilot-protocol.md`).
- `tests/` — Vitest suite (**79 tests across 21 files**).

Run checks locally:

```bash
npx tsc --noEmit
npm run lint
npm test
npm run eval
npm run build
```

---

## Roadmap

- Native Android accessibility overlay / floating bubble for real everyday apps
- Additional everyday workflows (UPI safety checks, IRCTC train booking, utility bill payments)
- Expand rule coverage (such as additional Hindi verb inflections caught in eval) and validate more Indian languages (Telugu, Kannada, Malayalam, Bengali, Marathi)

---

## Team

Built for the **India Runs on Voice** hackathon.

*Built by voice with Wispr Flow.*
