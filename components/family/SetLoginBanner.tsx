/**
 * Top banner for older families that have no login yet: "Secure your family: set an
 * email and password". It opens a small form; the dashboard stays usable either way.
 */
"use client";

import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { FormMessage } from "@/components/family/FormMessage";
import { PasswordField } from "@/components/family/PasswordField";
import { setFamilyLogin } from "@/lib/accountClient";

export function SetLoginBanner({
  onRecoveryCode,
}: {
  onRecoveryCode: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Please fill in your email and password.");
      return;
    }
    setBusy(true);
    const res = await setFamilyLogin({ email, password });
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPassword("");
    onRecoveryCode(res.data.recoveryCode);
  }

  return (
    <section className="space-y-4 rounded-3xl border-2 border-[#F28C28] bg-gradient-to-r from-[#F28C28]/20 via-[#FFF8EE] to-[#0E9F8E]/15 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[20px] font-extrabold text-[#1A1F36]">
          <ShieldCheck className="h-7 w-7 shrink-0 text-[#F28C28]" aria-hidden="true" />
          <span>Secure your family: set an email and password</span>
        </p>
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Set an email and password"
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#F28C28] px-5 text-[18px] font-extrabold text-[#1A1F36] shadow-sm transition hover:bg-[#e17e1d]"
          >
            <Lock className="h-5 w-5" aria-hidden="true" />
            <span>Set login</span>
          </button>
        )}
      </div>

      {open && (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="set-login-email"
              className="mb-2 block text-[20px] font-extrabold text-[#1A1F36]"
            >
              Email
            </label>
            <input
              id="set-login-email"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 text-[20px] font-semibold focus:border-[#2B3A8F] focus:outline-none"
            />
          </div>
          <PasswordField
            id="set-login-password"
            label="Password"
            value={password}
            onChange={setPassword}
            showStrength
            autoComplete="new-password"
          />
          <FormMessage message={error} />
          <button
            type="submit"
            disabled={busy}
            aria-label="Save my login"
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 text-[20px] font-extrabold text-white transition hover:bg-[#22307a] disabled:opacity-60"
          >
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            <span>{busy ? "Saving..." : "Save my login"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
