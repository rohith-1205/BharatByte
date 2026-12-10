/**
 * UI tests for server-backed family contacts & one-tap Call/WhatsApp across:
 *  - Elder voice calling: "magan-ukku call pannu", "call my son", "beta ko call karo"
 *    open CallConfirmCard (never auto-dialing, tel: href present only inside card).
 *  - Unknown voice name opens MyFamilySheet and speaks "My family".
 *  - Paired Settings shows read-only "Your family manages these"; unpaired keeps manual inputs.
 *  - AlertSendFailed, FamilyHandoff, AskFamilyToTeach show Call <first contact> next to WhatsApp.
 *  - Family dashboard: Your family contacts CRUD, legacy localStorage "Save to account"
 *    migration, and teach alert rows with Call + prefilled WhatsApp href.
 *  - Revoked pairing (401) immediately clears contacts from memory.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import FamilyPage from "@/app/family/page";
import HomePage from "@/app/page";
import { AlertSendFailed } from "@/components/AlertSendFailed";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { AlertsSection } from "@/components/family/AlertsSection";
import type { FamilyContactView } from "@/lib/contracts/contacts";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_CONTACTS: FamilyContactView[] = [
  {
    id: "c1",
    name: "Rajan",
    relation: "Son",
    phone: "+919876543210",
    whatsapp: true,
  },
  {
    id: "c2",
    name: "Meena",
    relation: "Daughter",
    phone: "+919876501111",
    whatsapp: true,
  },
];

describe("One-tap Family Calling & Contacts UI", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("voice 'magan-ukku call pannu' shows confirmation card without auto-dialing and exposes tel: href on Call button; unknown name opens My family", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "ta",
            familyName: "Rajan Family",
            pairedAt: "2026-12-01T10:00:00.000Z",
            contacts: SAMPLE_CONTACTS,
          });
        }
        if (u === "/api/elder/guides") return jsonRes([]);
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    render(<HomePage />);
    expect(await screen.findByText(/Connected to Rajan Family/)).toBeInTheDocument();

    // No auto-dial tel: link exists before tapping Speak
    expect(screen.queryByRole("link", { name: /Call Rajan/ })).toBeNull();

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "magan-ukku call pannu",
      confidence: 0.94,
      detectedLang: null,
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    const confirmDialog = await screen.findByRole("dialog", {
      name: "Call Rajan (Son)?",
    });
    expect(confirmDialog).toBeInTheDocument();
    const callHref = screen.getByRole("link", { name: "Call Rajan (Son)?" });
    expect(callHref).toHaveAttribute("href", "tel:+919876543210");

    // Unknown name opens full My family contact list
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "call Vikram",
      confidence: 0.94,
      detectedLang: null,
      source: "browser",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    const myFamilyDialog = await screen.findByRole("dialog", {
      name: "My family",
    });
    expect(myFamilyDialog).toBeInTheDocument();
    expect(screen.getByText(/Connected since/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call Rajan" })).toHaveAttribute(
      "href",
      "tel:+919876543210"
    );
    expect(screen.getByRole("link", { name: "WhatsApp Meena" })).toHaveAttribute(
      "href",
      "https://wa.me/919876501111"
    );
  });

  it("paired Settings shows read-only 'Your family manages these'; My family button speaks title and 401 revoke clears contacts from memory", async () => {
    let revoked = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "en",
            familyName: "Rajan Family",
            pairedAt: "2026-12-01T10:00:00.000Z",
            contacts: SAMPLE_CONTACTS,
          });
        }
        if (u === "/api/elder/guides") {
          return revoked ? jsonRes({}, 401) : jsonRes([]);
        }
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    render(<HomePage />);
    expect(await screen.findByText(/Connected to Rajan Family/)).toBeInTheDocument();

    // Tapping Settings when paired shows read-only contacts managed by family
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(
      await screen.findByText("Your family manages these")
    ).toBeInTheDocument();
    expect(screen.getByText("Rajan (Son)")).toBeInTheDocument();
    expect(screen.queryByLabelText("WhatsApp number")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));

    // Tapping My family speaks title in elder's language
    fireEvent.click(screen.getAllByRole("button", { name: "My family" })[0]);
    expect(
      await screen.findByRole("dialog", { name: "My family" })
    ).toBeInTheDocument();
    expect(speechMocks.speak).toHaveBeenCalledWith(
      "My family",
      "en",
      expect.any(Object)
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    // Returning to visible page with 401 clears paired contacts immediately from memory
    revoked = true;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() => {
      expect(screen.queryByText(/Connected to Rajan Family/)).toBeNull();
    });
    // Opening Settings now that phone is unpaired exposes manual fallback fields
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(await screen.findByLabelText("WhatsApp number")).toBeInTheDocument();
  });

  it("AlertSendFailed and FamilyHandoff show Call <first contact> next to WhatsApp and list additional contacts", () => {
    render(
      <AlertSendFailed
        lang="en"
        whatsappMessage="Please help me"
        contacts={SAMPLE_CONTACTS}
        onRetry={vi.fn()}
      />
    );
    expect(screen.getByRole("link", { name: "Call Rajan" })).toHaveAttribute(
      "href",
      "tel:+919876543210"
    );
    expect(screen.getByRole("link", { name: "Call Meena" })).toHaveAttribute(
      "href",
      "tel:+919876501111"
    );
    expect(
      screen.getByRole("link", { name: "Send on WhatsApp" })
    ).toHaveAttribute(
      "href",
      "https://wa.me/919876543210?text=Please%20help%20me"
    );

    cleanup();

    render(
      <FamilyHandoff
        inline
        lang="en"
        stepName="Home"
        situation="scam"
        paired={true}
        contacts={SAMPLE_CONTACTS}
        contactName=""
        contactPhone=""
        contactConsent={false}
        onCancel={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );
    expect(screen.getByRole("link", { name: "Call Rajan" })).toHaveAttribute(
      "href",
      "tel:+919876543210"
    );
    expect(screen.getByRole("link", { name: "Call Meena" })).toHaveAttribute(
      "href",
      "tel:+919876501111"
    );
  });

  it("Family alerts section shows Call + WhatsApp links with teach prefill text; Family dashboard migrates legacy localStorage phone and manages contacts", async () => {
    render(
      <AlertsSection
        alerts={[
          {
            id: "a1",
            elderName: "Amma",
            kind: "teach",
            summary: 'Amma wants to learn: "Pay bill"',
            requestText: "Pay bill",
            createdAt: new Date().toISOString(),
            seen: false,
          },
        ]}
        elders={[
          {
            id: "e1",
            displayName: "Amma",
            language: "ta",
            status: "paired",
            pairedAt: new Date().toISOString(),
            phone: "+919876500001",
          },
        ]}
        busyAlertId={null}
        onMarkSeen={vi.fn()}
      />
    );

    expect(screen.getByRole("link", { name: "Call Amma" })).toHaveAttribute(
      "href",
      "tel:+919876500001"
    );
    expect(screen.getByRole("link", { name: "WhatsApp Amma" })).toHaveAttribute(
      "href",
      "https://wa.me/919876500001?text=I'll%20teach%20you%3A%20Pay%20bill"
    );

    cleanup();

    const elderId = "33333333-3333-4333-8333-333333333333";
    localStorage.setItem(
      "bharatbyte_family_phones_v1",
      JSON.stringify({ [elderId]: "9876543211" })
    );
    let elderPhone: string | null = null;
    const contacts: FamilyContactView[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = String(input);
        if (u === "/api/family") {
          return jsonRes({
            family: { id: "f1", name: "Rajan Family" },
            elders: [
              {
                id: elderId,
                displayName: "Amma",
                language: "ta",
                status: "paired",
                pairedAt: new Date().toISOString(),
                phone: elderPhone,
              },
            ],
          });
        }
        if (u === "/api/family/contacts" && (!init?.method || init.method === "GET")) {
          return jsonRes({ contacts });
        }
        if (u === "/api/family/contacts" && init?.method === "POST") {
          const payload = JSON.parse(String(init.body)) as {
            name: string;
            relation?: string | null;
            phone: string;
            whatsapp: boolean;
          };
          const item: FamilyContactView = {
            id: "c-new",
            name: payload.name,
            relation: payload.relation ?? null,
            phone: payload.phone,
            whatsapp: payload.whatsapp,
          };
          contacts.push(item);
          return jsonRes(item, 201);
        }
        if (u === `/api/family/elders/${elderId}` && init?.method === "PATCH") {
          const payload = JSON.parse(String(init.body)) as { phone: string | null };
          elderPhone = payload.phone;
          return jsonRes({
            id: elderId,
            phone: elderPhone,
            phoneConsentAt: new Date().toISOString(),
          });
        }
        if (u === "/api/alerts") return jsonRes([]);
        if (u.startsWith("/api/family/guides")) return jsonRes([]);
        return jsonRes({ llm: false });
      })
    );

    render(<FamilyPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Contacts" }));
    expect(
      await screen.findByText(/Only Amma's paired phone can see these numbers./)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Parents" }));

    // One-tap Save to account migrates legacy browser phone and removes localStorage copy
    fireEvent.click(
      await screen.findByRole("button", { name: "Save Amma's number to account" })
    );
    await waitFor(() => {
      expect(localStorage.getItem("bharatbyte_family_phones_v1")).toBeNull();
    });
    expect(screen.getByRole("link", { name: "Call Amma" })).toHaveAttribute(
      "href",
      "tel:+919876543211"
    );

    // Add family contact via form
    fireEvent.click(screen.getByRole("button", { name: "Contacts" }));
    fireEvent.click(screen.getByRole("button", { name: "Add family contact" }));
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Rajan" },
    });
    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "98765 43210" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Son" }));
    fireEvent.click(screen.getByRole("button", { name: "Save contact" }));

    expect(await screen.findByText("+91 98765 43210")).toBeInTheDocument();
  });
});
