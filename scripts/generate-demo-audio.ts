/**
 * Pre-generates demo reply audio files via Sarvam Bulbul TTS.
 * Run locally with SARVAM_API_KEY set:
 *   npx tsx scripts/generate-demo-audio.ts
 * Saves WAV files to public/demo/audio/<lang>/<hash>.wav and writes
 * public/demo/audio/manifest.json mapping hash -> public URL path.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEMO_SCENARIOS } from "../lib/demo";
import { demoAudioHash } from "../lib/demoAudio";
import { createInitialState, handleUtterance } from "../lib/engine";
import { ALL_GUIDES } from "../lib/guides";
import {
  MESSAGES,
  formatSafetyReply,
  formatScreenConfirmReply,
} from "../lib/messages";
import type { Lang } from "../lib/types";

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
const LANGS: Lang[] = ["ta", "hi", "en"];

const LANG_CODE_MAP: Record<Lang, string> = {
  en: "en-IN",
  ta: "ta-IN",
  hi: "hi-IN",
};

const SPEAKER_MAP: Record<Lang, string> = {
  ta: "kavitha",
  hi: "priya",
  en: "simran",
};

export interface DemoReplyLine {
  lang: Lang;
  text: string;
  hash: string;
}

/**
 * Collects every unique BharatByte reply line used across demo scenarios,
 * guide instructions, simple texts, screen confirmations, safety, success, and handoff.
 */
export function collectDemoReplyLines(): DemoReplyLine[] {
  const seen = new Map<string, DemoReplyLine>();

  const add = (lang: Lang, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const hash = demoAudioHash(trimmed, lang);
    if (!seen.has(hash)) {
      seen.set(hash, { lang, text: trimmed, hash });
    }
  };

  // 1. Replay every scripted demo scenario through handleUtterance
  for (const scenario of DEMO_SCENARIOS) {
    let state = createInitialState(scenario.lang);
    for (const utterance of scenario.utterances) {
      const result = handleUtterance(state, utterance.text, 1.0);
      state = result.state;
      add(result.reply.lang, result.reply.text);
    }
  }

  // 2. All guide instructions, simple texts, and screen confirmations across ta, hi, en
  for (const guide of ALL_GUIDES) {
    for (const step of guide.steps) {
      for (const lang of LANGS) {
        add(lang, step.instruction_text[lang]);
        add(lang, step.simple_text[lang]);
        add(
          lang,
          formatScreenConfirmReply(lang, step.screen, step.instruction_text[lang])
        );
      }
    }
  }

  // 3. Safety, success, handoff, stuck, and clarification messages in ta, hi, en
  for (const lang of LANGS) {
    add(lang, formatSafetyReply(lang, null));
    add(lang, formatSafetyReply(lang, "remote_app"));
    add(lang, formatSafetyReply(lang, "money_pressure"));
    add(lang, MESSAGES.successDone[lang]);
    add(lang, MESSAGES.handoffMessage[lang]);
    add(lang, MESSAGES.stuckPrompt[lang]);
    add(lang, MESSAGES.retryLowConfidence[lang]);
    add(lang, MESSAGES.idleClarifyAll[lang]);
    add(lang, MESSAGES.screenMismatchClarify[lang]);
    add(lang, MESSAGES.screenMismatchHandoff[lang]);
  }

  return Array.from(seen.values());
}

function readLocalEnvSarvamKey(rootDir: string): string | undefined {
  const direct = process.env.SARVAM_API_KEY?.trim();
  if (direct) return direct;

  for (const filename of [".env.local", ".env"]) {
    const envPath = path.join(rootDir, filename);
    if (!existsSync(envPath)) continue;
    const content = readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*SARVAM_API_KEY\s*=\s*(.+)\s*$/);
      if (match?.[1]) {
        const cleaned = match[1].replace(/^['"]|['"]$/g, "").trim();
        if (cleaned) return cleaned;
      }
    }
  }
  return undefined;
}

async function synthesizeToWav(
  text: string,
  lang: Lang,
  apiKey: string
): Promise<Buffer> {
  const response = await fetch(SARVAM_TTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": apiKey,
    },
    body: JSON.stringify({
      text,
      language_code: LANG_CODE_MAP[lang],
      model: "bulbul:v3",
      speaker: SPEAKER_MAP[lang],
      pace: 0.85,
      speech_sample_rate: 22050,
      output_audio_codec: "wav",
    }),
  });

  if (!response.ok) {
    throw new Error(`Sarvam TTS failed with status ${response.status}`);
  }

  const data = (await response.json()) as { audios?: string[] };
  const base64 = data.audios?.[0];
  if (!base64) {
    throw new Error("Sarvam TTS returned empty audio");
  }

  return Buffer.from(base64, "base64");
}

async function main() {
  const rootDir = process.cwd();
  const apiKey = readLocalEnvSarvamKey(rootDir);
  if (!apiKey) {
    console.error(
      "Error: SARVAM_API_KEY is not set. Set it in .env or environment to generate demo audio."
    );
    process.exit(1);
  }

  const lines = collectDemoReplyLines();
  const audioRoot = path.join(rootDir, "public", "demo", "audio");
  mkdirSync(audioRoot, { recursive: true });

  const manifest: Record<string, string> = {};

  for (const line of lines) {
    const langDir = path.join(audioRoot, line.lang);
    mkdirSync(langDir, { recursive: true });

    const filename = `${line.hash}.wav`;
    const filePath = path.join(langDir, filename);
    const publicPath = `/demo/audio/${line.lang}/${filename}`;

    if (!existsSync(filePath)) {
      const wavBuffer = await synthesizeToWav(line.text, line.lang, apiKey);
      writeFileSync(filePath, wavBuffer);
      console.log(`Generated ${publicPath}`);
    } else {
      console.log(`Skipped existing ${publicPath}`);
    }

    manifest[line.hash] = publicPath;
  }

  const manifestPath = path.join(audioRoot, "manifest.json");
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log(
    `Wrote ${Object.keys(manifest).length} entries to public/demo/audio/manifest.json`
  );
}

const isEntrypoint =
  typeof process !== "undefined" &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith("generate-demo-audio.ts");

if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
