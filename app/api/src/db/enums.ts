import { pgEnum } from "drizzle-orm/pg-core";

export const membershipRole = pgEnum("membership_role", [
  "ADMIN",
  "PROFESSIONAL",
]);