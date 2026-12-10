/**
 * UI tests for family login on /family (fetch mocked): log in with a generic error, forgot
 * password with a recovery code, the one-time recovery card, the "Secure your family"
 * banner for old families, and the Account menu (devices, sign out).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import FamilyPage from "@/app/family/page";

type Handler = (init?: RequestInit) => { status: number; body: unknown };

const jsonResponse = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

const unauthorized = {
  status: 401,
  body: { error: { code: "unauthorized", message: "Please log in to your family account." } },
};

/** Installs a fetch mock routed by "METHOD path"; unknown calls get an empty 200 list. */
function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const key = `${method} ${String(url)}`;
    const handler = routes[key];
    if (handler) {
      const { status, body } = handler(init);
      return jsonResponse(status, body);
    }
    if (String(url) === "/api/alerts" || String(url) === "/api/family/contacts") {
      return jsonResponse(200, String(url) === "/api/alerts" ? [] : { contacts: [] });
    }
    return jsonResponse(200, {});
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function dashboard(hasLogin: boolean) {
  return {
    status: 200,
    body: {
      family: { id: "fam-1", name: "Sharma family" },
      account: { email: hasLogin ? "priya@example.com" : null, hasLogin },
      elders: [],
    },
  };
}

describe("Family login UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("log in: wrong password shows the generic error, right password opens the dashboard", async () => {
    let loggedIn = false;
    const fetchMock = mockApi({
      "GET /api/family": () => (loggedIn ? dashboard(true) : unauthorized),
      "POST /api/family/login": (init) => {
        const sent = JSON.parse(String(init?.body)) as { password: string };
        if (sent.password !== "right-password-1") {
          return {
            status: 401,
            body: { error: { code: "unauthorized", message: "Email or password is wrong" } },
          };
        }
        loggedIn = true;
        return { status: 200, body: { family: { id: "fam-1", name: "Sharma family" } } };
      },
    });

    render(<FamilyPage />);

    const email = await screen.findByLabelText("Email");
    expect(screen.getByRole("button", { name: "Log in" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(email, { target: { value: "priya@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-password" } });

    // Show / hide password.
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(await screen.findByRole("button", { name: "Hide password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Log in to family dashboard" }));
    expect(await screen.findByText("Email or password is wrong")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "right-password-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in to family dashboard" }));

    expect(await screen.findByText("Sharma family")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Account" })).toBeInTheDocument();
    expect(screen.queryByText("Secure your family: set an email and password")).not.toBeInTheDocument();

    const loginCall = fetchMock.mock.calls.find(([u]) => String(u) === "/api/family/login");
    expect(new Headers(loginCall?.[1]?.headers).get("content-type")).toBe("application/json");
  });

  it("signup shows a strength hint, and the recovery card needs 'I have saved it' before Continue", async () => {
    let signedUp = false;
    mockApi({
      "GET /api/family": () => (signedUp ? dashboard(true) : unauthorized),
      "POST /api/family/signup": () => {
        signedUp = true;
        return {
          status: 201,
          body: { family: { id: "fam-1", name: "Sharma family" }, recoveryCode: "lotus-river-lamp-tiger-42" },
        };
      },
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<FamilyPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Create family account" }));
    fireEvent.change(await screen.findByLabelText("Family name"), { target: { value: "Sharma family" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "priya@example.com" } });
    expect(screen.getByText("Password strength: Use 8 or more characters")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Masala-Dosa-2026!" } });
    expect(await screen.findByText("Password strength: Strong")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Create my family account" }));

    const card = await screen.findByRole("dialog", { name: "Your recovery code" });
    expect(within(card).getByText("lotus-river-lamp-tiger-42")).toBeInTheDocument();
    expect(
      within(card).getByText("Keep this safe. It's the only way back in if you forget your password.")
    ).toBeInTheDocument();

    fireEvent.click(within(card).getByRole("button", { name: "Copy recovery code" }));
    expect(await within(card).findByText("Copied!")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("lotus-river-lamp-tiger-42");

    const continueButton = within(card).getByRole("button", { name: "Continue to family dashboard" });
    expect(continueButton).toBeDisabled();
    fireEvent.click(within(card).getByLabelText("I have saved it"));
    expect(continueButton).toBeEnabled();
    fireEvent.click(continueButton);

    expect(await screen.findByText("Sharma family")).toBeInTheDocument();
    expect(screen.queryByText("lotus-river-lamp-tiger-42")).not.toBeInTheDocument();
  });

  it("forgot password: the recovery code form resets and shows the new code once", async () => {
    let recovered = false;
    const fetchMock = mockApi({
      "GET /api/family": () => (recovered ? dashboard(true) : unauthorized),
      "POST /api/family/recover": () => {
        recovered = true;
        return {
          status: 200,
          body: { family: { id: "fam-1", name: "Sharma family" }, recoveryCode: "new-code-words-here-77" },
        };
      },
    });

    render(<FamilyPage />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Forgot password? Use your recovery code" })
    );
    fireEvent.change(await screen.findByLabelText("Recovery code"), {
      target: { value: "mango-river-lamp-tiger-42" },
    });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "priya@example.com" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "fresh-start-77" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset my password" }));

    const card = await screen.findByRole("dialog", { name: "Your recovery code" });
    expect(within(card).getByText("new-code-words-here-77")).toBeInTheDocument();
    const sent = fetchMock.mock.calls.find(([u]) => String(u) === "/api/family/recover");
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
      email: "priya@example.com",
      recoveryCode: "mango-river-lamp-tiger-42",
      newPassword: "fresh-start-77",
    });
  });

  it("old family without a login sees the banner, can still use the dashboard, and sets a login", async () => {
    let hasLogin = false;
    mockApi({
      "GET /api/family": () => dashboard(hasLogin),
      "POST /api/family/set-login": () => {
        hasLogin = true;
        return {
          status: 200,
          body: { family: { id: "fam-1", name: "Sharma family" }, recoveryCode: "olive-cloud-mint-bear-15" },
        };
      },
    });

    render(<FamilyPage />);

    expect(await screen.findByText("Secure your family: set an email and password")).toBeInTheDocument();
    // Not blocked: the dashboard is right there.
    expect(screen.getByText("Sharma family")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Parents" }));
    expect(screen.getByRole("button", { name: "Add a parent" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Set an email and password" }));
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "priya@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "chai-and-dosa-2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Save my login" }));

    const card = await screen.findByRole("dialog", { name: "Your recovery code" });
    fireEvent.click(within(card).getByLabelText("I have saved it"));
    fireEvent.click(within(card).getByRole("button", { name: "Continue to family dashboard" }));

    expect(await screen.findByText("priya@example.com")).toBeInTheDocument();
    expect(screen.queryByText("Secure your family: set an email and password")).not.toBeInTheDocument();
  });

  it("Account menu: devices list signs out another device, and Sign out returns to the login screen", async () => {
    let signedIn = true;
    const fetchMock = mockApi({
      "GET /api/family": () => (signedIn ? dashboard(true) : unauthorized),
      "GET /api/family/sessions": () => ({
        status: 200,
        body: {
          sessions: [
            { id: "s-1", label: "Chrome on Windows", createdAt: "2026-12-01T10:00:00.000Z", lastUsedAt: "2026-12-10T10:00:00.000Z", current: true },
            { id: "s-2", label: "Safari on iPhone", createdAt: "2026-11-20T10:00:00.000Z", lastUsedAt: "2026-12-05T10:00:00.000Z", current: false },
          ],
        },
      }),
      "DELETE /api/family/sessions/s-2": () => ({ status: 200, body: { ok: true } }),
      "POST /api/family/logout": () => {
        signedIn = false;
        return { status: 200, body: { ok: true } };
      },
    });

    render(<FamilyPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Account" }));
    expect(await screen.findByRole("menuitem", { name: "Change password" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Sign out of all devices" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "Devices" }));

    const sheet = await screen.findByRole("dialog", { name: "Devices" });
    expect(await within(sheet).findByText("Safari on iPhone")).toBeInTheDocument();
    expect(within(sheet).getByText("This device")).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Sign out Safari on iPhone" }));
    await waitFor(() => {
      expect(screen.queryByText("Safari on iPhone")).not.toBeInTheDocument();
    });
    expect(within(sheet).getByText("Chrome on Windows")).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Close devices" }));
    expect(screen.queryByRole("dialog", { name: "Devices" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sign out" }));

    expect(await screen.findByRole("button", { name: "Log in to family dashboard" })).toBeInTheDocument();
    expect(screen.queryByText("Sharma family")).not.toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls.find(([u]) => String(u) === "/api/family/sessions/s-2");
    expect(new Headers(deleteCall?.[1]?.headers).get("content-type")).toBe("application/json");
  });
});
