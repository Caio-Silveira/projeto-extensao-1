import Fastify from "fastify";
import { db } from "./db/index.js"
import { sql } from "drizzle-orm";

const app = Fastify({ logger: true });

app.get("/health", async () => ({ status: "ok" }));


app.get("/db-health", async () => {
    await db.execute(sql`SELECT 1`);

    return { status: "ok" };
});

app.listen({ port: 3333 }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
