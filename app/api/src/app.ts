import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import { sql } from "drizzle-orm";
import Fastify from "fastify";
import { db } from "./db/index.js";
import { cleanupAuthCounters } from "./modules/auth/infrastructure/cleanup.js";
import { authRoutes } from "./modules/auth/presentation/auth.routes.js";
import { professionalRoutes } from "./modules/professionals/presentation/professional.routes.js";
import { salonRoutes } from "./modules/salons/presentation/salon.routes.js";
import { schedulingRoutes } from "./modules/scheduling/presentation/scheduling.routes.js";
import { serviceRoutes } from "./modules/services/presentation/service.routes.js";

export async function buildApp() {
  const app = Fastify({
    logger: {
      redact: [
        "req.headers.cookie",
        "req.headers.authorization",
        "res.headers['set-cookie']",
      ],
    },
    ajv: { customOptions: { removeAdditional: false } },
  });

  await app.register(cors, {
    origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PATCH", "PUT", "OPTIONS"],
  });

  await app.register(cookie);

  await app.register(authRoutes, {
    prefix: "/auth",
  });

  await app.register(salonRoutes, {
    prefix: "/salons",
  });

  await app.register(serviceRoutes, {
    prefix: "/services",
  });

  await app.register(professionalRoutes, {
    prefix: "/professionals",
  });

  await app.register(schedulingRoutes, {
    prefix: "/scheduling",
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/db-health", async () => {
    await db.execute(sql`SELECT 1`);

    return { status: "ok" };
  });

  if (process.env.NODE_ENV !== "test") {
    const timer = setInterval(
      () => {
        void cleanupAuthCounters().catch(() =>
          app.log.error("Falha na limpeza de contadores."),
        );
      },
      15 * 60 * 1000,
    );
    timer.unref();
    app.addHook("onClose", async () => clearInterval(timer));
  }
  return app;
}
