import { and, eq, sql } from "drizzle-orm";
import { db } from "../../../db/index.js";
import {
  professionalServices,
  professionals,
  salonMemberships,
  services,
  users,
  workingHours,
} from "../../../db/schema.js";

export const professionalRepository = {
  async findPublic(salonId: string, serviceId?: string) {
    const result = await db.execute(
      sql`SELECT p.id,u.name,p.description FROM professionals p JOIN salon_memberships m ON m.id=p.membership_id JOIN users u ON u.id=m.user_id WHERE m.salon_id=${salonId} AND m.active AND p.active AND u.active AND EXISTS (SELECT 1 FROM professional_services ps JOIN services s ON s.id=ps.service_id WHERE ps.professional_id=p.id AND s.salon_id=m.salon_id AND s.active ${serviceId ? sql`AND s.id=${serviceId}` : sql``}) ORDER BY u.name`,
    );
    return result.rows;
  },
  async create(salonId: string, userId: string, description: string) {
    return db.transaction(async (tx) => {
      const [membership] = await tx
        .insert(salonMemberships)
        .values({
          salonId,
          userId,
          role: "PROFESSIONAL",
        })
        .returning();

      if (!membership) {
        throw new Error("MEMBERSHIP_CREATION_FAILED");
      }

      const [professional] = await tx
        .insert(professionals)
        .values({
          membershipId: membership.id,
          description,
        })
        .returning();

      if (!professional) {
        throw new Error("PROFESSIONAL_CREATION_FAILED");
      }

      return professional;
    });
  },

  async findAll(salonId: string) {
    return db
      .select({
        id: professionals.id,
        name: users.name,
        description: professionals.description,
        active: professionals.active,
      })
      .from(professionals)
      .innerJoin(
        salonMemberships,
        eq(professionals.membershipId, salonMemberships.id),
      )
      .innerJoin(users, eq(salonMemberships.userId, users.id))
      .where(eq(salonMemberships.salonId, salonId));
  },

  async findById(salonId: string, professionalId: string) {
    const [professional] = await db
      .select({ id: professionals.id })
      .from(professionals)
      .innerJoin(
        salonMemberships,
        eq(professionals.membershipId, salonMemberships.id),
      )
      .where(
        and(
          eq(professionals.id, professionalId),
          eq(salonMemberships.salonId, salonId),
        ),
      );

    return professional;
  },

  async findService(salonId: string, serviceId: string) {
    const [service] = await db
      .select()
      .from(services)
      .where(
        and(
          eq(services.id, serviceId),
          eq(services.salonId, salonId),
          eq(services.active, true),
        ),
      );

    return service;
  },

  async assignService(professionalId: string, serviceId: string) {
    await db
      .insert(professionalServices)
      .values({ professionalId, serviceId })
      .onConflictDoNothing();
  },

  async setWorkingHours(
    professionalId: string,
    periods: Omit<typeof workingHours.$inferInsert, "id" | "professionalId">[],
  ) {
    return db.transaction(async (tx) => {
      await tx
        .select({ id: professionals.id })
        .from(professionals)
        .where(eq(professionals.id, professionalId))
        .for("update");
      await tx
        .delete(workingHours)
        .where(eq(workingHours.professionalId, professionalId));

      if (periods.length === 0) {
        return [];
      }

      return tx
        .insert(workingHours)
        .values(
          periods.map((period) => ({
            ...period,
            professionalId,
          })),
        )
        .returning();
    });
  },
};
