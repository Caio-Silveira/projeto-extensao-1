import { eq } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { sessions, users } from "../../../db/schema.js";

export const authRepository = {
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
