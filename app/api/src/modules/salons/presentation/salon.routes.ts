import type { FastifyError, FastifyInstance } from "fastify";
import { authService } from "../../auth/application/auth.service.js";
import { salonService } from "../application/salon.service.js";

type CreateSalonBody = {
  name: string;
  slug: string;
  description: string;
  phone: string;
  address: string;
  timezone: string;
};

type SettingsBody = {
  confirmationMode?: "AUTOMATIC" | "MANUAL";
  cancellationNoticeMinutes?: number;
  slotIntervalMinutes?: number;
};

export async function salonRoutes(app: FastifyInstance) {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    switch (error.message) {
      case "UNAUTHORIZED":
        return reply.code(401).send({ message: error.message });

      case "FORBIDDEN":
        return reply.code(403).send({ message: error.message });

      case "SALON_NOT_FOUND":
      case "MEMBERSHIP_NOT_FOUND":
        return reply.code(404).send({ message: error.message });

      case "MEMBERSHIP_ALREADY_EXISTS":
      case "SLUG_ALREADY_EXISTS":
        return reply.code(409).send({ message: error.message });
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

  app.post<{ Body: CreateSalonBody }>(
    "/",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: [
            "name",
            "slug",
            "description",
            "phone",
            "address",
            "timezone",
          ],
          properties: {
            name: { type: "string", minLength: 2, maxLength: 120 },
            slug: {
              type: "string",
              minLength: 2,
              maxLength: 80,
              pattern: "^[a-z0-9]+(-[a-z0-9]+)*$",
            },
            description: { type: "string", maxLength: 2000 },
            phone: { type: "string", minLength: 10, maxLength: 20 },
            address: { type: "string", minLength: 5, maxLength: 300 },
            timezone: { type: "string", minLength: 1, maxLength: 100 },
          },
        },
      },
    },
    async (request, reply) => {
      const userId = await authenticate(request.cookies.session);
      const salon = await salonService.create(userId, request.body);

      return reply.code(201).send(salon);
    },
  );

  app.get("/me", async (request) => {
    const userId = await authenticate(request.cookies.session);

    return salonService.findMySalon(userId);
  });

  app.patch<{ Body: SettingsBody }>(
    "/settings",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            confirmationMode: {
              type: "string",
              enum: ["AUTOMATIC", "MANUAL"],
            },
            cancellationNoticeMinutes: {
              type: "integer",
              minimum: 0,
            },
            slotIntervalMinutes: {
              type: "integer",
              enum: [15, 30, 60],
            },
          },
        },
      },
    },
    async (request) => {
      const userId = await authenticate(request.cookies.session);

      return salonService.updateSettings(userId, request.body);
    },
  );

  app.get<{ Params: { slug: string } }>("/:slug", async (request) => {
    return salonService.findBySlug(request.params.slug);
  });
}
