import { and, eq } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { services } from "../../../db/schema.js";

export const serviceRepository = {
  async create(data: typeof services.$inferInsert) {
    const [service] = await db
      .insert(services)
      .values(data)
      .returning();

    if (!service) {
      throw new Error("SERVICE_CREATION_FAILED");
    }

    return service;
  },

  async findAll(salonId: string) {
    return db
      .select()
      .from(services)
      .where(eq(services.salonId, salonId));
  },

  async findActive(salonId: string) {
    return db
      .select()
      .from(services)
      .where(
        and(
          eq(services.salonId, salonId),
          eq(services.active, true),
        ),
      );
  },

  async update(
    salonId: string,
    serviceId: string,
    data: Partial<
      Pick<
        typeof services.$inferInsert,
        "name" | "description" | "price" | "durationMinutes" | "active"
      >
    >,
  ) {
    const [service] = await db
      .update(services)
      .set({
        ...data,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(services.id, serviceId),
          eq(services.salonId, salonId),
        ),
      )
      .returning();

    return service;
  },
};