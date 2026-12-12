import { boolean, pgTable, text, uuid, timestamp, integer } from "drizzle-orm/pg-core";
import { confirmationMode } from "./enums.js";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  displayName: text("display_name"),
  email: text("email").notNull().unique(),
  phone: text("phone").notNull(),
  passwordHash: text("password_hash").notNull(),
  active: boolean("active").notNull().default(true),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
  }).notNull(),
  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).notNull().defaultNow(),
});

export const salons = pgTable("salons", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull(),
  timezone: text("timezone").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", {
    withTimezone: true,
  }).notNull().defaultNow(),
});

export const salonSettings = pgTable("salon_settings", {
  salonId: uuid("salon_id")
    .primaryKey()
    .references(() => salons.id),
  confirmationMode: confirmationMode("confirmation_mode")
    .notNull()
    .default("AUTOMATIC"),
  cancellationNoticeMinutes: integer("cancellation_notice_minutes")
    .notNull(),
  slotIntervalMinutes: integer("slot_interval_minutes")
    .notNull(),
});