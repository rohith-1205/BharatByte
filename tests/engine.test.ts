/**
 * Unit tests for BharatByte's pure conversation state machine (lib/engine.ts).
 */
import { describe, expect, it } from "vitest";
import { swiggyChangeAddressGuide } from "@/lib/guides";
import { createInitialState, handleUtterance } from "@/lib/engine";

describe("handleUtterance", () => {
  it("replies in detected utterance language without changing a different app preference", () => {
    const english = handleUtterance(createInitialState("ta"), "tell me a joke", 0.9, "en");
    expect(english.reply.lang).toBe("en");
    expect(english.state.lang).toBe("ta");

    const tamil = handleUtterance(createInitialState("en"), "எனக்கு உதவி வேண்டும்", 0.9, "ta");
    expect(tamil.reply.lang).toBe("ta");
    expect(tamil.state.lang).toBe("en");
  });

  it("completes the full happy path from idle through all 4 steps to done", () => {
    let state = createInitialState("en");

    // Idle clarify on unrelated speech
    const clarify = handleUtterance(state, "hello there", 0.9);
    expect(clarify.state.mode).toBe("idle");
    expect(clarify.reply.kind).toBe("clarify");
    expect(clarify.highlightTarget).toBeNull();

    // Start flow
    const s1 = handleUtterance(clarify.state, "I want to change address", 0.95);
    expect(s1.state.mode).toBe("guiding");
    expect(s1.state.stepIndex).toBe(0);
    expect(s1.reply.kind).toBe("instruction");
    expect(s1.screen).toBe("swiggy_home");
    expect(s1.highlightTarget).toBe("location_header");
    state = s1.state;

    // Step 1 -> 2 -> 3 -> 4 -> done
    const s2 = handleUtterance(state, "done", 0.95);
    expect(s2.state.stepIndex).toBe(1);
    expect(s2.screen).toBe("address_list");
    expect(s2.highlightTarget).toBe("add_address_btn");

    const s3 = handleUtterance(s2.state, "finished", 0.9);
    expect(s3.state.stepIndex).toBe(2);
    expect(s3.screen).toBe("address_form");
    expect(s3.highlightTarget).toBe("confirm_location_btn");

    const s4 = handleUtterance(s3.state, "ok done", 0.9);
    expect(s4.state.stepIndex).toBe(3);
    expect(s4.screen).toBe("address_form");
    expect(s4.highlightTarget).toBe("save_address_btn");

    const done = handleUtterance(s4.state, "done", 0.9);
    expect(done.state.mode).toBe("done");
    expect(done.reply.kind).toBe("success");
    expect(done.reply.text).toBe("Well done. You did it yourself.");
    expect(done.screen).toBe("saved");
    expect(done.highlightTarget).toBeNull();
  });

  it("supports repeat, simplify, and back commands (clamped at step 0)", () => {
    const start = handleUtterance(createInitialState("en"), "change address", 0.9);

    const repeated = handleUtterance(start.state, "say again", 0.9);
    expect(repeated.state.stepIndex).toBe(0);
    expect(repeated.reply.text).toBe(
      swiggyChangeAddressGuide.steps[0].instruction_text.en
    );

    const simplified = handleUtterance(repeated.state, "i don't understand", 0.9);
    expect(simplified.state.stepIndex).toBe(0);
    expect(simplified.reply.text).toBe(
      swiggyChangeAddressGuide.steps[0].simple_text.en
    );

    // Advance to step 1 then go back to 0, and verify back at 0 stays at 0
    const step2 = handleUtterance(simplified.state, "done", 0.9);
    expect(step2.state.stepIndex).toBe(1);

    const backTo0 = handleUtterance(step2.state, "go back", 0.9);
    expect(backTo0.state.stepIndex).toBe(0);
    expect(backTo0.highlightTarget).toBe("location_header");

    const stillAt0 = handleUtterance(backTo0.state, "previous", 0.9);
    expect(stillAt0.state.stepIndex).toBe(0);
  });

  it("handles stuck -> describe screen -> jump to matching step", () => {
    const start = handleUtterance(createInitialState("en"), "change address", 0.9);

    const stuck = handleUtterance(start.state, "i'm stuck", 0.9);
    expect(stuck.state.mode).toBe("awaiting_screen");
    expect(stuck.reply.kind).toBe("clarify");
    expect(stuck.reply.text).toContain("What do you see on the screen now?");

    const recovered = handleUtterance(
      stuck.state,
      "I see Select your location, Saved addresses and Add New Address",
      0.9
    );
    expect(recovered.state.mode).toBe("guiding");
    expect(recovered.state.stepIndex).toBe(1);
    expect(recovered.reply.kind).toBe("confirm");
    expect(recovered.reply.text).toContain(
      "Got it, you are on the saved addresses screen."
    );
    expect(recovered.reply.text).toContain(
      swiggyChangeAddressGuide.steps[1].instruction_text.en
    );
    expect(recovered.highlightTarget).toBe("add_address_btn");
  });

  it("offers family handoff after two screen mismatches", () => {
    const start = handleUtterance(createInitialState("en"), "change address", 0.9);
    const stuck = handleUtterance(start.state, "not there", 0.9);

    const mismatch1 = handleUtterance(stuck.state, "blue circle spinning", 0.9);
    expect(mismatch1.state.mismatchCount).toBe(1);
    expect(mismatch1.state.mode).toBe("awaiting_screen");
    expect(mismatch1.reply.kind).toBe("clarify");

    const mismatch2 = handleUtterance(mismatch1.state, "some weird ad banner", 0.9);
    expect(mismatch2.state.mismatchCount).toBe(2);
    expect(mismatch2.state.mode).toBe("handoff");
    expect(mismatch2.reply.kind).toBe("handoff");
  });

  it("shows text fallback after two consecutive low-confidence or empty inputs", () => {
    const start = handleUtterance(createInitialState("en"), "change address", 0.9);

    const retry1 = handleUtterance(start.state, "mmm", 0.3);
    expect(retry1.state.failCount).toBe(1);
    expect(retry1.reply.kind).toBe("retry");
    expect(retry1.showTextFallback).toBe(false);

    const retry2 = handleUtterance(retry1.state, "", 0.8);
    expect(retry2.state.failCount).toBe(2);
    expect(retry2.reply.kind).toBe("retry");
    expect(retry2.showTextFallback).toBe(true);
  });

  it("interrupts guiding immediately on safety risks and never leaks OTP digits", () => {
    const start = handleUtterance(createInitialState("en"), "change address", 0.9);
    const step2 = handleUtterance(start.state, "done", 0.9);

    const otpScam = handleUtterance(
      step2.state,
      "Someone is asking for my OTP 482910 right now",
      0.95
    );
    expect(otpScam.state.mode).toBe("safety");
    expect(otpScam.reply.kind).toBe("safety");
    expect(otpScam.reply.text).toContain("1930");
    expect(otpScam.reply.text).not.toContain("482910");
    expect(otpScam.highlightTarget).toBeNull();

    const remoteScam = handleUtterance(
      step2.state,
      "Caller told me to install AnyDesk",
      0.95
    );
    expect(remoteScam.reply.kind).toBe("safety");
    expect(remoteScam.reply.text).toContain(
      "Never install apps a caller asks you to."
    );

    const moneyScam = handleUtterance(
      step2.state,
      "Police will arrest me, send money immediately",
      0.95
    );
    expect(moneyScam.reply.kind).toBe("safety");
    expect(moneyScam.reply.text).toContain(
      "Real officials never ask for money on a call."
    );
  });

  it("responds in Tamil and Hindi when state.lang is ta or hi", () => {
    const taStart = handleUtterance(
      createInitialState("ta"),
      "address maathanum",
      0.95
    );
    expect(taStart.state.mode).toBe("guiding");
    expect(taStart.reply.lang).toBe("ta");
    expect(taStart.reply.text).toBe(
      swiggyChangeAddressGuide.steps[0].instruction_text.ta
    );

    const hiStart = handleUtterance(
      createInitialState("hi"),
      "पता बदलना है",
      0.95
    );
    expect(hiStart.state.mode).toBe("guiding");
    expect(hiStart.reply.lang).toBe("hi");
    expect(hiStart.reply.text).toBe(
      swiggyChangeAddressGuide.steps[0].instruction_text.hi
    );
  });

  it("keeps preferred language on 1 turn in another language and switches after 2 consecutive turns", () => {
    const start = handleUtterance(
      createInitialState("en"),
      "change address",
      0.95,
      "en"
    );
    expect(start.state.lang).toBe("en");

    // 1st turn detected in Tamil -> keeps replying in English
    const turn1Ta = handleUtterance(start.state, "ஆச்சு", 0.95, "ta");
    expect(turn1Ta.state.lang).toBe("en");
    expect(turn1Ta.reply.lang).toBe("en");
    expect(turn1Ta.state.pendingLang).toBe("ta");
    expect(turn1Ta.state.pendingLangCount).toBe(1);

    // 2nd consecutive turn detected in Tamil -> switches to Tamil
    const turn2Ta = handleUtterance(turn1Ta.state, "ஆச்சு", 0.95, "ta");
    expect(turn2Ta.state.lang).toBe("ta");
    expect(turn2Ta.reply.lang).toBe("ta");
    expect(turn2Ta.state.pendingLang).toBeNull();
    expect(turn2Ta.state.pendingLangCount).toBe(0);

    // Single Hindi turn followed by Tamil resets pendingLang without switching
    const turn1Hi = handleUtterance(turn2Ta.state, "समझ नहीं आया", 0.95, "hi");
    expect(turn1Hi.state.lang).toBe("ta");
    expect(turn1Hi.state.pendingLang).toBe("hi");

    const backToTa = handleUtterance(turn1Hi.state, "ஆச்சு", 0.95, "ta");
    expect(backToTa.state.lang).toBe("ta");
    expect(backToTa.state.pendingLang).toBeNull();
    expect(backToTa.state.pendingLangCount).toBe(0);
  });

  it("replies immediately in detected utterance language outside an active guide without changing saved language until 2 turns", () => {
    // app=ta, idle, "book an auto" (sttLang="en") -> English reply + Uber guide in English; state.lang stays "ta".
    const uberFromTa = handleUtterance(
      createInitialState("ta"),
      "book an auto",
      0.95,
      "en"
    );
    expect(uberFromTa.state.mode).toBe("guiding");
    expect(uberFromTa.state.guideId).toBe("uber_book_ride");
    expect(uberFromTa.reply.lang).toBe("en");
    expect(uberFromTa.state.guideLang).toBe("en");
    expect(uberFromTa.state.lang).toBe("ta");
    expect(uberFromTa.state.pendingLang).toBe("en");
    expect(uberFromTa.state.pendingLangCount).toBe(1);

    // Mid-guide single command in another language keeps the active guide language ("en").
    const step2TaOnce = handleUtterance(uberFromTa.state, "ஆச்சு", 0.95, "ta");
    expect(step2TaOnce.state.stepIndex).toBe(1);
    expect(step2TaOnce.reply.lang).toBe("en");
    expect(step2TaOnce.state.guideLang).toBe("en");

    // Two consecutive English turns switch saved state.lang (prefs.lang) to "en".
    const enTurn1 = handleUtterance(
      createInitialState("ta"),
      "order food",
      0.95,
      "en"
    );
    expect(enTurn1.reply.lang).toBe("en");
    expect(enTurn1.state.lang).toBe("ta");
    const enTurn2 = handleUtterance(enTurn1.state, "book an auto", 0.95, "en");
    expect(enTurn2.reply.lang).toBe("en");
    expect(enTurn2.state.lang).toBe("en");

    // app=en, idle, Tanglish "swiggy-la address maathanum" -> Tamil reply + guide in Tamil, saved lang stays "en".
    const swiggyTa = handleUtterance(
      createInitialState("en"),
      "swiggy-la address maathanum",
      0.95
    );
    expect(swiggyTa.state.guideId).toBe("swiggy_change_address");
    expect(swiggyTa.reply.lang).toBe("ta");
    expect(swiggyTa.state.guideLang).toBe("ta");
    expect(swiggyTa.state.lang).toBe("en");

    // app=ta, idle, Hinglish "uber book karna hai" -> Hindi reply + Uber guide in Hindi, saved lang stays "ta".
    const uberHi = handleUtterance(
      createInitialState("ta"),
      "uber book karna hai",
      0.95
    );
    expect(uberHi.state.guideId).toBe("uber_book_ride");
    expect(uberHi.reply.lang).toBe("hi");
    expect(uberHi.state.guideLang).toBe("hi");
    expect(uberHi.state.lang).toBe("ta");
  });
});
