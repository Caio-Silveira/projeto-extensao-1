import type { FastifyError, FastifyInstance } from "fastify";
import { authService } from "../../auth/application/auth.service.js";
import { serviceService } from "../application/service.service.js";

type ServiceBody = {
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
};

const properties = {
  name: { type: "string", minLength: 2, maxLength: 120 },
  description: { type: "string", maxLength: 2000 },
  price: { type: "integer", minimum: 0, maximum: 2147483647 },
  durationMinutes: { type: "integer", minimum: 1, maximum: 1440 },
};

export async function serviceRoutes(app: FastifyInstance) {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    switch (error.message) {
      case "UNAUTHORIZED":
        return reply.code(401).send({ message: error.message });

      case "FORBIDDEN":
        return reply.code(403).send({ message: error.message });

      case "SALON_NOT_FOUND":
      case "SERVICE_NOT_FOUND":
        return reply.code(404).send({ message: error.message });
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

  app.post<{ Body: ServiceBody }>(
    "/",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["name", "description", "price", "durationMinutes"],
          properties,
        },
      },
    },
    async (request, reply) => {
      const userId = await authenticate(request.cookies.session);
      const service = await serviceService.create(userId, request.body);

      return reply.code(201).send(service);
    },
  );

  app.get("/", async (request) => {
    const userId = await authenticate(request.cookies.session);

    return serviceService.findAll(userId);
  });

  app.get<{ Params: { slug: string } }>("/public/:slug", async (request) => {
    return serviceService.findPublic(request.params.slug);
  });

  app.patch<{
    Params: { id: string };
    Body: Partial<ServiceBody & { active: boolean }>;
  }>(
    "/:id",
    {
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: {
            id: { type: "string", format: "uuid" },
          },
        },
        body: {
          type: "object",
          additionalProperties: false,
          minProperties: 1,
          properties: {
            ...properties,
            active: { type: "boolean" },
          },
        },
      },
    },
    async (request) => {
      const userId = await authenticate(request.cookies.session);

      return serviceService.update(userId, request.params.id, request.body);
    },
  );
}
