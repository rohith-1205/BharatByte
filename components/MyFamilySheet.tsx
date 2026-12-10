/**
 * "My family" sheet for the elder's phone.
 * Displays the connected family name, "Connected since <date>", and up to 5
 * server-backed contacts (stored in React memory only, cleared immediately on revoke),
 * each with large one-tap "Call" (tel:) and "WhatsApp" (wa.me) buttons.
 */
"use client";

import Link from "next/link";
import { Link2, MessageCircle, Phone, Users, X } from "lucide-react";
import { motion } from "framer-motion";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { MESSAGES } from "@/lib/messages";
import { formatPhoneForDisplay, telHref, waHref } from "@/lib/phone";
import type { Lang } from "@/lib/types";

interface MyFamilySheetProps {
  isOpen: boolean;
  lang: Lang;
  paired: boolean;
  familyName: string | null;
  connectedSince: string | null;
  contacts: FamilyContactView[];
  onClose: () => void;
}

function formatConnectedDate(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

export function MyFamilySheet({
  isOpen,
  lang,
  paired,
  familyName,
  connectedSince,
  contacts,
  onClose,
}: MyFamilySheetProps) {
  if (!isOpen) return null;

  const formattedDate = formatConnectedDate(connectedSince);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={MESSAGES.myFamilyTitle[lang]}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#FFF8EE]/95 px-4 py-6"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto w-full max-w-xl space-y-5 rounded-3xl border-4 border-[#2B3A8F] bg-white p-6 text-[#1A1F36] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Users className="h-8 w-8 text-[#2B3A8F]" aria-hidden="true" />
            <h2 className="text-[28px] font-extrabold text-[#2B3A8F]">
              {MESSAGES.myFamilyTitle[lang]}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={MESSAGES.closeBtn[lang]}
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] px-4 py-2 text-[20px] font-extrabold text-[#2B3A8F]"
          >
            <X className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.closeBtn[lang]}</span>
          </button>
        </div>

        {!paired ? (
          <div className="space-y-4 rounded-2xl border-2 border-[#F28C28] bg-[#FFF8EE] p-5">
            <p className="text-[20px] font-bold text-[#1A1F36]">
              {MESSAGES.connectFamilyFirst[lang]}
            </p>
            <Link
              href="/connect"
              aria-label={MESSAGES.connectFamilyFirst[lang]}
              className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[20px] font-extrabold text-white"
            >
              <Link2 className="h-6 w-6" aria-hidden="true" />
              <span>{MESSAGES.connectFamilyFirst[lang]}</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="rounded-2xl border-2 border-[#0E9F8E]/30 bg-[#E6FBF7] px-4 py-3">
              <p className="text-[22px] font-extrabold text-[#065E53]">
                {familyName || MESSAGES.myFamilyTitle[lang]}
              </p>
              {formattedDate && (
                <p className="mt-0.5 text-[18px] font-semibold text-[#065E53]">
                  {MESSAGES.connectedSincePrefix[lang]} {formattedDate}
                </p>
              )}
            </div>

            {contacts.length === 0 ? (
              <p className="rounded-2xl border border-[#E5DAC5] bg-[#FFF8EE] p-5 text-[20px] font-semibold text-[#3B4256]">
                {MESSAGES.noFamilyContactsYet[lang]}
              </p>
            ) : (
              <ul className="space-y-4">
                {contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="space-y-3 rounded-3xl border-2 border-[#2B3A8F]/20 bg-[#FFF8EE] p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[24px] font-extrabold text-[#1A1F36]">
                          {contact.name}
                        </p>
                        {contact.relation && (
                          <span className="rounded-full bg-[#2B3A8F] px-3.5 py-0.5 text-[16px] font-extrabold text-white">
                            {contact.relation}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[18px] font-bold text-[#2B3A8F]">
                        {formatPhoneForDisplay(contact.phone)}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <a
                        href={telHref(contact.phone)}
                        aria-label={`${MESSAGES.callBtn[lang]} ${contact.name}`}
                        className="inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl bg-[#0E9F8E] px-5 py-3 text-[20px] font-extrabold text-[#062B27] shadow-sm"
                      >
                        <Phone className="h-6 w-6 shrink-0" aria-hidden="true" />
                        <span>{MESSAGES.callBtn[lang]}</span>
                      </a>

                      {contact.whatsapp && (
                        <a
                          href={waHref(contact.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${MESSAGES.whatsappBtn[lang]} ${contact.name}`}
                          className="inline-flex min-h-[60px] items-center justify-center gap-2.5 rounded-2xl border-2 border-[#0E9F8E] bg-white px-5 py-3 text-[20px] font-extrabold text-[#065E53] shadow-sm"
                        >
                          <MessageCircle
                            className="h-6 w-6 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{MESSAGES.whatsappBtn[lang]}</span>
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}
