import { createHash, randomBytes } from "node:crypto";
import type { workingHours } from "../../../db/schema.js";
import { salonRepository } from "../../salons/infrastructure/salon.repository.js";
import { professionalRepository } from "../infrastructure/professional.repository.js";

type WorkingPeriod = Omit<
  typeof workingHours.$inferInsert,
  "id" | "professionalId"
>;

async function requireAdmin(userId: string) {
  const membership = await salonRepository.findMembership(userId);

  if (membership?.role !== "ADMIN") {
    throw new Error("FORBIDDEN");
  }

  const salon = await salonRepository.findById(membership.salonId);

  if (!salon?.active) {
    throw new Error("SALON_NOT_FOUND");
  }

  return membership.salonId;
}

async function requireProfessional(salonId: string, professionalId: string) {
  const professional = await professionalRepository.findById(
    salonId,
    professionalId,
  );

  if (!professional) {
    throw new Error("PROFESSIONAL_NOT_FOUND");
  }

  return professional;
}

export const professionalService = {
  async findPublic(slug: string, serviceId?: string) {
    const salon = await salonRepository.findBySlug(slug);
    if (!salon) throw new Error("SALON_NOT_FOUND");
    return professionalRepository.findPublic(salon.id, serviceId);
  },
  async invite(adminId: string, description: string) {
    const salonId = await requireAdmin(adminId);
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 86400000);
    const [invite] = await professionalRepository.invite(
      salonId,
      adminId,
      createHash("sha256").update(token).digest("hex"),
      description,
      expiresAt,
    );
    return { id: invite?.id, token, expiresAt };
  },
  async revoke(userId: string, id: string) {
    return professionalRepository.revoke(await requireAdmin(userId), id);
  },
  async deactivate(userId: string, id: string) {
    return professionalRepository.deactivate(await requireAdmin(userId), id);
  },
  accept(userId: string, token: string) {
    return professionalRepository.accept(
      userId,
      createHash("sha256").update(token).digest("hex"),
    );
  },
  async findAll(userId: string) {
    const salonId = await requireAdmin(userId);

    return professionalRepository.findAll(salonId);
  },

  async assignService(
    userId: string,
    professionalId: string,
    serviceId: string,
  ) {
    const salonId = await requireAdmin(userId);

    await requireProfessional(salonId, professionalId);

    const service = await professionalRepository.findService(
      salonId,
      serviceId,
    );

    if (!service) {
      throw new Error("SERVICE_NOT_FOUND");
    }

    await professionalRepository.assignService(professionalId, serviceId);
  },

  async setWorkingHours(
    userId: string,
    professionalId: string,
    periods: WorkingPeriod[],
  ) {
    const salonId = await requireAdmin(userId);

    await requireProfessional(salonId, professionalId);

    for (const period of periods) {
      if (period.startTime >= period.endTime) {
        throw new Error("INVALID_WORKING_PERIOD");
      }
    }

    return professionalRepository.setWorkingHours(professionalId, periods);
  },
};
