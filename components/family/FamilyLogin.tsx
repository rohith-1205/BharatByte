/**
 * The /family screen when nobody is logged in: "Log in" and "Create family account" tabs,
 * plus "Forgot password? Use your recovery code". Signup and recovery hand the new
 * recovery code to the page, which shows it once on a full-screen card.
 */
"use client";

import { useState } from "react";
import { KeyRound, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { FormMessage } from "@/components/family/FormMessage";
import { PasswordField } from "@/components/family/PasswordField";
import { logInFamily, recoverFamily, signUpFamily } from "@/lib/accountClient";

type Mode = "login" | "signup" | "recover";

const INPUT_CLASS =
  "min-h-12 w-full rounded-control border border-line bg-surface px-4 text-[16px] text-ink hover:border-muted disabled:opacity-50";
const LABEL_CLASS = "mb-2 block text-[16px] font-bold text-ink";
const SUBMIT_CLASS =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-control border border-primary px-6 py-3 text-[16px] font-bold transition-colors duration-150 ease-calm disabled:cursor-not-allowed disabled:opacity-50";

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
    `flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[6px] px-3 text-[16px] font-bold transition-colors duration-150 ease-calm ${
      active ? "bg-surface text-primary shadow-soft ring-1 ring-line" : "text-muted hover:text-ink"
    }`;

  return (
    <section className="rounded-card border border-line bg-surface p-6 shadow-soft sm:p-8">
      <div className="space-y-5">
        <div className="space-y-2 text-center">
          <p className="text-[16px] font-bold text-primary">BharatByte for families</p>
          <h1 className="font-display text-[26px] font-bold text-ink">
            {mode === "recover" ? "Get back in" : "Your family space"}
          </h1>
          <p className="text-[16px] text-muted">
            {mode === "recover"
              ? "Use the recovery code you saved when you made your account."
              : "Only your family can open this dashboard."}
          </p>
          <p className="inline-flex items-center gap-2 text-[14px] font-medium text-success-ink">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Your parent&apos;s screens never leave their phone.</span>
          </p>
        </div>

        {mode !== "recover" && (
          <div className="flex gap-1 rounded-control border border-line bg-page p-1">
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
              <span>Create account</span>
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
              className={`${SUBMIT_CLASS} bg-primary text-white hover:bg-primary-hover`}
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
              className={`${SUBMIT_CLASS} bg-primary text-white hover:bg-primary-hover`}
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
              className={`${SUBMIT_CLASS} bg-primary text-white hover:bg-primary-hover`}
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
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-control text-[16px] font-bold text-primary underline-offset-4 hover:underline"
          >
            <LogIn className="h-5 w-5" aria-hidden="true" />
            <span>Back to log in</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => switchMode("recover")}
            aria-label="Forgot password? Use your recovery code"
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-control text-[16px] font-bold text-primary underline-offset-4 hover:underline"
          >
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            <span>Forgot password? Use your recovery code</span>
          </button>
        )}
      </div>
    </section>
  );
}
