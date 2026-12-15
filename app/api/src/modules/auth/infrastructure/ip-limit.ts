import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { authIpBuckets } from "../../../db/schema.js";

function positiveInteger(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Invalid configuration: ${name}`);
  }
  return value;
}

const limits = {
  login: positiveInteger("AUTH_LOGIN_IP_CAPACITY", 100),
  register: positiveInteger("AUTH_REGISTER_IP_CAPACITY", 50),
};
const period = 86_400_000;

export async function consumeIpToken(
  operation: keyof typeof limits,
  ip: string,
) {
  const key = createHash("sha256").update(`${operation}:${ip}`).digest("hex");
  const capacity = limits[operation];
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 1))`,
    );
    const [bucket] = await tx
      .select()
      .from(authIpBuckets)
      .where(eq(authIpBuckets.key, key));
    const now = Date.now();
    const tokens = bucket
      ? Math.min(
          capacity,
          bucket.tokens +
            (Math.max(0, now - bucket.updatedAt.getTime()) * capacity) / period,
        )
      : capacity;
    if (tokens < 1) return false;
    const values = { tokens: tokens - 1, updatedAt: new Date(now) };
    await tx
      .insert(authIpBuckets)
      .values({ key, ...values })
      .onConflictDoUpdate({ target: authIpBuckets.key, set: values });
    return true;
  });
}
