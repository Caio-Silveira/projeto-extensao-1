import type { FastifyInstance } from "fastify";
import { schedulingService } from "../application/scheduling.service.js";

interface AvailabilityQuery {
  salonSlug: string;
  serviceId: string;
  date: string;
  professionalId?: string;
}

export async function schedulingRoutes(app: FastifyInstance) {
  app.get<{ Querystring: AvailabilityQuery }>(
    "/availability",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["salonSlug", "serviceId", "date"],
          properties: {
            salonSlug: { type: "string" },
            serviceId: { type: "string", format: "uuid" },
            date: { type: "string", format: "date" },
            professionalId: {
              type: "string",
              format: "uuid",
            },
          },
        },
      },
    },
    async (request, reply) => {
      const { salonSlug, serviceId, date, professionalId } = request.query;

      try {
        return await schedulingService.findAvailability(
          salonSlug,
          serviceId,
          date,
          professionalId,
        );
      } catch (error) {
        if (error instanceof Error && error.message === "INVALID_DATE") {
          return reply.code(400).send({
            message: "Data inválida.",
          });
        }

        throw error;
      }
    },
  );
}
