/**
 * Live Alerts inbox section shown at the top of the /family dashboard.
 * Renders rose shield (scam), saffron hand (help) and indigo cap (teach) cards,
 * unseen styling + badge, relative time labels, optional one-tap "Call <name>" tel
 * links, "Got it" actions, and a big "Teach this" button on teach requests.
 */
"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Check,
  GraduationCap,
  Hand,
  MessageCircle,
  Phone,
  ShieldAlert,
} from "lucide-react";
import type { AlertView } from "@/lib/contracts/alert";
import { Badge } from "@/components/ui";
import { type FamilyElderSummary } from "@/lib/familyClient";
import { telHref, waHref } from "@/lib/phone";

interface AlertsSectionProps {
  alerts: AlertView[];
  elders: FamilyElderSummary[];
  busyAlertId: string | null;
  onMarkSeen: (alertId: string) => void;
  /** Opens "Teach <name> a task" for a teach request (prefilled with its text). */
  onTeach?: (alert: AlertView) => void;
  /** Shows the parent's card (Parents section) so the family can add a number. */
  onOpenElder?: (elderId: string | null) => void;
}

// Compact 44px action used on each alert row; two per row on phones, natural width on wider screens.
const COMPACT =
  "inline-flex min-h-11 grow basis-[calc(50%-4px)] items-center justify-center gap-2 rounded-control border px-3 " +
  "text-[16px] font-bold sm:grow-0 sm:basis-auto " +
  "transition-colors duration-150 ease-calm disabled:cursor-not-allowed disabled:opacity-50";

