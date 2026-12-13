import { sql } from "drizzle-orm";
import { db } from "../../../db/index.js";

export const schedulingRepository = {
  async findAvailability(
    salonSlug: string,
    serviceId: string,
    date: string,
    professionalId?: string,
  ) {
    const result = await db.execute<{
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
        AND slot.start_at > now()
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
            AND h.expires_at > now()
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
  },
};
