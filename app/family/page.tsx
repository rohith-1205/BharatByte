/**
 * Family dashboard page (/family) for sons and daughters. Shows log in / create account
 * when signed out, the one-time recovery code card, an Account menu, and a "secure your
 * family" banner for older families without a login. Once in, they set up their family,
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
  Bell,
  BookOpen,
  Check,
  Database,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";
import { AccountMenu } from "@/components/family/AccountMenu";
import { AlertsSection } from "@/components/family/AlertsSection";
import { ElderPhoneControl } from "@/components/family/ElderPhoneControl";
import { FamilyContactsCard } from "@/components/family/FamilyContactsCard";
import { GuidePreviewModal } from "@/components/family/GuidePreviewModal";
import { FamilyLogin } from "@/components/family/FamilyLogin";
import { FamilyNav, type FamilySection } from "@/components/family/FamilyNav";
import { ParentCard } from "@/components/family/ParentCard";
import { TaughtGuides } from "@/components/family/TaughtGuides";
import { PairingScreen } from "@/components/family/PairingScreen";
import { RecoveryCodeCard } from "@/components/family/RecoveryCodeCard";
import { SetLoginBanner } from "@/components/family/SetLoginBanner";
import { TeachTaskModal } from "@/components/family/TeachTaskModal";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { SectionErrorBoundary } from "@/components/SectionErrorBoundary";
import { Badge, Button, Card, EmptyState, HeaderBand, PageHeader } from "@/components/ui";
import { fetchJson } from "@/lib/net";
import type { AlertView } from "@/lib/contracts";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import {
  addFamilyElder,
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

  // Recovery code to show ONCE after signup, set-login or recovery (never stored).
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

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
  const [section, setSection] = useState<FamilySection>("overview");
  // Set when an alert asks to show a parent's card: scrolled to once Parents renders.
  const [scrollToElderId, setScrollToElderId] = useState<string | null>(null);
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
    void fetchJson("/api/status", { cache: "no-store" })
      .then(({ response, body }) => {
        const data = body as { llm?: boolean } | null;
        setLlmAvailable(Boolean(response?.ok && data?.llm));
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

  /** After signing out (or being signed out): forget family data and show the login. */
  function handleSignedOut() {
    setAlerts([]);
    setContacts([]);
    setGuidesByElder({});
    guidesLoadedForKeyRef.current = "";
    knownAlertIdsRef.current = new Set();
    alertsSeededRef.current = false;
    setPageState({ view: "setup" });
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

  useEffect(() => {
    if (section !== "parents" || scrollToElderId === null) return;
    const target =
      document.getElementById(`elder-card-${scrollToElderId}`) ??
      document.getElementById("elders-section");
    target?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    setScrollToElderId(null);
  }, [section, scrollToElderId]);

  const dashboard = pageState.view === "dashboard" ? pageState.data : null;
  const unseenAlerts = alerts.filter((alert) => !alert.seen).length;

  return (
    <main className="family-ui min-h-dvh bg-page text-ink">
      {/* Indigo header band: white logo, family name and the Account menu */}
      <HeaderBand>
        <Link
          href="/"
          aria-label="Back to BharatByte"
          className="inline-flex min-h-11 items-center gap-2 rounded-control pr-2"
        >
          <BharatByteMark variant="light" className="h-8 w-8 shrink-0" />
          <span className="font-display text-[22px] font-bold text-white">BharatByte</span>
        </Link>
        {dashboard ? (
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-[16px] font-bold text-white">{dashboard.family.name}</p>
              {dashboard.account?.email && (
                <p className="text-[14px] text-white/80">{dashboard.account.email}</p>
              )}
            </div>
            <AccountMenu
              hasLogin={dashboard.account?.hasLogin ?? false}
              onSignedOut={handleSignedOut}
            />
          </div>
        ) : (
          <Badge tone="band" icon={Users} className="ml-auto">
            Family Space
          </Badge>
        )}
      </HeaderBand>

      <div
        className={`mx-auto max-w-[1120px] px-4 py-6 sm:px-6 ${
          dashboard ? "pb-bottom-nav lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8 lg:pb-10" : ""
        }`}
      >
        {dashboard && (
          <FamilyNav current={section} onChange={setSection} unseenAlerts={unseenAlerts} />
        )}

        <div className={dashboard ? "min-w-0 space-y-6" : "mx-auto max-w-[480px] space-y-6"}>
          <SectionErrorBoundary sectionLabel="Family dashboard">
          {pageState.view === "loading" && (
            <Card>
              <p className="text-[18px] font-bold text-primary">Loading your family...</p>
            </Card>
          )}

          {pageState.view === "not_configured" && (
            <Card as="section" className="space-y-3">
              <div className="flex items-center gap-3">
                <Database className="h-6 w-6 shrink-0 text-warning" aria-hidden="true" />
                <h1 className="text-[22px] font-bold text-ink">Family setup unavailable</h1>
              </div>
              <p className="text-[16px] text-muted">
                Family features need the database. They are not switched on here.
              </p>
            </Card>
          )}

          {pageState.view === "error" && (
            <Card as="section" role="alert" className="space-y-4 border-danger/40">
              <p className="text-[18px] font-bold text-danger-ink">{pageState.message}</p>
              <Button variant="primary" icon={RotateCcw} onClick={() => void loadDashboard()}>
                Try again
              </Button>
            </Card>
          )}

          {pageState.view === "setup" && (
            <FamilyLogin
              onLoggedIn={() => void loadDashboard()}
              onRecoveryCode={setRecoveryCode}
              onNotConfigured={() => setPageState({ view: "not_configured" })}
            />
          )}

          {dashboard && (
            <>
              <h1 className="sr-only">{dashboard.family.name} family dashboard</h1>

              {dashboard.account && !dashboard.account.hasLogin && (
                <SetLoginBanner onRecoveryCode={setRecoveryCode} />
              )}

              {section === "overview" && (
                <>
                  <PageHeader title="Overview" description="Alerts from your parents and a short summary." />
                  {/* Three small tinted tiles: teal = family, red = alerts, indigo = guides */}
                  <dl className="grid grid-cols-3 gap-2 sm:gap-3">
                    {[
                      {
                        label: "Parents connected",
                        value: `${dashboard.elders.filter((e) => e.status === "paired").length} of ${dashboard.elders.length}`,
                        icon: Users,
                        tile: "border-success/25 bg-success/10 text-success-ink",
                      },
                      {
                        label: "New alerts",
                        value: String(unseenAlerts),
                        icon: Bell,
                        tile: "border-danger/25 bg-danger/10 text-danger-ink",
                      },
                      {
                        label: "Guides taught",
                        value: String(
                          Object.values(guidesByElder).reduce((sum, list) => sum + list.length, 0)
                        ),
                        icon: BookOpen,
                        tile: "border-primary/20 bg-primary/10 text-primary",
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`flex min-w-0 flex-col gap-1 rounded-card border p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4 ${item.tile}`}
                      >
                        <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <dt className="text-[14px] font-semibold leading-tight">{item.label}</dt>
                          <dd className="font-display text-[26px] font-bold leading-tight tabular-nums text-ink">
                            {item.value}
                          </dd>
                        </div>
                      </div>
                    ))}
                  </dl>

                  <AlertsSection
                    alerts={alerts}
                    elders={dashboard.elders}
                    busyAlertId={busyAlertId}
                    onMarkSeen={(alertId) => void handleMarkSeen(alertId)}
                    onTeach={handleTeachFromAlert}
                    onOpenElder={(elderId) => {
                      setScrollToElderId(elderId ?? "");
                      setSection("parents");
                    }}
                  />
                </>
              )}

              {section === "parents" && (
                <>
                  <PageHeader
                    title="Parents"
                    description="Each parent's phone, connection and number."
                    actions={
                      <Button
                        variant="primary"
                        icon={Plus}
                        disabled={dashboard.elders.length >= 5}
                        onClick={() => {
                          setAddError(null);
                          setParentName("");
                          setParentLang("ta");
                          setAddOpen(true);
                        }}
                        aria-label={
                          dashboard.elders.length > 0 ? "Add another parent" : "Add a parent"
                        }
                      >
                        {dashboard.elders.length >= 5
                          ? "Maximum 5 parents"
                          : dashboard.elders.length > 0
                            ? "Add another parent"
                            : "Add a parent"}
                      </Button>
                    }
                  />

                  {dashboard.elders.length === 0 ? (
                    <EmptyState text="No parents added yet. Add one to get a connection code." />
                  ) : (
                    <div id="elders-section" className="space-y-4">
                      {dashboard.elders.map((elder) => {
                        const connectedSinceText = elder.pairedAt
                          ? `Connected since ${formatPairedDate(elder.pairedAt)}`
                          : null;
                        const lastUsedText =
                          elder.status === "not_paired" ? null : formatLastUsed(elder.lastSeenAt);
                        const detail = [connectedSinceText, lastUsedText].filter(Boolean).join(" · ");
                        return (
                          <ParentCard
                            key={elder.id}
                            elder={elder}
                            languageLabel={LANGUAGE_DISPLAY[elder.language]}
                            detailLine={detail || null}
                            onShowCode={() => setPairingElder(elder)}
                            onDisconnect={() => setRevokeTarget(elder)}
                            onRemove={() => {
                              setDeleteConfirmName("");
                              setDeleteTarget(elder);
                            }}
                            phoneControl={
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
                            }
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {section === "guides" && (
                <>
                  <PageHeader
                    title="Guides"
                    description="Tasks you taught, step by step, in your parent's language."
                  />
                  {dashboard.elders.length === 0 ? (
                    <EmptyState
                      text="Add a parent first, then teach a task."
                      action={
                        <Button variant="secondary" icon={Users} onClick={() => setSection("parents")}>
                          Go to Parents
                        </Button>
                      }
                    />
                  ) : (
                    dashboard.elders.map((elder) => (
                      <TaughtGuides
                        key={elder.id}
                        elder={elder}
                        guides={guidesByElder[elder.id] ?? []}
                        onTeach={() => setTeachTarget({ elder })}
                        onPreview={(guide) => setPreviewTarget(guide)}
                        onEdit={(guide) => setTeachTarget({ elder, editingGuide: guide })}
                        onRestore={(guide, version) =>
                          void handleRestoreGuideVersion(elder, guide.id, version)
                        }
                        onRemove={(guide) => void handleRemoveGuide(elder, guide.id)}
                      />
                    ))
                  )}
                </>
              )}

              {section === "contacts" && (
                <>
                  <PageHeader
                    title="Contacts"
                    description="People your parents can call or message in one tap."
                  />
                  <FamilyContactsCard
                    contacts={contacts}
                    elderDisplayName={dashboard.elders[0]?.displayName ?? null}
                    onContactsChange={setContacts}
                  />
                </>
              )}
            </>
          )}
          </SectionErrorBoundary>
        </div>
      </div>

      {/* Add a parent sheet */}
      <AnimatePresence>
        {addOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add a parent"
            className="fixed inset-0 z-40 flex items-end justify-center bg-ink/55 p-4 sm:items-center"
          >
            <motion.form
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              onSubmit={handleAddParent}
              className="max-h-[90dvh] w-full max-w-lg space-y-5 overflow-y-auto overscroll-contain rounded-card border border-primary bg-surface p-6 shadow-soft"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[24px] font-bold text-primary">
                  Add a parent
                </h2>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  aria-label="Close add parent form"
                  className="inline-flex min-h-[56px] items-center gap-1 rounded-control border border-line bg-page px-4 font-bold"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                  <span>Close</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="parent-name-input"
                  className="mb-2 block text-[18px] font-bold text-ink"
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
                  className="min-h-[56px] w-full rounded-control border border-primary/30 bg-page px-4 text-[20px] font-medium focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-2 text-[18px] font-bold text-ink">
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
                        className={`flex min-h-[56px] items-center justify-center rounded-control border px-3 py-2 text-[18px] font-bold transition-colors ${
                          active
                            ? "border-primary bg-primary text-white"
                            : "border-primary/25 bg-page text-ink"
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
                  className="rounded-control bg-danger/10 px-4 py-2 text-[18px] font-bold text-danger"
                >
                  {addError}
                </p>
              )}

              <button
                type="submit"
                disabled={addingParent}
                aria-label="Save parent"
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft hover:bg-primary-hover"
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
          className="fixed inset-0 z-40 flex items-center justify-center bg-ink/55 p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-card border border-danger bg-surface p-6 shadow-soft">
            <div className="flex items-center gap-2 text-danger">
              <ShieldAlert className="h-7 w-7 shrink-0" aria-hidden="true" />
              <h2 className="text-[22px] font-bold">
                Disconnect {revokeTarget.displayName}&apos;s phone?
              </h2>
            </div>
            <p className="text-[18px] text-muted">
              {revokeTarget.displayName}&apos;s phone will stop getting your guides
              and help. Her guides are kept. You can reconnect any time.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="min-h-[56px] rounded-control border border-primary/25 bg-page font-bold text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleConfirmRevoke()}
                className="min-h-[56px] rounded-control bg-danger font-bold text-white"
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
          className="fixed inset-0 z-40 flex items-center justify-center bg-ink/55 p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-card border border-danger bg-surface p-6 shadow-soft">
            <div className="flex items-center gap-2 text-danger">
              <Trash2 className="h-7 w-7 shrink-0" aria-hidden="true" />
              <h2 className="text-[22px] font-bold">
                Remove {deleteTarget.displayName}?
              </h2>
            </div>
            <p className="text-[18px] font-medium text-ink">
              This deletes everything about {deleteTarget.displayName},
              including their phone connection and pairing codes.
            </p>
            <div>
              <label
                htmlFor="confirm-remove-elder-name"
                className="mb-2 block text-[18px] font-bold text-ink"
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
                className="min-h-[56px] w-full rounded-control border border-danger/40 bg-page px-4 text-[18px] font-bold text-ink"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmName("");
                  setDeleteTarget(null);
                }}
                className="min-h-[56px] rounded-control border border-primary/25 bg-page font-bold text-ink"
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
                className="min-h-[56px] rounded-control bg-danger font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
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
        <SlowActionNotice busy={familyActionBusy} className="shadow-soft" />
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
      {recoveryCode && (
        <RecoveryCodeCard
          code={recoveryCode}
          onContinue={() => {
            setRecoveryCode(null);
            void loadDashboard();
          }}
        />
      )}
    </main>
  );
}
