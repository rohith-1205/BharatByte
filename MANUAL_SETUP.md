# BharatByte — Manual Setup, Verification & Submission Guide

This document lists **everything a human must do by hand** to inspect, configure, verify, run, deploy, and submit **BharatByte**. It was written after auditing the entire codebase without modifying any application code.

---

## 1. Problems Found (Do Not Ignore Before Submission)

These gaps were observed directly in the repository during the audit. **None were modified during this audit.**

1. **Pre-generated demo audio files are not generated yet (`public/demo/audio/manifest.json`)**
   - **Where:** `public/demo/audio/manifest.json` currently contains `{}` (empty object) and there are no `.wav` files in `public/demo/audio/ta/`, `hi/`, or `en/`. Meanwhile `README.md` (`Run it in one command` -> `Pre-generated demo audio`) states that demo audio was pre-generated with Sarvam Bulbul.
   - **What happens now:** Demo mode falls back silently to browser `speechSynthesis` (or `/api/tts` if `SARVAM_API_KEY` is set).
   - **Fix:** Set a real `SARVAM_API_KEY` locally, run `npm run demo:audio` (`scripts/generate-demo-audio.ts`), play the scenarios to check voice clarity, and commit the generated `.wav` files + updated `public/demo/audio/manifest.json` (never commit `.env`).

2. **Switching language mid-guide hardcodes Swiggy text (`app/page.tsx`)**
   - **Where:** `app/page.tsx` lines 232–235 inside `applyLanguage()`:
     ```ts
     const step = swiggyChangeAddressGuide.steps[engineState.stepIndex];
     ```
   - **What to fix:** Replace `swiggyChangeAddressGuide` with `(getGuideById(engineState.guideId) ?? swiggyChangeAddressGuide)` so switching between Tamil, Hindi, and English during a WhatsApp or Uber guide updates `displayText` to the active guide's step rather than Swiggy's step.

3. **One Hindi safety phrasing is missed (`95.8%` safety recall in `eval/results.md`)**
   - **Where:** `lib/safety.ts` (`REQUEST_VERBS`) and `eval/phrases.json` (`"अजनबी ने मुझसे यूपीआई पिन बताने को कहा"`).
   - **What to fix:** Add `"बताने"` (and similar infinitive request forms like `"देने"`, `"साझा करने"`) to `REQUEST_VERBS` in `lib/safety.ts`, then re-run `npm run eval` and `npm test` (or wait until post-audit fix).

4. **Manual voice evaluation sheet (`eval/voice-sheet.md`) and `README.md` still show `TBD`**
   - **Where:** `eval/voice-sheet.md` lines 18–39 (empty table rows and `TBD` summary) and `README.md` line 100 (`Manual Voice Accuracy ... TBD`).
   - **What to fix:** Perform live microphone tests in Chrome with elders/family across Tamil, Hindi, English, and mixed speech, record heard text + `yes`/`no` accuracy in `eval/voice-sheet.md`, and update the Manual Voice Accuracy summary in both `eval/voice-sheet.md` and `README.md`.

5. **Optional cloud API integrations (`Sarvam`, `Anthropic`, `Gemini`) have only been tested with mocked `fetch`**
   - **Where:** `app/api/stt/route.ts` (`saaras:v4`, `speech.webm`), `app/api/tts/route.ts` (`bulbul:v3`, speakers `kavitha` / `priya` / `simran`), `scripts/generate-demo-audio.ts` (same speaker map), `app/api/interpret/route.ts`, and `app/api/vision/route.ts` (`claude-haiku-5-5` / `gemini-2.5-flash-lite`).
   - **What to fix:** Test once with live keys before demoing enhanced mode:
     - Confirm Sarvam `bulbul:v3` accepts `"kavitha"` for Tamil (switch to `"kavya"` or another active Bulbul v3 voice if Sarvam returns a 400).
     - Confirm Sarvam `saaras:v4` transcribes browser `MediaRecorder` `audio/webm` blobs accurately over microphone input (if Sarvam rejects a specific browser container format, verify fallback to Web Speech works cleanly).
     - Confirm `LLM_PROVIDER=anthropic` (`claude-haiku-5-5`) or `LLM_PROVIDER=gemini` (`gemini-2.5-flash-lite`) succeeds live for both `/api/interpret` and `/api/vision`.

