/**
 * One parent on the family dashboard's Parents section: name, status badge
 * (Connected / Waiting for phone / Disconnected), language, last used, the phone
 * number with Call / WhatsApp, one visible next step (Show pairing code or Reconnect)
 * and a "…" menu for Disconnect and Remove.
 */
"use client";

import type { ReactNode } from "react";
import { Globe, Link2, Trash2, Unlink, UserRound } from "lucide-react";
import { Badge, Button, Card, IconTile, Menu, type BadgeTone, type MenuItem } from "@/components/ui";
import type { FamilyElderSummary } from "@/lib/familyClient";

const STATUS: Record<FamilyElderSummary["status"], { label: string; tone: BadgeTone }> = {
  paired: { label: "Connected", tone: "success" },
  not_paired: { label: "Waiting for phone", tone: "neutral" },
  revoked: { label: "Disconnected", tone: "danger" },
};

export function ParentCard({
  elder,
  languageLabel,
  detailLine,
  phoneControl,
  onShowCode,
  onDisconnect,
  onRemove,
}: {
  elder: FamilyElderSummary;
  languageLabel: string;
  /** "Connected since … · Last used …", already formatted. */
  detailLine: string | null;
  /** The ElderPhoneControl for this parent (number, Call, WhatsApp). */
  phoneControl: ReactNode;
  onShowCode: () => void;
  onDisconnect: () => void;
  onRemove: () => void;
}) {
  const status = STATUS[elder.status];

  const menuItems: MenuItem[] = [];
  if (elder.status === "paired") {
    menuItems.push({
      label: "Disconnect phone",
      ariaLabel: "Disconnect phone",
      icon: Unlink,
      onSelect: onDisconnect,
    });
  }
  menuItems.push({
    label: `Remove ${elder.displayName}`,
    ariaLabel: `Remove ${elder.displayName}`,
    icon: Trash2,
    onSelect: onRemove,
    tone: "danger",
  });

  return (
    <Card as="article" id={`elder-card-${elder.id}`} tone="family" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <IconTile icon={UserRound} tone="family" />
          <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[20px] font-semibold text-ink">{elder.displayName}</h3>
            <Badge tone={status.tone} size="sm">
              {status.label}
            </Badge>
          </div>
          <p className="flex items-center gap-2 text-[16px] text-muted">
            <Globe className="h-4 w-4" aria-hidden="true" />
            <span>{languageLabel}</span>
          </p>
          {detailLine && <p className="text-[16px] text-muted">{detailLine}</p>}
          </div>
        </div>
        <Menu triggerAriaLabel={`More actions for ${elder.displayName}`} items={menuItems} />
      </div>

      {phoneControl}

      {elder.status === "not_paired" && (
        <Button
          variant="primary"
          icon={Link2}
          aria-label={`Show pairing code for ${elder.displayName}`}
          onClick={onShowCode}
        >
          Show pairing code
        </Button>
      )}
      {elder.status === "revoked" && (
        <Button
          variant="primary"
          icon={Link2}
          aria-label={`Reconnect ${elder.displayName}'s phone`}
          onClick={onShowCode}
        >
          Reconnect phone
        </Button>
      )}
    </Card>
  );
}
