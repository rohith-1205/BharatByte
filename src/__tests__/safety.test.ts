/**
 * Unit tests for deterministic code-based scam & safety rules.
 */
import { describe, expect, it } from "vitest";
import { evaluateSafetyRules } from "@/lib/safety";

describe("evaluateSafetyRules", () => {
  it("flags OTP and PIN scams in English, Hindi, and Tamil", () => {
    expect(evaluateSafetyRules("Caller is asking for my OTP").isSafe).toBe(
      false
    );
    expect(evaluateSafetyRules("वे मुझसे ओटीपी मांग रहे हैं").isSafe).toBe(
      false
    );
    expect(evaluateSafetyRules("அவர்கள் ஓடிபி கேட்கிறார்கள்").isSafe).toBe(
      false
    );
  });

  it("flags screen-sharing and payment-for-address scams", () => {
    const anydesk = evaluateSafetyRules("Install AnyDesk support app");
    expect(anydesk.isSafe).toBe(false);
    expect(anydesk.ruleId).toBe("SCREEN_SHARE_SCAM");

    const qrPay = evaluateSafetyRules("Scan QR to update delivery address");
    expect(qrPay.isSafe).toBe(false);
    expect(qrPay.ruleId).toBe("PAYMENT_FOR_ADDRESS_SCAM");
  });

  it("flags simulated scam_popup screen immediately", () => {
    const res = evaluateSafetyRules("", "scam_popup");
    expect(res.isSafe).toBe(false);
    expect(res.ruleId).toBe("OTP_PIN_SCAM");
  });

  it("allows normal address-change phrases safely", () => {
    expect(evaluateSafetyRules("Address maathanum").isSafe).toBe(true);
    expect(evaluateSafetyRules("Next step please").isSafe).toBe(true);
  });
});
