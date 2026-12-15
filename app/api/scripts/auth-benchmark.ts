import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

const url = process.env.TEST_DATABASE_URL;
assert.ok(url);
assert.equal(new URL(url).pathname, "/studio_muller_test");
process.env.DATABASE_URL = url;
process.env.NODE_ENV = "test";
const { buildApp } = await import("../src/app.js");
const { db } = await import("../src/db/index.js");
const { sql } = await import("drizzle-orm");
const { createHash } = await import("node:crypto");
const app = await buildApp();
app.log.level = "silent";
const keys: string[] = [];
try {
  for (const operation of ["login", "register"] as const) {
    for (const concurrency of [1, 2, 4, 8, 16]) {
      const durations: number[] = [];
      const statuses: number[] = [];
      const started = performance.now();
      for (let batch = 0; batch < 3; batch++) {
        await Promise.all(
          Array.from({ length: concurrency }, async () => {
            const email = `bench-${randomUUID()}@example.invalid`;
            const ip = `192.0.2.${1 + (keys.length % 250)}`;
            keys.push(email);
            const start = performance.now();
            const response = await app.inject({
              method: "POST",
              url: `/auth/${operation}`,
              remoteAddress: ip,
              payload:
                operation === "login"
                  ? { email, password: "WrongPassword123!" }
                  : {
                      email,
                      password: "ValidPassword123!",
                      name: "Benchmark user",
                      phone: "11999999999",
                    },
            });
            durations.push(performance.now() - start);
            statuses.push(response.statusCode);
          }),
        );
      }
      durations.sort((a, b) => a - b);
      console.log(
        JSON.stringify({
          operation,
          concurrency,
          requests: durations.length,
          p95: Math.round(
            durations[Math.ceil(durations.length * 0.95) - 1] ?? 0,
          ),
          rps: Number(
            ((durations.length * 1000) / (performance.now() - started)).toFixed(
              2,
            ),
          ),
          unexpected: statuses.filter(
            (s) => s !== (operation === "login" ? 401 : 201),
          ).length,
          rssMB: Math.round(process.memoryUsage().rss / 1048576),
        }),
      );
    }
  }
} finally {
  await app.close();
  for (const email of keys) {
    await db.execute(
      sql`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email=${email})`,
    );
    await db.execute(sql`DELETE FROM users WHERE email=${email}`);
    await db.execute(
      sql`DELETE FROM login_attempts WHERE identifier=${createHash("sha256").update(email).digest("hex")}`,
    );
  }
  await db.$client.end();
}
