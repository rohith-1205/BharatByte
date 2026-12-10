/**
 * The /family screen when nobody is logged in: "Log in" and "Create family account" tabs,
 * plus "Forgot password? Use your recovery code". Signup and recovery hand the new
 * recovery code to the page, which shows it once on a full-screen card.
 */
"use client";

import { useState } from "react";
import { KeyRound, LogIn, UserPlus } from "lucide-react";
import { FormMessage } from "@/components/family/FormMessage";
import { PasswordField } from "@/components/family/PasswordField";
import { logInFamily, recoverFamily, signUpFamily } from "@/lib/accountClient";

type Mode = "login" | "signup" | "recover";

const INPUT_CLASS =
  "min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-4 text-[20px] font-semibold focus:border-[#2B3A8F] focus:outline-none";
const LABEL_CLASS = "mb-2 block text-[20px] font-extrabold text-[#1A1F36]";
const SUBMIT_CLASS =
  "flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3 text-[22px] font-extrabold shadow-md transition disabled:opacity-60";

export function FamilyLogin({
  onLoggedIn,
  onRecoveryCode,
  onNotConfigured,
}: {
  onLoggedIn: () => void;
  onRecoveryCode: (code: string) => void;
  onNotConfigured: () => void;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const [familyName, setFamilyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "signup" && !familyName.trim()) {
      setError("Please enter a family name.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Please fill in your email and password.");
      return;
    }

    setBusy(true);
    // Log in just signs in; signup and recovery also return a one-time recovery code.
    const res =
      mode === "login"
        ? await logInFamily({ email, password })
        : mode === "signup"
          ? await signUpFamily({ familyName: familyName.trim(), email, password })
          : await recoverFamily({ email, recoveryCode, newPassword: password });
    setBusy(false);

    if (!res.ok) {
      if (res.status === 503 || res.code === "not_configured") {
        onNotConfigured();
        return;
      }
      setError(res.message);
      return;
    }

    setPassword("");
    if ("recoveryCode" in res.data && typeof res.data.recoveryCode === "string") {
      onRecoveryCode(res.data.recoveryCode);
    } else {
      onLoggedIn();
    }
  }

  const tabClass = (active: boolean) =>
    `flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl px-3 text-[18px] font-extrabold transition ${
      active
        ? "bg-[#2B3A8F] text-white shadow-md"
        : "bg-white text-[#2B3A8F] hover:bg-[#2B3A8F]/10"
    }`;

  return (
    <section className="overflow-hidden rounded-3xl border-2 border-[#2B3A8F]/20 bg-white shadow-md">
      <div className="bg-gradient-to-r from-[#2B3A8F] via-[#3B4FB8] to-[#0E9F8E] px-6 py-5 text-white sm:px-8">
        <h1 className="text-[28px] leading-tight font-extrabold">
          {mode === "recover" ? "Get back in" : "Your family space"}
        </h1>
        <p className="mt-1 text-[18px] font-semibold text-white/90">
          {mode === "recover"
            ? "Use the recovery code you saved when you made your account."
            : "Only your family can open this dashboard."}
        </p>
      </div>

      <div className="space-y-5 p-6 sm:p-8">
        {mode !== "recover" && (
          <div className="flex gap-2 rounded-3xl bg-[#2B3A8F]/10 p-1.5">
            <button
              type="button"
              aria-pressed={mode === "login"}
              aria-label="Log in"
              onClick={() => switchMode("login")}
              className={tabClass(mode === "login")}
            >
              <LogIn className="h-5 w-5" aria-hidden="true" />
              <span>Log in</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === "signup"}
              aria-label="Create family account"
              onClick={() => switchMode("signup")}
              className={tabClass(mode === "signup")}
            >
              <UserPlus className="h-5 w-5" aria-hidden="true" />
              <span>Create family account</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {mode === "signup" && (
            <div>
              <label htmlFor="family-name-input" className={LABEL_CLASS}>
                Family name
              </label>
              <input
                id="family-name-input"
                type="text"
                maxLength={60}
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="e.g. Rohith's family"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div>
            <label htmlFor="family-email-input" className={LABEL_CLASS}>
              Email
            </label>
            <input
              id="family-email-input"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={INPUT_CLASS}
            />
          </div>

          {mode === "recover" && (
            <div>
              <label htmlFor="family-recovery-input" className={LABEL_CLASS}>
                Recovery code
              </label>
              <input
                id="family-recovery-input"
                type="text"
                autoComplete="off"
                maxLength={120}
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="mango-river-lamp-tiger-42"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
          )}

          <PasswordField
            id="family-password-input"
            label={mode === "recover" ? "New password" : "Password"}
            value={password}
            onChange={setPassword}
            showStrength={mode !== "login"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />

          <FormMessage message={error} />

          {mode === "login" && (
            <button
              type="submit"
              disabled={busy}
              aria-label="Log in to family dashboard"
              className={`${SUBMIT_CLASS} bg-[#2B3A8F] text-white hover:bg-[#22307a]`}
            >
              <LogIn className="h-6 w-6" aria-hidden="true" />
              <span>{busy ? "Logging in..." : "Log in"}</span>
            </button>
          )}
          {mode === "signup" && (
            <button
              type="submit"
              disabled={busy}
              aria-label="Create my family account"
              className={`${SUBMIT_CLASS} bg-[#F28C28] text-[#1A1F36] hover:bg-[#e17e1d]`}
            >
              <UserPlus className="h-6 w-6" aria-hidden="true" />
              <span>{busy ? "Creating..." : "Create account"}</span>
            </button>
          )}
          {mode === "recover" && (
            <button
              type="submit"
              disabled={busy}
              aria-label="Reset my password"
              className={`${SUBMIT_CLASS} bg-[#0E9F8E] text-white hover:bg-[#0b8678]`}
            >
              <KeyRound className="h-6 w-6" aria-hidden="true" />
              <span>{busy ? "Checking..." : "Reset password"}</span>
            </button>
          )}
        </form>

        {mode === "recover" ? (
          <button
            type="button"
            onClick={() => switchMode("login")}
            aria-label="Back to log in"
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl text-[18px] font-bold text-[#2B3A8F] underline-offset-4 hover:underline"
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            <span>Back to log in</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => switchMode("recover")}
            aria-label="Forgot password? Use your recovery code"
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl text-[18px] font-bold text-[#0E9F8E] underline-offset-4 hover:underline"
          >
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            <span>Forgot password? Use your recovery code</span>
          </button>
        )}
      </div>
    </section>
  );
}
