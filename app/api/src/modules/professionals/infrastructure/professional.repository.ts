import { and, eq, sql } from "drizzle-orm";
import { db } from "../../../db/index.js";
import {
  professionalInvitations,
  professionalServices,
  professionals,
  salonMemberships,
  salons,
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
  async invite(
    salonId: string,
    createdBy: string,
    tokenHash: string,
    description: string,
    expiresAt: Date,
  ) {
    return db
      .insert(professionalInvitations)
      .values({ salonId, createdBy, tokenHash, description, expiresAt })
      .returning({ id: professionalInvitations.id });
  },
  async revoke(salonId: string, id: string) {
    const result = await db.execute(
      sql`UPDATE professional_invitations SET revoked_at=now() WHERE id=${id} AND salon_id=${salonId} AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id`,
    );
    if (!result.rows.length) throw new Error("INVITE_INVALID");
  },
  async deactivate(salonId: string, id: string) {
    await db.transaction(async (tx) => {
      const result = await tx.execute(
        sql`SELECT p.membership_id FROM professionals p JOIN salon_memberships m ON m.id=p.membership_id WHERE p.id=${id} AND m.salon_id=${salonId} FOR UPDATE OF p`,
      );
      const row = result.rows[0];
      if (!row) throw new Error("PROFESSIONAL_NOT_FOUND");
      const pending = await tx.execute(
        sql`SELECT id FROM appointments WHERE professional_id=${id} AND end_at>now() AND status IN ('PENDING','CONFIRMED') LIMIT 1`,
      );
      const holds = await tx.execute(
        sql`SELECT id FROM slot_holds WHERE professional_id=${id} AND expires_at>now() LIMIT 1`,
      );
      if (pending.rows.length || holds.rows.length)
        throw new Error("PROFESSIONAL_BUSY");
      await tx
        .update(professionals)
        .set({ active: false, updatedAt: new Date() })
        .where(eq(professionals.id, id));
      await tx.execute(
        sql`UPDATE salon_memberships SET active=false, updated_at=now() WHERE id=${row.membership_id}`,
      );
    });
  },
  async accept(userId: string, tokenHash: string) {
    return db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(professionalInvitations)
        .where(eq(professionalInvitations.tokenHash, tokenHash))
        .for("update");
      if (
        !invite ||
        invite.revokedAt ||
        invite.acceptedAt ||
        invite.expiresAt <= new Date()
      )
        throw new Error("INVITE_INVALID");
      const [user] = await tx
        .select()
        .from(users)
        .where(and(eq(users.id, userId), eq(users.active, true)))
        .for("update");
      if (!user) throw new Error("UNAUTHORIZED");
      const [salon] = await tx
        .select()
        .from(salons)
        .where(and(eq(salons.id, invite.salonId), eq(salons.active, true)));
      if (!salon) throw new Error("SALON_NOT_FOUND");
      const [admin] = await tx
        .select()
        .from(salonMemberships)
        .where(
          and(
            eq(salonMemberships.userId, invite.createdBy),
            eq(salonMemberships.salonId, salon.id),
            eq(salonMemberships.role, "ADMIN"),
            eq(salonMemberships.active, true),
          ),
        );
      if (!admin) throw new Error("INVITE_INVALID");
      const [membership] = await tx
        .insert(salonMemberships)
        .values({ salonId: salon.id, userId, role: "PROFESSIONAL" })
        .onConflictDoNothing()
        .returning();
      if (!membership) throw new Error("MEMBERSHIP_ALREADY_EXISTS");
      const [professional] = await tx
        .insert(professionals)
        .values({
          membershipId: membership.id,
          description: invite.description,
        })
        .returning();
      if (!professional) throw new Error("PROFESSIONAL_CREATION_FAILED");
      await tx
        .update(professionalInvitations)
        .set({ acceptedAt: new Date(), acceptedBy: userId })
        .where(eq(professionalInvitations.id, invite.id));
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
