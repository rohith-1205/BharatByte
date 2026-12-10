/**
 * "My family" sheet for the elder's phone.
 * Displays the connected family name, "Connected since <date>", and up to 5
 * server-backed contacts (stored in React memory only, cleared immediately on revoke),
 * each with large one-tap "Call" (tel:) and "WhatsApp" (wa.me) buttons, plus a
 * "Tell my family" shortcut and a confirmed "Disconnect from family".
 */
"use client";

import { useEffect, useState } from "react";
import { Link2, MessageCircle, Phone, Unlink, Users, X } from "lucide-react";
import { Badge, Button, Sheet } from "@/components/ui";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { unpairElder } from "@/lib/elderClient";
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
  onDisconnected?: () => void;
  /** Optional "Tell my family" shortcut (closes the sheet first). */
  onTellFamily?: () => void;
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
  onDisconnected,
  onTellFamily,
}: MyFamilySheetProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmOpen(false);
      setDisconnecting(false);
      setDisconnectError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const formattedDate = formatConnectedDate(connectedSince);

  async function handleConfirmDisconnect() {
    setDisconnecting(true);
    setDisconnectError(null);
    const res = await unpairElder();
    setDisconnecting(false);
    if (!res.ok) {
      setDisconnectError(res.message);
      return;
    }
    setConfirmOpen(false);
    onDisconnected?.();
    onClose();
  }

  return (
    <Sheet
      title={MESSAGES.myFamilyTitle[lang]}
      closeLabel={MESSAGES.closeBtn[lang]}
      onClose={onClose}
    >
      <div className="space-y-5 text-ink">
        {!paired ? (
          <div className="space-y-4">
            <Badge tone="neutral" icon={Unlink}>
              {MESSAGES.notConnectedStatusPill[lang]}
            </Badge>
            <p className="type-section font-bold">{MESSAGES.notConnectedTitle[lang]}</p>
            <p className="type-body text-muted">{MESSAGES.notConnectedBody[lang]}</p>
            <Button
              href="/connect"
              aria-label={MESSAGES.connectBtn[lang]}
              variant="primary"
              size="elder"
              icon={Link2}
              fullWidth
            >
              {MESSAGES.connectBtn[lang]}
            </Button>
          </div>
        ) : (
          <>
            {/* Who this phone is connected to */}
            <div className="space-y-1 rounded-card border border-line bg-page p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="type-section font-bold">
                  {familyName || MESSAGES.myFamilyTitle[lang]}
                </p>
                <Badge tone="success">{MESSAGES.connectedStatusPill[lang]}</Badge>
              </div>
              {formattedDate && (
                <p className="type-body text-muted">
                  {MESSAGES.connectedSincePrefix[lang]} {formattedDate}
                </p>
              )}
            </div>

            {onTellFamily && (
              <Button
                variant="primary"
                size="elder"
                icon={Users}
                aria-label="Tell my family"
                fullWidth
                onClick={() => {
                  onClose();
                  onTellFamily();
                }}
              >
                {MESSAGES.tellMyFamilyBtn[lang]}
              </Button>
            )}

            {contacts.length === 0 ? (
              <p className="type-body rounded-card border border-line bg-page p-4 text-muted">
                {MESSAGES.noFamilyContactsYet[lang]}
              </p>
            ) : (
              <ul className="space-y-3">
                {contacts.map((contact) => (
                  <li key={contact.id} className="space-y-3 rounded-card border border-line bg-surface p-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="type-section font-bold">{contact.name}</p>
                        {contact.relation && <Badge tone="primary">{contact.relation}</Badge>}
                      </div>
                      <p className="type-body tabular-nums text-muted">
                        {formatPhoneForDisplay(contact.phone)}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Button
                        href={telHref(contact.phone)}
                        aria-label={`${MESSAGES.callBtn[lang]} ${contact.name}`}
                        variant="secondary"
                        size="elder"
                        icon={Phone}
                      >
                        {MESSAGES.callBtn[lang]}
                      </Button>
                      {contact.whatsapp && (
                        <Button
                          href={waHref(contact.phone)}
                          aria-label={`${MESSAGES.whatsappBtn[lang]} ${contact.name}`}
                          variant="secondary"
                          size="elder"
                          icon={MessageCircle}
                        >
                          {MESSAGES.whatsappBtn[lang]}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Disconnecting is rare, so it sits last and asks first */}
            <div className="border-t border-line pt-4">
              {!confirmOpen ? (
                <Button
                  variant="ghost"
                  size="elder"
                  icon={Unlink}
                  aria-label={MESSAGES.disconnectFromFamilyBtn[lang]}
                  fullWidth
                  onClick={() => setConfirmOpen(true)}
                  className="text-danger-ink hover:bg-danger-soft"
                >
                  {MESSAGES.disconnectFromFamilyBtn[lang]}
                </Button>
              ) : (
                <div
                  role="alertdialog"
                  aria-label={MESSAGES.disconnectConfirmTitle[lang]}
                  className="space-y-4 rounded-card border border-danger/40 bg-danger-soft p-4"
                >
                  <p className="type-section font-bold text-danger-ink">
                    {MESSAGES.disconnectConfirmTitle[lang]}
                  </p>
                  <p className="type-body">{MESSAGES.disconnectConfirmBody[lang]}</p>
                  {disconnectError && (
                    <p role="alert" className="type-body font-bold text-danger-ink">
                      {disconnectError}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Button
                      variant="secondary"
                      size="elder"
                      icon={X}
                      disabled={disconnecting}
                      aria-label={MESSAGES.cancelBtn[lang]}
                      onClick={() => setConfirmOpen(false)}
                    >
                      {MESSAGES.cancelBtn[lang]}
                    </Button>
                    <button
                      type="button"
                      disabled={disconnecting}
                      onClick={() => void handleConfirmDisconnect()}
                      aria-label={MESSAGES.disconnectConfirmBtn[lang]}
                      className="inline-flex min-h-16 items-center justify-center gap-2 rounded-control border border-danger bg-danger px-4 py-3 text-[calc(20px*var(--text-scale))] font-bold text-white transition-colors duration-150 ease-calm hover:bg-danger-ink disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Unlink className="h-6 w-6 shrink-0" aria-hidden="true" />
                      <span>
                        {disconnecting
                          ? MESSAGES.disconnectingBtn[lang]
                          : MESSAGES.disconnectConfirmBtn[lang]}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
