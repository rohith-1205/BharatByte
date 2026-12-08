/**
 * PostgreSQL schema for BharatByte family accounts, paired elder devices, and
 * single-use pairing codes. Only cryptographic hashes of keys and codes are stored.
 */
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Lang } from "@/lib/types";

export const families = pgTable("families", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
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

export type FamilyRow = typeof families.$inferSelect;
export type ElderRow = typeof elders.$inferSelect;
export type PairingCodeRow = typeof pairingCodes.$inferSelect;
