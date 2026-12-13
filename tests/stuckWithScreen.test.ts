/**
 * Unit tests for stuck-with-screen recovery and immediate Tamil/Devanagari script language switching.
 */
import { describe, expect, it } from "vitest";
import { createInitialState, handleUtterance } from "@/lib/engine";

describe("Stuck with screen keywords and script language switching", () => {
  it("matches address_list directly when user says stuck ('இல்ல') while naming Home and Work", () => {
    const step1 = handleUtterance(
      createInitialState("ta"),
      "Swiggy-la address maathanum, epdi?",
      0.95
    );
    expect(step1.state.mode).toBe("guiding");
    expect(step1.state.guideId).toBe("swiggy_change_address");

    const step2 = handleUtterance(step1.state, "ஆச்சு", 0.95);
    expect(step2.state.stepIndex).toBe(1);

    const recovered = handleUtterance(
      step2.state,
      "Add New Address இல்ல, Select your location Saved addresses தான் இருக்கு",
      0.95
    );
    expect(recovered.reply.kind).toBe("confirm");
    expect(recovered.state.mode).toBe("guiding");
    expect(recovered.state.stepIndex).toBe(1);
    expect(recovered.screen).toBe("address_list");
    expect(recovered.highlightTarget).toBe("add_address_btn");
  });

  it("still asks 'What do you see?' when only 1 keyword + 'illa' is spoken", () => {
    const step1 = handleUtterance(
      createInitialState("ta"),
      "Swiggy-la address maathanum, epdi?",
      0.95
    );
    const step2 = handleUtterance(step1.state, "ஆச்சு", 0.95);

    const stuckOnly = handleUtterance(step2.state, "Add New Address illa", 0.95);
    expect(stuckOnly.reply.kind).not.toBe("confirm");
    expect(stuckOnly.state.mode).toBe("awaiting_screen");
  });

  it("replies immediately on Devanagari script and Hinglish markers in idle mode without changing saved language", () => {
    const hindiRes = handleUtterance(
      createInitialState("en"),
      "मुझे ऑटो बुक करना है",
      0.95
    );
    expect(hindiRes.reply.lang).toBe("hi");
    expect(hindiRes.state.guideId).toBe("uber_book_ride");

    const mixedRes = handleUtterance(
      createInitialState("en"),
      "I want to change my Swiggy address, kaise karu?",
      0.95
    );
    expect(mixedRes.reply.lang).toBe("hi");
    expect(mixedRes.state.lang).toBe("en");
  });
});
