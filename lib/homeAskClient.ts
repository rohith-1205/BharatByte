/** Client contract and Send-gated caller for optional text-only Home AI answers. */
import { z } from "zod";
import { fetchJson } from "@/lib/net";
import type { SafetyReason } from "@/lib/safety";
import type { Lang } from "@/lib/types";

const ResponseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("safety"), reason: z.enum(["otp_pin", "remote_app", "money_pressure"]).nullable() }),
  z.object({ kind: z.literal("answer"), reply_text: z.string(), reply_lang: z.enum(["en", "ta", "hi"]), cannot_help: z.boolean(), suggested_guide_id: z.string().nullable() }),
]);

export interface HomeAskPair { question: string; answer: string }
export type HomeAskOutcome =
  | { kind: "safety"; reason: SafetyReason | null }
  | { kind: "answer"; replyText: string; replyLang: Lang; cannotHelp: boolean; suggestedGuideId: string | null }
  | { kind: "unavailable" };

/** Sends only after explicit user action; POST writes never retry. */
export async function askHomeAi(input: { question: string; history: HomeAskPair[]; lang: Lang }): Promise<HomeAskOutcome> {
  try {
    const { response, body } = await fetchJson("/api/home/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, history: input.history.slice(-3) }),
    });
    if (!response.ok) return { kind: "unavailable" };
    const parsed = ResponseSchema.safeParse(body);
    if (!parsed.success) return { kind: "unavailable" };
    if (parsed.data.kind === "safety") return { kind: "safety", reason: parsed.data.reason };
    return {
      kind: "answer",
      replyText: parsed.data.reply_text,
      replyLang: parsed.data.reply_lang,
      cannotHelp: parsed.data.cannot_help,
      suggestedGuideId: parsed.data.suggested_guide_id,
    };
  } catch {
    return { kind: "unavailable" };
  }
}
