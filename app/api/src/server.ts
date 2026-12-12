import Fastify from "fastify";
import db from "./db/index.js"
const app = Fastify({ logger: true });

app.get("/health", async () => ({ status: "ok" }));

app.listen({ port: 3333 }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
