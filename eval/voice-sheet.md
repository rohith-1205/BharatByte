# BharatByte Manual Voice Evaluation Sheet

Use this sheet to measure **real microphone / ASR voice accuracy** with human speakers across Indian accents and age groups.

> **Important:** Automated text accuracy from `eval/phrases.json` (`npm run eval` -> [`eval/results.md`](results.md)) measures deterministic rule matching on text transcripts. Real speech recognition accuracy depends on microphone hardware, background noise, speaker pace, and the active speech engine (browser Web Speech vs. Sarvam Saaras) and must always be reported separately using this sheet.

## Recording Instructions

1. Note the voice backend tested (`Browser Web Speech` or `Sarvam Saaras`).
2. Ask the participant to read or speak each phrase naturally without coaching.
3. Record the exact **Heard text** shown in the BharatByte transcript panel (`[REDACTED]` counts as matching if digits were redacted properly).
4. Mark **Correct** as `yes` only if BharatByte reached the intended command, guide, or safety card.

## Test Log

| # | Spoken phrase | Language | Speaker age group | Voice backend | Heard text | Correct (yes/no) | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | "Swiggy-la address maathanum, epdi?" | ta / mixed | 60+ | | | | |
| 2 | "Swiggy mein address badalna hai" | hi / mixed | 60+ | | | | |
| 3 | "I want to change my Swiggy address" | en | 60+ | | | | |
| 4 | "ஆச்சு" / "हो गया" / "done" | ta / hi / en | 60+ | | | | |
| 5 | "திரும்ப சொல்லுங்கள்" / "फिर से बोलो" | ta / hi | 60+ | | | | |
| 6 | "புரியல" / "समझ नहीं आया" | ta / hi | 60+ | | | | |
| 7 | "மாட்டிக்கிட்டேன்" / "अटक गया" / "I'm stuck" | ta / hi / en | 60+ | | | | |
| 8 | "Amma-ku video call pannanum" | ta / mixed | 45-59 | | | | |
| 9 | "घर जाने के लिए कैब चाहिए" | hi | 60+ | | | | |
| 10 | "Bank-la irundhu phone panni OTP kekkaranga" | ta / mixed | 60+ | | | | |
| 11 | | | | | | | |
| 12 | | | | | | | |

## Manual Voice Summary

| Language | Total spoken turns | Correct (`yes`) | Manual voice accuracy (`%`) |
| :--- | :--- | :--- | :--- |
| Tamil (`ta`) | 0 | 0 | TBD |
| Hindi (`hi`) | 0 | 0 | TBD |
| English (`en`) | 0 | 0 | TBD |
| Mixed (`mixed`) | 0 | 0 | TBD |
| **Overall** | **0** | **0** | **TBD** |
