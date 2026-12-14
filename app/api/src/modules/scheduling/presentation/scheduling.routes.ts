import type { FastifyInstance } from "fastify";
import { authService } from "../../auth/application/auth.service.js";
import { schedulingService } from "../application/scheduling.service.js";

interface AvailabilityQuery {
  salonSlug: string;
  serviceId: string;
  date: string;
  professionalId?: string;
}

export async function schedulingRoutes(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    const message = error instanceof Error ? error.message : "";
    const codes: Record<string, number> = {
      SLOT_UNAVAILABLE: 409,
      HOLD_EXPIRED: 409,
      UNAUTHORIZED: 401,
      CUSTOMER_BLOCKED: 403,
      INVALID_DATE: 400,
    };
    if (codes[message]) return reply.code(codes[message]).send({ message });
    if ("validation" in (error as object))
      return reply.code(400).send({ message: "Dados inválidos." });
    request.log.error("Falha interna durante a requisição.");
    return reply.code(500).send({ message: "Erro interno." });
  });
  app.post<{ Body: AvailabilityQuery & { startAt: string } }>(
    "/holds",
    {
      schema: {
        body: {
          type: "object",
          required: ["salonSlug", "serviceId", "date", "startAt"],
          properties: {
            salonSlug: { type: "string" },
            serviceId: { type: "string", format: "uuid" },
            date: { type: "string", format: "date" },
            startAt: { type: "string", format: "date-time" },
            professionalId: { type: "string", format: "uuid" },
          },
        },
      },
    },
    async (request, reply) =>
      reply.code(201).send(await schedulingService.hold(request.body)),
  );
  app.post<{ Body: { token: string } }>(
    "/appointments",
    {
      schema: {
        body: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", pattern: "^[a-f0-9]{64}$" } },
        },
      },
    },
    async (request, reply) => {
      const session = request.cookies.session;
      const userId = session ? await authService.authenticate(session) : null;
      if (!userId) throw new Error("UNAUTHORIZED");
      return reply
        .code(201)
        .send(await schedulingService.confirm(request.body.token, userId));
    },
  );
  async function authenticate(token?: string) {
    const id = token ? await authService.authenticate(token) : null;
    if (!id) throw new Error("UNAUTHORIZED");
    return id;
  }
  app.post<{ Params: { id: string }; Body: { token: string } }>(
    "/appointments/:id/reschedule",
    {
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
        body: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", pattern: "^[a-f0-9]{64}$" } },
        },
      },
    },
    async (request, reply) => {
      try {
        return await schedulingService.reschedule(
          request.params.id,
          request.body.token,
          await authenticate(request.cookies.session),
        );
      } catch (error) {
        if (error instanceof Error && error.message === "NOT_FOUND")
          return reply.code(404).send({ message: error.message });
        if (error instanceof Error && error.message === "INVALID_TRANSITION")
          return reply.code(409).send({ message: error.message });
        throw error;
      }
    },
  );
  app.post<{
    Body: {
      professionalId: string;
      startAt: string;
      endAt: string;
      reason?: string;
    };
  }>(
    "/blocks",
    {
      schema: {
        body: {
          type: "object",
          required: ["professionalId", "startAt", "endAt"],
          properties: {
            professionalId: { type: "string", format: "uuid" },
            startAt: { type: "string", format: "date-time" },
            endAt: { type: "string", format: "date-time" },
            reason: { type: "string", maxLength: 500 },
          },
        },
      },
    },
    async (request, reply) => {
      const b = request.body;
      try {
        return reply
          .code(201)
          .send(
            await schedulingService.block(
              await authenticate(request.cookies.session),
              b.professionalId,
              new Date(b.startAt),
              new Date(b.endAt),
              b.reason,
            ),
          );
      } catch (error) {
        if (error instanceof Error && error.message === "NOT_FOUND")
          return reply.code(404).send({ message: error.message });
        throw error;
      }
    },
  );
  app.get("/appointments/me", async (request) =>
    schedulingService.list(await authenticate(request.cookies.session), false),
  );
  app.get("/agenda", async (request) =>
    schedulingService.list(await authenticate(request.cookies.session), true),
  );
  app.patch<{
    Params: { id: string };
    Body: { action: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW" };
  }>(
    "/appointments/:id/status",
    {
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string", format: "uuid" } },
        },
        body: {
          type: "object",
          required: ["action"],
          properties: {
            action: {
              type: "string",
              enum: ["CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"],
            },
          },
        },
      },
    },
    async (request, reply) => {
      try {
        return await schedulingService.transition(
          request.params.id,
          await authenticate(request.cookies.session),
          request.body.action,
        );
      } catch (error) {
        if (error instanceof Error && error.message === "NOT_FOUND")
          return reply
            .code(404)
            .send({ message: "Agendamento não encontrado." });
        if (error instanceof Error && error.message === "INVALID_TRANSITION")
          return reply.code(409).send({ message: "Transição inválida." });
        throw error;
      }
    },
  );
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
