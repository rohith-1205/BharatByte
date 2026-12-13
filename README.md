# BharatByte

[![CI](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml/badge.svg)](https://github.com/rohith-1205/BharatByte/actions/workflows/ci.yml)

**BharatByte — voice-first phone help for India's elders, in Tamil, Hindi and English. Family teaches once; Amma never needs to ask again.**

**Live app:** [https://bharatbyte-gamma.vercel.app](https://bharatbyte-gamma.vercel.app) · **Team BharatByte:** Rohith S and Sanjay

---

## The problem

- Everyday apps (cabs, food delivery, video calls) assume you can read small English buttons. Many elders cannot, so every new task becomes a phone call to a son or daughter.
- Family members are often in another city. They explain the same steps again and again, over the phone, without seeing the screen.
- Scammers target exactly this gap: a caller who sounds helpful asks for an OTP, a PIN, or a screen-sharing app.

---

## What it does

**Speak your need → step-by-step voice guides.** Amma taps the mic and says what she wants in Tamil, Hindi, English or a mix ("Swiggy-la address maathanum", "auto book pannanum"). BharatByte starts the matching guide and speaks one step at a time. Official guides cover three tasks today: **Uber — book a ride**, **Swiggy — change delivery address**, **WhatsApp — video call**. Guides the family teaches appear on her phone alongside them.

**Show my screen → read on the phone.** She picks a screenshot. The words are read **on the phone** (tesseract.js running in the browser); the image is not uploaded. 4–8 digit numbers (OTPs, PINs) are blacked out. BharatByte works out which guide step she is on and draws a saffron ring on the button to tap.

**Ask BharatByte AI about any screen.** For screens no guide covers, she can ask a question. A preview first says what will be sent: the question and the visible words. Not the picture. Address lines are replaced with "[address hidden]", and 4–8 digit numbers are removed. She sends only after tapping Send. The reply comes back in the language she spoke (Tanglish and Hinglish included), and if the suggested button looks like a payment, she sees a caution to check the amount first.

**Scam shield.** Code rules (not AI) look for risky combinations: OTP or PIN requests, remote screen-sharing apps, and money under pressure. A single harmless word never triggers it. On a hit she sees a calm safety card with the **1930** cyber-crime helpline, and can tap to alert her family.

**Family space.** Sons and daughters log in with email and password. They add parents and connect Amma's phone with a QR or a 3-word code. An alerts inbox (help, scam, "teach me") plays a soft chime for new alerts. **Teach it once** builds a guide in Tamil, Hindi or English. Every step is safety-checked, and each saved version can be restored. Shared contacts give one-tap Call and WhatsApp on both the family's and Amma's phone. Families can disconnect and reconnect a phone, and see and sign out their own logged-in devices.

**Unknown task → honest answer.** If no guide fits, BharatByte says so plainly instead of guessing, and offers **Ask my family to teach me**, which sends the request to the family's inbox after a preview.

---

## Privacy & safety

| What | Stays on the phone | Sent | To whom | When |
| :--- | :--- | :--- | :--- | :--- |
| Screenshots | ✅ Always: read on-device with English OCR (`/api/vision` returns 404 unless enabled) | Never | — | — |
| Screen question (AI help) | The picture | Question + OCR screen lines (best-effort masking of 4–8 digit numbers & addresses) | Our server → the configured LLM | Only after the preview and a tap on **Send** |
| "Teach me" request | — | Short text, 4–8 digit numbers redacted, max 80 characters | The family's inbox | Only after the preview and a tap on **Send** |
| Help / scam alert | — | A fixed template (kind, reason, guide step), not her words | The family's inbox | When she taps **Tell my family** / **Send to my family** |
| Voice input & speech | — | Mic audio / reply text (4–8 digit redacted); browser speech engine used if Sarvam is off | Sarvam (or browser Web Speech API fallback) | While she uses the mic / while a reply is spoken |
| Saved phone numbers (contacts, Amma's number) | — | Never sent to the AI; never put in alert text | — | — |

- **Keys and tokens are stored only as SHA-256 hashes:** session tokens, phone device keys and pairing codes.
- **Passwords:** scrypt-hashed (N=16384, r=8, p=1, random salt) and checked in constant time. A one-time recovery code replaces email resets.
- **Cookies:** `HttpOnly`, `Secure`, `SameSite=Lax`. Family sessions last 30 days and can be signed out per device.
- **Requests:** family, elder and pairing requests that change data need a same-origin `Origin` header and a JSON body. Login, recovery, pairing, alerts and AI help are rate-limited.
- **Retention:** alerts older than 30 days are deleted.
- **The AI never decides:** step text, buttons and safety come from fixed guide files and code. The AI may only classify intent or point at a word already on the screen.

Details: [`docs/family-security.md`](docs/family-security.md).

---

## Languages & voice

- **Voice output:** Sarvam API Bulbul with an in-memory cache; if unavailable, the browser's built-in voice; the text is always shown on screen.
- **Voice input:** Sarvam Saaras (automatic language detection, code-mix mode). If Sarvam is missing or fails, the browser's speech recognition takes over, and a typed fallback is always available.
- **Mixed speech:** Tanglish and Hinglish detection keeps AI screen-help replies in the language she spoke, even when the browser heard "English".
- **Screen reading scope:** on-device Tesseract OCR currently supports English text. Tamil and Hindi app screens may not be recognised reliably.

---

## Architecture

```mermaid
flowchart LR
  Phone["Elder phone (installable web app)"] <--> API["Next.js app + API routes (Vercel, sin1)"]
  Laptop["Family laptop (/family)"] <--> API
  API <--> DB[("Postgres (Neon)")]
  API <--> Sarvam["Sarvam STT / TTS (optional)"]
  API <--> LLM["LLM via LLM_PROVIDER = anthropic | gemini (optional)"]
```

- **Phone app:** a Next.js 15 / React 19 installable web app. After the first visit, cached fixed guides, synced family guides, safety rules, best-effort redaction and on-device OCR work offline. **Needs internet:** voice recognition (Sarvam or browser speech), spoken replies, AI help and family alerts.
- **API routes:** sessions, pairing, alerts, family guides, contacts, `/api/stt`, `/api/tts`, `/api/interpret`, `/api/screen/ask`. Keys are read only on the server.
- **Postgres:** families, sessions, elders, pairing codes, alerts, guides with versions, contacts. Migrations run automatically on first use. Without a database, family features switch off and the rest still works.
- **Sarvam:** speech in and out, when `SARVAM_API_KEY` is set.
- **LLM:** intent classification, screen-help answers and "Draft steps with AI" for teaching, when `LLM_PROVIDER` and `LLM_API_KEY` are set.

More: [`docs/architecture.md`](docs/architecture.md).

---

## Quality

**Automated text evaluation** (`npm run eval` → [`eval/results.md`](eval/results.md)) runs the rule engine on 170 labelled phrases: 78 commands, 44 guide-detection phrases, and 48 safety phrases (24 risky, 24 harmless).

| Metric | en | ta | hi | mixed | overall |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Command accuracy | 100.0% (18/18) | 100.0% (24/24) | 100.0% (24/24) | 100.0% (12/12) | 100.0% (78/78) |
| Guide detection accuracy | 100.0% (21/21) | 100.0% (11/11) | 100.0% (8/8) | 100.0% (4/4) | 100.0% (44/44) |
| Safety recall | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (24/24) |
| False alarm rate | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/24) |

These are text results. Live voice accuracy is measured by hand in [`eval/voice-sheet.md`](eval/voice-sheet.md).

**Tests:** 436 Vitest unit, UI and API tests across 73 files. Database tests run on in-memory PGlite.

**One command:** `npm run check` runs lint, type check, tests, eval and the production build. **CI** (GitHub Actions) runs the same steps plus a Docker build on every push.

---

## Run it

**Docker (no keys needed):**

```bash
git clone https://github.com/rohith-1205/BharatByte.git
cd BharatByte
docker compose up --build
```

Open http://localhost:3000 in Chrome. Compose starts the app and a local Postgres, so with **no `.env` and no keys** you get:

- Voice guides, practice screens (`/practice`), Show my screen, and the scam shield.
- Browser voice in and out.
- The full family space: login, pairing, alerts, Teach it once (without AI drafting), contacts and devices.

Without keys, AI screen help, AI guide drafting and Sarvam voice are off.

**npm:**

```bash
npm ci
npm run dev      # http://localhost:3000
npm run check    # lint, types, tests, eval, build
```

Without `DATABASE_URL` the elder app runs fully, and the family pages say the database is not switched on.

**Environment variables** (all optional, names only):

| Name | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Postgres connection for family features |
| `SARVAM_API_KEY` | Sarvam Saaras (speech-to-text) and Bulbul (text-to-speech) |
| `LLM_PROVIDER` | `anthropic` or `gemini` |
| `LLM_API_KEY` | Key for the chosen LLM provider |
| `NEXT_PUBLIC_APP_URL` | Extra allowed origin for the same-origin check (behind a proxy) |
| `NEXT_PUBLIC_SITE_URL` | Public site URL used for page metadata and link previews |
| `ALLOW_CLOUD_VISION` | Off by default; screenshots are read on the phone instead |

**Costs:** Sarvam is pay-per-use. The app works without it, using the browser's voice.

---

## Pilot (Dec 2026)

Results will be added after our pilot sessions.

---

## Known limits

- iPhone cannot "Share to" a web app. Use **Show my screen** instead.
- On-screen reading can miss tiny icons and symbols.
- Official guides cover 3 tasks today; more come from families teaching.
- AI help needs an LLM key.
- Sarvam voice needs Sarvam credits; otherwise the browser voice is used.

---

## Roadmap

- Family voice recordings for each step
- Live help session with family
- Payment scam check before paying
- Weekly family summary
- More Indian languages

---

## Team

**Team BharatByte:** Rohith S and Sanjay.

Licensed under the [MIT License](LICENSE).
