/**
 * Elder-readable architecture, live status, fallback matrix, privacy table, and
 * measured quality numbers page rendered at /how-it-works.
 * Every claim matches the actual implementation: offline guides check the local
 * Service Worker + Cache Storage on the device, and quality numbers come dynamically
 * from public/build-stats.json.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Cpu,
  Database,
  Mic,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";
import { Badge, Card, HeaderBand, Tabs } from "@/components/ui";
import type { BuildStats } from "@/lib/buildStats";
import {
  formatFromCheckRunDate,
  MESSAGES,
} from "@/lib/messages";
import { fetchJson } from "@/lib/net";
import { checkOfflineGuidesReady } from "@/lib/offlineStatus";
import { loadPrefs, savePrefs } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

interface LiveStatusState {
  loaded: boolean;
  sarvam: boolean;
  llm: boolean;
  db: "ok" | "down" | "not_configured";
  dbLatencyMs: number | null;
}

interface HowItWorksContentProps {
  /** Initial stats read on the server from public/build-stats.json. */
  initialStats?: BuildStats | null;
}

const LANG_OPTIONS: Array<{ value: Lang; label: string }> = [
  { value: "ta", label: "தமிழ்" },
  { value: "hi", label: "हिंदी" },
  { value: "en", label: "English" },
];

interface PipelineNode {
  id: string;
  title: string;
  detail: string;
  owner: "ours" | "external";
}

const VOICE_BRANCH_NODES: PipelineNode[] = [
  {
    id: "voice",
    title: "Voice",
    detail: "Silence-gated recorder / Web Speech, or optional Sarvam STT",
    owner: "external",
  },
  {
    id: "lang",
    title: "Language detection",
    detail: "Sarvam hint / Tamil & Hindi script + Tanglish/Hinglish markers",
    owner: "ours",
  },
  {
    id: "router",
    title: "Router",
    detail: "Phrase rules → optional AI interpreter → anchor guard",
    owner: "ours",
  },
  {
    id: "engine",
    title: "Guide engine",
    detail: "Deterministic steps & step sync from screen words",
    owner: "ours",
  },
];

const SCREEN_SAFETY_NODES: PipelineNode[] = [
  {
    id: "screen",
    title: "Screen reader",
    detail:
      "On-device OCR with sensitive-text redaction: 4–8 digit numbers and address-like lines, best effort",
    owner: "ours",
  },
  {
    id: "safety",
    title: "Safety engine",
    detail: "Situational scam combos + payment button caution",
    owner: "ours",
  },
  {
    id: "family",
    title: "Family loop",
    detail: "Alerts, Teach it once with guideLint safety validation, versions",
    owner: "ours",
  },
  {
    id: "call",
    title: "Call / WhatsApp",
    detail: "One-tap tel: calling and prefilled wa.me fallback",
    owner: "ours",
  },
];

const FALLBACK_ROWS = [
  {
    failure: "Sarvam fails or key unset",
    behavior:
      "Falls back to browser Web Speech (shows Basic voice badge); opens typed TextFallbackBar after 2 empty/no-speech tries.",
  },
  {
    failure: "AI interpreter / AI helper off or fails",
    behavior:
      "The guide engine matches fixed rules first, then may use the optional interpreter. Home AI answers are separate and hidden unless configured; Screen help and Home AI answer requests require a Send tap.",
  },
  {
    failure: "Database unconfigured or down",
    behavior:
      "Elder home, voice helper, fixed guides, and on-device OCR continue offline; family dashboard returns 503 calmly and alerts offer WhatsApp fallback.",
  },
  {
    failure: "Network offline or slow",
    behavior:
      "Needs internet: voice recognition, spoken replies, AI help and family alerts. Pre-cached guides and on-device OCR still work; GET retries once after 1s, while POST/PATCH/DELETE never auto-retry and offer Retry + WhatsApp.",
  },
  {
    failure: "OCR reads 0 words or ambiguous button",
    behavior:
      "Draws no target ring (never guesses or advances step); speaks calm mismatch prompt and offers Ask BharatByte AI or Tell me what you see.",
  },
];

