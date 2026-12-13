import { schedulingRepository } from "../infrastructure/scheduling.repository.js";

export const schedulingService = {
  async findAvailability(
    salonSlug: string,
    serviceId: string,
    date: string,
    professionalId?: string,
  ) {
    const parsedDate = new Date(`${date}T00:00:00Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      throw new Error("INVALID_DATE");
    }

    return schedulingRepository.findAvailability(
      salonSlug,
      serviceId,
      date,
      professionalId,
    );
  },
};
