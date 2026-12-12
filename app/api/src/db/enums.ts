import { pgEnum } from "drizzle-orm/pg-core";

export const membershipRole = pgEnum("membership_role", [
  "ADMIN",
  "PROFESSIONAL",
]);

export const customerStatus = pgEnum("customer_status", ["ACTIVE", "BLOCKED"]);

export const confirmationMode = pgEnum("confirmation_mode", [
  "AUTOMATIC",
  "MANUAL",
]);

export const appointmentStatus = pgEnum("appointment_status", [
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
]);

export const appointmentAction = pgEnum("appointment_action", [
  "CREATED",
  "CONFIRMED",
  "CANCELLED",
  "RESCHEDULED",
  "COMPLETED",
  "NO_SHOW",
]);

export const actorType = pgEnum("actor_type", [
  "CUSTOMER",
  "INTERNAL",
  "SYSTEM",
]);

export const dayOfWeek = pgEnum("day_of_week", [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);
