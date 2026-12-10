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
import { type FamilyElderSummary } from "@/lib/familyClient";
import { telHref, waHref } from "@/lib/phone";

interface AlertsSectionProps {
  alerts: AlertView[];
  elders: FamilyElderSummary[];
  busyAlertId: string | null;
  onMarkSeen: (alertId: string) => void;
  /** Opens "Teach <name> a task" for a teach request (prefilled with its text). */
  onTeach?: (alert: AlertView) => void;
}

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
      className="space-y-4 rounded-3xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Bell className="h-6 w-6 text-[#2B3A8F]" aria-hidden="true" />
          <h2 className="text-[24px] font-extrabold text-[#2B3A8F]">Alerts</h2>
          {unseenCount > 0 && (
            <span
              aria-label={`${unseenCount} unseen alerts`}
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-full bg-[#D7263D] px-2.5 text-[16px] font-extrabold text-white"
            >
              {unseenCount}
            </span>
          )}
        </div>
      </div>

      {alerts.length === 0 ? (
        <p className="rounded-2xl border border-[#E5DAC5] bg-[#FFF8EE] p-4 text-[18px] font-medium text-[#3B4256]">
          No alerts yet. When your parent taps Tell my family, it will appear
          here right away.
        </p>
      ) : (
        <div className="space-y-3">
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
              // Edge colour per kind: rose = scam, indigo = teach, saffron = help.
              const edgeColor = isScam
                ? "border-l-[#D7263D]"
                : isTeach
                  ? "border-l-[#2B3A8F]"
                  : "border-l-[#F28C28]";

              return (
                <motion.article
                  key={alert.id}
                  layout
                  initial={{ opacity: 0, y: -12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  className={`space-y-3 rounded-2xl border p-4 shadow-sm ${
                    isUnseen
                      ? `border-[#2B3A8F]/25 border-l-8 ${edgeColor} bg-[#FFF8EE]`
                      : "border-[#E5DAC5] bg-white/80"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {isScam ? (
                      <ShieldAlert
                        aria-label="Scam alert"
                        className="mt-0.5 h-7 w-7 shrink-0 text-[#D7263D]"
                      />
                    ) : isTeach ? (
                      <GraduationCap
                        aria-label="Teach request"
                        className="mt-0.5 h-7 w-7 shrink-0 text-[#2B3A8F]"
                      />
                    ) : (
                      <Hand
                        aria-label="Help request"
                        className="mt-0.5 h-7 w-7 shrink-0 text-[#F28C28]"
                      />
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-extrabold text-[#2B3A8F]">
                          {alert.elderName}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-[#2B3A8F]/25 bg-[#2B3A8F]/10 px-2.5 py-0.5 text-[12px] font-extrabold text-[#2B3A8F]">
                          Parent
                        </span>
                      </div>
                      <p
                        className={`text-[18px] leading-snug text-[#1A1F36] ${
                          isUnseen ? "font-extrabold" : "font-medium"
                        }`}
                      >
                        {alert.summary}
                      </p>
                      <p className="text-[14px] font-bold text-[#475569]">
                        {formatAlertAge(alert.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {isTeach && onTeach && (
                      <button
                        type="button"
                        onClick={() => onTeach(alert)}
                        aria-label={`Teach this: ${alert.requestText ?? alert.summary}`}
                        className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#F28C28] to-[#FFB347] px-5 py-2.5 text-[20px] font-extrabold text-[#1A1F36] shadow-md transition hover:brightness-105"
                      >
                        <GraduationCap className="h-6 w-6" aria-hidden="true" />
                        <span>Teach this</span>
                      </button>
                    )}

                    {isUnseen && (
                      <button
                        type="button"
                        disabled={busyAlertId === alert.id}
                        onClick={() => onMarkSeen(alert.id)}
                        aria-label="Got it"
                        className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0E9F8E] px-5 py-2.5 text-[18px] font-extrabold text-[#062B27] shadow-sm disabled:opacity-60"
                      >
                        <Check className="h-5 w-5" aria-hidden="true" />
                        <span>
                          {busyAlertId === alert.id ? "Saving..." : "Got it"}
                        </span>
                      </button>
                    )}

                    {alertTel && (
                      <a
                        href={alertTel}
                        aria-label={`Call ${alert.elderName}`}
                        className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-2.5 text-[18px] font-extrabold text-white shadow-sm"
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
                        className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#0E9F8E] bg-white px-5 py-2.5 text-[18px] font-extrabold text-[#065E53] shadow-sm"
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
                          const targetEl = document.getElementById(elderAnchorId);
                          if (targetEl && typeof targetEl.scrollIntoView === "function") {
                            e.preventDefault();
                            targetEl.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 self-center px-2 text-[16px] font-bold text-[#2B3A8F] underline underline-offset-4 hover:text-[#1A1F36]"
                      >
                        <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Add {alert.elderName}&apos;s number</span>
                      </a>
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
