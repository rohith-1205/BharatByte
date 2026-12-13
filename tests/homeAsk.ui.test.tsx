/** Home AI UI checks for consent, follow-up context, and guide handoff. */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AvailableGuideChips } from "@/components/AvailableGuideChips";
import { clearHomeAiConversation } from "@/lib/homeAiConversation";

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
    clearHomeAiConversation();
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

  it("shows the AI choice before the family teaching choice", () => {
    renderUnknown();
    const ai = screen.getByRole("button", { name: "Ask BharatByte AI" });
    const family = screen.getByRole("button", { name: "Ask my family to teach me" });
    expect(ai.compareDocumentPosition(family) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows consent in the utterance language and sends with one Ask tap", async () => {
    render(<AvailableGuideChips lang="ta" homeAiLang="en" onSelectGuide={vi.fn()} onTellFamily={vi.fn()} homeAiQuestion="How do I check the weather?" llmAvailable />);
    expect(screen.getByText("Only this question will be sent. Not your name, contacts or screen.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    expect(await screen.findByText("I cannot check live weather.")).toBeInTheDocument();
    expect(mocks.ask).toHaveBeenCalledTimes(1);
  });

  it("sends in one tap, shows the answer and receipt, then sends follow-up with recent context", async () => {
    renderUnknown();
    expect(screen.getByRole("button", { name: "Ask my family to teach me" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByText("I cannot check live weather.");
    expect(screen.getByText("AI suggestion")).toBeInTheDocument();
    expect(screen.getByText(/No name, contacts or screen were sent/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Ask my family to teach me" })).toHaveLength(1);
    expect(mocks.ask).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Ask another question" }));
    expect(screen.getByText("Your first question: How do I check the weather?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Type what you want to do here" }), { target: { value: "What about tomorrow?" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    await screen.findByText("What about tomorrow?");
    expect(screen.getByText(/This question and up to 3 earlier question-and-answer pairs/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await waitFor(() => expect(mocks.ask).toHaveBeenCalledTimes(2));
    expect(mocks.ask.mock.calls[1][0]).toMatchObject({ history: [{ question: "How do I check the weather?", answer: "I cannot check live weather." }] });
  });

  it("keeps the earlier pair when the follow-up comes from the big Home mic (a new panel)", async () => {
    const view = renderUnknown();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByText("I cannot check live weather.");

    // The Home mic heard a new unknown request, so the parent shows a fresh panel for it.
    view.rerender(<AvailableGuideChips lang="en" onSelectGuide={vi.fn()} onTellFamily={vi.fn()} homeAiQuestion="What about tomorrow?" llmAvailable />);
    await screen.findByText("What about tomorrow?");
    expect(screen.getByText(/This question and up to 3 earlier question-and-answer pairs/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await waitFor(() => expect(mocks.ask).toHaveBeenCalledTimes(2));
    expect(mocks.ask.mock.calls[1][0]).toMatchObject({ question: "What about tomorrow?", history: [{ question: "How do I check the weather?", answer: "I cannot check live weather." }] });
  });

  it("forgets the conversation after I'm done", async () => {
    const view = renderUnknown();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByText("I cannot check live weather.");
    fireEvent.click(screen.getByRole("button", { name: "I'm done" }));
    await screen.findByRole("button", { name: "Ask BharatByte AI" });

    view.rerender(<AvailableGuideChips lang="en" onSelectGuide={vi.fn()} onTellFamily={vi.fn()} homeAiQuestion="Something new" llmAvailable />);
    await screen.findByText("Something new");
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await waitFor(() => expect(mocks.ask).toHaveBeenCalledTimes(2));
    expect(mocks.ask.mock.calls[1][0]).toMatchObject({ question: "Something new", history: [] });
  });

  it("closes on an exit phrase without another AI call", async () => {
    mocks.listen.mockResolvedValueOnce({ text: "I'm done", confidence: 0.9, detectedLang: "en" });
    renderUnknown();
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByText("I cannot check live weather.");
    fireEvent.click(screen.getByRole("button", { name: "Ask another question" }));
    fireEvent.click(screen.getByRole("button", { name: "Tap the mic to ask" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ask BharatByte AI" })).toBeInTheDocument());
    expect(mocks.ask).toHaveBeenCalledTimes(1);
  });
});