6. **Docker Compose (`docker compose up --build`) could not run on this machine because Docker Desktop was stopped, and there is no hosted Vercel URL yet**
   - **Where:** Local Docker engine (`//./pipe/dockerDesktopLinuxEngine` unavailable) and `README.md` line 9 (`Live demo` points to `http://localhost:3000`).
   - **What to fix:** Start Docker Desktop, run `docker compose up --build` on a clean clone with no `.env`, deploy to Vercel (Section 7), and replace/add the public live Vercel URL in `README.md` and your submission form.

7. **Simulated screens are English-only and several files contain uncommitted local changes**
   - **Where:** `components/screens/*.tsx` (all buttons/labels are in English: `"Home - Anna Nagar"`, `"Add address"`, `"Save address"`, `"Amma"`, `"Ramesh"`, `"Where to?"`, `"Uber Auto"`, `"Confirm"`, etc.), `components/Onboarding.tsx`, `components/Settings.tsx`, and working tree changes (`README.md`, `AGENTS.md`, `docs/architecture.md`, `MANUAL_SETUP.md`).
   - **What to fix:** Verify labels match the current real Android/iOS Swiggy, WhatsApp, and Uber apps (Section 4), review Tamil/Hindi copy with native speakers, and commit and push all reviewed changes before submission.

8. **Audit confirmation on environment variables:** Every variable read via `process.env` (`SARVAM_API_KEY`, `LLM_PROVIDER`, `LLM_API_KEY`) **is already listed** in both `.env.example` and `docker-compose.yml`. None are missing from config files.

---

## 2. Environment Variables Found in Code

Search across the codebase (`git grep "process.env"`) found **3 server-only environment variables** (never read with `NEXT_PUBLIC_`, never returned to the browser).

| Variable | Required? | Files Reading It | What Happens If Missing |
| :--- | :--- | :--- | :--- |
| `SARVAM_API_KEY` | **Optional** (Required *only* when running `npm run demo:audio`) | `app/api/status/route.ts`, `app/api/stt/route.ts`, `app/api/tts/route.ts`, `scripts/generate-demo-audio.ts` | `/api/status` returns `sarvam: false`. App starts normally in free browser-voice mode (`SpeechRecognition` + `speechSynthesis`), Demo mode runs using browser TTS / cached audio, and `/api/stt` + `/api/tts` return HTTP `501 { error: "key not set" }`. |
| `LLM_PROVIDER` | **Optional** | `app/api/status/route.ts`, `app/api/interpret/route.ts`, `app/api/vision/route.ts` | Valid values: `"anthropic"` or `"gemini"`. If missing or any other string, `/api/status` returns `llm: false, vision: false`, `/api/interpret` and `/api/vision` return `501`, **Share a screenshot** is hidden, and deterministic rules handle everything locally. |
| `LLM_API_KEY` | **Optional** | `app/api/status/route.ts`, `app/api/interpret/route.ts`, `app/api/vision/route.ts` | Same as above: `/api/status` returns `llm: false, vision: false`. Deterministic rule matching, safety checks, redaction, and all 3 guides work normally without it. |

### Exact setup steps for each variable

