import type { FastifyInstance } from "fastify";
import { authService } from "../application/auth.service.js";

export async function authRoutes(app: FastifyInstance) {
  app.post<{
    Body: {
      name: string;
      email: string;
      phone: string;
      password: string;
    };
  }>("/register", async (request, reply) => {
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
  }>("/login", async (request, reply) => {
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

    const userId = token
      ? await authService.authenticate(token)
      : null;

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

    return reply
      .clearCookie("session", { path: "/" })
      .code(204)
      .send();
  });
}