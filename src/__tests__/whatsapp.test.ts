/**
 * Unit tests for WhatsApp family message drafter and number redaction.
 */
import { describe, expect, it } from "vitest";
import { buildWhatsAppFamilyDraft } from "@/lib/whatsapp";

describe("buildWhatsAppFamilyDraft", () => {
  it("creates localized address-updated drafts with wa.me URL", () => {
    const en = buildWhatsAppFamilyDraft({
      language: "en",
      reason: "address_updated",
      addressLabel: "Daughter's House, Adyar",
    });
    expect(en.message).toContain("Daughter's House, Adyar");
    expect(en.waLink.startsWith("https://wa.me/?text=")).toBe(true);

    const ta = buildWhatsAppFamilyDraft({
      language: "ta",
      reason: "scam_alert",
    });
    expect(ta.message).toContain("OTP");
  });

  it("redacts 4-8 digit numbers before including address label in draft", () => {
    const draft = buildWhatsAppFamilyDraft({
      language: "hi",
      reason: "address_updated",
      addressLabel: "Adyar 600020",
    });
    expect(draft.hadRedaction).toBe(true);
    expect(draft.message).not.toContain("600020");
    expect(draft.message).toContain("[REDACTED-NUMBER]");
  });
});
