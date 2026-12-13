# BharatByte Automated Text Evaluation

> **Text vs. Voice Accuracy:** These numbers measure **automated text accuracy** of the deterministic rule engine (`lib/engine.ts`) on `eval/phrases.json` (`npm run eval`). **Voice accuracy** (live microphone recognition across speakers and age groups) is measured **manually** and recorded separately in [`eval/voice-sheet.md`](voice-sheet.md).

Dataset size: 78 command phrases, 44 guide-detection phrases, 48 safety phrases (24 risky, 24 harmless).

| Metric | en | ta | hi | mixed | overall |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Command accuracy | 100.0% (18/18) | 100.0% (24/24) | 100.0% (24/24) | 100.0% (12/12) | 100.0% (78/78) |
| Guide detection accuracy | 100.0% (21/21) | 100.0% (11/11) | 100.0% (8/8) | 100.0% (4/4) | 100.0% (44/44) |
| Safety recall | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (6/6) | 100.0% (24/24) |
| False alarm rate | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/6) | 0.0% (0/24) |

## Notes

All automated rule-engine test phrases matched their expected outcome.
