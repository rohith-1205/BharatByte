# BharatByte Acceptance Checklist (Finale)

Every item below must work. Each has an ID, the exact expected behaviour, and how it is proven.
"Auto" = must be covered by an automated test. "Phone" = also checked by hand on a real Android phone (listed in section M).

Rules that apply to every item:
- Do not change `lib/safety.ts` rules, `guides/*.json` or `eval/phrases.json` unless an item below says so.
- Screenshots never leave the phone. The elder's own words reach the server only after the elder taps Send on a preview.
- No secrets in code, tests, logs or responses.

---

## A. App shell, pages and installable app

| ID | Expected behaviour | Proof |
|---|---|---|
| A1 | `/` is the elder home: top bar (BharatByte logo, language picker, Settings, "For families" link to `/family`), one very large mic, the conversation area, and three quick buttons: "Show my screen", "Tell my family", "What can you help with?". No simulated phone. No demo text ("Kamala", "Demo mode", "Priya (demo)"). | Auto |
| A2 | On wide screens (lg+) `/` also shows the side panel ("How it works", "Safety" with a `tel:1930` link, "Languages", link "Try the practice screens") and the footer ("Team BharatByte", GitHub link). On narrow screens these are hidden. | Auto |
| A3 | `/practice` shows the heading "Practice screens", the subtitle "Simulated app screens for trying BharatByte safely. No real accounts are used.", the simulated phone, the floating helper bubble, and a link back to `/`. | Auto |
| A4 | Page titles: `/` "BharatByte", `/practice` "Practice screens - BharatByte", `/family` "BharatByte Family". | Auto |
| A5 | Manifest: name and short_name "BharatByte", `start_url` "/", `display` "standalone", theme and background colours, icons 192 and 512 plus maskable, and `share_target` = POST `/share-target`, multipart, file field `screenshot`, `image/*`. | Auto |
| A6 | Service worker (production only): precaches the app shell, the guides and `public/tesseract/`; `skipWaiting` and `clientsClaim` on; intercepts POST `/share-target`, stores the image in Cache Storage, redirects 303 to `/screen?shared=1`. There is no server route for `/share-target`. | Auto + Phone |
| A7 | After one online visit, `/` opens offline and official guides plus cached family guides still run. | Phone |
| A8 | Security headers on all routes: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: microphone=(self), camera=(), geolocation=()`. Mic, OCR worker and service worker still work. | Auto + Phone |
| A9 | `app/error.tsx`, `app/global-error.tsx` and `app/not-found.tsx` show a friendly message with a big "Back to home" button, in en/ta/hi. No blank screens anywhere. | Auto |
| A10 | `GET /api/health` returns `{ ok: true, db: "ok" | "down" | "not_configured" }` and never any URL, key or password. On failure the server logs only the error code and message. | Auto |
| A11 | `?debug=1` shows the speech debug panel and the `/screen` word list; without it neither appears. | Auto |

## B. Voice and language

| ID | Expected behaviour | Proof |
|---|---|---|
| B1 | Language picker with Tamil, Hindi and English; the choice is saved and all UI text and speech switch to it. When the language is not English, an English subtitle is shown under the instruction. | Auto |
| B2 | Idle prompt is generic in all three languages ("Tap the mic and tell me what you need help with.") and names no app. | Auto |
| B3 | Mic: tap -> clear listening state -> transcript shown -> processed. Uses Sarvam speech-to-text when the key is set, otherwise the browser; if Sarvam fails or times out it falls back to the browser automatically. Typed input is always available. | Auto + Phone |
| B4 | Voice output: Sarvam Bulbul with an in-memory cache when configured, otherwise the browser voice. The text is always shown on screen, even when no voice is available. | Auto |
| B5 | Leaving or hiding the page stops all speech and the mic immediately (stopAll). | Auto |
| B6 | Every 4-8 digit number (including spaced or hyphenated) is redacted in captions, transcripts and any text sent to a server. | Auto |
| B7 | Settings shows "Voice: Sarvam" or "Voice: browser" and switches to "browser" if Sarvam fails during the session. | Auto |

## C. Understanding and routing

| ID | Expected behaviour | Proof |
|---|---|---|
| C1 | Commands in en, ta, hi and mixed speech (repeat, done/next, back, stuck, simpler, help, stop and the rest of the command set) are understood. `npm run eval`: command accuracy 78/78. | Auto (eval) |
| C2 | The 3 official guides are detected from start phrases: 30/30 in the eval. Family guides are detected from their own start phrases. | Auto (eval) |
| C3 | Scam phrases are caught before anything else: 24/24 risky caught, 0/24 harmless flagged. A catch shows the SafetyCard with its reason, the `tel:1930` link and "Tell my family". | Auto (eval) |
| C4 | Unknown request -> "I don't know that task yet. I can help with these:" + one chip per loaded guide (official and family, family ones badged "From your family") + "Tell my family". Tapping a chip starts that guide. When paired, also "Ask my family to teach me". | Auto |
| C5 | The optional AI (interpret) is used only when the rules cannot decide, its reply is schema-validated, its use is labelled honestly ("AI assist"), and it never decides safety. | Auto |

## D. Guides

| ID | Expected behaviour | Proof |
|---|---|---|
| D1 | A guide runs one step at a time: "Step n of m", the instruction, the English subtitle, and Repeat / Done / Back / Help. "Done" advances exactly one step; "Back" goes back one. | Auto |
| D2 | Finishing: official guides on `/practice` end on their own final screens (Swiggy saved, WhatsApp calling, Uber booked). Family guides, and every guide on `/`, end on the generic completion card "Done! You finished '<task>' on <app>." in the guide's language. A family guide never shows "Address saved". | Auto |
| D3 | "Tell me what you see": the elder describes the screen, the matcher finds the step, ambiguous cases ask an either/or question, and it never guesses. | Auto |
| D4 | Family guides run in their own language, show "<App> · on your phone" and the calm "Open <app> on your phone and follow along" panel. | Auto |
| D5 | The active guide and step are remembered for 30 minutes (so a shared screenshot continues the right guide); broken localStorage never crashes the app. | Auto |

## E. Screen help (on-device)

| ID | Expected behaviour | Proof |
|---|---|---|
| E1 | Entry points: "Show my screen" (gallery picker) on `/` and on every guide step; Android Share -> BharatByte -> `/screen?shared=1`, which loads the image from Cache Storage and then deletes it. | Auto + Phone |
| E2 | OCR runs on the phone (tesseract.js in a Web Worker, files self-hosted in `public/tesseract/`, offline after the first load), shows "Reading your screen..." with progress, then the time taken. Images over 2400 px on the long side are scaled down first. | Auto + Phone |
| E3 | Every 4-8 digit number on the screenshot is painted black before anything is shown. | Auto |
| E4 | Matching (only the current and the next step are considered): current step's button found -> "You're on the right screen. Tap the circled button." with a ring, no advance; next step's button or screen words found -> "Well done, that step is finished.", advance exactly one step, ring the next button; neither, or more than one match, or confidence below 60 -> "This looks like a different screen." with "Tell me what you see", "Go back one step" and "Back to the guide". It never moves backwards and never skips a step. | Auto |
| E5 | No active guide -> "Which task do you need help with?" with one button per guide. | Auto |
| E6 | Privacy: no network request ever carries image data from screen help; `/api/vision` returns 404 unless `ALLOW_CLOUD_VISION` is exactly "true". | Auto |

## F. Family, pairing and security

| ID | Expected behaviour | Proof |
|---|---|---|
| F1 | `/family`: no family cookie -> "Set up your family" (name 1-60) -> Create; no database -> friendly "not switched on here" card; otherwise the dashboard with one card per parent and a badge: Not connected / Connected (with date) / Disconnected. | Auto |
| F2 | "Add a parent": name 1-40 characters and a language picker showing "தமிழ் (Tamil)", "हिंदी (Hindi)", "English". | Auto |
| F3 | Pairing screen: a QR code for `<origin>/connect?code=<three-words>`, the 3-word code in large letters and a 10:00 countdown. It shows "<name>'s phone is connected" within about 3 seconds of the elder connecting, even while the alerts inbox refreshes. At 0:00 it shows "This code has expired" and "Make a new code". Too many requests -> "Please wait a minute and try again." | Auto + Phone |
| F4 | `/connect` is trilingual before connecting; a code in the URL is prefilled; the 3 words can be typed with spaces or hyphens; success shows "You are connected to your family" in the returned language with "Open BharatByte"; expired, wrong and rate-limited codes show clear trilingual messages. | Auto + Phone |
| F5 | Elder home shows "Connected to <family name>" only while paired. | Auto |
| F6 | "Disconnect phone" (revoke): that phone immediately loses access (`/api/elder/me` -> 401) and its badge disappears. "Remove <name>" deletes the parent and everything linked (codes, alerts, guides). | Auto |
| F7 | Keys are 256-bit random values; only SHA-256 hashes are stored; cookies `bb_family` and `bb_elder` are HttpOnly, Secure, SameSite=Lax; raw keys appear only in Set-Cookie. | Auto |
| F8 | Every POST/PUT/PATCH/DELETE rejects a missing or foreign `Origin` (403) and non-JSON bodies (400). Every API response has `Cache-Control: no-store`. A family can never read or change another family's parents, codes, alerts or guides (404). | Auto |
| F9 | Pairing codes are 3 lowercase words (no digits), one-time, valid 10 minutes; a new code replaces the old one; claims are rate-limited (10 per minute per IP; 11th -> 429). | Auto |
| F10 | Without `DATABASE_URL`, every family endpoint returns 503 `not_configured` and the elder app works normally. | Auto |

## G. Alerts

| ID | Expected behaviour | Proof |
|---|---|---|
| G1 | Paired elder: "Tell my family" on the SafetyCard sends a scam alert with its reason; "Send to my family" in the hand-off sends a help alert with the guide and step. Both show "Your family has been told." in the elder's language. Nothing is ever sent without a tap. | Auto |
| G2 | Not paired -> the WhatsApp hand-off opens instead. A failed send -> "Couldn't reach your family." with "Try again" and "Send on WhatsApp". | Auto |
| G3 | Alert summaries are built only from templates and data (elder name, guide title, step, scam reason). The only free text ever stored is a teach request the elder previewed and sent (H8). | Auto |
| G4 | Family inbox on `/family`: newest first, unseen count badge, bold unseen cards. Polls every 3 seconds while visible and pauses when hidden. A new alert animates in, vibrates the phone, plays a soft chime and shows the unseen count in the tab title. "Got it" marks it seen. | Auto + Phone |
| G5 | Optional "Phone number (saved only on this device)" per parent; when set, alert cards show "Call <name>" (`tel:`). It is never sent to the server. | Auto |
| G6 | The same alert within 60 seconds is not duplicated; 6 alerts per minute per elder (7th -> 429); alerts older than 30 days are deleted. | Auto |

## H. Teach it once

| ID | Expected behaviour | Proof |
|---|---|---|
| H1 | "Teach <name> a task" on each connected parent: app name, task title, the parent's language shown and fixed, up to 5 "How might <name> ask for this?" phrases. | Auto |
| H2 | Steps: one large box for all steps with a mic and "Split into steps" (splits on new lines, numbers, "then", "apram/appuram", "phir"), or one box per step with its own mic; 1 to 8 steps; add and remove steps. Works with Wispr Flow dictation because it is a normal text box. | Auto |
| H3 | Button words: suggested per step as editable chips; never suggests action words (open, type, tap, press, select, scroll, pannunga, karo...); the app name only for step 1; quoted words kept. | Auto |
| H4 | "Check this guide" runs the server compile and the code safety check; each problem appears under its step with a plain reason (e.g. "Step 3 asks to share an OTP. BharatByte never asks for OTPs."); "Approve" stays disabled until the check passes. | Auto |
| H5 | The safety check rejects OTP/PIN/CVV/password/card/UPI PIN/KYC (en, ta, hi and mixed), payments and money transfers, AnyDesk/TeamViewer/QuickSupport/RustDesk/screen sharing, links, phone numbers, steps under 3 or over 200 characters, steps without button words, and more than 8 steps. It accepts a normal YouTube or WhatsApp guide. The server re-checks on every save (unsafe -> 422 `unsafe_guide`), even if the client skipped the check. | Auto |
| H6 | Optional AI ("Tidy up with AI" / "Draft steps with AI") appears only when LLM keys are set, is labelled "AI draft - check every step on the real app before approving", always goes through the safety check, and is never published without the family's Approve tap. Without keys the rule compiler works. | Auto |
| H7 | Preview: every step has a Play button that speaks it in the parent's language. Approve -> "<name> can now ask for '<task>'". Edit -> new version; "Restore previous version" -> that version becomes a new current version; Remove -> it disappears from the elder's phone. | Auto |
| H8 | Teach requests: an unknown request on a paired elder phone -> "Ask my family to teach me" -> preview "I'll send your family: '<redacted text, max 80 chars>'" -> Send -> family inbox card '<name> wants to learn: "<text>"' with "Teach this", which opens the teach screen with the task prefilled. A request that matches a safety rule shows the safety warning instead and can never become a teach request. Approving a guide from a teach alert marks it seen. | Auto |
| H9 | The elder phone fetches its family guides on load, when it becomes visible and every 60 seconds; caches them for offline use; clears them when unpaired. | Auto |

## I. Pilot mode

| ID | Expected behaviour | Proof |
|---|---|---|
| I1 | Settings -> Pilot mode -> consent screen (en/ta/hi) with the honest text: "Your voice is turned into text by a speech service. We don't keep any recording, and we don't write down your name. You can stop at any time." and "No real money, OTP or account is ever used." -> participant code (P1, P2...). | Auto |
| I2 | Automatic anonymous counters per session plus the "Observer notes" form (round, build, hints, finished alone, voice understood first try, scam warning understood, screenshot attempt 1 and 2, would use again 1-5, Rs 49 stated interest, short note with "No names or personal details"). Saved in localStorage only; no network calls. | Auto |
| I3 | `/pilot` shows every measure per round as "X of Y", unique participants per round and overall, the label "Exploratory pilot - small sample, not statistically representative", "stated interest" for the Rs 49 result, CSV export with every field, and Clear. | Auto |

## J. Settings and onboarding

| ID | Expected behaviour | Proof |
|---|---|---|
| J1 | First run: onboarding asks language, text size and an optional family WhatsApp contact with explicit consent; it can be skipped and never blocks the mic. | Auto |
| J2 | Settings: language, text size, voice status, family WhatsApp contact, "Connect to family" (to `/connect`), "I'm a family member" (to `/family`), Pilot mode. Changes save automatically. No demo toggle. | Auto |

## K. Reliability

| ID | Expected behaviour | Proof |
|---|---|---|
| K1 | All client API calls go through `fetchJson`: 8-second timeout; GET retries once after 1 second; POST/DELETE never retry, except `POST /api/alerts` once. | Auto |
| K2 | Any family or pairing action slower than 1.5 seconds shows "Connecting... this can take a few seconds" with a spinner. | Auto |
| K3 | `/`, `/family` and `/connect` call `/api/health` once in the background on load to wake the database. | Auto |
| K4 | Offline banner: "You're offline. Your guides still work; family features need internet." appears and disappears with the connection. | Auto |

## L. Build, run and security of the repository

| ID | Expected behaviour | Proof |
|---|---|---|
| L1 | `docker compose up --build` with no `.env`: starts the app and Postgres, runs migrations, `/api/health` shows `db: "ok"`, family features work at http://localhost:3000. | Manual (laptop) |
| L2 | `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run eval`, `npm run build` and `docker build` all pass; CI runs them on every push. | Auto |
| L3 | No `.env` file is tracked; `.env.example` documents every variable the code reads (one commented line each); no key, password or connection string exists anywhere in the repository. | Auto |

---

## M. Real-phone checks (done by hand on bharatbyte-gamma.vercel.app)

Use Android for M1-M2 (iPhone has no Share-to-app for web apps). Laptop = family, phone = Amma. Record Pass/Fail and a note.

| ID | What to do | Expected | Result |
|---|---|---|---|
| M1 | Android Chrome → Install app | Own icon; opens full-screen on "/" | |
| M2 | Screenshot Uber home → Share → BharatByte | Opens, reads it on the phone ("Read in X s"), nothing uploaded | |
| M3 | iPhone/Android: Show my screen → pick the Swiggy "Select your location" screenshot | Suggests "Continue 'Change Swiggy Delivery Address' from here?"; Start opens at step 2 with a ring on "Add New Address" | |
| M4 | Speak "Swiggy-la address maathanum" (Tamil) | Swiggy guide starts in Tamil, spoken in Tamil | |
| M5 | Speak "auto book pannanum" then "எப்படி food book செய்வது?" | First starts Uber; second gives "no guide yet" + "Ask my family to teach me" (never Uber) | |
| M6 | Show my screen → Swiggy cart screenshot → ask "payment eppadi pannanum" → Ask BharatByte AI → Send | Preview says "Not the picture", address shows "[address hidden]"; reply in Tamil, spoken in Tamil, ring on "Pay ₹…", amber payment note | |
| M7 | Same screen, ask in Hindi "payment kaise karna hai" | Reply in Hindi | |
| M8 | Notes screenshot "Share the OTP 482913 with our agent. Install AnyDesk." → ask anything | Safety card, OTP blacked out, no AI call | |
| M9 | In screen help say "வேலை முடிந்தது" / tap Close / phone Back | Screen help closes each way | |
| M10 | Speak "bank-la irundhu phone panni OTP kekkaranga" → Tell my family | Tamil warning; laptop shows the scam alert within ~3 s with "Call Amma" | |
| M11 | Laptop: log in, Add a parent "Amma" (Tamil) → phone: Connect with the 3-word code | Phone "Connected to <family>"; laptop shows Connected + last used | |
| M12 | Laptop: add contacts Son + Grandson; Amma's number with consent | Phone "My family" shows both with Call/WhatsApp; Call opens the dialer with the right number | |
| M13 | Phone: say "magan-ukku call pannu" | "Call <son>?" card; dials only after tapping Call | |
| M14 | Phone: Ask my family (teach) → laptop Teach it once (Tamil) → publish | Phone gets the guide within 60 s; every step shows + speaks in Tamil; completion card at the end | |
| M15 | Laptop: Disconnect phone → then Reconnect with a new code | Phone shows "Not connected" (contacts/guides gone) → after reconnect, taught guides are back | |
| M16 | Phone: My family → Disconnect from family | Laptop shows Disconnected | |
| M17 | Laptop: Sign out → log in again; Devices → sign out the other device | Login works; other device is signed out | |
| M18 | Airplane mode after one visit | App opens, offline banner, an official guide still runs | |
