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
      className="space-y-4 rounded-3xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <Users className="h-6 w-6 text-[#2B3A8F]" aria-hidden="true" />
            <h2 className="text-[24px] font-extrabold text-[#2B3A8F]">
              Your family contacts
            </h2>
          </div>
          <p className="mt-1 text-[16px] font-semibold text-[#065E53]">
            Only {elderLabel}&apos;s paired phone can see these numbers.
          </p>
        </div>

        {!formOpen && (
          <button
            type="button"
            disabled={!canAddMore}
            onClick={openAddForm}
            aria-label="Add family contact"
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-2.5 text-[18px] font-extrabold text-white shadow-sm disabled:opacity-50"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>{canAddMore ? "Add contact" : "Max 5 saved"}</span>
          </button>
        )}
      </div>

      {contacts.length === 0 && !formOpen ? (
        <p className="rounded-2xl border border-[#E5DAC5] bg-[#FFF8EE] p-4 text-[18px] font-medium text-[#3B4256]">
          Add up to 5 family phone numbers so {elderLabel} can call or message you
          in one tap.
        </p>
      ) : (
        <ul className="space-y-3">
          {contacts.map((contact) => (
            <li
              key={contact.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2B3A8F]/15 bg-[#FFF8EE]/70 p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[20px] font-extrabold text-[#1A1F36]">
                    {contact.name}
                  </span>
                  {contact.relation && (
                    <span className="rounded-full bg-[#2B3A8F]/10 px-3 py-0.5 text-[14px] font-extrabold text-[#2B3A8F]">
                      {contact.relation}
                    </span>
                  )}
                  {contact.whatsapp && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0E9F8E]/15 px-3 py-0.5 text-[14px] font-extrabold text-[#065E53]">
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </span>
                  )}
                </div>
                <p className="flex items-center gap-1.5 text-[18px] font-bold text-[#2B3A8F]">
                  <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formatPhoneForDisplay(contact.phone)}</span>
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openEditForm(contact)}
                  aria-label={`Edit contact ${contact.name}`}
                  className="inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[17px] font-extrabold text-[#2B3A8F]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete(contact)}
                  aria-label={`Remove contact ${contact.name}`}
                  className="inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#D7263D]/30 bg-white px-4 py-2 text-[17px] font-extrabold text-[#D7263D]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[20px] font-extrabold text-[#2B3A8F]">
              {editingId ? "Edit family contact" : "Add a family contact"}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Cancel contact form"
              className="inline-flex min-h-[48px] items-center gap-1 rounded-xl border border-[#2B3A8F]/20 bg-white px-3 text-[16px] font-bold text-[#1A1F36]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="family-contact-name"
                className="mb-1 block text-[16px] font-extrabold text-[#1A1F36]"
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
                className="min-h-[56px] w-full rounded-xl border-2 border-[#2B3A8F]/25 bg-white px-3.5 text-[18px]"
              />
            </div>

            <div>
              <label
                htmlFor="family-contact-phone"
                className="mb-1 block text-[16px] font-extrabold text-[#1A1F36]"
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
                className="min-h-[56px] w-full rounded-xl border-2 border-[#2B3A8F]/25 bg-white px-3.5 text-[18px]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="family-contact-relation"
              className="block text-[16px] font-extrabold text-[#1A1F36]"
            >
              Relation (optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RELATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRelation(preset)}
                  className={`min-h-[44px] rounded-full border px-3.5 text-[15px] font-bold ${
                    relation === preset
                      ? "border-[#2B3A8F] bg-[#2B3A8F] text-white"
                      : "border-[#2B3A8F]/25 bg-white text-[#2B3A8F]"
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
              className="min-h-[56px] w-full rounded-xl border-2 border-[#2B3A8F]/25 bg-white px-3.5 text-[18px]"
            />
          </div>

          <label className="flex min-h-[56px] cursor-pointer items-center gap-3 text-[18px] font-bold text-[#1A1F36]">
            <input
              type="checkbox"
              checked={whatsapp}
              onChange={(e) => setWhatsapp(e.target.checked)}
              className="h-6 w-6 accent-[#0E9F8E]"
            />
            <span>Has WhatsApp</span>
          </label>

          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-[#F28C28] bg-white px-3.5 py-2 text-[16px] font-extrabold text-[#9A3412]"
            >
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            aria-label={editingId ? "Save contact changes" : "Save contact"}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E9F8E] px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow-sm disabled:opacity-60"
          >
            <Check className="h-5 w-5" aria-hidden="true" />
            <span>{busy ? "Saving..." : editingId ? "Update contact" : "Save contact"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
