# BharatByte

[![CI](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml/badge.svg)](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml)

**Fewer "How do I do this?" calls. More "How are you?" calls.**

Millions of elderly Indians get stuck inside everyday smartphone apps—a moved button, an unexpected popup, or a confusing form—and end up either waiting for family to pick up the phone or trusting a stranger who asks for an OTP. **BharatByte** is a voice-first web prototype for the *"India Runs on Voice"* hackathon that helps elders change a delivery address on a simulated Swiggy screen in Tamil, Hindi, English, or mixed speech, recovers calmly when the screen looks different, warns against common phone scams, and can draft a WhatsApp message to family when real human help is needed.

---

## Run it in one command

```bash
git clone <repository-url>
cd BharatByte
docker compose up
```

Then open **http://localhost:3000** in **Google Chrome**.

- **No API keys required:** BharatByte starts and runs the full core flow offline/keyless using the browser Web Speech API (`SpeechRecognition` + `speechSynthesis`) and deterministic rule-based matching.
- **Pre-generated demo audio:** Demo mode reply audio is pre-generated with Sarvam Bulbul via `npm run demo:audio` (`scripts/generate-demo-audio.ts`) into `public/demo/audio/` with a `manifest.json` index so demo scenarios sound natural even without API keys (falling back to the normal speech path for any uncached line).
- **Optional Sarvam upgrade:** To improve live Indian-language speech recognition and synthesis, copy `.env.example` to `.env` and set `SARVAM_API_KEY`. If omitted, the app runs normally in free browser-voice mode.
- **Local dev without Docker:** `npm install && npm run dev` (or `npm test` to run the Vitest suite).

---

## Try it in 60 seconds

1. Click **Try demo** in the header (or enable **Demo mode** in Settings) and pick any of the four scripted scenarios (**1. Tamil**, **2. Hindi**, **3. Mixed English**, **4. Scam**).
2. Or tap the floating saffron helper bubble on the phone screen, tap the mic, and say:
   - `"Swiggy address maathanum"` (Tamil/Tanglish)
   - `"पता बदलना है"` (Hindi)
   - `"Change address"` (English)
3. Follow the spoken steps and say `"done"` (`"ஆச்சு"` / `"हो गया"`) after each action, `"repeat"` to hear again, `"I'm stuck"` if the screen looks different, or `"help me"` to draft a WhatsApp message to your family contact.

---

## How it works

Every utterance goes through the exact deterministic pipeline in [`lib/engine.ts`](lib/engine.ts):

```text
listen ──▶ redact ──▶ safety check ──▶ command ──▶ step matching ──▶ speak
```

**Core principle: "the AI interprets; our code decides."**

- **Fixed JSON guides** ([`guides/swiggy_change_address.json`](guides/swiggy_change_address.json)): Every step, button target, and localized instruction is fixed data—never invented or reordered by an LLM.
- **Deterministic safety rules** ([`lib/safety.ts`](lib/safety.ts)): Scam detection is pure TypeScript logic checking situational risk combinations (`otp_pin`, `remote_app`, `money_pressure`), never a model prompt.
- **Multilingual fuzzy matching** ([`lib/normalize.ts`](lib/normalize.ts), [`lib/matcher.ts`](lib/matcher.ts), [`lib/commands.ts`](lib/commands.ts)): Handles English, Tamil script, romanised Tamil, Devanagari, and romanised Hindi with edit-distance tolerance for speech recognition variations.

---

## Safety and privacy

- **Situational scam checks:** Triggers only on dangerous combinations (never on a single isolated word like `"KYC"` or `"OTP"`):
  - `otp_pin`: OTP/PIN/password + a request verb (`asking`, `kekkaranga`, `கேக்குறாங்க`, `maang`, `माँग`, `share`, etc.).
  - `remote_app`: Remote access / screen sharing (`AnyDesk`, `TeamViewer`, `QuickSupport`, `screen share`) or installing an app asked by a caller/stranger.
  - `money_pressure`: Sending/transferring money paired with urgency or threat words (`immediately`, `police`, `arrest`, `blocked`, `turant`, `உடனே`, `तुरंत`).
- **OTP & PIN redaction:** [`lib/redact.ts`](lib/redact.ts) replaces any run of 4–8 digits (including space- or dash-separated digits) with `[REDACTED]` before any transcript is displayed, passed to the engine, or returned from `/api/stt`. Raw transcripts are never logged.
- **Where data goes:**
  - **Browser voice mode (default):** Audio and speech synthesis are handled by the user's own browser Web Speech service.
  - **Sarvam mode (optional):** Audio/text is sent to `/api/stt` (Saaras) and `/api/tts` (Bulbul) on your server only when `SARVAM_API_KEY` is configured; if a Sarvam request fails, it falls back silently to browser voice with a single console warning (no transcript logged).
  - **Browser storage:** Only UI preferences (language, optional family contact, consent checkbox, onboarding state, demo mode) are stored in `localStorage` inside `try/catch`. There is no database.
- **Fraud reporting (`1930`):** When a scam situation is detected, the rose safety card displays a one-tap `tel:1930` link—India's national cybercrime helpline for reporting financial fraud.

---

