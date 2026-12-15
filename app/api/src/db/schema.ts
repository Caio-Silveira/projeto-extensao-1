import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  actorType,
  appointmentAction,
  appointmentStatus,
  confirmationMode,
  customerStatus,
  dayOfWeek,
  membershipRole,
} from "./enums.js";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  displayName: text("display_name"),
  email: text("email").notNull().unique(),
  phone: text("phone").notNull(),
  passwordHash: text("password_hash").notNull(),
  active: boolean("active").notNull().default(true),
});

export const authIpBuckets = pgTable("auth_ip_buckets", {
  key: text("key").primaryKey(),
  tokens: doublePrecision("tokens").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const loginAttempts = pgTable("login_attempts", {
  identifier: text("identifier").primaryKey(),
  failures: integer("failures").notNull().default(0),
  lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

export const sessions = pgTable(
  "sessions",
  {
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
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("sessions_user_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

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
  })
    .notNull()
    .defaultNow(),
});

export const salonSettings = pgTable(
  "salon_settings",
  {
    salonId: uuid("salon_id")
      .primaryKey()
      .references(() => salons.id),
    confirmationMode: confirmationMode("confirmation_mode")
      .notNull()
      .default("AUTOMATIC"),
    cancellationNoticeMinutes: integer("cancellation_notice_minutes").notNull(),
    slotIntervalMinutes: integer("slot_interval_minutes").notNull(),
  },
  (table) => [
    check(
      "cancellation_notice_check",
      sql`${table.cancellationNoticeMinutes} >= 0`,
    ),
    check(
      "slot_interval_check",
      sql`${table.slotIntervalMinutes} IN (15, 30, 60)`,
    ),
  ],
);

export const salonMemberships = pgTable(
  "salon_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id),
    role: membershipRole("role").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("salon_memberships_salon_idx").on(table.salonId)],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id),
    status: customerStatus("status").notNull().default("ACTIVE"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique().on(table.userId, table.salonId),
    index("customers_salon_idx").on(table.salonId),
  ],
);

export const professionals = pgTable("professionals", {
  id: uuid("id").defaultRandom().primaryKey(),
  membershipId: uuid("membership_id")
    .notNull()
    .unique()
    .references(() => salonMemberships.id),
  description: text("description").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
});

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id),
    name: text("name").notNull(),
    description: text("description").notNull(),
    price: integer("price").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("service_price_check", sql`${table.price} >= 0`),
    check("service_duration_check", sql`${table.durationMinutes} > 0`),
    index("services_salon_idx").on(table.salonId),
  ],
);

export const professionalServices = pgTable(
  "professional_services",
  {
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
  },
  (table) => [
    primaryKey({
      columns: [table.professionalId, table.serviceId],
    }),
    index("professional_services_service_idx").on(table.serviceId),
  ],
);

export const workingHours = pgTable(
  "working_hours",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    dayOfWeek: dayOfWeek("day_of_week").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
  },
  (table) => [
    check(
      "working_hours_period_check",
      sql`${table.endTime} > ${table.startTime}`,
    ),
    index("working_hours_professional_day_idx").on(
      table.professionalId,
      table.dayOfWeek,
    ),
  ],
);

export const scheduleBlocks = pgTable(
  "schedule_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    startAt: timestamp("start_at", {
      withTimezone: true,
    }).notNull(),
    endAt: timestamp("end_at", {
      withTimezone: true,
    }).notNull(),
    reason: text("reason"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "schedule_block_period_check",
      sql`${table.endAt} > ${table.startAt}`,
    ),
    index("schedule_blocks_professional_period_idx").on(
      table.professionalId,
      table.startAt,
      table.endAt,
    ),
  ],
);

export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    salonId: uuid("salon_id")
      .notNull()
      .references(() => salons.id),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    startAt: timestamp("start_at", {
      withTimezone: true,
    }).notNull(),
    endAt: timestamp("end_at", {
      withTimezone: true,
    }).notNull(),
    price: integer("price").notNull(),
    status: appointmentStatus("status").notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check("appointment_period_check", sql`${table.endAt} > ${table.startAt}`),
    check("appointment_price_check", sql`${table.price} >= 0`),
    index("appointments_professional_period_idx").on(
      table.professionalId,
      table.startAt,
      table.endAt,
    ),
    index("appointments_customer_idx").on(table.customerId),
    index("appointments_salon_start_idx").on(table.salonId, table.startAt),
  ],
);

export const slotHolds = pgTable(
  "slot_holds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    startAt: timestamp("start_at", {
      withTimezone: true,
    }).notNull(),
    endAt: timestamp("end_at", {
      withTimezone: true,
    }).notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
    }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
  },
  (table) => [
    check("slot_hold_period_check", sql`${table.endAt} > ${table.startAt}`),
    index("slot_holds_professional_period_idx").on(
      table.professionalId,
      table.startAt,
      table.endAt,
    ),
    index("slot_holds_expires_at_idx").on(table.expiresAt),
  ],
);

export const appointmentHistory = pgTable(
  "appointment_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id),
    action: appointmentAction("action").notNull(),
    actorType: actorType("actor_type").notNull(),
    userId: uuid("user_id").references(() => users.id),
    previousData: jsonb("previous_data"),
    newData: jsonb("new_data").notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("appointment_history_appointment_idx").on(
      table.appointmentId,
      table.createdAt,
    ),
  ],
);

export * from "./enums.js";

export const professionalInvitations = pgTable("professional_invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  salonId: uuid("salon_id")
    .notNull()
    .references(() => salons.id),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  description: text("description").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  acceptedBy: uuid("accepted_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