function formatAlertAge(isoDate: string): string {
  const createdMs = new Date(isoDate).getTime();
  if (!Number.isFinite(createdMs)) return "";

  const diffSec = Math.max(0, Math.floor((Date.now() - createdMs) / 1000));
  if (diffSec < 60) return "Just now";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;

  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} d ago`;
}

export function AlertsSection({
  alerts,
  elders,
  busyAlertId,
  onMarkSeen,
  onTeach,
  onOpenElder,
}: AlertsSectionProps) {
  const unseenCount = alerts.filter((alert) => !alert.seen).length;

  /**
   * Look up the elder strictly by alert.elderId so two elders with the same
   * displayName never receive each other's phone numbers. Falls back to a unique
   * name match only when older fixtures omit elderId.
   */
  function findElderForAlert(alert: AlertView): FamilyElderSummary | null {
    if (alert.elderId) {
      return elders.find((e) => e.id === alert.elderId) ?? null;
    }
    const matches = elders.filter((e) => e.displayName === alert.elderName);
    return matches.length === 1 ? matches[0] : null;
  }

  return (
    <section
      aria-label="Family alerts"
      className="space-y-4 rounded-card border border-line bg-surface p-6 shadow-soft"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-danger/10 text-danger-ink">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="text-[20px] font-semibold text-ink">Alerts</h2>
          {unseenCount > 0 && (
            <span
              aria-label={`${unseenCount} unseen alerts`}
              className="inline-flex min-h-6 min-w-6 items-center justify-center rounded-full bg-danger px-2 text-[14px] font-bold text-white"
            >
              {unseenCount}
            </span>
          )}
        </div>
      </div>

      {alerts.length === 0 ? (
        <p className="text-[16px] text-muted">
          No alerts yet. When your parent taps Tell my family, it will appear
          here right away.
        </p>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-control border border-line">
          <AnimatePresence initial={false}>
            {alerts.map((alert) => {
              const isScam = alert.kind === "scam";
              const isTeach = alert.kind === "teach";
              const isUnseen = !alert.seen;
              const matchedElder = findElderForAlert(alert);
              const elderPhone = matchedElder?.phone ?? null;
              const elderAnchorId = matchedElder
                ? `elder-card-${matchedElder.id}`
                : alert.elderId
                  ? `elder-card-${alert.elderId}`
                  : "elders-section";
              const alertTel = elderPhone ? telHref(elderPhone) : null;
              const alertWaText = isTeach
                ? `I'll teach you: ${alert.requestText ?? ""}`.trim()
                : undefined;
              const alertWa = elderPhone ? waHref(elderPhone, alertWaText) : null;
              // Edge colour per kind: danger = scam, primary = teach, warning = help.
              const edgeColor = isScam
                ? "border-l-danger"
                : isTeach
                  ? "border-l-primary"
                  : "border-l-warning";

              return (
                <motion.article
                  key={alert.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className={`space-y-3 border-l-4 px-4 py-4 ${
                    isUnseen ? `${edgeColor} bg-surface` : "border-l-transparent bg-page"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control ${
                        isScam
                          ? "bg-danger/10 text-danger-ink"
                          : isTeach
                            ? "bg-primary/10 text-primary"
                            : "bg-warning/10 text-warning-ink"
                      }`}
                    >
                      {isScam ? (
                        <ShieldAlert aria-label="Scam alert" className="h-5 w-5" />
                      ) : isTeach ? (
                        <GraduationCap aria-label="Teach request" className="h-5 w-5" />
                      ) : (
                        <Hand aria-label="Help request" className="h-5 w-5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[16px] font-bold text-ink">{alert.elderName}</span>
                        <Badge tone="primary" size="sm">
                          Parent
                        </Badge>
                        <span className="text-[14px] text-muted">
                          {formatAlertAge(alert.createdAt)}
                        </span>
                        <Badge tone={isUnseen ? "warning" : "neutral"} size="sm" className="ml-auto">
                          {isUnseen ? "New" : "Seen"}
                        </Badge>
                      </div>
                      <p className={`text-[16px] text-ink ${isUnseen ? "font-bold" : "font-medium"}`}>
                        {alert.summary}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:pl-[52px]">
                    {isTeach && onTeach && (
                      <button
                        type="button"
                        onClick={() => onTeach(alert)}
                        aria-label={`Teach this: ${alert.requestText ?? alert.summary}`}
                        className={`${COMPACT} border-primary bg-primary text-white hover:bg-primary-hover`}
                      >
                        <GraduationCap className="h-5 w-5" aria-hidden="true" />
                        <span>Teach this</span>
                      </button>
                    )}

                    {alertTel && (
                      <a
                        href={alertTel}
                        aria-label={`Call ${alert.elderName}`}
                        className={`${COMPACT} ${
                          isTeach
                            ? "border-line bg-surface text-primary hover:border-primary hover:bg-primary-soft"
                            : "border-primary bg-primary text-white hover:bg-primary-hover"
                        }`}
                      >
                        <Phone className="h-5 w-5" aria-hidden="true" />
                        <span>Call {alert.elderName}</span>
                      </a>
                    )}

                    {alertWa && (
                      <a
                        href={alertWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp ${alert.elderName}`}
                        className={`${COMPACT} border-line bg-surface text-primary hover:border-primary hover:bg-primary-soft`}
                      >
                        <MessageCircle className="h-5 w-5" aria-hidden="true" />
                        <span>WhatsApp</span>
                      </a>
                    )}

                    {!elderPhone && (
                      <a
                        href={`#${elderAnchorId}`}
                        aria-label={`Add ${alert.elderName}'s number`}
                        onClick={(e) => {
                          // The dashboard shows parent cards in its Parents section.
                          if (onOpenElder) {
                            e.preventDefault();
                            onOpenElder(matchedElder?.id ?? alert.elderId ?? null);
                            return;
                          }
                          const targetEl = document.getElementById(elderAnchorId);
                          if (targetEl && typeof targetEl.scrollIntoView === "function") {
                            e.preventDefault();
                            targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
                          }
                        }}
                        className={`${COMPACT} border-transparent text-primary underline underline-offset-4 hover:bg-primary-soft`}
                      >
                        <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Add {alert.elderName}&apos;s number</span>
                      </a>
                    )}

                    {isUnseen && (
                      <button
                        type="button"
                        disabled={busyAlertId === alert.id}
                        onClick={() => onMarkSeen(alert.id)}
                        aria-label="Got it"
                        className={`${COMPACT} border-transparent text-primary hover:bg-primary-soft`}
                      >
                        <Check className="h-5 w-5" aria-hidden="true" />
                        <span>{busyAlertId === alert.id ? "Saving..." : "Got it"}</span>
                      </button>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
