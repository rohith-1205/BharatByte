# BharatByte Architecture

BharatByte follows one core invariant: **"the AI interprets; our code decides."**
All instructions come from fixed versioned JSON guides (`guides/*.json`), all scam checks are deterministic code rules (`lib/safety.ts`), and 4–8 digit numbers are redacted (`lib/redact.ts`) before logging or optional cloud calls.

## End-to-End Pipeline

```mermaid
flowchart TD
    user["User (Voice or Typed Fallback)"] --> rec["Client Recorder / Web Speech (lib/recorder.ts, lib/speech.ts)"]
    rec --> stt{"SARVAM_API_KEY set?"}
    stt -- "Yes" --> sarvamStt["Sarvam Saaras STT (/api/stt + redact)"]
    stt -- "No / Fallback" --> browserStt["Browser SpeechRecognition (lib/speech.ts)"]
    sarvamStt --> redact["OTP / PIN Redaction (lib/redact.ts)"]
    browserStt --> redact
    redact --> safety["Deterministic Safety Check (lib/safety.ts)"]
    safety -- "Risky (otp_pin / remote_app / money_pressure)" --> safetyCard["Rose Safety Card + 1930 Call Link"]
    safety -- "Safe" --> rules["Commands & Guide Router (lib/commands.ts, lib/router.ts)"]
    rules -- "No rule match & LLM configured" --> llm["Optional LLM Assist (/api/interpret, Zod JSON)"]
    rules -- "Matched" --> engine["State Machine (lib/engine.ts)"]
    llm --> engine
    screenshot["Optional Screenshot (/api/vision -> redacted visible_words)"] --> engine
    engine --> guides["Fixed Guide JSON (guides/*.json)"]
    guides --> tts{"SARVAM_API_KEY set?"}
    tts -- "Sarvam Key" --> sarvamTts["Sarvam Bulbul TTS (/api/tts + ttsCache)"]
    tts -- "Keyless / Fallback" --> browserTts["Browser speechSynthesis"]
    sarvamTts --> ui["Elder home (/), Practice screens (/practice) & Anonymous Pilot Logger (lib/pilot.ts)"]
    browserTts --> ui
```

## Key Architectural Boundaries

- **Deterministic control (`lib/engine.ts`):** Orchestrates `redact` -> retry check -> `checkSafety` -> active-guide command/screen matching -> `detectGuide` -> optional `/api/interpret` fallback.
- **No dynamic LLM instructions:** `guides/swiggy_change_address.json`, `guides/whatsapp_video_call.json`, and `guides/uber_book_ride.json` hold all user-facing instructions and simplified text in `en`, `ta`, and `hi`.
- **On-Device Screen Help (`lib/screen/` + `app/api/screen/ask/route.ts`):** Tesseract.js reads screenshots locally and blacks out 4–8 digit boxes before display. Only when the elder confirms a preview, `POST /api/screen/ask` (protected by same-origin + JSON checks and 8/min IP rate limits) sends the redacted question and sanitized visible words (never the image) to `lib/llm/provider.ts` after `checkSafety` runs on both question and reply.
- **Optional Vision Aid (`app/api/vision/route.ts`):** Disabled by default (`ALLOW_CLOUD_VISION=true` required); screenshots stay on-device.
- **Zero Secrets on Client:** API keys (`SARVAM_API_KEY`, `LLM_API_KEY`) are read only inside Next.js Route Handlers under `app/api/`; `/api/status` exposes only booleans `{ sarvam, llm, vision }`.
