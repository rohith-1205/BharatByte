/**
 * PostgreSQL schema for BharatByte family accounts, paired elder devices, and
 * single-use pairing codes. Only cryptographic hashes of keys and codes are stored.
 */
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { GuideV2 } from "@/lib/contracts/guide";
import type { SafetyReason } from "@/lib/safety";
import type { Lang } from "@/lib/types";

export const families = pgTable("families", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  // Login fields (migration 0006). All null for old families that never set a login.
  email: text("email").unique(), // stored lowercased and trimmed
  passwordHash: text("password_hash"), // "scrypt$N$r$p$salt$hash"
  recoveryHash: text("recovery_hash"), // SHA-256 of the one-time-shown recovery code
  passwordUpdatedAt: timestamp("password_updated_at", { withTimezone: true }),
});

// One row per signed-in family browser. Only the SHA-256 of the cookie token is stored.
export const familySessions = pgTable("family_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  familyId: uuid("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  deviceLabel: text("device_label"),
});

export const elders = pgTable("elders", {
  id: uuid("id").defaultRandom().primaryKey(),
  familyId: uuid("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  language: text("language").$type<Lang>().notNull(),
  deviceKeyHash: text("device_key_hash").unique(),
  pairedAt: timestamp("paired_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  phone: text("phone"),
  phoneConsentAt: timestamp("phone_consent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const pairingCodes = pgTable("pairing_codes", {
  id: uuid("id").defaultRandom().primaryKey(),
  familyId: uuid("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  elderId: uuid("elder_id")
    .notNull()
    .references(() => elders.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const alerts = pgTable("alerts", {
  id: uuid("id").defaultRandom().primaryKey(),
  familyId: uuid("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  elderId: uuid("elder_id")
    .notNull()
    .references(() => elders.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"help" | "scam" | "teach">().notNull(),
  reason: text("reason").$type<SafetyReason | null>(),
  guideId: text("guide_id"),
  stepId: text("step_id"),
  summary: text("summary").notNull(),
  // Redacted "what I want to learn" text; only set on "teach" alerts (migration 0003).
  requestText: text("request_text"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }),
});

export const familyGuides = pgTable("guides", {
  id: uuid("id").defaultRandom().primaryKey(),
  guideId: text("guide_id").notNull().unique(),
  familyId: uuid("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  elderId: uuid("elder_id")
    .notNull()
    .references(() => elders.id, { onDelete: "cascade" }),
  app: text("app").notNull(),
  task: text("task").notNull(),
  language: text("language").$type<Lang>().notNull(),
  status: text("status")
    .$type<"published" | "removed">()
    .notNull()
    .default("published"),
  currentVersion: integer("current_version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const guideVersions = pgTable(
  "guide_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guideRowId: uuid("guide_id")
      .notNull()
      .references(() => familyGuides.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    guideJson: jsonb("guide_json").$type<GuideV2>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("guide_versions_guide_id_version_unique").on(
      table.guideRowId,
      table.version
    ),
  ]
);

export const familyContacts = pgTable("family_contacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  familyId: uuid("family_id")
    .notNull()
    .references(() => families.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  relation: text("relation"),
  phone: text("phone").notNull(),
  whatsapp: boolean("whatsapp").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type FamilyRow = typeof families.$inferSelect;
export type ElderRow = typeof elders.$inferSelect;
export type PairingCodeRow = typeof pairingCodes.$inferSelect;
export type AlertRow = typeof alerts.$inferSelect;
export type FamilyGuideRow = typeof familyGuides.$inferSelect;
export type GuideVersionRow = typeof guideVersions.$inferSelect;
export type FamilyContactRow = typeof familyContacts.$inferSelect;
export type FamilySessionRow = typeof familySessions.$inferSelect;
