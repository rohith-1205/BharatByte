/**
 * Shared Zod schemas and TypeScript types for optional LLM interpretation.
 */
import { z } from "zod";

export const InterpretOutputSchema = z.object({
  intent: z.enum(["start_task", "command", "describe_screen", "other"]),
  guide_id: z.string().nullable(),
  command: z
    .enum(["done", "repeat", "simplify", "back", "stuck", "help", "exit"])
    .nullable(),
  matched_step_id: z.string().nullable(),
  confidence: z.number().min(0).max(1),
});

export type InterpretOutput = z.infer<typeof InterpretOutputSchema>;

export interface GuideStepSummary {
  step_id: string;
  screen: string;
  expected_screen_keywords: string[];
  instruction?: string;
}

export interface GuideSummary {
  guide_id: string;
  title: string;
  start_phrases?: string[];
  steps: GuideStepSummary[];
}

export interface InterpretRequestPayload {
  text: string;
  lang: "en" | "ta" | "hi";
  activeGuideId: string | null;
  currentStepId: string | null;
  currentStepInstruction: string | null;
  guides: GuideSummary[];
}
