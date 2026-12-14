import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import { sql } from "drizzle-orm";
import Fastify from "fastify";
import { db } from "./db/index.js";
import { authRoutes } from "./modules/auth/presentation/auth.routes.js";
import { professionalRoutes } from "./modules/professionals/presentation/professional.routes.js";
import { salonRoutes } from "./modules/salons/presentation/salon.routes.js";
import { schedulingRoutes } from "./modules/scheduling/presentation/scheduling.routes.js";
import { serviceRoutes } from "./modules/services/presentation/service.routes.js";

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

app.listen({ port: 3333 }).catch(() => {
  app.log.error("Falha ao iniciar a API.");
  process.exit(1);
});
