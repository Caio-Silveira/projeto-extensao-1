import { buildApp } from "./app.js";

const app = await buildApp();
app.listen({ port: 3333 }).catch(() => {
  app.log.error("Falha ao iniciar a API.");
  process.exit(1);
});
