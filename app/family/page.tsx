/**
 * Family dashboard page (/family) for sons and daughters to set up their family,
 * manage parent profiles, pair an elder's phone via QR or word code, revoke, or delete.
 * A "teach" alert's "Teach this" button opens the teach screen prefilled with the
 * elder's request; approving that guide marks the alert as seen.
 * Wakes the database on load, and any family action slower than 1.5s shows a
 * calm "Connecting..." notice instead of looking frozen.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Database,
  Eye,
  Globe,
  History,
  Link2,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  Unlink,
  Users,
  X,
} from "lucide-react";
import { AlertsSection } from "@/components/family/AlertsSection";
import { ElderPhoneControl } from "@/components/family/ElderPhoneControl";
import { FamilyContactsCard } from "@/components/family/FamilyContactsCard";
import { GuidePreviewModal } from "@/components/family/GuidePreviewModal";
import { PairingScreen } from "@/components/family/PairingScreen";
import { TeachTaskModal } from "@/components/family/TeachTaskModal";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import type { AlertView } from "@/lib/contracts";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import {
  addFamilyElder,
  createFamily,
  deleteFamilyElder,
  getFamilyAlerts,
  getFamilyContacts,
  getFamilyDashboard,
  getFamilyGuides,
  markAlertSeen,
  removeFamilyGuide,
  restoreFamilyGuideVersion,
  revokeFamilyElder,
  type FamilyDashboardData,
  type FamilyElderSummary,
  type FamilyGuideItem,
} from "@/lib/familyClient";
import { wakeDatabase } from "@/lib/net";
import type { Lang } from "@/lib/types";

const LEGACY_LOCAL_PHONES_KEY = "bharatbyte_family_phones_v1";

function loadLegacyPhones(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LEGACY_LOCAL_PHONES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "string" && v.trim()) clean[k] = v;
    }
    return clean;
  } catch {
    return {};
  }
}

function clearLegacyPhoneEntry(elderId: string): Record<string, string> {
  const current = loadLegacyPhones();
  const next = { ...current };
  delete next[elderId];
  try {
    if (typeof window !== "undefined") {
      if (Object.keys(next).length === 0) {
        window.localStorage.removeItem(LEGACY_LOCAL_PHONES_KEY);
      } else {
        window.localStorage.setItem(LEGACY_LOCAL_PHONES_KEY, JSON.stringify(next));
      }
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

type FamilyPageState =
  | { view: "loading" }
  | { view: "setup" }
  | { view: "not_configured" }
  | { view: "error"; message: string }
  | { view: "dashboard"; data: FamilyDashboardData };

const LANGUAGE_CHOICES: Array<{ code: Lang; label: string }> = [
  { code: "ta", label: "தமிழ் (Tamil)" },
  { code: "hi", label: "हिंदी (Hindi)" },
  { code: "en", label: "English" },
];

const LANGUAGE_DISPLAY: Record<Lang, string> = {
  ta: "தமிழ் (Tamil)",
  hi: "हिंदी (Hindi)",
  en: "English",
};

function formatPairedDate(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

/** Formats an elder's last active timestamp as a calm relative label. */
function formatLastUsed(iso: string | null | undefined): string {
  if (!iso) return "Not used yet";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "Not used yet";
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 1) return "Last used just now";
  if (diffMin < 60) return `Last used ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last used ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `Last used ${diffDays}d ago`;
}

/** Play a short, gentle two-note chime via Web Audio API; ignores autoplay blocks. */
function playSoftAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playTone(587.33, now, 0.18);
    playTone(880, now + 0.14, 0.25);

    if (typeof ctx.close === "function") {
      setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 600);
    }
  } catch {
    // Ignore browser autoplay or AudioContext unavailability
  }
}

export default function FamilyPage() {
  const [pageState, setPageState] = useState<FamilyPageState>({ view: "loading" });

  // Setup state
  const [familyNameInput, setFamilyNameInput] = useState("");
  const [setupError, setSetupError] = useState<string | null>(null);
  const [creatingFamily, setCreatingFamily] = useState(false);

  // Add-parent modal state
  const [addOpen, setAddOpen] = useState(false);
  const [parentName, setParentName] = useState("");
  const [parentLang, setParentLang] = useState<Lang>("ta");
  const [addError, setAddError] = useState<string | null>(null);
  const [addingParent, setAddingParent] = useState(false);

  // Pairing, revoke, and delete modal state
  const [pairingElder, setPairingElder] = useState<FamilyElderSummary | null>(
    null
  );
  const [revokeTarget, setRevokeTarget] = useState<FamilyElderSummary | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<FamilyElderSummary | null>(
    null
  );
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Live alerts inbox, family contacts, taught guides, & legacy browser phone migration
  const [alerts, setAlerts] = useState<AlertView[]>([]);
  const [contacts, setContacts] = useState<FamilyContactView[]>([]);
  const [legacyLocalPhones, setLegacyLocalPhones] = useState<Record<string, string>>({});
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [guidesByElder, setGuidesByElder] = useState<
    Record<string, FamilyGuideItem[]>
  >({});
  const [teachTarget, setTeachTarget] = useState<{
    elder: FamilyElderSummary;
    editingGuide?: FamilyGuideItem | null;
    /** Set when teaching from an elder's "teach me" alert. */
    fromAlert?: { id: string; requestText: string };
  } | null>(null);
  const [restoreOpenId, setRestoreOpenId] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<FamilyGuideItem | null>(
    null
  );
  const knownAlertIdsRef = useRef<Set<string>>(new Set());
  const alertsSeededRef = useRef(false);
  const guidesLoadedForKeyRef = useRef<string>("");

  const refreshGuidesForElders = useCallback(
    async (eldersList: FamilyElderSummary[]) => {
      if (eldersList.length === 0) {
        setGuidesByElder({});
        return;
      }
      const pairs = await Promise.all(
        eldersList.map(async (elder) => {
          const res = await getFamilyGuides(elder.id);
          return [
            elder.id,
            res.ok
              ? res.data.filter((item) => item.status === "published")
              : [],
          ] as const;
        })
      );
      setGuidesByElder(Object.fromEntries(pairs));
    },
    []
  );

  const loadDashboard = useCallback(async () => {
    const res = await getFamilyDashboard();
    if (res.ok) {
      setPageState({ view: "dashboard", data: res.data });
      const key = res.data.elders.map((e) => e.id).join(",");
      if (key !== guidesLoadedForKeyRef.current) {
        guidesLoadedForKeyRef.current = key;
        void refreshGuidesForElders(res.data.elders);
      }
      void getFamilyContacts().then((cRes) => {
        if (cRes.ok) setContacts(cRes.data);
      });
      return;
    }

    if (res.status === 401 || res.code === "unauthorized") {
      setPageState({ view: "setup" });
      return;
    }

    if (res.status === 503 || res.code === "not_configured") {
      setPageState({ view: "not_configured" });
      return;
    }

    setPageState({ view: "error", message: res.message });
  }, [refreshGuidesForElders]);

  // Wake a sleeping database first (result ignored), then load the dashboard.
  useEffect(() => {
    wakeDatabase();
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    setLegacyLocalPhones(loadLegacyPhones());
    fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { llm?: boolean } | null) => {
        setLlmAvailable(Boolean(data?.llm));
      })
      .catch(() => {
        setLlmAvailable(false);
      });
  }, []);

  async function handleRestoreGuideVersion(
    elder: FamilyElderSummary,
    guideId: string,
    version: number
  ) {
    const res = await restoreFamilyGuideVersion(guideId, version);
    if (res.ok) {
      setRestoreOpenId(null);
      await refreshGuidesForElders(
        pageState.view === "dashboard" ? pageState.data.elders : [elder]
      );
    }
  }

  async function handleRemoveGuide(
    elder: FamilyElderSummary,
    guideId: string
  ) {
    const res = await removeFamilyGuide(guideId);
    if (res.ok) {
      await refreshGuidesForElders(
        pageState.view === "dashboard" ? pageState.data.elders : [elder]
      );
    }
  }

  const refreshAlerts = useCallback(async (allowNotify: boolean) => {
    const res = await getFamilyAlerts();
    if (!res.ok) return;

    if (allowNotify && alertsSeededRef.current) {
      const hasNewUnseen = res.data.some(
        (item) => !item.seen && !knownAlertIdsRef.current.has(item.id)
      );
      if (hasNewUnseen) {
        try {
          if (
            typeof navigator !== "undefined" &&
            typeof navigator.vibrate === "function"
          ) {
            navigator.vibrate([200, 100, 200]);
          }
        } catch {
          // Ignore unsupported vibrate errors
        }
        playSoftAlertChime();
      }
    }

    for (const item of res.data) {
      knownAlertIdsRef.current.add(item.id);
    }
    alertsSeededRef.current = true;
    setAlerts(res.data);
  }, []);

  const isDashboard = pageState.view === "dashboard";

  // True while any family action is waiting on the server (drives the slow notice).
  const familyActionBusy =
    pageState.view === "loading" ||
    creatingFamily ||
    addingParent ||
    actionBusy ||
    busyAlertId !== null;

  const handleClosePairing = useCallback(() => {
    setPairingElder(null);
  }, []);

  const handleElderConnected = useCallback(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // Poll /api/alerts and /api/family every 3s while visible; pause cleanly when tab is hidden
  useEffect(() => {
    if (!isDashboard) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (intervalId !== null) return;
      intervalId = setInterval(() => {
        if (document.visibilityState === "hidden") return;
        void refreshAlerts(true);
        void loadDashboard();
      }, 3000);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    void refreshAlerts(false);
    if (document.visibilityState !== "hidden") {
      startPolling();
    }

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        stopPolling();
      } else {
        void refreshAlerts(true);
        void loadDashboard();
        startPolling();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isDashboard, loadDashboard, refreshAlerts]);

  // Reflect unseen alert count in browser tab title while viewing dashboard
  useEffect(() => {
    if (!isDashboard) return;
    const previousTitle = document.title;
    const unseenCount = alerts.filter((item) => !item.seen).length;
    document.title =
      unseenCount > 0
        ? `(${unseenCount}) BharatByte Family`
        : "BharatByte Family";

    return () => {
      document.title = previousTitle;
    };
  }, [isDashboard, alerts]);

  async function handleMarkSeen(alertId: string) {
    setBusyAlertId(alertId);
    const res = await markAlertSeen(alertId);
    setBusyAlertId(null);
    if (res.ok) {
      setAlerts((prev) =>
        prev.map((item) =>
          item.id === alertId ? { ...item, seen: true } : item
        )
      );
    }
  }

  /** "Teach this" on a teach alert: open the teach screen for that elder, prefilled. */
  function handleTeachFromAlert(alert: AlertView) {
    if (pageState.view !== "dashboard") return;
    const elder =
      pageState.data.elders.find((e) => e.id === alert.elderId) ??
      pageState.data.elders.find((e) => e.displayName === alert.elderName);
    if (!elder) return;
    setTeachTarget({
      elder,
      fromAlert: { id: alert.id, requestText: alert.requestText ?? "" },
    });
  }

  async function handleCreateFamily(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = familyNameInput.trim();
    if (trimmed.length < 1 || trimmed.length > 60) {
      setSetupError("Enter a family name between 1 and 60 characters.");
      return;
    }

    setCreatingFamily(true);
    setSetupError(null);
    const res = await createFamily(trimmed);
    setCreatingFamily(false);

    if (!res.ok) {
      if (res.status === 503 || res.code === "not_configured") {
        setPageState({ view: "not_configured" });
        return;
      }
      setSetupError(res.message);
      return;
    }

    await loadDashboard();
  }

  async function handleAddParent(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = parentName.trim();
    if (trimmed.length < 1 || trimmed.length > 40) {
      setAddError("Please enter a name between 1 and 40 characters.");
      return;
    }

    setAddingParent(true);
    setAddError(null);
    const res = await addFamilyElder({
      displayName: trimmed,
      language: parentLang,
    });
    setAddingParent(false);

    if (!res.ok) {
      setAddError(res.message);
      return;
    }

    setParentName("");
    setAddOpen(false);
    await loadDashboard();
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    setActionBusy(true);
    await revokeFamilyElder(revokeTarget.id);
    setActionBusy(false);
    setRevokeTarget(null);
    await loadDashboard();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setActionBusy(true);
    await deleteFamilyElder(deleteTarget.id);
    setActionBusy(false);
    setDeleteTarget(null);
    await loadDashboard();
  }

  return (
    <main className="min-h-screen bg-[#FFF8EE] px-4 py-6 text-[#1A1F36] sm:py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Back to BharatByte"
            className="inline-flex min-h-[56px] items-center gap-2 rounded-full border-2 border-[#2B3A8F]/20 bg-white px-4 py-2 text-[18px] font-bold text-[#2B3A8F] shadow-sm transition hover:border-[#2B3A8F]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>BharatByte</span>
          </Link>

          <span className="inline-flex items-center gap-2 rounded-full bg-[#2B3A8F]/10 px-4 py-2 text-[15px] font-extrabold text-[#2B3A8F]">
            <Users className="h-5 w-5" aria-hidden="true" />
            <span>Family Space</span>
          </span>
        </header>

        {pageState.view === "loading" && (
          <section className="rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-8 text-center shadow-sm">
            <p className="text-[22px] font-extrabold text-[#2B3A8F]">
              Loading your family...
            </p>
          </section>
        )}

        {pageState.view === "not_configured" && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4 rounded-3xl border-2 border-[#F28C28] bg-white p-6 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <Database
                className="h-8 w-8 shrink-0 text-[#F28C28]"
                aria-hidden="true"
              />
              <h1 className="text-[24px] font-extrabold text-[#2B3A8F]">
                Family setup unavailable
              </h1>
            </div>
            <p className="text-[20px] leading-relaxed font-semibold text-[#1A1F36]">
              Family features need the database. They are not switched on here.
            </p>
          </motion.section>
        )}

        {pageState.view === "error" && (
          <section
            role="alert"
            className="space-y-4 rounded-3xl border-2 border-[#D7263D] bg-white p-6 shadow-sm"
          >
            <p className="text-[22px] font-extrabold text-[#D7263D]">
              {pageState.message}
            </p>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="min-h-[56px] rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[18px] font-bold text-white"
            >
              Try again
            </button>
          </section>
        )}

        {pageState.view === "setup" && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-md sm:p-8"
          >
            <form onSubmit={handleCreateFamily} className="space-y-5">
              <h1 className="text-[28px] leading-tight font-extrabold text-[#2B3A8F]">
                Set up your family
              </h1>
              <p className="text-[18px] text-[#3B4256]">
                Create a space so you can connect your parent&apos;s phone in
                seconds with a QR or 3-word code.
              </p>

              <div>
                <label
                  htmlFor="family-name-input"
                  className="mb-2 block text-[20px] font-extrabold text-[#1A1F36]"
                >
                  Family name
                </label>
                <input
                  id="family-name-input"
                  type="text"
                  maxLength={60}
                  value={familyNameInput}
                  onChange={(e) => setFamilyNameInput(e.target.value)}
                  placeholder="e.g. Rohith's family"
                  className="min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-4 text-[20px] font-semibold focus:border-[#2B3A8F] focus:outline-none"
                />
              </div>

              {setupError && (
                <p
                  role="alert"
                  className="rounded-xl bg-[#D7263D]/10 px-4 py-2 text-[18px] font-bold text-[#D7263D]"
                >
                  {setupError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingFamily}
                className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-6 py-3 text-[22px] font-extrabold text-[#1A1F36] shadow-md transition hover:bg-[#e17e1d] disabled:opacity-60"
              >
                <Check className="h-6 w-6" aria-hidden="true" />
                <span>{creatingFamily ? "Creating..." : "Create"}</span>
              </button>
            </form>
          </motion.section>
        )}

        {pageState.view === "dashboard" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-6 shadow-sm">
              <div>
                <p className="text-[14px] font-bold tracking-wide text-[#0E9F8E] uppercase">
                  Family Dashboard
                </p>
                <h1 className="text-[28px] leading-tight font-extrabold text-[#2B3A8F]">
                  {pageState.data.family.name}
                </h1>
              </div>

              <button
                type="button"
                disabled={pageState.data.elders.length >= 5}
                onClick={() => {
                  setAddError(null);
                  setParentName("");
                  setParentLang("ta");
                  setAddOpen(true);
                }}
                aria-label={
                  pageState.data.elders.length > 0
                    ? "Add another parent"
                    : "Add a parent"
                }
                className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#F28C28] px-5 py-3 text-[20px] font-extrabold text-[#1A1F36] shadow-sm transition hover:bg-[#e17e1d] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-6 w-6" aria-hidden="true" />
                <span>
                  {pageState.data.elders.length >= 5
                    ? "Maximum 5 parents"
                    : pageState.data.elders.length > 0
                      ? "Add another parent"
                      : "Add a parent"}
                </span>
              </button>
            </section>

            <AlertsSection
              alerts={alerts}
              elders={pageState.data.elders}
              busyAlertId={busyAlertId}
              onMarkSeen={(alertId) => void handleMarkSeen(alertId)}
              onTeach={handleTeachFromAlert}
            />

            <FamilyContactsCard
              contacts={contacts}
              elderDisplayName={pageState.data.elders[0]?.displayName ?? null}
              onContactsChange={setContacts}
            />

            {pageState.data.elders.length === 0 ? (
              <section className="rounded-3xl border-2 border-dashed border-[#2B3A8F]/25 bg-white p-8 text-center">
                <p className="text-[22px] font-extrabold text-[#2B3A8F]">
                  No parents added yet
                </p>
                <p className="mt-2 text-[18px] text-[#3B4256]">
                  Tap &quot;Add a parent&quot; above to create a connection code
                  for Amma or Appa.
                </p>
              </section>
            ) : (
              <div id="elders-section" className="space-y-4">
                {pageState.data.elders.map((elder) => {
                  const statusBadge =
                    elder.status === "paired"
                      ? {
                          label: "Connected",
                          classes: "bg-[#0E9F8E]/15 text-[#065E53] border-[#0E9F8E]/40",
                        }
                      : elder.status === "revoked"
                        ? {
                            label: "Disconnected",
                            classes: "bg-[#D7263D] text-white border-[#D7263D]",
                          }
                        : {
                            label: "Waiting for phone",
                            classes: "bg-[#E2E8F0] text-[#334155] border-[#CBD5E1]",
                          };
                  const connectedSinceText = elder.pairedAt
                    ? `Connected since ${formatPairedDate(elder.pairedAt)}`
                    : null;
                  const lastUsedText =
                    elder.status === "not_paired"
                      ? null
                      : formatLastUsed(elder.lastSeenAt);

                  return (
                    <article
                      id={`elder-card-${elder.id}`}
                      key={elder.id}
                      className="space-y-4 rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-6 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="text-[24px] font-extrabold text-[#1A1F36]">
                            {elder.displayName}
                          </h2>
                          <p className="mt-1 inline-flex items-center gap-1.5 text-[18px] font-semibold text-[#2B3A8F]">
                            <Globe className="h-4 w-4" aria-hidden="true" />
                            <span>{LANGUAGE_DISPLAY[elder.language]}</span>
                          </p>
                          {(connectedSinceText || lastUsedText) && (
                            <p className="mt-1 text-[16px] font-semibold text-[#475569]">
                              {[connectedSinceText, lastUsedText]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>

                        <span
                          className={`inline-flex items-center rounded-full border px-4 py-1.5 text-[16px] font-extrabold ${statusBadge.classes}`}
                        >
                          {statusBadge.label}
                        </span>
                      </div>

                      <ElderPhoneControl
                        elder={elder}
                        legacyLocalPhone={legacyLocalPhones[elder.id] ?? null}
                        onUpdated={(elderId, phone, phoneConsentAt) => {
                          setPageState((prev) =>
                            prev.view === "dashboard"
                              ? {
                                  view: "dashboard",
                                  data: {
                                    ...prev.data,
                                    elders: prev.data.elders.map((item) =>
                                      item.id === elderId
                                        ? { ...item, phone, phoneConsentAt }
                                        : item
                                    ),
                                  },
                                }
                              : prev
                          );
                        }}
                        onLegacyCleared={(elderId) => {
                          setLegacyLocalPhones(clearLegacyPhoneEntry(elderId));
                        }}
                      />

                      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                        {elder.status === "not_paired" && (
                          <button
                            type="button"
                            onClick={() => setPairingElder(elder)}
                            aria-label={`Show pairing code for ${elder.displayName}`}
                            className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[18px] font-extrabold text-white shadow-sm transition hover:bg-[#222f74]"
                          >
                            <Link2 className="h-5 w-5" aria-hidden="true" />
                            <span>Show pairing code</span>
                          </button>
                        )}

                        {elder.status === "revoked" && (
                          <button
                            type="button"
                            onClick={() => setPairingElder(elder)}
                            aria-label={`Reconnect ${elder.displayName}'s phone`}
                            className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[18px] font-extrabold text-white shadow-sm transition hover:bg-[#222f74]"
                          >
                            <Link2 className="h-5 w-5" aria-hidden="true" />
                            <span>Reconnect phone</span>
                          </button>
                        )}

                        {elder.status === "paired" && (
                          <>
                            <button
                              type="button"
                              onClick={() => setTeachTarget({ elder })}
                              aria-label={`Teach ${elder.displayName} a task`}
                              className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow-sm transition hover:brightness-95"
                            >
                              <BookOpen className="h-5 w-5" aria-hidden="true" />
                              <span>Teach {elder.displayName} a task</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setRevokeTarget(elder)}
                              aria-label="Disconnect phone"
                              className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#D7263D] bg-white px-5 py-3 text-[18px] font-extrabold text-[#D7263D] transition hover:bg-[#D7263D]/5"
                            >
                              <Unlink className="h-5 w-5" aria-hidden="true" />
                              <span>Disconnect phone</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmName("");
                            setDeleteTarget(elder);
                          }}
                          aria-label={`Remove ${elder.displayName}`}
                          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#E5DAC5] bg-[#FFF8EE] px-4 py-3 text-[18px] font-bold text-[#1A1F36] transition hover:border-[#D7263D] hover:text-[#D7263D]"
                        >
                          <Trash2 className="h-5 w-5" aria-hidden="true" />
                          <span>Remove {elder.displayName}</span>
                        </button>
                      </div>

                      {(guidesByElder[elder.id]?.length ?? 0) > 0 && (
                        <div className="space-y-3 border-t border-[#E5DAC5] pt-4">
                          <h3 className="text-[18px] font-extrabold text-[#2B3A8F]">
                            Taught tasks
                          </h3>
                          <ul className="space-y-2.5">
                            {guidesByElder[elder.id].map((guide) => {
                              const restoreExpanded =
                                restoreOpenId === guide.id;
                              return (
                                <li
                                  key={guide.id}
                                  className="space-y-2.5 rounded-2xl border border-[#2B3A8F]/15 bg-[#FFF8EE]/70 p-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[18px] font-extrabold text-[#1A1F36]">
                                        {guide.task}
                                      </span>
                                      <span className="rounded-full bg-[#2B3A8F]/10 px-2.5 py-0.5 text-[14px] font-extrabold text-[#2B3A8F]">
                                        v{guide.currentVersion}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap gap-2">
                                    {guide.currentGuide && (
                                      <button
                                        type="button"
                                        onClick={() => setPreviewTarget(guide)}
                                        aria-label={`Preview ${guide.task}`}
                                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-[#2B3A8F] px-3.5 py-1.5 text-[15px] font-extrabold text-white"
                                      >
                                        <Eye
                                          className="h-4 w-4"
                                          aria-hidden="true"
                                        />
                                        <span>Preview</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setTeachTarget({
                                          elder,
                                          editingGuide: guide,
                                        })
                                      }
                                      aria-label={`Edit ${guide.task}`}
                                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#2B3A8F]/25 bg-white px-3.5 py-1.5 text-[15px] font-extrabold text-[#2B3A8F]"
                                    >
                                      <Pencil
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                      <span>Edit</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRestoreOpenId(
                                          restoreExpanded ? null : guide.id
                                        )
                                      }
                                      aria-label={`Restore previous version of ${guide.task}`}
                                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#0E9F8E]/40 bg-white px-3.5 py-1.5 text-[15px] font-extrabold text-[#065E53]"
                                    >
                                      <History
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                      <span>Restore previous version</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleRemoveGuide(elder, guide.id)
                                      }
                                      aria-label={`Remove ${guide.task}`}
                                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#D7263D]/30 bg-white px-3.5 py-1.5 text-[15px] font-extrabold text-[#D7263D]"
                                    >
                                      <Trash2
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                      <span>Remove</span>
                                    </button>
                                  </div>

                                  {restoreExpanded && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                      {guide.versions.map((ver) => (
                                        <button
                                          key={ver.version}
                                          type="button"
                                          onClick={() =>
                                            void handleRestoreGuideVersion(
                                              elder,
                                              guide.id,
                                              ver.version
                                            )
                                          }
                                          className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0E9F8E] px-3.5 py-1 text-[15px] font-extrabold text-[#062B27]"
                                        >
                                          Restore v{ver.version}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </div>

      {/* Add a parent sheet */}
      <AnimatePresence>
        {addOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add a parent"
            className="fixed inset-0 z-40 flex items-end justify-center bg-[#1A1F36]/55 p-4 sm:items-center"
          >
            <motion.form
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              onSubmit={handleAddParent}
              className="w-full max-w-lg space-y-5 rounded-3xl border-4 border-[#2B3A8F] bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[24px] font-extrabold text-[#2B3A8F]">
                  Add a parent
                </h2>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  aria-label="Close add parent form"
                  className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl border border-[#E5DAC5] bg-[#FFF8EE] px-4 font-bold"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="parent-name-input"
                  className="mb-2 block text-[18px] font-extrabold text-[#1A1F36]"
                >
                  Name
                </label>
                <input
                  id="parent-name-input"
                  type="text"
                  maxLength={40}
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="e.g. Amma"
                  className="min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-4 text-[20px] font-semibold focus:border-[#2B3A8F] focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-2 text-[18px] font-extrabold text-[#1A1F36]">
                  Language
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {LANGUAGE_CHOICES.map((opt) => {
                    const active = parentLang === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setParentLang(opt.code)}
                        aria-pressed={active}
                        className={`flex min-h-[56px] items-center justify-center rounded-2xl border-2 px-3 py-2 text-[18px] font-bold transition ${
                          active
                            ? "border-[#2B3A8F] bg-[#2B3A8F] text-white"
                            : "border-[#2B3A8F]/25 bg-[#FFF8EE] text-[#1A1F36]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {addError && (
                <p
                  role="alert"
                  className="rounded-xl bg-[#D7263D]/10 px-4 py-2 text-[18px] font-bold text-[#D7263D]"
                >
                  {addError}
                </p>
              )}

              <button
                type="submit"
                disabled={addingParent}
                aria-label="Save parent"
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-5 py-3 text-[20px] font-extrabold text-[#1A1F36] shadow"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
                <span>{addingParent ? "Saving..." : "Save"}</span>
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Disconnect confirmation dialog */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Disconnect phone confirmation"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1F36]/55 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border-4 border-[#D7263D] bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-[#D7263D]">
              <ShieldAlert className="h-7 w-7 shrink-0" aria-hidden="true" />
              <h2 className="text-[22px] font-extrabold">
                Disconnect {revokeTarget.displayName}&apos;s phone?
              </h2>
            </div>
            <p className="text-[18px] text-[#3B4256]">
              {revokeTarget.displayName}&apos;s phone will stop getting your guides
              and help. Her guides are kept. You can reconnect any time.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="min-h-[56px] rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] font-bold text-[#1A1F36]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleConfirmRevoke()}
                className="min-h-[56px] rounded-2xl bg-[#D7263D] font-extrabold text-white"
              >
                {actionBusy ? "Working..." : "Disconnect"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove confirmation dialog */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Remove parent confirmation"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1F36]/55 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border-4 border-[#D7263D] bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-[#D7263D]">
              <Trash2 className="h-7 w-7 shrink-0" aria-hidden="true" />
              <h2 className="text-[22px] font-extrabold">
                Remove {deleteTarget.displayName}?
              </h2>
            </div>
            <p className="text-[18px] font-semibold text-[#1A1F36]">
              This deletes everything about {deleteTarget.displayName},
              including their phone connection and pairing codes.
            </p>
            <div>
              <label
                htmlFor="confirm-remove-elder-name"
                className="mb-1.5 block text-[17px] font-bold text-[#1A1F36]"
              >
                Type &quot;{deleteTarget.displayName}&quot; to confirm
              </label>
              <input
                id="confirm-remove-elder-name"
                type="text"
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                placeholder={deleteTarget.displayName}
                aria-label={`Type ${deleteTarget.displayName} to confirm`}
                className="min-h-[56px] w-full rounded-2xl border-2 border-[#D7263D]/40 bg-[#FFF8EE] px-4 text-[18px] font-bold text-[#1A1F36]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmName("");
                  setDeleteTarget(null);
                }}
                className="min-h-[56px] rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] font-bold text-[#1A1F36]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  actionBusy ||
                  deleteConfirmName.trim() !== deleteTarget.displayName
                }
                onClick={() => void handleConfirmDelete()}
                className="min-h-[56px] rounded-2xl bg-[#D7263D] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                {actionBusy ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-screen pairing flow */}
      <AnimatePresence>
        {pairingElder && (
          <PairingScreen
            elder={pairingElder}
            onClose={handleClosePairing}
            onConnected={handleElderConnected}
          />
        )}
      </AnimatePresence>

      {/* "Connecting... this can take a few seconds" after 1.5s of waiting */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] mx-auto max-w-md">
        <SlowActionNotice busy={familyActionBusy} className="shadow-lg" />
      </div>

      {/* Full-screen Teach a task flow */}
      <AnimatePresence>
        {teachTarget && (
          <TeachTaskModal
            key={
              teachTarget.editingGuide
                ? `edit_${teachTarget.editingGuide.id}_v${teachTarget.editingGuide.currentVersion}`
                : `new_${teachTarget.elder.id}_${teachTarget.fromAlert?.id ?? ""}`
            }
            elder={teachTarget.elder}
            llmAvailable={llmAvailable}
            editingGuide={teachTarget.editingGuide ?? null}
            initialTaskTitle={teachTarget.fromAlert?.requestText ?? ""}
            onClose={() => setTeachTarget(null)}
            onSaved={() => {
              if (pageState.view === "dashboard") {
                void refreshGuidesForElders(pageState.data.elders);
              }
              // The family has answered this teach request: mark its alert as seen.
              const sourceAlertId = teachTarget.fromAlert?.id;
              if (sourceAlertId) {
                void handleMarkSeen(sourceAlertId);
              }
            }}
          />
        )}
      </AnimatePresence>

      {/* Preview a saved family guide with the elder "real_app" PhoneFrame + voice */}
      {previewTarget?.currentGuide && pageState.view === "dashboard" && (
        <GuidePreviewModal
          guide={previewTarget.currentGuide}
          appName={previewTarget.app}
          familyName={pageState.data.family.name}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </main>
  );
}
