/** Home AI UI checks for consent, follow-up context, and guide handoff. */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AvailableGuideChips } from "@/components/AvailableGuideChips";

const mocks = vi.hoisted(() => ({
  ask: vi.fn(),
  listen: vi.fn(),
  speak: vi.fn(),
  recognition: vi.fn(() => true),
}));
vi.mock("@/lib/homeAskClient", () => ({ askHomeAi: mocks.ask }));
vi.mock("@/lib/speech", () => ({ listenOnce: mocks.listen, speak: mocks.speak, isRecognitionSupported: mocks.recognition }));

function renderUnknown(llmAvailable = true) {
  return render(<AvailableGuideChips lang="en" onSelectGuide={vi.fn()} onTellFamily={vi.fn()} teachRequestText="learn video calling" homeAiQuestion="How do I check the weather?" llmAvailable={llmAvailable} />);
}

describe("Home AI question flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.ask.mockResolvedValue({ kind: "answer", replyText: "I cannot check live weather.", replyLang: "en", cannotHelp: true, suggestedGuideId: null });
    mocks.speak.mockResolvedValue(undefined);
    mocks.listen.mockResolvedValue({ text: "What about tomorrow?", confidence: 0.9, detectedLang: "en" });
  });
  afterEach(() => cleanup());

  it("shows the family teaching choice and hides AI when unconfigured", () => {
    renderUnknown(false);
    expect(screen.getByText("Ask my family to teach me")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ask BharatByte AI" })).toBeNull();
  });

  it("keeps the AI preview in the utterance language when the app language differs", () => {
    render(<AvailableGuideChips lang="ta" homeAiLang="en" onSelectGuide={vi.fn()} onTellFamily={vi.fn()} homeAiQuestion="How do I check the weather?" llmAvailable />);
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    expect(screen.getByText("Only this question will be sent. Not your name, contacts or screen.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Review your question" })).toBeInTheDocument();
  });

  it("requires Send, shows the answer and receipt, then sends follow-up with recent context", async () => {
    renderUnknown();
    expect(screen.getByRole("button", { name: "Ask my family to teach me" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    expect(mocks.ask).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("I cannot check live weather.");
    expect(screen.getByText("AI suggestion")).toBeInTheDocument();
    expect(screen.getByText(/No name, contacts or screen were sent/)).toBeInTheDocument();
    expect(mocks.ask).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Ask another question" }));
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Type what you want to do here" }), { target: { value: "What about tomorrow?" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    await screen.findByText("What about tomorrow?");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.ask).toHaveBeenCalledTimes(2));
    expect(mocks.ask.mock.calls[1][0]).toMatchObject({ history: [{ question: "How do I check the weather?", answer: "I cannot check live weather." }] });
  });

  it("closes on an exit phrase without another AI call", async () => {
    mocks.listen.mockResolvedValueOnce({ text: "I'm done", confidence: 0.9, detectedLang: "en" });
    renderUnknown();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText("I cannot check live weather.");
    fireEvent.click(screen.getByRole("button", { name: "Ask another question" }));
    fireEvent.click(screen.getByRole("button", { name: "Tap the mic to ask" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ask BharatByte AI" })).toBeInTheDocument());
    expect(mocks.ask).toHaveBeenCalledTimes(1);
  });
});
