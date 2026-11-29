/**
 * Unit tests for multi-guide routing (lib/router.ts), ambiguous prompts,
 * active-guide-only screen recovery, and full happy paths for WhatsApp and Uber.
 */
import { describe, expect, it } from "vitest";
import { createInitialState, handleUtterance } from "@/lib/engine";
import { detectGuide } from "@/lib/router";

describe("detectGuide router", () => {
  it("routes at least 5 phrases per app across Tamil, Hindi, and English", () => {
    const swiggyPhrases = [
      "change address",
      "new address",
      "address maathanum",
      "முகவரி மாற்ற வேண்டும்",
      "पता बदलना है",
    ];
    for (const phrase of swiggyPhrases) {
      const matches = detectGuide(phrase);
      expect(matches[0]?.guide.guide_id).toBe("swiggy_change_address");
    }

    const whatsappPhrases = [
      "video call",
      "video call pannanum",
      "வீடியோ கால் செய்யணும்",
      "वीडियो कॉल करना है",
      "whatsapp call",
    ];
    for (const phrase of whatsappPhrases) {
      const matches = detectGuide(phrase);
      expect(matches[0]?.guide.guide_id).toBe("whatsapp_video_call");
    }

    const uberPhrases = [
      "book a cab",
      "auto book pannanum",
      "ஆட்டோ புக் பண்ணனும்",
      "कैब बुक करनी है",
      "book an uber",
    ];
    for (const phrase of uberPhrases) {
      const matches = detectGuide(phrase);
      expect(matches[0]?.guide.guide_id).toBe("uber_book_ride");
    }
  });

  it("returns an either-or clarify reply when two guides match closely, and lists all 3 when none match", () => {
    const ambiguous = handleUtterance(
      createInitialState("en"),
      "Do I change my address or book an Uber?",
      0.95
    );
    expect(ambiguous.state.mode).toBe("idle");
    expect(ambiguous.reply.kind).toBe("clarify");
    expect(ambiguous.reply.text).toMatch(/Swiggy address/i);
    expect(ambiguous.reply.text).toMatch(/Uber/i);

    const none = handleUtterance(
      createInitialState("en"),
      "Play some music please",
      0.95
    );
    expect(none.state.mode).toBe("idle");
    expect(none.reply.kind).toBe("clarify");
    expect(none.reply.text).toBe(
      "I can help with Swiggy address, WhatsApp video call or booking an Uber. Which one?"
    );
  });

  it("completes the full happy path for WhatsApp video call and scopes screen recovery to WhatsApp", () => {
    const s1 = handleUtterance(
      createInitialState("en"),
      "I want to make a video call",
      0.95
    );
    expect(s1.state.mode).toBe("guiding");
    expect(s1.state.guideId).toBe("whatsapp_video_call");
    expect(s1.screen).toBe("wa_chats");
    expect(s1.highlightTarget).toBe("chat_row_amma");

    // Screen recovery only searches WhatsApp steps (should not match Swiggy's "Saved addresses")
    const stuck = handleUtterance(s1.state, "i'm stuck", 0.95);
    const swiggyWords = handleUtterance(
      stuck.state,
      "Saved addresses Add address",
      0.95
    );
    expect(swiggyWords.state.mismatchCount).toBe(1);

    // Describing WhatsApp permission screen jumps to step_03
    const waScreen = handleUtterance(
      swiggyWords.state,
      "Allow Camera and Microphone",
      0.95
    );
    expect(waScreen.state.stepIndex).toBe(2);
    expect(waScreen.screen).toBe("wa_permission");
    expect(waScreen.highlightTarget).toBe("allow_btn");

    const s4 = handleUtterance(waScreen.state, "done", 0.95);
    expect(s4.state.stepIndex).toBe(3);
    expect(s4.screen).toBe("wa_calling");
    expect(s4.highlightTarget).toBeNull();

    const done = handleUtterance(s4.state, "done", 0.95);
    expect(done.state.mode).toBe("done");
    expect(done.reply.kind).toBe("success");
    expect(done.screen).toBe("wa_calling");
  });

  it("completes the full happy path for booking an Uber ride", () => {
    const s1 = handleUtterance(
      createInitialState("en"),
      "I need to book a cab on Uber",
      0.95
    );
    expect(s1.state.guideId).toBe("uber_book_ride");
    expect(s1.screen).toBe("uber_home");
    expect(s1.highlightTarget).toBe("where_to");

    const s2 = handleUtterance(s1.state, "done", 0.95);
    expect(s2.screen).toBe("uber_search");
    expect(s2.highlightTarget).toBe("destination_result");

    const s3 = handleUtterance(s2.state, "done", 0.95);
    expect(s3.screen).toBe("uber_rides");
    expect(s3.highlightTarget).toBe("ride_auto");

    const s4 = handleUtterance(s3.state, "done", 0.95);
    expect(s4.screen).toBe("uber_rides");
    expect(s4.highlightTarget).toBe("confirm_btn");

    const done = handleUtterance(s4.state, "done", 0.95);
    expect(done.state.mode).toBe("done");
    expect(done.reply.kind).toBe("success");
    expect(done.screen).toBe("uber_booked");
  });
});
