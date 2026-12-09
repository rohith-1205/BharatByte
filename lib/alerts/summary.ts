/**
 * Pure English alert summary builder constructed strictly from fixed guide data,
 * safety reason enums, and the elder's saved display name. The one exception is a
 * "teach" alert, which quotes the elder's request text AFTER the server has
 * redacted, trimmed (80 chars) and safety-checked it.
 */
import type { AlertKind } from "@/lib/contracts/alert";
import { getGuideById, getStep } from "@/lib/guides";
import type { SafetyReason } from "@/lib/safety";

export interface AlertSummaryInput {
  elderName: string;
  kind: AlertKind;
  reason?: SafetyReason | null;
  guideId?: string | null;
  stepId?: string | null;
  /** Already-cleaned request text (teach alerts only). */
  requestText?: string | null;
}

export interface AlertSummaryResult {
  summary: string;
  guideId: string | null;
  stepId: string | null;
}

/**
 * Resolves known guide/step metadata and formats a safe plain-English summary
 * using only fixed templates. Unknown guideId or stepId values are ignored cleanly.
 */
export function buildAlertSummary(input: AlertSummaryInput): AlertSummaryResult {
  const elder = input.elderName.trim() || "Your parent";
  const guide = input.guideId ? getGuideById(input.guideId) : undefined;
  const step = guide && input.stepId ? getStep(guide, input.stepId) : undefined;

  const safeGuideId = guide?.guide_id ?? null;
  const safeStepId = step?.step_id ?? null;

  // Teach alert: '<Elder> wants to learn: "<request text>"'
  if (input.kind === "teach") {
    const wanted = input.requestText?.trim() || "a new task";
    return {
      summary: `${elder} wants to learn: "${wanted}"`,
      guideId: null,
      stepId: null,
    };
  }

  if (input.kind === "scam") {
    if (input.reason === "otp_pin") {
      return {
        summary: `${elder} was asked for an OTP or PIN. BharatByte warned them not to share it.`,
        guideId: safeGuideId,
        stepId: safeStepId,
      };
    }
    if (input.reason === "remote_app") {
      return {
        summary: `${elder} was asked to install a screen-sharing app. BharatByte warned them not to.`,
        guideId: safeGuideId,
        stepId: safeStepId,
      };
    }
    if (input.reason === "money_pressure") {
      return {
        summary: `${elder} was pressured to send money urgently. BharatByte warned them.`,
        guideId: safeGuideId,
        stepId: safeStepId,
      };
    }
    return {
      summary: `${elder} may be talking to a scammer. BharatByte warned them.`,
      guideId: safeGuideId,
      stepId: safeStepId,
    };
  }

  if (guide && step) {
    const stepIndex = guide.steps.findIndex((s) => s.step_id === step.step_id);
    const stepNumber = stepIndex >= 0 ? stepIndex + 1 : 1;
    const totalSteps = guide.steps.length;
    if (guide.source === "family") {
      const appLabel = guide.app_name ?? guide.app_id;
      const guideLang = guide.languages?.[0] ?? "en";
      const taskLabel = guide.title[guideLang] ?? guide.title.en;
      const stepLabel = step.simple_text[guideLang] ?? step.simple_text.en;
      return {
        summary: `${elder} needs help with "${taskLabel}" on ${appLabel}, step ${stepNumber} of ${totalSteps}: ${stepLabel}`,
        guideId: safeGuideId,
        stepId: safeStepId,
      };
    }
    return {
      summary: `${elder} needs help with "${guide.title.en}", step ${stepNumber} of ${totalSteps}: ${step.simple_text.en}`,
      guideId: safeGuideId,
      stepId: safeStepId,
    };
  }

  return {
    summary: `${elder} asked for help.`,
    guideId: safeGuideId,
    stepId: safeStepId,
  };
}