const PRIVACY_ROWS = [
  {
    item: "Screenshot pixels",
    stays: "Kept only in device RAM / Share Target Cache Storage",
    sentTo: "Nowhere (never leaves phone; /api/vision returns 404 unless enabled)",
    tap: "Automatic on share or pick",
  },
  {
    item: "Preferences & Pilot counts",
    stays: "Saved only in browser localStorage inside try/catch",
    sentTo: "Nowhere",
    tap: "Local toggle / session",
  },
  {
    item: "Microphone audio (voice input)",
    stays: "Recorded briefly in memory with 1.8s silence cutoff; never stored",
    sentTo: "Optional /api/stt (Sarvam Saaras), or browser Web Speech API when Sarvam is unavailable",
    tap: "After tapping Tap to speak",
  },
  {
    item: "Unmatched voice utterance",
    stays: "Best-effort redaction removes 4–8 digit runs before leaving browser",
    sentTo: "Optional /api/interpret only when deterministic rules need help",
    tap: "Automatic on unmatched turn when AI is on",
  },
  {
    item: "Home AI answer request",
    stays: "Follow-up context stays on this phone until Send; the original unmatched utterance may go to the optional guide interpreter",
    sentTo: "Optional /api/home/ask; text only, no name, contacts or screen",
    tap: "After reviewing the preview and tapping Send",
  },
  {
    item: "Screen question + cleaned text lines",
    stays: "Images stripped on phone; best-effort masking hides 4–8 digit numbers and address-like lines before preview",
    sentTo: "Optional /api/screen/ask (max 60 lines / 2000 chars, zero images)",
    tap: "After tapping Ask BharatByte AI and Send on the preview",
  },
  {
    item: "Family alert (help / scam / teach)",
    stays: "Full transcript and screenshots stay on phone; Teach trimmed to 80 chars",
    sentTo: "Paired family inbox via /api/alerts (stored in Postgres alerts)",
    tap: "After tapping Tell my family / Send to my family / Send",
  },
];