## Languages

- **Tested:** Tamil (`ta`), Hindi (`hi`), and English (`en`), including mixed-language utterances (Tanglish and Hinglish).
- **Not yet validated:** Other Indian languages are not yet supported or tested. Native speakers should review the Tamil and Hindi copy in `guides/swiggy_change_address.json` and `lib/messages.ts` before production rollout.

---

## Evaluation

### Automated Text Accuracy (`npm run eval` -> [`eval/results.md`](eval/results.md))

Measured automatically by running the deterministic rule engine (`lib/engine.ts`) across 156 labelled text phrases ([`eval/phrases.json`](eval/phrases.json)): 78 commands (with English, Tamil, Hindi, Tanglish/Hinglish, and misspellings), 30 guide-routing queries across all 3 guides, and 48 safety phrases (24 risky, 24 harmless).

| Metric | en | ta | hi | mixed | overall |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Command accuracy | 100.0% (18/18) | 100.0% (24/24) | 100.0% (24/24) | 100.0% (12/12) | 100.0% (78/78) |
| Guide detection accuracy | 100.0% (9/9) | 100.0% (9/9) | 100.0% (8/8) | 100.0% (4/4) | 100.0% (30/30) |
| Safety recall | 100.0% (6/6) | 100.0% (6/6) | 83.3% (5/6) | 100.0% (6/6) | 95.8% (23/24) |
| False alarm rate | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/24) |

### Manual Voice Accuracy ([`eval/voice-sheet.md`](eval/voice-sheet.md))

Live microphone / ASR speech accuracy depends on speaker accent, age group, background noise, and voice backend (Browser Web Speech vs. Sarvam Saaras) and is measured **manually** and separately from the text numbers above: **TBD** (template ready in [`eval/voice-sheet.md`](eval/voice-sheet.md)).

---

## Limitations

- **Simulated screens:** The Swiggy phone UI (`components/PhoneFrame.tsx` and `components/screens/`) is a simulated React demonstration component. BharatByte does not observe, read, or control real third-party apps.
- **Self-reported screen recovery:** Because it cannot inspect real app pixels, recovery relies on the user describing button words they see on screen.
- **Device voice variance:** Browser speech recognition and `speechSynthesis` voice availability/quality vary across browsers and operating systems (voice input works best in Google Chrome; text fallback and Demo mode remain available everywhere).

---

## Project structure

```text
app/
  api/
    health/route.ts    # GET { ok: true } health check
    status/route.ts    # GET { sarvam: boolean } (never exposes key)
    stt/route.ts       # Optional Sarvam Saaras STT + redaction
    tts/route.ts       # Optional Sarvam Bulbul TTS + redaction
  globals.css          # Tailwind v4 theme palette (#2B3A8F, #F28C28, #0E9F8E, #D7263D, #FFF8EE)
  layout.tsx
  page.tsx             # Main voice experience & simulated phone workspace
components/
  screens/             # SwiggyHome, AddressList, AddressForm, Saved, HighlightWrap
  BottomSheet.tsx      # 88px pulsing mic, >=24px instructions, Repeat/Pause/Help
  DemoPanel.tsx        # 4 scripted demo scenarios
  FamilyHandoff.tsx    # Localized WhatsApp help draft (wa.me)
  HelperBubble.tsx     # Draggable 64px saffron floating bubble
  KeyBanner.tsx        # Free browser-voice mode notice
  Onboarding.tsx       # First-visit language + optional family contact & consent
  PhoneFrame.tsx       # ~390x780 simulated smartphone frame
  SafetyCard.tsx       # Rose (#D7263D) scam alert + 1930 helpline link
  Settings.tsx         # Language, family contact/consent, demo toggle, key status
  SuccessCard.tsx      # Teal completion card with confetti
  TextFallbackBar.tsx  # Typed fallback + Done/Repeat/Help buttons
  TranscriptPanel.tsx  # Live conversation log with language tags
guides/
  swiggy_change_address.json
lib/
  commands.ts          # Multilingual command detection
  demo.ts              # Scripted Tamil, Hindi, Mixed English, and Scam scenarios
  engine.ts            # Pure conversation state machine
  guides.ts            # Typed JSON guide loader
  matcher.ts           # Levenshtein & fuzzy phrase matching
  messages.ts          # Localized en/ta/hi replies
  normalize.ts         # Unicode-safe normalization (preserves Tamil/Devanagari marks)
  prefs.ts             # try/catch localStorage preference helper
  redact.ts            # 4-8 digit OTP/PIN redaction
  safety.ts            # Situational scam rules in code
  speech.ts            # Web Speech API + optional Sarvam STT/TTS wrapper
  types.ts
tests/                 # Vitest unit and component integration test suite
```

## Tests

Run the full Vitest suite (52 tests across 14 test files):

```bash
npm test
```

## Roadmap

- Native Android accessibility overlay / floating bubble for real everyday apps
- Additional everyday workflows (UPI safety checks, IRCTC, utility bill payments)
- Validated support for more Indian languages (Telugu, Kannada, Malayalam, Bengali, Marathi)

## Team

Built for the **India Runs on Voice** hackathon.

*Built by voice with Wispr Flow.*
