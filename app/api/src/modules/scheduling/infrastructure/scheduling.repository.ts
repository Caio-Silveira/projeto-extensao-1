import { and, eq, sql } from "drizzle-orm";
import { db } from "../../../db/index.js";

import {
  appointmentHistory,
  appointments,
  customers,
  professionalServices,
  professionals,
  salonMemberships,
  salonSettings,
  salons,
  services,
  slotHolds,
  users,
} from "../../../db/schema.js";
import { calculateHoldExpiration } from "../domain/availability.js";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function availability(
  executor: Tx | typeof db,
  salonSlug: string,
  serviceId: string,
  date: string,
  professionalId?: string,
) {
  const result = await executor.execute<{
    professionalId: string;
    startAt: string;
    endAt: string;
  }>(sql`
      SELECT DISTINCT
        p.id AS "professionalId",
        slot.start_at AS "startAt",
        slot.start_at + make_interval(
          mins => s.duration_minutes
        ) AS "endAt"
      FROM salons salon
      JOIN salon_settings settings
        ON settings.salon_id = salon.id
      JOIN services s
        ON s.salon_id = salon.id
      JOIN professional_services ps
        ON ps.service_id = s.id
      JOIN professionals p
        ON p.id = ps.professional_id
      JOIN salon_memberships m
        ON m.id = p.membership_id
      JOIN users u
        ON u.id = m.user_id
      JOIN working_hours wh
        ON wh.professional_id = p.id
      CROSS JOIN LATERAL generate_series(
        (${date}::date + wh.start_time)
          AT TIME ZONE salon.timezone,
        (${date}::date + wh.end_time)
          AT TIME ZONE salon.timezone
          - make_interval(mins => s.duration_minutes),
        make_interval(mins => settings.slot_interval_minutes)
      ) AS slot(start_at)
      WHERE salon.slug = ${salonSlug}
        AND salon.active = true
        AND s.id = ${serviceId}::uuid
        AND s.active = true
        AND p.active = true
        AND m.active = true
        AND u.active = true
        AND m.salon_id = salon.id
        AND wh.day_of_week::text =
          upper(to_char(${date}::date, 'FMDay'))
        AND slot.start_at > clock_timestamp()
        ${professionalId ? sql`AND p.id = ${professionalId}::uuid` : sql``}
        AND NOT EXISTS (
          SELECT 1 FROM appointments a
          WHERE a.professional_id = p.id
            AND a.status IN ('PENDING', 'CONFIRMED')
            AND a.start_at < slot.start_at
              + make_interval(mins => s.duration_minutes)
            AND a.end_at > slot.start_at
        )
        AND NOT EXISTS (
          SELECT 1 FROM slot_holds h
          WHERE h.professional_id = p.id
            AND h.expires_at > clock_timestamp()
            AND h.start_at < slot.start_at
              + make_interval(mins => s.duration_minutes)
            AND h.end_at > slot.start_at
        )
        AND NOT EXISTS (
          SELECT 1 FROM schedule_blocks b
          WHERE b.professional_id = p.id
            AND b.start_at < slot.start_at
              + make_interval(mins => s.duration_minutes)
            AND b.end_at > slot.start_at
        )
      ORDER BY "startAt", "professionalId"
    `);

  return result.rows;
}

