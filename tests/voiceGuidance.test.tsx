/**
 * Tests for the guided voice session:
 *  - Settings "Voice guidance" toggle (default off)
 *  - "Start voice guidance" button + full 4-step guide completed solely by mocked voice events
 *    through to completion card (testing Done, Repeat, Simpler/"what should I tap", Back)
 *  - 7-second listening window (ripple rings, "Listening...", Stop button) + 2-miss "Type instead"
 *  - Safe backgrounding: visibilitychange -> hidden calls stopAllAudio() and stops listening;
 *    return -> visible shows "Welcome back — tap to talk" without auto-listening until tapped
 *  - Zero auto-listening on SafetyCard, pendingConfirm, or CallConfirmCard; mic/Stop interrupt speech
 *  - Microphone permission denied shows help instructions and "Type instead"
 */
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
  SPEECH_LOCALE_MAP: { en: "en-IN", ta: "ta-IN", hi: "hi-IN" },
}));

vi.mock("@/lib/speech", () => speechMocks);

import HomePage from "@/app/page";
import { Settings } from "@/components/Settings";
import { MESSAGES } from "@/lib/messages";
import { DEFAULT_PREFS, loadPrefs } from "@/lib/prefs";
import * as stopAllMod from "@/lib/stopAll";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("Voice guidance session, 7s listening window, and safe backgrounding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    setVisibility("visible");
  });

  afterEach(() => {
    cleanup();
    stopAllMod.stopAllAudio();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    setVisibility("visible");
  });

  it("Settings 'Voice guidance' defaults OFF, saves toggle, and hides Start button when OFF", async () => {
    expect(DEFAULT_PREFS.voiceGuidance).toBe(false);
    expect(loadPrefs().voiceGuidance).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ sarvam: false, llm: false, vision: false })
      )
    );

    const onSave = vi.fn();
    const settingsView = render(
      <Settings
        isOpen={true}
        prefs={DEFAULT_PREFS}
        sarvamConnected={false}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );
    const toggle = screen.getByRole("checkbox", { name: "Voice guidance" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(loadPrefs().voiceGuidance).toBe(true);
    settingsView.unmount();

    // Reset back to default OFF and verify guide card has no "Start voice guidance" button
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", voiceGuidance: false })
    );
    render(<HomePage />);
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Change Swiggy delivery address",
      confidence: 0.95,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    ).not.toBeInTheDocument();
  });

  it("completes a full 4-step guide purely through mocked voice events (with 'what should I tap', Repeat, Back, Done)", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", voiceGuidance: true })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ sarvam: false, llm: false, vision: false })
      )
    );

    render(<HomePage />);

    // Initial manual voice command starts guide (no auto-listen yet before Start voice guidance)
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Change Swiggy delivery address",
      confidence: 0.95,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(1);

    // Queue mocked voice responses for each 7s listening window:
    // 1) "what should I tap" -> simplify step 1
    // 2) "repeat" -> repeat step 1
    // 3) "done" -> step 2
    // 4) "back" -> step 1
    // 5) "done" -> step 2
    // 6) "done" -> step 3
    // 7) "done" -> step 4
    // 8) "done" -> completion card (SuccessCard)
    const scriptedVoiceReplies = [
      "what should I tap",
      "repeat",
      "done",
      "back",
      "done",
      "done",
      "done",
      "done",
    ];
    for (const phrase of scriptedVoiceReplies) {
      speechMocks.listenOnce.mockResolvedValueOnce({
        text: phrase,
        confidence: 0.95,
        detectedLang: "en",
        source: "browser",
      });
    }

    fireEvent.click(
      screen.getByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    );

    // Wait for completion card on home ("/") to appear via pure voice events
    expect(
      await screen.findByRole("heading", {
        name: "You did all 4 steps. I showed the way.",
      })
    ).toBeInTheDocument();
    // 1 initial tap + 8 scripted window turns = 9 calls total, never opening a 10th on Done!
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(9);
    // Verify 7-second window option was passed to voice guidance windows
    expect(speechMocks.listenOnce.mock.calls[1]?.[1]?.noSpeechTimeoutMs).toBe(
      7000
    );
  });

  it("backgrounding stops listening + releases mic on visibilitychange->hidden, then shows 'Welcome back — tap to talk' until tapped", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", voiceGuidance: true })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ sarvam: false, llm: false, vision: false })
      )
    );

    const stopTrackSpy = vi.fn();
    stopAllMod.registerRecorder({
      recorder: { state: "recording", stop: vi.fn() },
      stream: { getTracks: () => [{ stop: stopTrackSpy }] } as unknown as MediaStream,
    });
    const stopAllSpy = vi.spyOn(stopAllMod, "stopAllAudio");

    render(<HomePage />);

    // Start Swiggy guide manually
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Change Swiggy delivery address",
      confidence: 0.95,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();

    // Keep the 7s window pending while user backgrounds BharatByte (e.g. switches to Swiggy)
    let resolvePendingWindow: (res: { text: string; confidence: number }) => void =
      () => {};
    speechMocks.listenOnce.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePendingWindow = resolve;
        })
    );

    fireEvent.click(
      screen.getByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    );
    expect(await screen.findByTestId("listening-window")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();

    // Background BharatByte -> stops listening & speech & releases mic immediately
    act(() => {
      setVisibility("hidden");
    });
    expect(stopAllSpy).toHaveBeenCalled();
    expect(stopTrackSpy).toHaveBeenCalled();
    expect(screen.queryByTestId("listening-window")).not.toBeInTheDocument();

    // Resolve old aborted promise after hide; nothing happens automatically
    await act(async () => {
      resolvePendingWindow({ text: "", confidence: 0 });
    });

    // Return to BharatByte -> displays "Welcome back — tap to talk" and does NOT auto-listen
    act(() => {
      setVisibility("visible");
    });
    const welcomeBtn = await screen.findByRole("button", {
      name: MESSAGES.welcomeBackTapToTalk.en,
    });
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(2);

    // Tapping the Welcome back card starts a new 7s listening window
    speechMocks.listenOnce.mockImplementationOnce(() => new Promise(() => {}));
    fireEvent.click(welcomeBtn);
    expect(await screen.findByTestId("listening-window")).toBeInTheDocument();
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(3);
  });

  it("never auto-listens on SafetyCard, confirmation cards, and Stop/Mic interrupt speaking & listening", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", voiceGuidance: true })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        if (String(url) === "/api/elder/me") {
          return jsonResponse({
            elderName: "Amma",
            language: "en",
            familyName: "Rajan",
            contacts: [{ id: "c1", name: "Priya", relation: "Daughter", phone: "+919876543210", whatsapp: true }],
          });
        }
        return jsonResponse({ sarvam: false, llm: false, vision: false });
      })
    );

    const stopAllSpy = vi.spyOn(stopAllMod, "stopAllAudio");
    render(<HomePage />);

    // 1) Low-confidence confirmation card does NOT auto-listen
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Change Swiggy delivery address",
      confidence: 0.6,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByText("Did you say: 'Change Swiggy delivery address'?")
    ).toBeInTheDocument();
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(1);

    // Confirm -> guide starts
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();

    // 2) Interrupt speech while speaking by tapping mic: no listening opens afterwards!
    let finishSpeech: () => void = () => {};
    speechMocks.speak.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishSpeech = resolve;
        })
    );
    fireEvent.click(
      screen.getByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    );
    await waitFor(() => expect(speechMocks.speak).toHaveBeenCalled());

    const prevStopCount = stopAllSpy.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(stopAllSpy.mock.calls.length).toBeGreaterThan(prevStopCount);
    await act(async () => {
      finishSpeech();
    });
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(1);

    // 3) Restart voice guidance -> listening window opens -> tap big Stop interrupts listening
    speechMocks.speak.mockResolvedValueOnce(undefined);
    speechMocks.listenOnce.mockImplementationOnce(() => new Promise(() => {}));
    fireEvent.click(
      screen.getByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    );
    expect(await screen.findByTestId("listening-window")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.queryByTestId("listening-window")).not.toBeInTheDocument();

    // 4) Call confirmation card appears on "call Priya", requires visible tap, never auto-listens
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "call Priya",
      confidence: 0.95,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByRole("dialog", { name: /Call Priya/i })
    ).toBeInTheDocument();
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(3);

    // 5) Scam speech opens SafetyCard and NEVER auto-listens
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "caller asked me to tell him my OTP urgently",
      confidence: 0.95,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(4);
  });

  it("shows 'Type instead' after 2 silence/miss windows, and shows permission instructions + Type instead on denial", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", voiceGuidance: true })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ sarvam: false, llm: false, vision: false })
      )
    );

    render(<HomePage />);

    // Start guide
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Change Swiggy delivery address",
      confidence: 0.95,
      detectedLang: "en",
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();

    // Miss 1 (quiet close, no Type instead yet)
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "",
      confidence: 0,
      reason: "no_speech",
      source: "browser",
    });
    fireEvent.click(
      screen.getByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    );
    await waitFor(() => expect(speechMocks.listenOnce).toHaveBeenCalledTimes(2));
    expect(
      screen.queryByText(MESSAGES.typeInsteadHeading.en)
    ).not.toBeInTheDocument();

    // Miss 2 -> shows "Type instead"
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "",
      confidence: 0,
      reason: "no_speech",
      source: "browser",
    });
    fireEvent.click(
      screen.getByRole("button", { name: MESSAGES.startVoiceGuidanceBtn.en })
    );
    expect(
      await screen.findByText(MESSAGES.typeInsteadHeading.en)
    ).toBeInTheDocument();

    // Also verify permission denied shows mic instructions
    speechMocks.listenOnce.mockImplementationOnce(async (_l, opts) => {
      opts?.onPermissionDenied?.();
      return { text: "", confidence: 0, source: "browser" };
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText(MESSAGES.micOffNote.en)).toBeInTheDocument();
  });
});
