/**
 * Live Alerts inbox section shown at the top of the /family dashboard.
 * Renders rose shield (scam) and saffron hand (help) cards, unseen styling + badge,
 * relative time labels, optional one-tap "Call <name>" tel links, and "Got it" actions.
 */
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, Hand, Phone, ShieldAlert } from "lucide-react";
import type { AlertView } from "@/lib/contracts/alert";
import { type FamilyElderSummary } from "@/lib/familyClient";
import { toTelHref, type FamilyPhoneMap } from "@/lib/familyPhones";

interface AlertsSectionProps {
  alerts: AlertView[];
  elders: FamilyElderSummary[];
  localPhones: FamilyPhoneMap;
  busyAlertId: string | null;
  onMarkSeen: (alertId: string) => void;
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
  localPhones,
  busyAlertId,
  onMarkSeen,
}: AlertsSectionProps) {
  const unseenCount = alerts.filter((alert) => !alert.seen).length;

  function findTelForElderName(elderName: string): string | null {
    const matchedElder = elders.find((e) => e.displayName === elderName);
    if (!matchedElder) return null;
    return toTelHref(localPhones[matchedElder.id]);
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
              const isUnseen = !alert.seen;
              const telHref = findTelForElderName(alert.elderName);
              const edgeColor = isScam
                ? "border-l-[#D7263D]"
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
                    ) : (
                      <Hand
                        aria-label="Help request"
                        className="mt-0.5 h-7 w-7 shrink-0 text-[#F28C28]"
                      />
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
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

                    {telHref && (
                      <a
                        href={telHref}
                        aria-label={`Call ${alert.elderName}`}
                        className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-2.5 text-[18px] font-extrabold text-white shadow-sm"
                      >
                        <Phone className="h-5 w-5" aria-hidden="true" />
                        <span>Call {alert.elderName}</span>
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