export function HowItWorksContent({ initialStats }: HowItWorksContentProps) {
  const [lang, setLang] = useState<Lang>("en");
  const [status, setStatus] = useState<LiveStatusState>({
    loaded: false,
    sarvam: false,
    llm: false,
    db: "not_configured",
    dbLatencyMs: null,
  });
  const [offlineReady, setOfflineReady] = useState<boolean>(false);
  const [stats, setStats] = useState<BuildStats | null>(initialStats ?? null);

  useEffect(() => {
    const prefs = loadPrefs();
    setLang(prefs.lang);

    let cancelled = false;

    void fetchJson("/api/status", { cache: "no-store" })
      .then(({ response, body }) => {
        if (cancelled) return;
        const data = (response.ok && body && typeof body === "object"
          ? body
          : {}) as {
          sarvam?: boolean;
          llm?: boolean;
          db?: "ok" | "down" | "not_configured";
          dbLatencyMs?: number | null;
        };
        setStatus({
          loaded: true,
          sarvam: Boolean(data.sarvam),
          llm: Boolean(data.llm),
          db:
            data.db === "ok" || data.db === "down"
              ? data.db
              : "not_configured",
          dbLatencyMs:
            typeof data.dbLatencyMs === "number" ? data.dbLatencyMs : null,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setStatus({
          loaded: true,
          sarvam: false,
          llm: false,
          db: "not_configured",
          dbLatencyMs: null,
        });
      });

    void checkOfflineGuidesReady().then((ready) => {
      if (!cancelled) {
        setOfflineReady(ready);
      }
    });

    if (initialStats === undefined) {
      void fetchJson("/build-stats.json", { cache: "no-store" })
        .then(({ response, body }) => {
          if (!cancelled && response.ok && body && typeof body === "object") {
            setStats(body as BuildStats);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [initialStats]);

  function handleLanguageChange(nextLang: Lang) {
    setLang(nextLang);
    const prefs = loadPrefs();
    savePrefs({ ...prefs, lang: nextLang });
  }

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const dbStatusText = !status.loaded
    ? "..."
    : status.db === "ok"
      ? `ok (${status.dbLatencyMs ?? 0} ms)`
      : status.db === "down"
        ? MESSAGES.statusDbDown[lang]
        : MESSAGES.statusDbNotConfigured[lang];

  return (
    <div className="min-h-dvh bg-page text-ink">
      <HeaderBand maxWidth="max-w-[960px]">
        <Link
          href="/"
          aria-label={MESSAGES.backToHomeBtn[lang]}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-control px-3 py-2 text-[18px] font-bold text-white hover:bg-white/10"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
          <BharatByteMark variant="light" className="h-7 w-7 shrink-0" />
          <span>{MESSAGES.navHome[lang]}</span>
        </Link>

        <div className="ml-auto max-w-full">
          <Tabs
            options={LANG_OPTIONS}
            value={lang}
            onChange={handleLanguageChange}
            groupLabel={MESSAGES.languageGroupLabel[lang]}
            size="md"
          />
        </div>
      </HeaderBand>

      <main className="mx-auto w-full max-w-[960px] space-y-8 px-4 py-8 sm:px-6">
        <header className="space-y-3">
          <h1 className="font-display type-hero text-primary">{MESSAGES.howItWorksTitle[lang]}</h1>
          <p className="type-body text-muted">{MESSAGES.howItWorksSubtitle[lang]}</p>
        </header>

        {/* Verified safety invariant */}
        <Card as="section" tone="safety" className="space-y-2 border-l-success">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 shrink-0 text-success" aria-hidden="true" />
            <h2 className="type-section text-ink">{MESSAGES.safetyLineTitle[lang]}</h2>
          </div>
          <p className="type-body font-bold text-ink">
            {MESSAGES.safetyLineStatement[lang]}
          </p>
          {lang !== "en" && (
            <p className="type-meta text-muted">{MESSAGES.safetyLineStatement.en}</p>
          )}
        </Card>

        {/* Live system + device offline status */}
        <section aria-label={MESSAGES.liveStatusTitle[lang]} className="space-y-4">
          <h2 className="type-section text-primary">{MESSAGES.liveStatusTitle[lang]}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card padding="sm" className="space-y-1">
              <div className="flex items-center gap-2 text-primary">
                <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-[18px] font-bold">{MESSAGES.statusVoiceLabel[lang]}</span>
              </div>
              <p className="text-[20px] font-bold text-ink" data-testid="status-voice">
                {!status.loaded
                  ? "..."
                  : status.sarvam
                    ? MESSAGES.statusVoiceSarvamOk[lang]
                    : MESSAGES.statusVoiceBasic[lang]}
              </p>
            </Card>

            <Card padding="sm" className="space-y-1">
              <div className="flex items-center gap-2 text-primary">
                <Cpu className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-[18px] font-bold">{MESSAGES.statusAiLabel[lang]}</span>
              </div>
              <p className="text-[20px] font-bold text-ink" data-testid="status-ai">
                {!status.loaded
                  ? "..."
                  : status.llm
                    ? MESSAGES.statusAiOn[lang]
                    : MESSAGES.statusAiOff[lang]}
              </p>
            </Card>

            <Card padding="sm" className="space-y-1">
              <div className="flex items-center gap-2 text-primary">
                <Database className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-[18px] font-bold">{MESSAGES.statusDbLabel[lang]}</span>
              </div>
              <p className="text-[20px] font-bold text-ink" data-testid="status-db">
                {dbStatusText}
              </p>
            </Card>

            <Card padding="sm" className="space-y-1">
              <div className="flex items-center gap-2 text-primary">
                <WifiOff className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="text-[18px] font-bold">
                  {MESSAGES.statusOfflineGuidesLabel[lang]}
                </span>
              </div>
              <p className="text-[18px] font-bold text-ink" data-testid="status-offline">
                {offlineReady
                  ? MESSAGES.statusOfflineReady[lang]
                  : MESSAGES.statusOfflineNotReady[lang]}
              </p>
            </Card>
          </div>
          <p className="type-meta text-muted">{MESSAGES.statusNeedsInternetSummary[lang]}</p>
          <p className="type-meta text-muted">{MESSAGES.screenOcrEnglishOnlyNotice[lang]}</p>
        </section>

        {/* HTML/CSS Pipeline diagram (zero images) */}
        <section aria-label={MESSAGES.pipelineHeading[lang]} className="space-y-4">
          <h2 className="type-section text-primary">{MESSAGES.pipelineHeading[lang]}</h2>

          <Card className="space-y-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-stretch">
              {VOICE_BRANCH_NODES.map((node, index) => (
                <div key={node.id} className="flex flex-1 flex-col gap-2 md:flex-row md:items-center">
                  <div className="flex-1 rounded-control border border-primary/25 bg-page p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[18px] font-bold text-ink">{node.title}</span>
                      <Badge tone={node.owner === "external" ? "primary" : "success"}>
                        {node.owner === "external"
                          ? `${MESSAGES.badgeBuiltByUs[lang]} / ${MESSAGES.badgeExternalApi[lang]}`
                          : MESSAGES.badgeBuiltByUs[lang]}
                      </Badge>
                    </div>
                    <p className="text-[16px] leading-snug text-muted">{node.detail}</p>
                  </div>
                  {index < VOICE_BRANCH_NODES.length - 1 && (
                    <ArrowRight
                      className="hidden h-5 w-5 shrink-0 text-primary md:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-line pt-4 flex flex-col gap-3 md:flex-row md:items-stretch">
              {SCREEN_SAFETY_NODES.map((node, index) => (
                <div key={node.id} className="flex flex-1 flex-col gap-2 md:flex-row md:items-center">
                  <div className="flex-1 rounded-control border border-primary/25 bg-page p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[18px] font-bold text-ink">{node.title}</span>
                      <Badge tone="success">{MESSAGES.badgeBuiltByUs[lang]}</Badge>
                    </div>
                    <p className="text-[16px] leading-snug text-muted">{node.detail}</p>
                  </div>
                  {index < SCREEN_SAFETY_NODES.length - 1 && (
                    <ArrowRight
                      className="hidden h-5 w-5 shrink-0 text-primary md:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* Measured quality metrics from public/build-stats.json */}
        <section aria-label={MESSAGES.qualityHeading[lang]} className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="type-section text-primary">{MESSAGES.qualityHeading[lang]}</h2>
            {stats && (
              <p className="text-[18px] font-medium text-muted">
                {formatFromCheckRunDate(lang, stats.checkedAt)}
              </p>
            )}
          </div>

          {stats ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                {
                  label: "Commands",
                  value: `${stats.eval.commands.hits}/${stats.eval.commands.total}`,
                },
                {
                  label: "Guides",
                  value: `${stats.eval.guides.hits}/${stats.eval.guides.total}`,
                },
                {
                  label: "Safety recall",
                  value: `${stats.eval.safetyRecall.hits}/${stats.eval.safetyRecall.total}`,
                },
                {
                  label: "False alarms",
                  value: `${stats.eval.falseAlarms.hits}/${stats.eval.falseAlarms.total}`,
                },
                {
                  label: "Tests",
                  value: `${stats.tests.passed}/${stats.tests.total}`,
                },
              ].map((item) => (
                <Card key={item.label} padding="sm" className="text-center space-y-1">
                  <p className="text-[16px] font-bold text-muted">{item.label}</p>
                  <p className="font-display text-[26px] font-bold text-primary tabular-nums">
                    {item.value}
                  </p>
                </Card>
              ))}
            </div>
          ) : (
            <Card padding="sm">
              <p className="type-body text-muted">{MESSAGES.qualityMissingNote[lang]}</p>
            </Card>
          )}
        </section>

        {/* Fallback behavior matrix */}
        <section aria-label={MESSAGES.fallbackHeading[lang]} className="space-y-4">
          <h2 className="type-section text-primary">{MESSAGES.fallbackHeading[lang]}</h2>
          <Card className="overflow-x-auto p-0">
            <table className="w-full border-collapse text-left text-[18px]">
              <thead>
                <tr className="border-b border-line bg-page text-primary">
                  <th className="p-4 font-bold">When a dependency fails</th>
                  <th className="p-4 font-bold">What BharatByte does</th>
                </tr>
              </thead>
              <tbody>
                {FALLBACK_ROWS.map((row) => (
                  <tr key={row.failure} className="border-b border-line last:border-0">
                    <td className="p-4 font-bold text-ink">{row.failure}</td>
                    <td className="p-4 text-muted">{row.behavior}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>

        {/* Privacy boundary table */}
        <section aria-label={MESSAGES.privacyTableHeading[lang]} className="space-y-4">
          <h2 className="type-section text-primary">
            {MESSAGES.privacyTableHeading[lang]}
          </h2>
          <Card className="overflow-x-auto p-0">
            <table className="w-full border-collapse text-left text-[18px]">
              <thead>
                <tr className="border-b border-line bg-page text-primary">
                  <th className="p-4 font-bold">Data</th>
                  <th className="p-4 font-bold">Stays on phone / redacted</th>
                  <th className="p-4 font-bold">Sent to whom</th>
                  <th className="p-4 font-bold">After which tap</th>
                </tr>
              </thead>
              <tbody>
                {PRIVACY_ROWS.map((row) => (
                  <tr key={row.item} className="border-b border-line last:border-0">
                    <td className="p-4 font-bold text-ink">{row.item}</td>
                    <td className="p-4 text-ink">{row.stays}</td>
                    <td className="p-4 text-muted">{row.sentTo}</td>
                    <td className="p-4 text-ink">{row.tap}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      </main>
    </div>
  );
}
