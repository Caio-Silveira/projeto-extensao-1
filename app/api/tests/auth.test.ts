import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";

test("ATHN-03 integration", async (t) => {
  process.env.NODE_ENV = "test";
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(url, "TEST_DATABASE_URL required");
  assert.equal(new URL(url).pathname, "/studio_muller_test");
  process.env.DATABASE_URL = url;
  process.env.AUTH_LOGIN_IP_CAPACITY = "100";
  process.env.AUTH_REGISTER_IP_CAPACITY = "50";
  const { db } = await import("../src/db/index.js");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { buildApp } = await import("../src/app.js");
  const { consumeIpToken } = await import(
    "../src/modules/auth/infrastructure/ip-limit.js"
  );
  const { cleanupAuthCounters } = await import(
    "../src/modules/auth/infrastructure/cleanup.js"
  );
  const { sql } = await import("drizzle-orm");
  await migrate(db, { migrationsFolder: "./drizzle" });
  const app = await buildApp();
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  const email = `test-${randomUUID()}@example.invalid`;
  const ip = "192.0.2.10";
  const login = (password: string) =>
    app.inject({
      method: "POST",
      url: "/auth/login",
      remoteAddress: ip,
      payload: { email, password },
    });
  const register = () =>
    app.inject({
      method: "POST",
      url: "/auth/register",
      remoteAddress: ip,
      payload: {
        name: "Test user",
        email,
        phone: "11999999999",
        password: "ValidPassword123!",
      },
    });
  const shortKey = (op: string) => hash(`short:${op}:${ip}`);
  const key = (op: string) => hash(`${op}:${ip}`);
  const seed = async (op: string, tokens: number, age = 0) => {
    await db.execute(
      sql`DELETE FROM auth_ip_buckets WHERE key=${shortKey(op)}`,
    );
    await db.execute(
      sql`INSERT INTO auth_ip_buckets (key,tokens,updated_at) VALUES (${key(op)},${tokens},now() - ${age} * interval '1 second') ON CONFLICT (key) DO UPDATE SET tokens=excluded.tokens,updated_at=excluded.updated_at`,
    );
  };
  const count = async () =>
    Number(
      (
        await db.execute(
          sql`SELECT failures FROM login_attempts WHERE identifier=${hash(email)}`,
        )
      ).rows[0]?.failures ?? 0,
    );
  try {
    await t.test("register and reset on success", async () => {
      await seed("register", 50);
      await seed("login", 100);
      assert.equal((await register()).statusCode, 201);
      for (let i = 0; i < 4; i++)
        assert.equal((await login("WrongPassword")).statusCode, 401);
      assert.equal(await count(), 4);
      assert.equal((await login("ValidPassword123!")).statusCode, 200);
      assert.equal(await count(), 0);
    });
    await t.test("concurrent failures and expiry", async () => {
      await seed("login", 100);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => login("WrongPassword")),
      );
      assert.ok(results.every((r) => r.statusCode === 401));
      assert.equal(await count(), 5);
      assert.equal((await login("WrongPassword")).statusCode, 429);
      assert.equal(await count(), 5);
      await new Promise((r) => setTimeout(r, 1150));
      assert.equal((await login("WrongPassword")).statusCode, 401);
      assert.equal(await count(), 6);
    });
    await t.test("independent IP buckets and HTTP 429", async () => {
      await seed("login", 0);
      await seed("register", 1);
      assert.equal((await login("WrongPassword")).statusCode, 429);
      assert.equal((await register()).statusCode, 409);
      assert.equal((await register()).statusCode, 429);
      await seed("login", 0, 865);
      assert.equal(await consumeIpToken("login", ip), true);
      await seed("register", 0, 1729);
      assert.equal(await consumeIpToken("register", ip), true);
      await seed("login", 3);
      const results = await Promise.all(
        Array.from({ length: 10 }, () => consumeIpToken("login", ip)),
      );
      assert.equal(results.filter(Boolean).length, 3);
    });
    await t.test("progressive delays, cap and inactivity", async () => {
      await seed("login", 100);
      const identifier = hash(email);
      for (const [previous, expected] of [
        [4, 1],
        [5, 2],
        [6, 4],
        [14, 900],
      ] as const) {
        await db.execute(
          sql`UPDATE login_attempts SET failures=${previous}, last_failure_at=now(), locked_until=now()-interval '1 second' WHERE identifier=${identifier}`,
        );
        assert.equal((await login("WrongPassword")).statusCode, 401);
        const row = (
          await db.execute(
            sql`SELECT extract(epoch from locked_until-last_failure_at) AS delay FROM login_attempts WHERE identifier=${identifier}`,
          )
        ).rows[0];
        assert.equal(Number(row?.delay), expected);
      }
      await db.execute(
        sql`UPDATE login_attempts SET last_failure_at=now()-interval '16 minutes', locked_until=now()-interval '1 minute' WHERE identifier=${identifier}`,
      );
      assert.equal((await login("WrongPassword")).statusCode, 401);
      assert.equal(await count(), 1);
    });
    await t.test("bucket capacity and missing account", async () => {
      const tokens = async (op: string) =>
        Number(
          (
            await db.execute(
              sql`SELECT tokens FROM auth_ip_buckets WHERE key=${key(op)}`,
            )
          ).rows[0]?.tokens,
        );
      await seed("login", 100, 172800);
      await seed("register", 50, 172800);
      assert.equal(await consumeIpToken("login", ip), true);
      assert.equal(await tokens("login"), 99);
      assert.equal(await consumeIpToken("register", ip), true);
      assert.equal(await tokens("register"), 49);
      assert.equal(await tokens("login"), 99);
      const missing = `missing-${randomUUID()}@example.invalid`;
      try {
        const results = await Promise.all(
          Array.from({ length: 5 }, () =>
            app.inject({
              method: "POST",
              url: "/auth/login",
              remoteAddress: ip,
              payload: { email: missing, password: "WrongPassword" },
            }),
          ),
        );
        assert.ok(results.every((r) => r.statusCode === 401));
        assert.equal(
          Number(
            (
              await db.execute(
                sql`SELECT failures FROM login_attempts WHERE identifier=${hash(missing)}`,
              )
            ).rows[0]?.failures,
          ),
          5,
        );
      } finally {
        await db.execute(
          sql`DELETE FROM login_attempts WHERE identifier=${hash(missing)}`,
        );
      }
    });
    await t.test("short bucket atomic consumption and refill", async () => {
      await seed("login", 100);
      await seed("register", 50);
      const results = await Promise.all(
        Array.from({ length: 12 }, () => consumeIpToken("login", ip)),
      );
      assert.equal(results.filter(Boolean).length, 8);
      const remaining = async () =>
        Number(
          (
            await db.execute(
              sql`SELECT tokens FROM auth_ip_buckets WHERE key=${key("login")}`,
            )
          ).rows[0]?.tokens,
        );
      const before = await remaining();
      assert.equal(await consumeIpToken("login", ip), false);
      assert.equal(await remaining(), before);
      await db.execute(
        sql`UPDATE auth_ip_buckets SET updated_at=now()-interval '8 seconds' WHERE key=${shortKey("login")}`,
      );
      assert.equal(await consumeIpToken("login", ip), true);
      const registrations = await Promise.all(
        Array.from({ length: 6 }, () => consumeIpToken("register", ip)),
      );
      assert.equal(registrations.filter(Boolean).length, 4);
    });
    await t.test("cleanup expired counters", async () => {
      await seed("login", 0, 86401);
      await seed("register", 0);
      await db.execute(
        sql`UPDATE login_attempts SET last_failure_at=now()-interval '16 minutes',locked_until=now()-interval '1 minute' WHERE identifier=${hash(email)}`,
      );
      await cleanupAuthCounters();
      assert.equal(await count(), 0);
      assert.equal(
        (
          await db.execute(
            sql`SELECT key FROM auth_ip_buckets WHERE key=${key("login")}`,
          )
        ).rows.length,
        0,
      );
      assert.equal(
        (
          await db.execute(
            sql`SELECT key FROM auth_ip_buckets WHERE key=${key("register")}`,
          )
        ).rows.length,
        1,
      );
    });
  } finally {
    await app.close();
    await db.execute(
      sql`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email=${email})`,
    );
    await db.execute(sql`DELETE FROM users WHERE email=${email}`);
    await db.execute(
      sql`DELETE FROM login_attempts WHERE identifier=${hash(email)}`,
    );
    await db.execute(
      sql`DELETE FROM auth_ip_buckets WHERE key IN (${key("login")},${key("register")},${shortKey("login")},${shortKey("register")})`,
    );
    await db.$client.end();
  }
});
