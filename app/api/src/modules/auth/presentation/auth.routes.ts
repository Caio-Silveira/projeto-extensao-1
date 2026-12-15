import type { FastifyError, FastifyInstance } from "fastify";
import { authService } from "../application/auth.service.js";

import { consumeIpToken } from "../infrastructure/ip-limit.js";

const registerSchema = {
  body: {
    type: "object",
    required: ["name", "email", "phone", "password"],
    additionalProperties: false,
    properties: {
      name: { type: "string", minLength: 2, maxLength: 120 },
      email: { type: "string", format: "email", maxLength: 254 },
      phone: { type: "string", minLength: 10, maxLength: 20 },
      password: { type: "string", minLength: 8, maxLength: 128 },
    },
  },
};

const loginSchema = {
  body: {
    type: "object",
    required: ["email", "password"],
    additionalProperties: false,
    properties: {
      email: { type: "string", format: "email", maxLength: 254 },
      password: { type: "string", minLength: 1, maxLength: 128 },
    },
  },
};

export async function authRoutes(app: FastifyInstance) {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error.message === "EMAIL_ALREADY_EXISTS") {
      return reply.code(409).send({
        message: "E-mail já cadastrado.",
      });
    }

    if (error.message === "LOGIN_LOCKED" || error.message === "IP_LIMIT") {
      return reply
        .code(429)
        .send({ message: "Muitas tentativas. Tente novamente mais tarde." });
    }

    if (error.message === "INVALID_CREDENTIALS") {
      return reply.code(401).send({
        message: "E-mail ou senha inválidos.",
      });
    }

    if (error.validation) {
      return reply.code(400).send({
        message: "Dados inválidos.",
      });
    }

    request.log.error("Falha interna durante a requisição.");

    return reply.code(500).send({
      message: "Erro interno do servidor.",
    });
  });

  app.post<{
    Body: {
      name: string;
      email: string;
      phone: string;
      password: string;
    };
  }>("/register", { schema: registerSchema }, async (request, reply) => {
    if (!(await consumeIpToken("register", request.ip)))
      throw new Error("IP_LIMIT");
    const session = await authService.register(request.body);

    return reply
      .setCookie("session", session.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: session.expiresAt,
      })
      .code(201)
      .send({ success: true });
  });

  app.post<{
    Body: {
      email: string;
      password: string;
    };
  }>("/login", { schema: loginSchema }, async (request, reply) => {
    if (!(await consumeIpToken("login", request.ip)))
      throw new Error("IP_LIMIT");
    const { email, password } = request.body;
    const session = await authService.login(email, password);

    return reply
      .setCookie("session", session.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: session.expiresAt,
      })
      .send({ success: true });
  });

  app.get("/me", async (request, reply) => {
    const token = request.cookies.session;

    const userId = token ? await authService.authenticate(token) : null;

    if (!userId) {
      return reply.code(401).send({
        message: "Unauthorized",
      });
    }

    return { userId };
  });

  app.post("/logout", async (request, reply) => {
    const token = request.cookies.session;

    if (token) {
      await authService.logout(token);
    }

    return reply.clearCookie("session", { path: "/" }).code(204).send();
  });
}
