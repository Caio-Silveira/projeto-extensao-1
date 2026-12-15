import { eq, sql } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { loginAttempts, sessions, users } from "../../../db/schema.js";

export const authRepository = {
  async attemptLogin(
    email: string,
    identifier: string,
    verify: (hash: string | undefined) => Promise<boolean>,
    session: Pick<typeof sessions.$inferInsert, "tokenHash" | "expiresAt">,
  ) {
    return db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${identifier}, 0))`,
      );
      const [attempt] = await tx
        .select()
        .from(loginAttempts)
        .where(eq(loginAttempts.identifier, identifier));
      const now = Date.now();
      if (attempt?.lockedUntil && attempt.lockedUntil.getTime() > now) {
        return "LOCKED" as const;
      }
      const [user] = await tx
        .select()
        .from(users)
        .where(eq(users.email, email));
      const valid = await verify(user?.passwordHash);
      if (user?.active && valid) {
        await tx
          .delete(loginAttempts)
          .where(eq(loginAttempts.identifier, identifier));
        await tx.insert(sessions).values({ ...session, userId: user.id });
        return "SUCCESS" as const;
      }
      const finished = Date.now();
      const previous =
        attempt?.lastFailureAt &&
        now - attempt.lastFailureAt.getTime() < 900_000
          ? attempt.failures
          : 0;
      const failures = Math.min(previous + 1, 15);
      const delay = failures < 5 ? 0 : Math.min(900, 2 ** (failures - 5));
      const values = {
        failures,
        lastFailureAt: new Date(finished),
        lockedUntil: delay ? new Date(finished + delay * 1000) : null,
      };
      await tx
        .insert(loginAttempts)
        .values({ identifier, ...values })
        .onConflictDoUpdate({ target: loginAttempts.identifier, set: values });
      return "INVALID" as const;
    });
  },

  async findUserByEmail(email: string) {
    const [user] = await db.select().from(users).where(eq(users.email, email));

    return user;
  },

  async register(
    data: typeof users.$inferInsert,
    session: Pick<typeof sessions.$inferInsert, "tokenHash" | "expiresAt">,
  ) {
    return db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values(data)
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id });

      if (!user) throw new Error("EMAIL_ALREADY_EXISTS");

      await tx.insert(sessions).values({ ...session, userId: user.id });
    });
  },

  async createSession(data: typeof sessions.$inferInsert) {
    await db.insert(sessions).values(data);
  },

  async findSession(tokenHash: string) {
    const [session] = await db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash));

    return session;
  },

  async deleteSession(tokenHash: string) {
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  },
};
