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
  "flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-4 text-left text-[18px] font-bold transition";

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
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#1A1F36]/50 p-4 sm:items-center"
    >
      <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[24px] font-extrabold text-[#2B3A8F]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title.toLowerCase()}`}
            className="inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#2B3A8F]/20 px-3 text-[16px] font-bold text-[#2B3A8F]"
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
        className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-4 text-[18px] font-extrabold text-[#2B3A8F] shadow-sm transition hover:bg-[#2B3A8F]/5"
      >
        <UserCircle className="h-6 w-6" aria-hidden="true" />
        <span>Account</span>
        <ChevronDown className="h-5 w-5" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-2 w-72 space-y-1 rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-2 shadow-xl"
        >
          <button
            type="button"
            role="menuitem"
            aria-label="Devices"
            onClick={() => void openDevices()}
            className={`${MENU_ITEM} text-[#2B3A8F] hover:bg-[#2B3A8F]/10`}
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
              className={`${MENU_ITEM} text-[#0B7A6D] hover:bg-[#0E9F8E]/10`}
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
            className={`${MENU_ITEM} text-[#1A1F36] hover:bg-[#F28C28]/15`}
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
            className={`${MENU_ITEM} text-[#7A3E06] hover:bg-[#F28C28]/15`}
          >
            <ShieldOff className="h-6 w-6" aria-hidden="true" />
            <span>Sign out of all devices</span>
          </button>
        </div>
      )}

      {panel === "devices" && (
        <Sheet title="Devices" onClose={() => setPanel(null)}>
          <p className="text-[18px] text-[#3B4256]">
            Browsers where your family account is signed in.
          </p>
          <FormMessage message={message} />
          {devices === null && !message && (
            <p className="text-[18px] font-bold text-[#2B3A8F]">Loading devices...</p>
          )}
          <ul className="space-y-3">
            {devices?.map((device) => (
              <li
                key={device.id}
                className={`space-y-2 rounded-2xl border-2 p-4 ${
                  device.current
                    ? "border-[#0E9F8E] bg-[#0E9F8E]/10"
                    : "border-[#2B3A8F]/15 bg-[#FFF8EE]"
                }`}
              >
                <p className="flex flex-wrap items-center gap-2 text-[20px] font-extrabold text-[#1A1F36]">
                  <MonitorSmartphone className="h-5 w-5 text-[#2B3A8F]" aria-hidden="true" />
                  <span>{device.label}</span>
                  {device.current && (
                    <span className="rounded-full bg-[#0E9F8E] px-3 py-0.5 text-[14px] font-extrabold text-white">
                      This device
                    </span>
                  )}
                </p>
                <p className="text-[16px] font-semibold text-[#475569]">
                  Signed in {formatWhen(device.createdAt)} · Last used{" "}
                  {formatWhen(device.lastUsedAt)}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOutDevice(device)}
                  aria-label={`Sign out ${device.label}`}
                  className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#2B3A8F] px-4 text-[18px] font-bold text-white transition hover:bg-[#22307a] disabled:opacity-60"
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
              className="rounded-2xl bg-[#0E9F8E]/15 px-4 py-3 text-[20px] font-extrabold text-[#065E53]"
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
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E9F8E] px-5 text-[20px] font-extrabold text-white transition hover:bg-[#0b8678] disabled:opacity-60"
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