export const schedulingRepository = {
  async block(
    userId: string,
    professionalId: string,
    startAt: Date,
    endAt: Date,
    reason?: string,
  ) {
    if (
      !Number.isFinite(startAt.getTime()) ||
      !Number.isFinite(endAt.getTime()) ||
      endAt <= startAt ||
      startAt <= new Date()
    )
      throw new Error("INVALID_DATE");
    return db.transaction(async (tx) => {
      await tx
        .select({ id: professionals.id })
        .from(professionals)
        .where(eq(professionals.id, professionalId))
        .for("update");
      const result = await tx.execute(
        sql`SELECT p.id FROM professionals p JOIN salon_memberships m ON m.id=p.membership_id JOIN salons s ON s.id=m.salon_id JOIN salon_memberships a ON a.salon_id=s.id JOIN users u ON u.id=a.user_id WHERE p.id=${professionalId} AND p.active AND m.active AND s.active AND a.user_id=${userId} AND a.active AND a.role='ADMIN' AND u.active`,
      );
      if (!result.rows.length) throw new Error("NOT_FOUND");
      const conflict = await tx.execute(
        sql`SELECT 1 FROM appointments WHERE professional_id=${professionalId} AND status IN ('PENDING','CONFIRMED') AND start_at<${endAt.toISOString()}::timestamptz AND end_at>${startAt.toISOString()}::timestamptz UNION ALL SELECT 1 FROM slot_holds WHERE professional_id=${professionalId} AND expires_at>clock_timestamp() AND start_at<${endAt.toISOString()}::timestamptz AND end_at>${startAt.toISOString()}::timestamptz`,
      );
      if (conflict.rows.length) throw new Error("SLOT_UNAVAILABLE");
      const resultBlock = await tx.execute(
        sql`INSERT INTO schedule_blocks(professional_id,start_at,end_at,reason,created_by) VALUES(${professionalId},${startAt.toISOString()}::timestamptz,${endAt.toISOString()}::timestamptz,${reason ?? null},${userId}) RETURNING *`,
      );
      return resultBlock.rows[0];
    });
  },
  findAvailability(
    salonSlug: string,
    serviceId: string,
    date: string,
    professionalId?: string,
  ) {
    return availability(db, salonSlug, serviceId, date, professionalId);
  },
  async hold(
    salonSlug: string,
    serviceId: string,
    date: string,
    startAt: Date,
    tokenHash: string,
    professionalId?: string,
  ) {
    const candidates = await availability(
      db,
      salonSlug,
      serviceId,
      date,
      professionalId,
    );
    for (const candidate of candidates.filter(
      (c) => new Date(c.startAt).getTime() === startAt.getTime(),
    )) {
      const hold = await db.transaction(async (tx) => {
        await tx
          .select({ id: professionals.id })
          .from(professionals)
          .where(eq(professionals.id, candidate.professionalId))
          .for("update");
        const slots = await availability(
          tx,
          salonSlug,
          serviceId,
          date,
          candidate.professionalId,
        );
        const slot = slots.find(
          (c) => new Date(c.startAt).getTime() === startAt.getTime(),
        );
        if (!slot) return null;
        const [created] = await tx
          .insert(slotHolds)
          .values({
            professionalId: slot.professionalId,
            serviceId,
            startAt,
            endAt: new Date(slot.endAt),
            expiresAt: calculateHoldExpiration(new Date()),
            tokenHash,
          })
          .returning();
        return created;
      });
      if (hold) return hold;
    }
    throw new Error("SLOT_UNAVAILABLE");
  },
  async list(userId: string, internal: boolean) {
    const result =
      await db.execute(sql`SELECT a.*, s.name AS service_name, u.name AS customer_name
      FROM appointments a JOIN services s ON s.id=a.service_id
      JOIN customers c ON c.id=a.customer_id JOIN users u ON u.id=c.user_id
      WHERE ${internal ? sql`EXISTS (SELECT 1 FROM salon_memberships m LEFT JOIN professionals p ON p.membership_id=m.id WHERE m.user_id=${userId} AND m.active AND m.salon_id=a.salon_id AND (m.role='ADMIN' OR p.id=a.professional_id))` : sql`c.user_id=${userId}`}
      ORDER BY a.start_at`);
    return result.rows;
  },
  async transition(
    id: string,
    userId: string,
    action: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW",
  ) {
    return db.transaction(async (tx) => {
      const [initial] = await tx
        .select()
        .from(appointments)
        .where(eq(appointments.id, id));
      if (!initial) throw new Error("NOT_FOUND");
      await tx
        .select({ id: professionals.id })
        .from(professionals)
        .where(eq(professionals.id, initial.professionalId))
        .for("update");
      const [a] = await tx
        .select()
        .from(appointments)
        .where(eq(appointments.id, id));
      if (!a) throw new Error("NOT_FOUND");
      const [c] = await tx
        .select()
        .from(customers)
        .where(eq(customers.id, a.customerId));
      const [m] = await tx
        .select()
        .from(salonMemberships)
        .where(
          and(
            eq(salonMemberships.userId, userId),
            eq(salonMemberships.salonId, a.salonId),
            eq(salonMemberships.active, true),
          ),
        );
      const [p] = await tx
        .select()
        .from(professionals)
        .where(eq(professionals.id, a.professionalId));
      const admin = m?.role === "ADMIN";
      const assigned = !!m && p?.membershipId === m.id && p.active;
      const own = c?.userId === userId;
      const active = a.status === "PENDING" || a.status === "CONFIRMED";
      if (action === "CANCELLED") {
        if (!admin && !own) throw new Error("NOT_FOUND");
        if (!active) throw new Error("INVALID_TRANSITION");
        const [settings] = await tx
          .select()
          .from(salonSettings)
          .where(eq(salonSettings.salonId, a.salonId));
        if (
          !admin &&
          (!settings ||
            a.startAt.getTime() - Date.now() <
              settings.cancellationNoticeMinutes * 60000)
        )
          throw new Error("INVALID_TRANSITION");
      } else if (action === "CONFIRMED") {
        if (!admin) throw new Error("NOT_FOUND");
        if (a.status !== "PENDING") throw new Error("INVALID_TRANSITION");
      } else {
        if (!admin && !assigned) throw new Error("NOT_FOUND");
        if (a.status !== "CONFIRMED" || a.startAt > new Date())
          throw new Error("INVALID_TRANSITION");
      }
      const [updated] = await tx
        .update(appointments)
        .set({ status: action, updatedAt: new Date() })
        .where(eq(appointments.id, id))
        .returning();
      if (!updated) throw new Error("NOT_FOUND");
      await tx.insert(appointmentHistory).values({
        appointmentId: id,
        action,
        actorType: admin || assigned ? "INTERNAL" : "CUSTOMER",
        userId,
        previousData: a,
        newData: updated,
      });
      return updated;
    });
  },
  async confirm(tokenHash: string, userId: string, appointmentId?: string) {
    return db.transaction(async (tx) => {
      const [initial] = await tx
        .select()
        .from(slotHolds)
        .where(eq(slotHolds.tokenHash, tokenHash));
      if (!initial) throw new Error("HOLD_EXPIRED");
      const [original] = appointmentId
        ? await tx
            .select()
            .from(appointments)
            .where(eq(appointments.id, appointmentId))
        : [];
      if (appointmentId && !original) throw new Error("NOT_FOUND");
      const ids = [
        ...new Set([
          initial.professionalId,
          ...(original ? [original.professionalId] : []),
        ]),
      ].sort();
      for (const id of ids)
        await tx
          .select({ id: professionals.id })
          .from(professionals)
          .where(eq(professionals.id, id))
          .for("update");
      const [previous] = appointmentId
        ? await tx
            .select()
            .from(appointments)
            .where(eq(appointments.id, appointmentId))
        : [];
      if (
        original &&
        (!previous || previous.professionalId !== original.professionalId)
      )
        throw new Error("SLOT_UNAVAILABLE");
      const [hold] = await tx
        .select()
        .from(slotHolds)
        .where(eq(slotHolds.tokenHash, tokenHash));
      if (!hold || hold.expiresAt <= new Date() || hold.startAt <= new Date())
        throw new Error("HOLD_EXPIRED");
      const [context] = await tx
        .select({ service: services, salon: salons, settings: salonSettings })
        .from(services)
        .innerJoin(salons, eq(salons.id, services.salonId))
        .innerJoin(salonSettings, eq(salonSettings.salonId, salons.id))
        .innerJoin(
          professionalServices,
          eq(professionalServices.serviceId, services.id),
        )
        .innerJoin(
          professionals,
          eq(professionals.id, professionalServices.professionalId),
        )
        .innerJoin(
          salonMemberships,
          eq(salonMemberships.id, professionals.membershipId),
        )
        .innerJoin(users, eq(users.id, salonMemberships.userId))
        .where(
          and(
            eq(services.id, hold.serviceId),
            eq(professionals.id, hold.professionalId),
            eq(salonMemberships.salonId, salons.id),
            eq(salons.active, true),
            eq(services.active, true),
            eq(professionals.active, true),
            eq(salonMemberships.active, true),
            eq(users.active, true),
          ),
        );
      if (
        !context ||
        hold.endAt.getTime() - hold.startAt.getTime() !==
          context.service.durationMinutes * 60000
      )
        throw new Error("SLOT_UNAVAILABLE");
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), eq(users.active, true)));
      if (!user) throw new Error("UNAUTHORIZED");
      await tx
        .insert(customers)
        .values({ userId, salonId: context.salon.id })
        .onConflictDoNothing();
      const [customer] = await tx
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.userId, userId),
            eq(customers.salonId, context.salon.id),
          ),
        );
      if (customer?.status !== "ACTIVE") throw new Error("CUSTOMER_BLOCKED");
      await tx.delete(slotHolds).where(eq(slotHolds.id, hold.id));
      const local = await tx.execute<{ date: string }>(
        sql`SELECT to_char(${hold.startAt.toISOString()}::timestamptz AT TIME ZONE ${context.salon.timezone}, 'YYYY-MM-DD') AS date`,
      );
      const date = local.rows[0]?.date;
      if (!date) throw new Error("SLOT_UNAVAILABLE");
      const slots = await availability(
        tx,
        context.salon.slug,
        hold.serviceId,
        date,
        hold.professionalId,
      );
      if (
        !slots.some(
          (c) => new Date(c.startAt).getTime() === hold.startAt.getTime(),
        )
      )
        throw new Error("SLOT_UNAVAILABLE");
      if (previous) {
        if (
          previous.customerId !== customer.id ||
          previous.salonId !== context.salon.id ||
          previous.serviceId !== hold.serviceId
        )
          throw new Error("NOT_FOUND");
        if (
          !["PENDING", "CONFIRMED"].includes(previous.status) ||
          previous.startAt.getTime() - Date.now() <
            context.settings.cancellationNoticeMinutes * 60000
        )
          throw new Error("INVALID_TRANSITION");
        const [updated] = await tx
          .update(appointments)
          .set({
            professionalId: hold.professionalId,
            startAt: hold.startAt,
            endAt: hold.endAt,
            updatedAt: new Date(),
            status:
              context.settings.confirmationMode === "AUTOMATIC"
                ? "CONFIRMED"
                : "PENDING",
          })
          .where(eq(appointments.id, previous.id))
          .returning();
        if (!updated) throw new Error("NOT_FOUND");
        await tx.insert(appointmentHistory).values({
          appointmentId: previous.id,
          action: "RESCHEDULED",
          actorType: "CUSTOMER",
          userId,
          previousData: previous,
          newData: updated,
        });
        return updated;
      }
      const [appointment] = await tx
        .insert(appointments)
        .values({
          salonId: context.salon.id,
          customerId: customer.id,
          professionalId: hold.professionalId,
          serviceId: hold.serviceId,
          startAt: hold.startAt,
          endAt: hold.endAt,
          price: context.service.price,
          status:
            context.settings.confirmationMode === "AUTOMATIC"
              ? "CONFIRMED"
              : "PENDING",
        })
        .returning();
      if (!appointment) throw new Error("APPOINTMENT_CREATION_FAILED");
      await tx.insert(appointmentHistory).values({
        appointmentId: appointment.id,
        action: "CREATED",
        actorType: "CUSTOMER",
        userId,
        newData: appointment,
      });
      return appointment;
    });
  },
};
