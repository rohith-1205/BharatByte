/**
 * "Your family contacts" card on the /family dashboard.
 * Lets the family add, edit, or delete up to 5 emergency/helper contacts
 * (name, relation, E.164 phone, WhatsApp flag) saved on the server so only the
 * family's paired parent phone can view and tap to call or message them.
 */
"use client";

import { useState } from "react";
import {
  Check,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  MAX_FAMILY_CONTACTS,
  type FamilyContactView,
} from "@/lib/contracts/contacts";
import {
  createFamilyContact,
  deleteFamilyContact,
  updateFamilyContact,
} from "@/lib/familyClient";
import { Badge, Button, EmptyState, IconTile, Menu } from "@/components/ui";
import { formatPhoneForDisplay, normalizeIndianPhone } from "@/lib/phone";

interface FamilyContactsCardProps {
  contacts: FamilyContactView[];
  elderDisplayName?: string | null;
  onContactsChange: (next: FamilyContactView[]) => void;
}

const RELATION_PRESETS = [
  "Son",
  "Daughter",
  "Grandson",
  "Granddaughter",
  "Wife",
  "Husband",
];

export function FamilyContactsCard({
  contacts,
  elderDisplayName,
  onContactsChange,
}: FamilyContactsCardProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const elderLabel = elderDisplayName?.trim() || "Amma";
  const canAddMore = contacts.length < MAX_FAMILY_CONTACTS;

  function openAddForm() {
    setEditingId(null);
    setName("");
    setRelation("");
    setPhone("");
    setWhatsapp(true);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(contact: FamilyContactView) {
    setEditingId(contact.id);
    setName(contact.name);
    setRelation(contact.relation ?? "");
    setPhone(contact.phone);
    setWhatsapp(contact.whatsapp);
    setFormError(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 40) {
      setFormError("Please enter a name (1–40 characters).");
      return;
    }

    const cleanRelation = relation.trim();
    if (cleanRelation.length > 20) {
      setFormError("Relation must be 20 characters or less.");
      return;
    }

    const normalized = normalizeIndianPhone(phone);
    if (!normalized) {
      setFormError(
        "Please enter a valid 10-digit Indian mobile number (e.g. 98765 43210)."
      );
      return;
    }

    setBusy(true);
    setFormError(null);

    if (editingId) {
      const res = await updateFamilyContact(editingId, {
        name: cleanName,
        relation: cleanRelation || null,
        phone: normalized,
        whatsapp,
      });
      setBusy(false);
      if (!res.ok) {
        setFormError(res.message);
        return;
      }
      onContactsChange(
        contacts.map((c) => (c.id === editingId ? res.data : c))
      );
      closeForm();
      return;
    }

    const res = await createFamilyContact({
      name: cleanName,
      relation: cleanRelation || null,
      phone: normalized,
      whatsapp,
    });
    setBusy(false);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    onContactsChange([...contacts, res.data]);
    closeForm();
  }

  async function handleDelete(contact: FamilyContactView) {
    setBusy(true);
    setFormError(null);
    const res = await deleteFamilyContact(contact.id);
    setBusy(false);
    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    onContactsChange(contacts.filter((c) => c.id !== contact.id));
    if (editingId === contact.id) {
      closeForm();
    }
  }

  return (
    <section
      aria-label="Your family contacts"
      className="space-y-4 rounded-card border border-line border-l-4 border-l-success bg-surface p-6 shadow-soft"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <IconTile icon={Users} tone="family" />
          <div className="space-y-1">
            <h2 className="text-[20px] font-semibold text-ink">Your family contacts</h2>
            <p className="text-[16px] text-muted">
              Only {elderLabel}&apos;s paired phone can see these numbers.
            </p>
          </div>
        </div>

        {!formOpen && (
          <Button
            variant="primary"
            icon={Plus}
            disabled={!canAddMore}
            onClick={openAddForm}
            aria-label="Add family contact"
          >
            {canAddMore ? "Add contact" : "Max 5 saved"}
          </Button>
        )}
      </div>

      {contacts.length === 0 && !formOpen ? (
        <EmptyState
          text={`Add up to 5 family phone numbers so ${elderLabel} can call or message you in one tap.`}
        />
      ) : (
        <ul className="divide-y divide-line rounded-control border border-line">
          {contacts.map((contact) => (
            <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[18px] font-bold text-ink">{contact.name}</span>
                  {contact.relation && (
                    <Badge tone="primary" size="sm">
                      {contact.relation}
                    </Badge>
                  )}
                  {contact.whatsapp && (
                    <Badge tone="success" size="sm" icon={MessageCircle}>
                      WhatsApp
                    </Badge>
                  )}
                </div>
                <p className="flex items-center gap-2 text-[16px] tabular-nums text-muted">
                  <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formatPhoneForDisplay(contact.phone)}</span>
                </p>
              </div>

              <Menu
                triggerAriaLabel={`More actions for ${contact.name}`}
                items={[
                  {
                    label: "Edit",
                    ariaLabel: `Edit contact ${contact.name}`,
                    icon: Pencil,
                    disabled: busy,
                    onSelect: () => openEditForm(contact),
                  },
                  {
                    label: "Remove",
                    ariaLabel: `Remove contact ${contact.name}`,
                    icon: Trash2,
                    tone: "danger",
                    disabled: busy,
                    onSelect: () => void handleDelete(contact),
                  },
                ]}
              />
            </li>
          ))}
        </ul>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-control border border-primary/25 bg-page p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[20px] font-bold text-primary">
              {editingId ? "Edit family contact" : "Add a family contact"}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Cancel contact form"
              className="inline-flex min-h-[48px] items-center gap-1 rounded-control border border-primary/20 bg-surface px-3 text-[16px] font-bold text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="family-contact-name"
                className="mb-1 block text-[16px] font-bold text-ink"
              >
                Name
              </label>
              <input
                id="family-contact-name"
                type="text"
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajan"
                className="min-h-[56px] w-full rounded-control border border-primary/25 bg-surface px-4 text-[18px]"
              />
            </div>

            <div>
              <label
                htmlFor="family-contact-phone"
                className="mb-1 block text-[16px] font-bold text-ink"
              >
                Phone number
              </label>
              <input
                id="family-contact-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 98765 43210"
                className="min-h-[56px] w-full rounded-control border border-primary/25 bg-surface px-4 text-[18px]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="family-contact-relation"
              className="block text-[16px] font-bold text-ink"
            >
              Relation (optional)
            </label>
            <div className="flex flex-wrap gap-2">
              {RELATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRelation(preset)}
                  className={`min-h-[44px] rounded-full border px-4 text-[16px] font-bold ${
                    relation === preset
                      ? "border-primary bg-primary text-white"
                      : "border-primary/25 bg-white text-primary"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              id="family-contact-relation"
              type="text"
              maxLength={20}
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              placeholder="Son, Daughter, Grandson..."
              className="min-h-[56px] w-full rounded-control border border-primary/25 bg-surface px-4 text-[18px]"
            />
          </div>

          <label className="flex min-h-[56px] cursor-pointer items-center gap-3 text-[18px] font-bold text-ink">
            <input
              type="checkbox"
              checked={whatsapp}
              onChange={(e) => setWhatsapp(e.target.checked)}
              className="h-6 w-6 accent-success"
            />
            <span>Has WhatsApp</span>
          </label>

          {formError && (
            <p
              role="alert"
              className="rounded-control border border-warning/30 bg-surface px-4 py-2 text-[16px] font-bold text-warning-ink"
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            aria-label={editingId ? "Save contact changes" : "Save contact"}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[18px] font-bold text-white shadow-soft disabled:opacity-60 hover:bg-primary-hover"
          >
            <Check className="h-5 w-5" aria-hidden="true" />
            <span>{busy ? "Saving..." : editingId ? "Update contact" : "Save contact"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
