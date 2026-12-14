import type { FastifyError, FastifyInstance } from "fastify";
import type { workingHours } from "../../../db/schema.js";
import { authService } from "../../auth/application/auth.service.js";
import { professionalService } from "../application/professional.service.js";

type WorkingPeriod = Omit<
  typeof workingHours.$inferInsert,
  "id" | "professionalId"
>;

const professionalParams = {
  type: "object",
  required: ["id"],
  properties: {
    id: { type: "string", format: "uuid" },
  },
};

export async function professionalRoutes(app: FastifyInstance) {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    switch (error.message) {
      case "UNAUTHORIZED":
        return reply.code(401).send({ message: error.message });

      case "FORBIDDEN":
        return reply.code(403).send({ message: error.message });

      case "SALON_NOT_FOUND":
      case "PROFESSIONAL_NOT_FOUND":
      case "SERVICE_NOT_FOUND":
        return reply.code(404).send({ message: error.message });

      case "PROFESSIONAL_BUSY":
      case "INVITE_INVALID":
      case "MEMBERSHIP_ALREADY_EXISTS":
        return reply.code(409).send({ message: error.message });

      case "INVALID_WORKING_PERIOD":
        return reply.code(400).send({ message: error.message });
    }

    if (error.validation) {
      return reply.code(400).send({ message: "Dados inválidos." });
    }

    request.log.error("Falha interna durante a requisição.");

    return reply.code(500).send({
      message: "Erro interno do servidor.",
    });
  });

  async function authenticate(token?: string) {
    const userId = token ? await authService.authenticate(token) : null;

    if (!userId) {
      throw new Error("UNAUTHORIZED");
    }

    return userId;
  }

  app.post<{ Body: { description: string } }>(
    "/invitations",
    {
      schema: {
        body: {
          type: "object",
          required: ["description"],
          additionalProperties: false,
          properties: { description: { type: "string", maxLength: 2000 } },
        },
      },
    },
    async (request, reply) =>
      reply
        .code(201)
        .send(
          await professionalService.invite(
            await authenticate(request.cookies.session),
            request.body.description,
          ),
        ),
  );
  app.post<{ Body: { token: string } }>(
    "/invitations/accept",
    {
      schema: {
        body: {
          type: "object",
          required: ["token"],
          additionalProperties: false,
          properties: { token: { type: "string", pattern: "^[a-f0-9]{64}$" } },
        },
      },
    },
    async (request, reply) =>
      reply
        .code(201)
        .send(
          await professionalService.accept(
            await authenticate(request.cookies.session),
            request.body.token,
          ),
        ),
  );
  app.patch<{ Params: { id: string } }>(
    "/invitations/:id/revoke",
    { schema: { params: professionalParams } },
    async (request, reply) => {
      await professionalService.revoke(
        await authenticate(request.cookies.session),
        request.params.id,
      );
      return reply.code(204).send();
    },
  );
  app.patch<{ Params: { id: string } }>(
    "/:id/deactivate",
    { schema: { params: professionalParams } },
    async (request, reply) => {
      await professionalService.deactivate(
        await authenticate(request.cookies.session),
        request.params.id,
      );
      return reply.code(204).send();
    },
  );
  app.get<{ Params: { slug: string }; Querystring: { serviceId?: string } }>(
    "/public/:slug",
    {
      schema: {
        querystring: {
          type: "object",
          properties: { serviceId: { type: "string", format: "uuid" } },
        },
      },
    },
    async (request) =>
      professionalService.findPublic(
        request.params.slug,
        request.query.serviceId,
      ),
  );
  app.get("/", async (request) => {
    const userId = await authenticate(request.cookies.session);

    return professionalService.findAll(userId);
  });

  app.post<{
    Params: { id: string };
    Body: { serviceId: string };
  }>(
    "/:id/services",
    {
      schema: {
        params: professionalParams,
        body: {
          type: "object",
          additionalProperties: false,
          required: ["serviceId"],
          properties: {
            serviceId: { type: "string", format: "uuid" },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = await authenticate(request.cookies.session);

      await professionalService.assignService(
        userId,
        request.params.id,
        request.body.serviceId,
      );

      return reply.code(204).send();
    },
  );

  app.put<{
    Params: { id: string };
    Body: WorkingPeriod[];
  }>(
    "/:id/working-hours",
    {
      schema: {
        params: professionalParams,
        body: {
          type: "array",
          maxItems: 50,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["dayOfWeek", "startTime", "endTime"],
            properties: {
              dayOfWeek: {
                type: "string",
                enum: [
                  "MONDAY",
                  "TUESDAY",
                  "WEDNESDAY",
                  "THURSDAY",
                  "FRIDAY",
                  "SATURDAY",
                  "SUNDAY",
                ],
              },
              startTime: {
                type: "string",
                pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$",
              },
              endTime: {
                type: "string",
                pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$",
              },
            },
          },
        },
      },
    },
    async (request) => {
      const userId = await authenticate(request.cookies.session);

      return professionalService.setWorkingHours(
        userId,
        request.params.id,
        request.body,
      );
    },
  );
}
