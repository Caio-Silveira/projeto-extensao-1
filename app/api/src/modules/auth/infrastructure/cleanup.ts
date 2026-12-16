import { sql } from "drizzle-orm";
import { db } from "../../../db/index.js";

import { bucketRetentionMs } from "./ip-limit.js";

export async function cleanupAuthCounters() {
  await db.execute(sql`DELETE FROM login_attempts
    WHERE last_failure_at <= now() - interval '15 minutes'
    AND (locked_until IS NULL OR locked_until <= now())`);
  await db.execute(sql`DELETE FROM auth_ip_buckets
    WHERE updated_at <= now() - (${bucketRetentionMs} * interval '1 millisecond')`);
}