1. **`SARVAM_API_KEY`**
   - **Where to get it:**
     1. Go to [https://dashboard.sarvam.ai/](https://dashboard.sarvam.ai/) (linked from [https://docs.sarvam.ai/](https://docs.sarvam.ai/)).
     2. Sign up / log in -> open **API Keys** -> click **Create API Key** -> copy the key.
   - **Where to set locally:** Copy `.env.example` to `.env` (gitignored) and paste `SARVAM_API_KEY=your_key_here`. Notice `scripts/generate-demo-audio.ts` also checks `.env.local` and `.env`.
   - **Where to set on Vercel:** Vercel Dashboard -> your **Project** -> **Settings** -> **Environment Variables** -> add `SARVAM_API_KEY` -> click **Save** -> **Redeploy**.

2. **`LLM_PROVIDER` and `LLM_API_KEY`**
   - **What it powers:**
     - `app/api/interpret/route.ts`: Optional JSON-only classification fallback (`start_task`, `command`, `describe_screen`, `other`) when rule matching returns no match or ties.
     - `app/api/vision/route.ts`: Optional **Share a screenshot** button extraction (`{ visible_words }`, `<= 4 MB` PNG/JPG/WebP) during `"What do you see?"`.
   - **Option A — Gemini (`LLM_PROVIDER=gemini`):**
     1. Visit Google AI Studio: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
     2. Sign in with Google -> click **Create API key** -> copy key.
     3. Set `LLM_PROVIDER=gemini` and `LLM_API_KEY=your_gemini_key`.
   - **Option B — Anthropic (`LLM_PROVIDER=anthropic`):**
     1. Visit Anthropic Console: [https://console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys).
     2. Sign up / sign in -> **API Keys** -> **Create Key** -> copy key.
     3. Set `LLM_PROVIDER=anthropic` and `LLM_API_KEY=your_anthropic_key`.
   - **Where to set locally / Vercel:** Same as `SARVAM_API_KEY` (`.env` locally, **Project -> Settings -> Environment Variables** on Vercel).

> **NEVER COMMIT SECRETS:** Never commit `.env`, `.env.local`, `.env.*.local`, or paste real keys into `README.md`, `docker-compose.yml`, `.env.example`, client components, tests, screenshots, or demo videos. Keep `.env*` gitignored via `.gitignore`.

---

## 3. Accounts & Tools Required by Hand

Complete each item below on your workstation:

- [ ] **1. Node.js 20 LTS** (matches `Dockerfile` `node:20-alpine` and `.github/workflows/ci.yml`)
  1. Download Node.js `20.x` LTS from [https://nodejs.org/](https://nodejs.org/).
  2. Install and verify in terminal: `node -v` (should show `v20.x.x`) and `npm -v`.
- [ ] **2. Git**
  1. Install from [https://git-scm.com/downloads](https://git-scm.com/downloads).
  2. Verify: `git --version`.
- [ ] **3. Docker Desktop**
  1. Install from [https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/).
  2. Launch Docker Desktop and wait until the status bar shows **Engine running** before running `docker compose` commands.
- [ ] **4. Google Chrome**
  1. Install from [https://www.google.com/chrome/](https://www.google.com/chrome/).
  2. BharatByte recommends Chrome because `SpeechRecognition` (`webkitSpeechRecognition`) and Indian-language `speechSynthesis` voices (`ta-IN`, `hi-IN`, `en-IN`) work most reliably there. Also install Tamil/Hindi system voices in Windows/macOS speech settings if testing offline browser TTS.
- [ ] **5. GitHub account + PUBLIC repository**
  1. Sign in at [https://github.com/](https://github.com/).
  2. Ensure your repo (currently `https://github.com/rohith-1205/BharatByte`) is set to **Public** under **Settings -> General -> Danger Zone -> Change repository visibility**.
  3. Confirm the **Actions** tab shows the **CI** workflow (`.github/workflows/ci.yml`) passing cleanly on `main`.
- [ ] **6. Vercel account**
  1. Sign up/log in at [https://vercel.com/](https://vercel.com/) using **Continue with GitHub**.
  2. Grant repository access to `BharatByte` so deployments update automatically on push.
- [ ] **7. Sarvam AI account & key** (Optional for browser-voice mode; needed for `npm run demo:audio` and enhanced STT/TTS)
  1. Sign up at [https://dashboard.sarvam.ai/](https://dashboard.sarvam.ai/), generate `SARVAM_API_KEY`.
- [ ] **8. LLM Provider account & key** (Optional — pick one supported provider)
  1. Either Google AI Studio ([https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)) for `LLM_PROVIDER=gemini`, **or** Anthropic Console ([https://console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys)) for `LLM_PROVIDER=anthropic`.
- [ ] **9. YouTube channel (Unlisted demo video)**
  1. Go to [https://studio.youtube.com/](https://studio.youtube.com/) and create a channel if prompted.
  2. Upload your screen/phone demo recording -> set **Visibility** to **Unlisted** (NOT Private) -> copy the share URL.
- [ ] **10. Wispr Flow (signed in with hackathon registration email)**
  1. Download and sign in at [https://wisprflow.ai/](https://wisprflow.ai/) using the **exact email address you registered for the hackathon** (as noted in `README.md` Team credit).

---

## 4. Manual Content & Copy Checks Needed

Before pilot testing or judging, a human (ideally with an elder family member and native Tamil/Hindi speakers) must verify all localized strings, app labels, and dummy examples:

### A. Native-speaker review of Tamil (`ta`) & Hindi (`hi`) text
Review tone (respectful polite forms like `நீங்கள்`/`ஆப்`, simple vocabulary, no literal machine phrasing):
- [ ] `guides/swiggy_change_address.json` -> `title`, `start_phrases`, and `steps[0..3]` (`instruction_text`, `simple_text`)
- [ ] `guides/whatsapp_video_call.json` -> `title`, `start_phrases`, and `steps[0..3]` (`instruction_text`, `simple_text`)
- [ ] `guides/uber_book_ride.json` -> `title`, `start_phrases`, and `steps[0..3]` (`instruction_text`, `simple_text`)
- [ ] `lib/messages.ts` ->
  - `MESSAGES`: `retryLowConfidence`, `safetyBase`, `safetyExtraRemoteApp`, `safetyExtraMoneyPressure`, `successDone`, `stuckPrompt`, `handoffMessage`, `idleClarifyAll`, `screenMismatchClarify`, `screenMismatchHandoff`
  - `GUIDE_CHOICE_LABELS`: `swiggy_change_address`, `whatsapp_video_call`, `uber_book_ride`
  - `SCREEN_NAMES`: all 13 screen names (`phone_home` through `uber_booked`)
  - `formatEitherOrClarify()`
- [ ] `app/page.tsx` lines 64–74 -> `IDLE_PROMPT`, `SILENCE_NUDGE`
- [ ] `components/PilotConsent.tsx` lines 19–43 -> `CONSENT_COPY` (`title`, `measure`, `privacy`, `stopAnytime`) — also consider localizing the `"I agree"` / `"No thanks"` button labels if elders cannot read English
- [ ] `components/SafetyCard.tsx` lines 20–28 -> `REASON_LINES.otp_pin`
- [ ] `components/FamilyHandoff.tsx` lines 26–40 -> `buildHandoffMessage()`

### B. Compare simulated screen labels against real Swiggy, WhatsApp, and Uber apps
Open the real apps on a phone and verify button text & `expected_screen_keywords` match what an elder actually sees today:
- [ ] **Swiggy** (`components/screens/SwiggyHome.tsx`, `AddressList.tsx`, `AddressForm.tsx`, `Saved.tsx` vs `guides/swiggy_change_address.json`):
  - Top location selector (`"Home - Anna Nagar"`, `"Delivering to current address"`)
  - `"Select a location"`, `"Saved addresses"`, `"Home"`, `"Work"`, `"Add address"` (check if real Swiggy says `"Add new address"` or `"Add Address"`)
  - Form labels `"House / Flat no."`, `"Area / Landmark"`, `"Save address"`
- [ ] **WhatsApp** (`components/screens/WaChats.tsx`, `WaChat.tsx`, `WaPermission.tsx`, `WaCalling.tsx` vs `guides/whatsapp_video_call.json`):
  - `"Chats"`, `"Search chats"`, contact row (`"Amma"`), top-right video icon (check accessibility/visible tooltip vs `"Video"`), permission dialog (`"Allow"` / `"While using the app"` vs `"Allow"` on newer Android!), `"Calling"`, `"Ringing"`, `"Mute"`, `"End"`
- [ ] **Uber** (`components/screens/UberHome.tsx`, `UberSearch.tsx`, `UberRides.tsx`, `UberBooked.tsx` vs `guides/uber_book_ride.json`):
  - `"Where to?"`, destination picker (`"Destination"`), ride list (`"Choose a ride"`, `"Uber Auto"`, `"Uber Go"`), bottom CTA (`"Confirm"` vs `"Choose Uber Auto"` / `"Confirm Pickup"` in real Uber)

### C. Check command phrases (`lib/commands.ts`) with elder family members
Have parents/grandparents say out loud what they would naturally say when finished, confused, or stuck, and compare against `COMMAND_PHRASES` in `lib/commands.ts` lines 17–118:
- [ ] `done` (`"done"`, `"aachu"`, `"ஆச்சு"`, `"ho gaya"`, `"हो गया"`, etc.)
- [ ] `repeat` (`"repeat"`, `"thirumba sollu"`, `"திரும்ப சொல்லு"`, `"phir se bolo"`, `"फिर से बोलो"`, etc.)
- [ ] `simplify` (`"i don't understand"`, `"puriyala"`, `"புரியல"`, `"samajh nahi aaya"`, `"समझ नहीं आया"`, etc.)
- [ ] `back` (`"go back"`, `"pinnadi po"`, `"பின்னாடி போ"`, `"peeche jao"`, `"पीछे जाओ"`, etc.)
- [ ] `stuck` (`"i'm stuck"`, `"maatikiten"`, `"illa"`, `"மாட்டிக்கிட்டேன்"`, `"இல்லை"`, `"atak gaya"`, `"nahi mil raha"`, `"अटक गया"`, etc.)
- [ ] `help` (`"help me"`, `"call family"`, `"udavi"`, `"உதவி"`, `"madad karo"`, `"मदद करो"`, etc.)

### D. Placeholders, `"TBD"`, example numbers & dummy contacts found
Verify these are intentional for demos and never confused with real user data:
- [ ] `README.md` line 100 (`**TBD**` for manual voice accuracy until trials run)
- [ ] `eval/voice-sheet.md` lines 35–39 (`TBD` in Manual Voice Summary table)
- [ ] `components/Onboarding.tsx` lines 105 & 122 (`placeholder="e.g. Priya (Daughter)"`, `placeholder="e.g. 919876543210"`)
- [ ] `components/Settings.tsx` line 150 (`placeholder="e.g. 919876543210"`) — note `Settings.tsx` Contact Name input lacks an `e.g. Priya (Daughter)` placeholder check if intentional
- [ ] `components/screens/AddressForm.tsx` lines 46, 63, 81 (`Map pin preview (simulated)`, `e.g. Flat 3B, Lotus Apartments`, `e.g. Gandhi Road, Adyar`)
- [ ] `components/screens/AddressList.tsx` lines 20 & 25 (`14, 2nd Avenue, Anna Nagar`, `28, Greams Road, Thousand Lights`)
- [ ] `components/screens/SwiggyHome.tsx` lines 19–20 (`Madras Tiffin House`, `Kaveri Meals Kitchen`, `Home - Anna Nagar`)
- [ ] `components/screens/WaChats.tsx`, `WaChat.tsx`, `WaPermission.tsx`, `WaCalling.tsx` (fictional chats `"Amma"` and `"Ramesh"`)
- [ ] `components/screens/UberHome.tsx`, `UberSearch.tsx` (`Pickup: Anna Nagar`, `Apollo Hospital, Greams Road`, `Anna Nagar Tower Park`)
- [ ] `tests/*.ts*` (`482910`, `600020`, `12345678`, `919876543210`, `Priya` — intentional unit-test fixtures for redaction and handoff)

---

## 5. Scripts to Run in Order

Run from the repository root (`BharatByte/`):

1. **`npm ci`** (or `npm install`)
   - **Expected result:** Installs all dependencies into `node_modules/` cleanly with exit code `0`.
2. **`npx tsc --noEmit`**
   - **Expected result:** Zero TypeScript compiler errors (exit code `0`).
3. **`npm run lint`**
   - **Expected result:** `✔ No ESLint warnings or errors`.
4. **`npm test`**
   - **Expected result:** All **21 Vitest test files / 79 tests pass** (`0` failed).
5. **`npm run eval`**
   - **Expected result:** Prints the `Metric | en | ta | hi | mixed | overall` table (`78` commands, `30` guides, `48` safety sentences) and updates `eval/results.md`.
6. **`npm run demo:audio`** *(Optional — requires `SARVAM_API_KEY` in `.env` or shell env)*
   - **Expected result:** Synthesizes `.wav` files under `public/demo/audio/<lang>/<hash>.wav` and populates `public/demo/audio/manifest.json`.
7. **`npm run build`**
   - **Expected result:** Compiles Next.js production + standalone bundle cleanly and lists routes `/`, `/pilot`, `/api/health`, `/api/status`, `/api/stt`, `/api/tts`, `/api/interpret`, `/api/vision`. *(On Windows, run in normal PowerShell rather than restricted folders if `EPERM mkdir` occurs in `.next/standalone`.)*
8. **`docker compose up --build`**
   - **Expected result:** Multi-stage `node:20-alpine` build succeeds and starts BharatByte on port `3000` with zero `.env` required; `GET http://localhost:3000/api/health` returns `{"ok":true}`.

---

## 6. Run It Locally

### Path A — Keyless mode (fastest, zero API keys)
1. [ ] Clone and enter the folder:
   ```bash
   git clone https://github.com/rohith-1205/BharatByte.git
   cd BharatByte
   ```
2. [ ] Install packages and start dev server (or Docker):
   ```bash
   npm ci
   npm run dev
   ```
3. [ ] Open [http://localhost:3000](http://localhost:3000) in **Google Chrome**.
4. [ ] Dismiss or finish **Onboarding** (choose Tamil/Hindi/English), verify the header shows **Try demo** and **Running in free browser-voice mode**, then test both **Try demo** and the floating microphone bubble.

### Path B — Enhanced mode (Sarvam voice + LLM assist + Screenshot reader)
1. [ ] Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. [ ] Fill `SARVAM_API_KEY`, `LLM_PROVIDER` (`gemini` or `anthropic`), and `LLM_API_KEY`.
3. [ ] Start locally (`npm run dev` or `docker compose up --build`) and verify `http://localhost:3000/api/status` returns `{"sarvam":true,"llm":true,"vision":true}`.
4. [ ] Say `"I'm stuck"` during any guide step and confirm **Share a screenshot** appears inside the bottom sheet, uploads a small PNG/JPG, and jumps to the matched step without saving the image.

---

## 7. Deploy to Vercel

1. [ ] Push your finalized branch (`main`) to your **Public** GitHub repository.
2. [ ] Log into [https://vercel.com/new](https://vercel.com/new) -> **Import** the `BharatByte` repository.
3. [ ] Framework Preset will auto-detect **Next.js** (keep Build Command `npm run build`, Output Directory default; Note: Vercel hosts Next.js Route Handlers natively even with `output: "standalone"` in `next.config.ts`).
4. [ ] Under **Environment Variables**:
   - **For keyless submission:** Leave empty (zero variables needed).
   - **For enhanced deployment:** Add `SARVAM_API_KEY`, `LLM_PROVIDER`, and `LLM_API_KEY` across **Production** and **Preview**.
5. [ ] Click **Deploy** and wait for the production URL (`https://<your-project>.vercel.app`).
6. [ ] Open `/api/health` (`{"ok":true}`), `/api/status` (check booleans match your setup), `/` (desktop + mobile phone), and `/pilot` on the deployed URL.
7. [ ] Update the live demo URL in `README.md` if you want judges to click the hosted link directly.

---

## 8. Before Submission Checklist

Verify every box below before submitting the hackathon form:

- [ ] **Fix & commit open Problems Found** (Section 1: `applyLanguage` active guide lookup, Hindi `"बताने"` safety verb, generated demo WAVs if shipping offline audio, final `git push`).
- [ ] **Public repo check in Incognito:** Open your GitHub repo URL in a Chrome **Incognito** window (signed out) and confirm code, `README.md`, and green CI badge are visible.
- [ ] **Confirm zero secrets in repo & git history:** Run both commands and confirm zero real keys appear:
  ```bash
  git grep -n -E "(sk-ant-|AIzaSy|SARVAM_API_KEY=.+|LLM_API_KEY=.+|sk-[A-Za-z0-9]{20,})" -- ':!.env.example'
  git log --all -E -G "sk-ant-|AIzaSy|SARVAM_API_KEY=[A-Za-z0-9_-]{10,}|LLM_API_KEY=[A-Za-z0-9_-]{10,}" --oneline
  ```
  *(Only `docker-compose.yml` empty `${VAR:-}` defaults should match `git grep`, and `git log` should return empty output.)*
- [ ] **Fresh clone Docker test with NO `.env`:** Clone into a temp folder on a machine with Docker Engine running, ensure no `.env` exists, run `docker compose up --build`, and verify `http://localhost:3000` loads cleanly and plays Demo mode + Swiggy/WhatsApp/Uber flows.
- [ ] **Live Vercel link tested on a real smartphone:** Open the deployed URL in Chrome on an actual mobile phone; verify layout fits width cleanly, transcript sits below phone frame, buttons are >= 56px easy to tap, and mic permission / fallback bar works.
- [ ] **YouTube unlisted demo link tested in Incognito:** Open the demo video URL in an Incognito browser window (no Google sign-in) and verify audio, screen legibility, and captions play cleanly from start to finish.
- [ ] **Pilot protocol & sheet tested (if submitting user study numbers):** Follow `docs/pilot-protocol.md` with at least one tester, verify `/pilot` Export CSV works, and fill real voice numbers in `eval/voice-sheet.md` + `README.md` (if tested).
- [ ] **Presentation deck PDF:** Export pitch deck as PDF, verify all links (GitHub public URL, live Vercel URL, YouTube unlisted URL) are clickable inside the PDF, and confirm file size is within the submission portal limit.
- [ ] **Wispr Flow email check:** Confirm the Wispr Flow desktop/mobile account used was signed in with the same email registered for the hackathon.

---

## 9. Feature Status Table

| Feature | Implemented | Works without keys | Needs manual setup | Evidence (files) |
| :--- | :--- | :--- | :--- | :--- |
| **Swiggy guide** (4 steps) | **yes** | **yes** | Native speaker Tamil/Hindi review; label check vs real Swiggy app | `guides/swiggy_change_address.json`, `components/screens/SwiggyHome.tsx`, `AddressList.tsx`, `AddressForm.tsx`, `Saved.tsx` |
| **WhatsApp guide** (4 steps) | **yes** | **yes** | Native speaker review; verify `"Video"` / `"Allow"` labels vs real WhatsApp | `guides/whatsapp_video_call.json`, `components/screens/WaChats.tsx`, `WaChat.tsx`, `WaPermission.tsx`, `WaCalling.tsx` |
| **Uber guide** (4 steps) | **yes** | **yes** | Native speaker review; verify `"Confirm"` label vs real Uber app | `guides/uber_book_ride.json`, `components/screens/UberHome.tsx`, `UberSearch.tsx`, `UberRides.tsx`, `UberBooked.tsx` |
| **Multi-app routing** | **yes** | **yes** | None (note `applyLanguage` bug in Section 1) | `lib/router.ts`, `lib/guides.ts`, `lib/engine.ts`, `tests/router.test.ts` |
| **Sarvam STT / TTS** | **yes** (verified via mocks) | **no** (auto-falls back to browser voice) | Obtain `SARVAM_API_KEY`; live-test `bulbul:v3` speakers (`kavitha`) & WebM audio | `app/api/stt/route.ts`, `app/api/tts/route.ts`, `lib/recorder.ts`, `lib/speech.ts`, `lib/ttsCache.ts`, `tests/api.test.ts`, `tests/speech.test.ts` |
| **Pre-generated demo audio** | **partial** (code & manifest file present, WAVs not yet generated) | **yes** once committed (currently falls back to TTS) | Run `npm run demo:audio` with `SARVAM_API_KEY` and commit `public/demo/audio/` | `scripts/generate-demo-audio.ts`, `lib/demoAudio.ts`, `lib/demo.ts`, `public/demo/audio/manifest.json`, `tests/demoAudio.test.ts` |
| **LLM interpretation** | **yes** (verified via mocks) | **yes** (rules handle core flows; LLM only assists unknowns) | Set `LLM_PROVIDER` (`gemini`/`anthropic`) + `LLM_API_KEY`; live-test provider | `app/api/interpret/route.ts`, `lib/interpretSchema.ts`, `lib/interpretClient.ts`, `lib/engine.ts`, `tests/interpret.test.tsx` |
| **Screenshot reading** | **yes** (verified via mocks) | **no** (hidden when `llm` / `vision` false) | Set `LLM_PROVIDER` (`gemini`/`anthropic`) + `LLM_API_KEY` | `app/api/vision/route.ts`, `components/BottomSheet.tsx`, `app/page.tsx`, `tests/vision.test.tsx` |
| **Safety rules** | **partial** (95.8% eval recall; misses Hindi `"बताने"`) | **yes** | Add missing Hindi infinitive verb cue (`Section 1 #3`); review copy | `lib/safety.ts`, `components/SafetyCard.tsx`, `eval/results.md`, `tests/safety.test.ts` |
| **OTP / PIN redaction** | **yes** | **yes** | None | `lib/redact.ts`, `app/api/stt/route.ts`, `app/api/interpret/route.ts`, `app/api/vision/route.ts`, `tests/redact.test.ts` |
| **Family hand-off** | **yes** | **yes** | Enter a real family contact name, WhatsApp number, and consent in Onboarding/Settings | `components/FamilyHandoff.tsx`, `lib/prefs.ts`, `tests/remainingScreens.test.tsx` |
| **Onboarding** | **yes** | **yes** | Review copy with native speakers | `components/Onboarding.tsx`, `app/page.tsx` |
| **Settings** | **yes** | **yes** | None | `components/Settings.tsx`, `lib/prefs.ts` |
| **Pilot mode & CSV export** | **yes** | **yes** | Conduct live elder test following `docs/pilot-protocol.md` and check CSV in Excel/Sheets | `lib/pilot.ts`, `components/PilotConsent.tsx`, `app/pilot/page.tsx`, `docs/pilot-protocol.md`, `tests/pilot.test.tsx` |
| **Evaluation harness** | **partial** (text eval done; voice sheet `TBD`) | **yes** | Conduct manual voice testing & fill `eval/voice-sheet.md` + `README.md` | `eval/phrases.json`, `eval/run-eval.ts`, `eval/results.md`, `eval/voice-sheet.md`, `tests/eval.test.ts` |
| **CI workflow** | **yes** (requires GitHub push to run) | **yes** | Push to public GitHub repo & confirm green Actions run + README badge | `.github/workflows/ci.yml`, `README.md` |
| **Docker support** | **yes** (`docker compose config` & `next build` passed; live container run blocked by stopped local Docker daemon) | **yes** | Start Docker Desktop & run `docker compose up --build` on a fresh clone with no `.env` | `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `next.config.ts`, `app/api/health/route.ts` |
