import { eq } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { sessions, users } from "../../../db/schema.js";

export const authRepository = {
  async findUserByEmail(email: string) {
    const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email));

    return user;
  },

    async createUser(data: typeof users.$inferInsert) {
    const [user] = await db
        .insert(users)
        .values(data)
        .returning();

    if (!user) {
        throw new Error("USER_CREATION_FAILED");
    }

    return user;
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
    await db
      .delete(sessions)
      .where(eq(sessions.tokenHash, tokenHash));
  },
};