import { and, eq } from "drizzle-orm";
import { db } from "../../../db/index.js";
import {
  salonMemberships,
  salons,
  salonSettings,
} from "../../../db/schema.js";

export const salonRepository = {
  async create(
    userId: string,
    data: typeof salons.$inferInsert,
  ) {
    return db.transaction(async (tx) => {
      const [salon] = await tx
        .insert(salons)
        .values(data)
        .returning();

      if (!salon) {
        throw new Error("SALON_CREATION_FAILED");
      }

      await tx.insert(salonSettings).values({
        salonId: salon.id,
        confirmationMode: "AUTOMATIC",
        cancellationNoticeMinutes: 120,
        slotIntervalMinutes: 30,
      });

      await tx.insert(salonMemberships).values({
        userId,
        salonId: salon.id,
        role: "ADMIN",
      });

      return salon;
    });
  },

  async findBySlug(slug: string) {
    const [salon] = await db
      .select()
      .from(salons)
      .where(
        and(eq(salons.slug, slug), eq(salons.active, true)),
      );

    return salon;
  },

  async findMembership(userId: string) {
    const [membership] = await db
      .select()
      .from(salonMemberships)
      .where(
        and(
          eq(salonMemberships.userId, userId),
          eq(salonMemberships.active, true),
        ),
      );

    return membership;
  },

  async findById(salonId: string) {
    const [salon] = await db
      .select()
      .from(salons)
      .where(eq(salons.id, salonId));

    return salon;
  },

  async findSettings(salonId: string) {
    const [settings] = await db
      .select()
      .from(salonSettings)
      .where(eq(salonSettings.salonId, salonId));

    return settings;
  },

  async updateSettings(
    salonId: string,
    data: Partial<
      Omit<typeof salonSettings.$inferInsert, "salonId">
    >,
  ) {
    const [settings] = await db
      .update(salonSettings)
      .set(data)
      .where(eq(salonSettings.salonId, salonId))
      .returning();

    return settings;
  },
};