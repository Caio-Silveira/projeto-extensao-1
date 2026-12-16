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
  login: [
    positiveInteger("AUTH_LOGIN_IP_CAPACITY", 100),
    positiveInteger("AUTH_LOGIN_IP_SHORT_CAPACITY", 8),
  ],
  register: [
    positiveInteger("AUTH_REGISTER_IP_CAPACITY", 50),
    positiveInteger("AUTH_REGISTER_IP_SHORT_CAPACITY", 4),
  ],
} as const;
const periods = [
  positiveInteger("AUTH_IP_LONG_PERIOD_SECONDS", 86400) * 1000,
  positiveInteger("AUTH_IP_SHORT_PERIOD_SECONDS", 60) * 1000,
] as const;
export const bucketRetentionMs = Math.max(...periods);

export async function consumeIpToken(
  operation: keyof typeof limits,
  ip: string,
) {
  const key = createHash("sha256").update(`${operation}:${ip}`).digest("hex");
  const shortKey = createHash("sha256")
    .update(`short:${operation}:${ip}`)
    .digest("hex");
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 1))`,
    );
    const now = Date.now();
    const updates = [];
    for (const [bucketKey, capacity, period] of [
      [key, limits[operation][0], periods[0]],
      [shortKey, limits[operation][1], periods[1]],
    ] as const) {
      const [bucket] = await tx
        .select()
        .from(authIpBuckets)
        .where(eq(authIpBuckets.key, bucketKey));
      const tokens = bucket
        ? Math.min(
            capacity,
            bucket.tokens +
              (Math.max(0, now - bucket.updatedAt.getTime()) * capacity) /
                period,
          )
        : capacity;
      if (tokens < 1) return false;
      updates.push({
        key: bucketKey,
        tokens: tokens - 1,
        updatedAt: new Date(now),
      });
    }
    for (const values of updates) {
      await tx
        .insert(authIpBuckets)
        .values(values)
        .onConflictDoUpdate({ target: authIpBuckets.key, set: values });
    }
    return true;
  });
}
