/**
 * Unit and route tests for natural conversation understanding:
 * - Natural result phrases ("Chat is open", "I ended the call") advance steps without AI
 * - "exit" command phrases ("Go back to home page", "stop") reset to phone_home without breaking "go back" or "Add address illa"
 * - /api/interpret accepts command="exit" from LLM providers and validates via Zod
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postInterpret } from "@/app/api/interpret/route";
import {
  buildGuideSummaries,
  createInitialState,
  handleUtterance,
} from "@/lib/engine";
import { InterpretOutputSchema } from "@/lib/interpretSchema";

describe("Conversation understanding & exit command", () => {
  const origProvider = process.env.LLM_PROVIDER;
  const origKey = process.env.LLM_API_KEY;

  beforeEach(() => {
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_API_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (origProvider !== undefined) process.env.LLM_PROVIDER = origProvider;
    else delete process.env.LLM_PROVIDER;
    if (origKey !== undefined) process.env.LLM_API_KEY = origKey;
    else delete process.env.LLM_API_KEY;
  });

  it("advances WhatsApp on natural completion phrases like 'Chat is open' and 'I ended the call'", () => {
    const started = handleUtterance(
      createInitialState("en"),
      "I want to video call Amma",
      0.95
    );
    expect(started.state.guideId).toBe("whatsapp_video_call");
    expect(started.state.stepIndex).toBe(0);

    const step2 = handleUtterance(
      started.state,
      "Chat is open, what should I do now?",
      0.95
    );
    expect(step2.state.stepIndex).toBe(1);

    // Advance to the calling step (last step, stepIndex = 3)
    const callingState = { ...step2.state, stepIndex: 3 };
    const finished = handleUtterance(
      callingState,
      "Yeah, I ended the call",
      0.95
    );
    expect(finished.state.mode).toBe("done");
    expect(finished.reply.kind).toBe("success");
  });

  it("exits to idle phone_home on 'Go back to home page' and 'stop', keeps 'go back' and 'Add address illa' distinct", () => {
    const swiggyStep1 = handleUtterance(
      createInitialState("en"),
      "change swiggy address",
      0.95
    );
    expect(swiggyStep1.state.guideId).toBe("swiggy_change_address");
    expect(swiggyStep1.state.stepIndex).toBe(0);

    const exited = handleUtterance(
      swiggyStep1.state,
      "Go back to home page",
      0.95
    );
    expect(exited.state.mode).toBe("idle");
    expect(exited.state.guideId).toBeNull();
    expect(exited.screen).toBe("phone_home");

    // Step 2: "go back" still moves back to stepIndex 0
    const swiggyStep2 = handleUtterance(swiggyStep1.state, "done", 0.95);
    expect(swiggyStep2.state.stepIndex).toBe(1);
    const wentBack = handleUtterance(swiggyStep2.state, "go back", 0.95);
    expect(wentBack.state.mode).toBe("guiding");
    expect(wentBack.state.stepIndex).toBe(0);

    // "stop" mid-guide -> idle
    const stopped = handleUtterance(swiggyStep2.state, "stop", 0.95);
    expect(stopped.state.mode).toBe("idle");
    expect(stopped.state.guideId).toBeNull();

    // "Add address illa" -> stuck/awaiting_screen, NOT exit
    const stuckNotExit = handleUtterance(
      swiggyStep2.state,
      "Add address illa",
      0.95
    );
    expect(stuckNotExit.state.mode).toBe("awaiting_screen");
    expect(stuckNotExit.state.guideId).toBe("swiggy_change_address");
  });

  it("accepts command='exit' from /api/interpret and validates against InterpretOutputSchema", async () => {
    process.env.LLM_PROVIDER = "anthropic";
    process.env.LLM_API_KEY = "test-llm-key";

    const exitPayload = {
      intent: "command",
      command: "exit",
      guide_id: null,
      matched_step_id: null,
      confidence: 0.9,
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [{ text: JSON.stringify(exitPayload) }],
          }),
          { status: 200 }
        )
      )
    );

    const req = new Request("http://localhost/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "I don't want to do this anymore",
        lang: "en",
        activeGuideId: "swiggy_change_address",
        currentStepId: "step_01",
        currentStepInstruction: "Tap the location name at the very top.",
        guides: buildGuideSummaries("en"),
      }),
    });

    const res = await postInterpret(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(InterpretOutputSchema.parse(json)).toEqual(exitPayload);
  });

  it("does not jump into Swiggy on 'done'/'repeat' while idle, starts new tasks from 'done' mode, and locks 'safety' mode", () => {
    // 1. Idle + "Chat is open" or "repeat" -> stays idle, does NOT start Swiggy Step 2
    const idleDone = handleUtterance(
      createInitialState("en"),
      "Chat is open, what should I do now?",
      0.95
    );
    expect(idleDone.state.mode).toBe("idle");
    expect(idleDone.state.guideId).toBeNull();

    const idleRepeat = handleUtterance(createInitialState("ta"), "repeat", 0.95);
    expect(idleRepeat.state.mode).toBe("idle");
    expect(idleRepeat.state.guideId).toBeNull();

    // 2. Done mode + "I wish to book a cab." -> starts Uber right away
    const waDoneState = {
      ...createInitialState("en"),
      mode: "done" as const,
      guideId: "whatsapp_video_call",
      stepIndex: 3,
    };
    const nextTask = handleUtterance(waDoneState, "I wish to book a cab.", 0.95);
    expect(nextTask.state.mode).toBe("guiding");
    expect(nextTask.state.guideId).toBe("uber_book_ride");
    expect(nextTask.state.stepIndex).toBe(0);

    // 3. Safety mode + "done" -> stays in safety mode (never bypassed)
    const safetyState = handleUtterance(
      createInitialState("en"),
      "Caller asked for my OTP right now",
      0.95
    );
    expect(safetyState.state.mode).toBe("safety");
    const stillSafe = handleUtterance(safetyState.state, "done", 0.95);
    expect(stillSafe.state.mode).toBe("safety");
    expect(stillSafe.reply.kind).toBe("safety");
  });
});
