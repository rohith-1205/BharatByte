/**
 * Tests that family alerts match elders strictly by elderId (never displayName),
 * hide Call/WhatsApp + show "Add <name>'s number" scroll link when an elder has
 * no phone, and render a "Parent" badge beside the elder's name.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import FamilyPage from "@/app/family/page";
import { AlertsSection } from "@/components/family/AlertsSection";
import type { AlertView } from "@/lib/contracts/alert";
import type { FamilyElderSummary } from "@/lib/familyClient";

describe("Alerts elderId lookup, Parent badge, and missing-phone link", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("matches each alert to its own elder's tel: href when two elders share the same displayName", () => {
    const elders: FamilyElderSummary[] = [
      {
        id: "elder-1",
        displayName: "Amma",
        language: "ta",
        status: "paired",
        pairedAt: "2026-12-01T10:00:00.000Z",
        lastSeenAt: null,
        phone: "+919876500001",
      },
      {
        id: "elder-2",
        displayName: "Amma",
        language: "hi",
        status: "paired",
        pairedAt: "2026-12-02T10:00:00.000Z",
        lastSeenAt: null,
        phone: "+919876500002",
      },
    ];

    const alerts: AlertView[] = [
      {
        id: "alert-1",
        elderId: "elder-1",
        elderName: "Amma",
        kind: "help",
        summary: "Amma asked for help.",
        createdAt: new Date().toISOString(),
        seen: false,
      },
      {
        id: "alert-2",
        elderId: "elder-2",
        elderName: "Amma",
        kind: "scam",
        reason: "otp_pin",
        summary:
          "Amma was asked for an OTP or PIN. BharatByte warned them not to share it.",
        createdAt: new Date().toISOString(),
        seen: false,
      },
    ];

    render(
      <AlertsSection
        alerts={alerts}
        elders={elders}
        busyAlertId={null}
        onMarkSeen={vi.fn()}
      />
    );

    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(2);

    // First alert -> elder-1's number and Parent badge
    expect(within(cards[0]).getByText("Parent")).toBeInTheDocument();
    expect(
      within(cards[0]).getByText("Amma asked for help.")
    ).toBeInTheDocument();
    expect(
      within(cards[0]).getByRole("link", { name: "Call Amma" })
    ).toHaveAttribute("href", "tel:+919876500001");
    expect(
      within(cards[0]).getByRole("link", { name: "WhatsApp Amma" })
    ).toHaveAttribute("href", "https://wa.me/919876500001");

    // Second alert -> elder-2's number (never elder-1's even though both are named "Amma")
    expect(within(cards[1]).getByText("Parent")).toBeInTheDocument();
    expect(
      within(cards[1]).getByRole("link", { name: "Call Amma" })
    ).toHaveAttribute("href", "tel:+919876500002");
    expect(
      within(cards[1]).getByRole("link", { name: "WhatsApp Amma" })
    ).toHaveAttribute("href", "https://wa.me/919876500002");
  });

  it("hides Call/WhatsApp and shows an 'Add <name>'s number' link that scrolls to the elder's card when phone is null", async () => {
    const elderId = "33333333-3333-4333-8333-333333333333";
    const otherElderId = "44444444-4444-4333-8333-444444444444";

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/family") {
          return new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Rajan Family" },
              elders: [
                {
                  id: elderId,
                  displayName: "Amma",
                  language: "ta",
                  status: "paired",
                  pairedAt: "2026-12-01T10:00:00.000Z",
                  lastSeenAt: null,
                  phone: null,
                },
                {
                  id: otherElderId,
                  displayName: "Amma",
                  language: "hi",
                  status: "paired",
                  pairedAt: "2026-12-01T10:00:00.000Z",
                  lastSeenAt: null,
                  phone: "+919876500009",
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (u === "/api/alerts") {
          return new Response(
            JSON.stringify([
              {
                id: "a-no-phone",
                elderId,
                elderName: "Amma",
                kind: "help",
                summary: "Amma asked for help.",
                createdAt: new Date().toISOString(),
                seen: false,
              },
            ]),
            { status: 200 }
          );
        }
        if (u === "/api/family/contacts") {
          return new Response(JSON.stringify({ contacts: [] }), { status: 200 });
        }
        if (u.startsWith("/api/family/guides")) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(JSON.stringify({ llm: false }), { status: 200 });
      })
    );

    render(<FamilyPage />);

    const addNumberLink = await screen.findByRole("link", {
      name: "Add Amma's number",
    });
    expect(addNumberLink).toHaveAttribute("href", `#elder-card-${elderId}`);

    // Alert row must NOT borrow otherElderId's phone number; no Call or WhatsApp links in alerts section
    const alertsSection = screen.getByRole("region", { name: "Family alerts" });
    expect(
      within(alertsSection).queryByRole("link", { name: /Call/ })
    ).toBeNull();
    expect(
      within(alertsSection).queryByRole("link", { name: /WhatsApp/ })
    ).toBeNull();

    // Clicking opens the Parents section and scrolls to that exact elder card
    const scrollSpy = vi.fn();
    const originalScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollSpy;
    fireEvent.click(addNumberLink);
    await waitFor(() => expect(scrollSpy).toHaveBeenCalledTimes(1));
    const targetCard = document.getElementById(`elder-card-${elderId}`);
    expect(targetCard).not.toBeNull();
    expect(scrollSpy.mock.contexts[0]).toBe(targetCard);
    Element.prototype.scrollIntoView = originalScroll;
  });
});
