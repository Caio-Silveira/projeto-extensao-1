import { createHash, randomBytes } from "node:crypto";
import { schedulingRepository } from "../infrastructure/scheduling.repository.js";

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export const schedulingService = {
  block: schedulingRepository.block,
  list: schedulingRepository.list,
  transition: schedulingRepository.transition,
  async hold(data: {
    salonSlug: string;
    serviceId: string;
    date: string;
    startAt: string;
    professionalId?: string;
  }) {
    const date = new Date(data.startAt);
    if (!Number.isFinite(date.getTime())) throw new Error("INVALID_DATE");
    const token = randomBytes(32).toString("hex");
    const hold = await schedulingRepository.hold(
      data.salonSlug,
      data.serviceId,
      data.date,
      date,
      hash(token),
      data.professionalId,
    );
    return {
      token,
      professionalId: hold.professionalId,
      startAt: hold.startAt,
      endAt: hold.endAt,
      expiresAt: hold.expiresAt,
    };
  },
  reschedule(id: string, token: string, userId: string) {
    return schedulingRepository.confirm(hash(token), userId, id);
  },
  confirm(token: string, userId: string) {
    return schedulingRepository.confirm(hash(token), userId);
  },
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
