import { salonRepository } from "../infrastructure/salon.repository.js";

export const salonService = {
  async create(
    userId: string,
    data: {
      name: string;
      slug: string;
      description: string;
      phone: string;
      address: string;
      timezone: string;
    },
  ) {
    const membership =
      await salonRepository.findMembership(userId);

    if (membership) {
      throw new Error("MEMBERSHIP_ALREADY_EXISTS");
    }

    const slug = data.slug.trim().toLowerCase();
    const existingSalon =
      await salonRepository.findBySlug(slug);

    if (existingSalon) {
      throw new Error("SLUG_ALREADY_EXISTS");
    }

    return salonRepository.create(userId, {
      ...data,
      slug,
    });
  },

  async findBySlug(slug: string) {
    const salon = await salonRepository.findBySlug(slug);

    if (!salon) {
      throw new Error("SALON_NOT_FOUND");
    }

    return salon;
  },

  async findMySalon(userId: string) {
    const membership =
      await salonRepository.findMembership(userId);

    if (!membership) {
      throw new Error("MEMBERSHIP_NOT_FOUND");
    }

    const salon = await salonRepository.findById(
      membership.salonId,
    );

    if (!salon?.active) {
      throw new Error("SALON_NOT_FOUND");
    }

    const settings = await salonRepository.findSettings(
      membership.salonId,
    );

    return {
      salon,
      settings,
      role: membership.role,
    };
  },

  async updateSettings(
    userId: string,
    data: {
      confirmationMode?: "AUTOMATIC" | "MANUAL";
      cancellationNoticeMinutes?: number;
      slotIntervalMinutes?: number;
    },
  ) {
    const membership =
      await salonRepository.findMembership(userId);

    if (membership?.role !== "ADMIN") {
      throw new Error("FORBIDDEN");
    }

    return salonRepository.updateSettings(
      membership.salonId,
      data,
    );
  },
};