/**
 * Unit tests for rule-based multilingual intent matching.
 */
import { describe, expect, it } from "vitest";
import { matchVoiceInput } from "@/lib/matcher";

describe("matchVoiceInput", () => {
  it("matches Tamil, Hindi, and English flow intents without API keys", () => {
    expect(matchVoiceInput("Address maathanum").intent).toBe("start_flow");
    expect(matchVoiceInput("पता बदलना है").intent).toBe("start_flow");
    expect(matchVoiceInput("Ho gaya next").intent).toBe("next_step");
    expect(matchVoiceInput("Screen alag hai").intent).toBe("screen_different");
    expect(matchVoiceInput("Popup aa gaya").intent).toBe("recover_popup");
    expect(matchVoiceInput("Tell daughter on WhatsApp").intent).toBe(
      "draft_whatsapp"
    );
  });

  it("extracts spoken address cue when provided", () => {
    const res = matchVoiceInput("New address is 22 Gandhi Road Adyar");
    expect(res.intent).toBe("set_address");
    expect(res.extractedAddress).toBe("22 Gandhi Road Adyar");
  });
});
