import { salonRepository } from "../../salons/infrastructure/salon.repository.js";
import { serviceRepository } from "../infrastructure/service.repository.js";

type ServiceData = {
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
};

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

export const serviceService = {
  async create(userId: string, data: ServiceData) {
    const salonId = await requireAdmin(userId);

    return serviceRepository.create({
      ...data,
      salonId,
    });
  },

  async findAll(userId: string) {
    const salonId = await requireAdmin(userId);

    return serviceRepository.findAll(salonId);
  },

  async findPublic(slug: string) {
    const salon = await salonRepository.findBySlug(slug);

    if (!salon) {
      throw new Error("SALON_NOT_FOUND");
    }

    return serviceRepository.findActive(salon.id);
  },

  async update(
    userId: string,
    serviceId: string,
    data: Partial<ServiceData & { active: boolean }>,
  ) {
    const salonId = await requireAdmin(userId);

    const service = await serviceRepository.update(salonId, serviceId, data);

    if (!service) {
      throw new Error("SERVICE_NOT_FOUND");
    }

    return service;
  },
};
