/**
 * "Account" menu on the family dashboard header: Devices (list + sign a device out),
 * Change password, Sign out, and Sign out of all devices.
 */
"use client";

import { useState } from "react";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  ShieldOff,
  UserCircle,
  X,
} from "lucide-react";
import { FormMessage } from "@/components/family/FormMessage";
import { PasswordField } from "@/components/family/PasswordField";
import {
  changeFamilyPassword,
  listFamilyDevices,
  logOutAllDevices,
  logOutFamily,
  signOutDevice,
} from "@/lib/accountClient";
import type { FamilyDevice } from "@/lib/contracts/account";

type Panel = "devices" | "password" | null;

const MENU_ITEM =
  "flex min-h-[56px] w-full items-center gap-3 rounded-control px-4 text-left text-[18px] font-bold transition-colors";

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

/** Plain modal frame shared by the Devices and Change password panels. */
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/50 p-4 sm:items-center"
    >
      <div className="max-h-[90dvh] overscroll-contain w-full max-w-lg space-y-4 overflow-y-auto rounded-card bg-surface p-6 shadow-soft">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[24px] font-bold text-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title.toLowerCase()}`}
            className="inline-flex min-h-[56px] items-center gap-2 rounded-control border border-primary/20 px-3 text-[16px] font-bold text-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AccountMenu({
  hasLogin,
  onSignedOut,
}: {
  hasLogin: boolean;
  onSignedOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [devices, setDevices] = useState<FamilyDevice[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordDone, setPasswordDone] = useState(false);

  async function openDevices() {
    setOpen(false);
    setPanel("devices");
    setMessage(null);
    setDevices(null);
    const res = await listFamilyDevices();
    if (res.ok) setDevices(res.data);
    else setMessage(res.message);
  }

  async function handleSignOutDevice(device: FamilyDevice) {
    setBusy(true);
    const res = await signOutDevice(device.id);
    setBusy(false);
    if (!res.ok) {
      setMessage(res.message);
      return;
    }
    if (device.current) {
      onSignedOut();
      return;
    }
    setDevices((prev) => prev?.filter((d) => d.id !== device.id) ?? null);
  }

  async function handleSignOut(everywhere: boolean) {
    setOpen(false);
    setBusy(true);
    const res = everywhere ? await logOutAllDevices(false) : await logOutFamily();
    setBusy(false);
    // Even if the server call failed, the session is unusable from here on.
    if (res.ok || res.status === 401) onSignedOut();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setBusy(true);
    const res = await changeFamilyPassword({ currentPassword, newPassword });
    setBusy(false);
    if (!res.ok) {
      setMessage(res.message);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setPasswordDone(true);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account"
        className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface px-3 text-[16px] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft"
      >
        <UserCircle className="h-5 w-5" aria-hidden="true" />
        <span>Account</span>
        <ChevronDown className="h-5 w-5" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-2 w-72 space-y-1 rounded-card border border-primary/15 bg-surface p-2 shadow-soft"
        >
          <button
            type="button"
            role="menuitem"
            aria-label="Devices"
            onClick={() => void openDevices()}
            className={`${MENU_ITEM} text-primary hover:bg-primary/10`}
          >
            <MonitorSmartphone className="h-6 w-6" aria-hidden="true" />
            <span>Devices</span>
          </button>
          {hasLogin && (
            <button
              type="button"
              role="menuitem"
              aria-label="Change password"
              onClick={() => {
                setOpen(false);
                setMessage(null);
                setPasswordDone(false);
                setPanel("password");
              }}
              className={`${MENU_ITEM} text-success-ink hover:bg-success/10`}
            >
              <KeyRound className="h-6 w-6" aria-hidden="true" />
              <span>Change password</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            aria-label="Sign out"
            disabled={busy}
            onClick={() => void handleSignOut(false)}
            className={`${MENU_ITEM} text-ink hover:bg-primary-soft`}
          >
            <LogOut className="h-6 w-6" aria-hidden="true" />
            <span>Sign out</span>
          </button>
          <button
            type="button"
            role="menuitem"
            aria-label="Sign out of all devices"
            disabled={busy}
            onClick={() => void handleSignOut(true)}
            className={`${MENU_ITEM} text-warning-ink hover:bg-primary-soft`}
          >
            <ShieldOff className="h-6 w-6" aria-hidden="true" />
            <span>Sign out of all devices</span>
          </button>
        </div>
      )}

      {panel === "devices" && (
        <Sheet title="Devices" onClose={() => setPanel(null)}>
          <p className="text-[18px] text-muted">
            Browsers where your family account is signed in.
          </p>
          <FormMessage message={message} />
          {devices === null && !message && (
            <p className="text-[18px] font-bold text-primary">Loading devices...</p>
          )}
          <ul className="space-y-3">
            {devices?.map((device) => (
              <li
                key={device.id}
                className={`space-y-2 rounded-control border p-4 ${
                  device.current
                    ? "border-success bg-success/10"
                    : "border-primary/15 bg-page"
                }`}
              >
                <p className="flex flex-wrap items-center gap-2 text-[20px] font-bold text-ink">
                  <MonitorSmartphone className="h-5 w-5 text-primary" aria-hidden="true" />
                  <span>{device.label}</span>
                  {device.current && (
                    <span className="rounded-full bg-success px-3 py-0.5 text-[14px] font-bold text-white">
                      This device
                    </span>
                  )}
                </p>
                <p className="text-[16px] font-medium text-muted">
                  Signed in {formatWhen(device.createdAt)} · Last used{" "}
                  {formatWhen(device.lastUsedAt)}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOutDevice(device)}
                  aria-label={`Sign out ${device.label}`}
                  className="inline-flex min-h-[56px] items-center gap-2 rounded-control bg-primary px-4 text-[18px] font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
                >
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                  <span>Sign out this device</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}

      {panel === "password" && (
        <Sheet title="Change password" onClose={() => setPanel(null)}>
          {passwordDone ? (
            <p
              role="status"
              className="rounded-control bg-success/15 px-4 py-3 text-[20px] font-bold text-success-ink"
            >
              Password changed. Other devices were signed out.
            </p>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
              <PasswordField
                id="current-password-input"
                label="Current password"
                value={currentPassword}
                onChange={setCurrentPassword}
              />
              <PasswordField
                id="new-password-input"
                label="New password"
                value={newPassword}
                onChange={setNewPassword}
                showStrength
                autoComplete="new-password"
              />
              <FormMessage message={message} />
              <button
                type="submit"
                disabled={busy}
                aria-label="Save new password"
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 text-[20px] font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
              >
                <KeyRound className="h-6 w-6" aria-hidden="true" />
                <span>{busy ? "Saving..." : "Save new password"}</span>
              </button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
}
