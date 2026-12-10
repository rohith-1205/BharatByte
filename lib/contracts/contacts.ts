/**
 * Shared Zod v4 contracts for family contacts (up to 5 per family) and elder phone sharing.
 * Validates contact fields, normalizes phone numbers to E.164, and enforces explicit
 * elder consent before saving an elder's phone number.
 */
import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/phone";

export const MAX_FAMILY_CONTACTS = 5;

const NormalizedPhoneSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeIndianPhone(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please enter a valid 10-digit Indian mobile number or +country code.",
      });
      return z.NEVER;
    }
    return normalized;
  });

const OptionalRelationSchema = z
  .string()
  .trim()
  .max(20, "Relation must be 20 characters or less.")
  .transform((val) => (val.length > 0 ? val : null))
  .nullable()
  .optional();

export const FamilyContactViewSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(40),
  relation: z.string().trim().max(20).nullable(),
  phone: z.string().min(8).max(20),
  whatsapp: z.boolean(),
});

export type FamilyContactView = z.infer<typeof FamilyContactViewSchema>;

export const FamilyContactCreateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required.")
      .max(40, "Name must be 40 characters or less."),
    relation: OptionalRelationSchema,
    phone: NormalizedPhoneSchema,
    whatsapp: z.boolean().optional().default(true),
  })
  .strict();

export type FamilyContactCreate = z.infer<typeof FamilyContactCreateSchema>;

export const FamilyContactPatchSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name is required.")
      .max(40, "Name must be 40 characters or less.")
      .optional(),
    relation: OptionalRelationSchema,
    phone: NormalizedPhoneSchema.optional(),
    whatsapp: z.boolean().optional(),
  })
  .strict();

export type FamilyContactPatch = z.infer<typeof FamilyContactPatchSchema>;

export const ElderPhonePatchSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((val, ctx) => {
        if (val === undefined || val === null || val === "") {
          return null;
        }
        const normalized = normalizeIndianPhone(val);
        if (!normalized) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message:
              "Please enter a valid 10-digit Indian mobile number or +country code.",
          });
          return z.NEVER;
        }
        return normalized;
      }),
    phoneConsent: z.boolean(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.phone !== null && !data.phoneConsent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Please confirm agreement to share this number with the family.",
        path: ["phoneConsent"],
      });
    }
  });

export type ElderPhonePatch = z.infer<typeof ElderPhonePatchSchema>;
