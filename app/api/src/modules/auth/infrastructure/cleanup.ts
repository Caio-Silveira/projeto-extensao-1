import { sql } from "drizzle-orm";
import { db } from "../../../db/index.js";

export async function cleanupAuthCounters() {
  await db.execute(sql`DELETE FROM login_attempts
    WHERE last_failure_at <= now() - interval '15 minutes'
    AND (locked_until IS NULL OR locked_until <= now())`);
  await db.execute(sql`DELETE FROM auth_ip_buckets
    WHERE updated_at <= now() - interval '24 hours'`);
}
