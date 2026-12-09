# BharatByte Shared Contracts

All request, response, and guide schemas live in [`lib/contracts/`](../lib/contracts/index.ts) as Zod v4 schemas so the elder app, family app, and backend validate the exact same shapes.

## 1. Guide v2 (`lib/contracts/guide.ts`)

Backward compatible with the 3 official JSON guides (`source: "official"`, `languages: ["en", "ta", "hi"]`), while enforcing stricter single-language rules for family guides (`source: "family"`, 1 language, 1–8 steps, `target_words` on every step).

```json
{
  "app_id": "gpay",
  "guide_id": "family_gpay_eb_bill",
  "guide_version": "2.0",
  "source": "family",
  "languages": ["ta"],
  "family_id": "fam_01",
  "elder_id": "elder_01",
  "title": { "ta": "மின்சார கட்டணம் செலுத்துவது எப்படி" },
  "start_phrases": ["eb bill"],
  "steps": [
    {
      "step_id": "step_01",
      "screen": "custom",
      "target": "bills_btn",
      "target_words": ["Bills & recharges"],
      "instruction_text": { "ta": "'Bills & recharges' என்பதைத் தட்டுங்கள்." },
      "simple_text": { "ta": "'Bills & recharges' தட்டவும்." },
      "expected_screen_keywords": ["Bills"],
      "completion_signal": "user_says_done",
      "next_step": null
    }
  ]
}
```

## 2. Pairing (`lib/contracts/pairing.ts`)

Links a family member to an elder's device using an expiring QR payload or a 3-word hyphenated code containing lowercase letters only (never digits, so privacy redaction never alters it).

```json
{
  "wordCode": "mango-river-cloud",
  "qrPayload": "bharatbyte://pair/mango-river-cloud",
  "expiresAt": "2026-12-08T14:15:00Z"
}
```

`PairClaimRequest` sends `{ "wordCode": "mango-river-cloud" }` and receives `PairClaimResponse`:

```json
{
  "elderName": "Amma",
  "language": "ta"
}
```

## 3. Alerts (`lib/contracts/alert.ts`)

Used when the elder taps Family Help, triggers the scam protection card, or asks the family to teach an unknown task (`kind` is `"help"`, `"scam"` or `"teach"`).

A `"teach"` alert must carry `requestText` (1-80 characters); every other kind must not. The server redacts it again (`lib/teachRequest.ts`), refuses it if it matches a `lib/safety.ts` rule, and builds the summary `<Elder> wants to learn: "<request text>"`. The same elder sign-in, ownership, 6/min rate limit and 60-second duplicate rule (same request text) apply.

```json
{
  "kind": "teach",
  "requestText": "check train timings for [REDACTED]"
}
```

`AlertCreate`:

```json
{
  "kind": "scam",
  "guideId": "swiggy_change_address",
  "stepId": "step_02"
}
```

`AlertView`:

```json
{
  "id": "alert_123",
  "elderName": "Amma",
  "kind": "scam",
  "summary": "Stopped a possible OTP + remote-app scam while helping.",
  "createdAt": "2026-12-08T14:05:00Z",
  "seen": false
}
```

`AlertView` may also include `elderId`, and `requestText` on teach alerts (both optional).

## 4. Screen OCR Match (`lib/contracts/screen.ts`)

Returned by the on-device OCR target matcher after 4–8 digit numbers have been blacked out on the phone.

```json
{
  "status": "found",
  "box": { "x": 120, "y": 840, "width": 260, "height": 64 },
  "confidence": 91,
  "blackedOutCount": 1,
  "ms": 480
}
```

## 5. Family Teach Draft (`lib/contracts/teach.ts`)

Submits plain-language steps (`1` to `8`) from a family member and returns a drafted `GuideV2` plus safety check results.

`TeachRequest`:

```json
{
  "elderId": "elder_01",
  "language": "hi",
  "app": "PhonePe",
  "task": "Check bank balance",
  "steps": ["Open PhonePe", "Tap Check Balance"]
}
```

`TeachResponse`:

```json
{
  "draft": {
    "app_id": "phonepe",
    "guide_id": "family_phonepe_balance",
    "guide_version": "2.0",
    "source": "family",
    "languages": ["hi"],
    "title": { "hi": "बैंक बैलेंस जांचें" },
    "start_phrases": ["balance"],
    "steps": [
      {
        "step_id": "step_01",
        "screen": "custom",
        "target": "check_balance",
        "target_words": ["Check Balance"],
        "instruction_text": { "hi": "'Check Balance' दबाएँ।" },
        "simple_text": { "hi": "'Check Balance' दबाएँ।" },
        "expected_screen_keywords": ["Check Balance"],
        "completion_signal": "user_says_done",
        "next_step": null
      }
    ]
  },
  "safety": {
    "ok": true,
    "problems": []
  }
}
```

## 6. API Errors (`lib/contracts/errors.ts`)

Standard error envelope returned by all API routes. Supported `code` values: `unauthorized`, `forbidden`, `rate_limited`, `expired`, `unsafe_guide`, `not_configured`, `bad_request`.

```json
{
  "error": {
    "code": "unsafe_guide",
    "message": "Guides cannot instruct an elder to share an OTP or PIN."
  }
}
```
