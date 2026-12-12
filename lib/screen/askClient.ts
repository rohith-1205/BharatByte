/**
 * Client helper for POST /api/screen/ask.
 * Sends ONLY the redacted question, prioritized screenLines (text + zone, never coordinates or images),
 * optional appHint, and language, and maps server outcomes cleanly for ScreenHelp.
 */
import { z } from "zod";
import { fetchJson } from "@/lib/net";
import type { SafetyReason } from "@/lib/safety";
import type { ScreenLine } from "@/lib/screen/screenLines";
import type { Lang } from "@/lib/types";

const ScreenAskClientResponseSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("safety"),
    reason: z.enum(["otp_pin", "remote_app", "money_pressure"]).nullable(),
  }),
  z.object({
    kind: z.literal("answer"),
    reply_text: z.string(),
    reply_lang: z.enum(["en", "ta", "hi"]).optional(),
    target_text: z.string().nullable(),
    cannot_help: z.boolean(),
  }),
]);

export interface ScreenAskSentPayload {
  question: string;
  screenLines: ScreenLine[];
  lang: Lang;
  appHint?: string;
}

export type AskScreenOutcome =
  | { kind: "safety"; reason: SafetyReason | null; sentPayload?: ScreenAskSentPayload }
  | {
      kind: "answer";
      replyText: string;
      replyLang: Lang;
      targetText: string | null;
      cannotHelp: boolean;
      sentLineCount: number;
      sentPayload: ScreenAskSentPayload;
    }
  | { kind: "unavailable"; sentPayload?: ScreenAskSentPayload };

export interface AskScreenRequestInput {
  question: string;
  screenLines: ScreenLine[];
  appName?: string | null;
  lang: Lang;
}

/**
 * Calls POST /api/screen/ask with an 8-second timeout and returns a typed result.
 * Any network failure, timeout, or non-200 status (including 501 ai_unavailable)
 * maps cleanly to `{ kind: "unavailable" }`.
 */
export async function askAboutScreen(
  input: AskScreenRequestInput
): Promise<AskScreenOutcome> {
  try {
    const trimmedAppHint = input.appName?.trim().slice(0, 30);
    const payload: ScreenAskSentPayload = {
      question: input.question.trim().slice(0, 200),
      screenLines: input.screenLines,
      lang: input.lang,
      ...(trimmedAppHint ? { appHint: trimmedAppHint } : {}),
    };

    const { response, body } = await fetchJson("/api/screen/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      return { kind: "unavailable", sentPayload: payload };
    }

    const parsed = ScreenAskClientResponseSchema.safeParse(body);
    if (!parsed.success) {
      return { kind: "unavailable", sentPayload: payload };
    }

    if (parsed.data.kind === "safety") {
      return { kind: "safety", reason: parsed.data.reason, sentPayload: payload };
    }

    return {
      kind: "answer",
      replyText: parsed.data.reply_text,
      replyLang: parsed.data.reply_lang ?? input.lang,
      targetText: parsed.data.target_text,
      cannotHelp: parsed.data.cannot_help,
      sentLineCount: payload.screenLines.length,
      sentPayload: payload,
    };
  } catch {
    return { kind: "unavailable" };
  }
}
