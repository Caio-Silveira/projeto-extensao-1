import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { authRepository } from "../infrastructure/auth.repository.js";

const dummyPasswordHash = argon2.hash(randomBytes(32).toString("hex"), {
  type: argon2.argon2id,
});

const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DURATION);

  await authRepository.createSession({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });

  return { token, expiresAt };
}

export const authService = {
  async register(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) {
    const email = data.email.trim().toLowerCase();
    const existingUser = await authRepository.findUserByEmail(email);

    if (existingUser) {
      throw new Error("EMAIL_ALREADY_EXISTS");
    }

    const passwordHash = await argon2.hash(data.password, {
      type: argon2.argon2id,
    });

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + SESSION_DURATION);

    await authRepository.register(
      { name: data.name, email, phone: data.phone, passwordHash },
      { tokenHash: hashToken(token), expiresAt },
    );

    return { token, expiresAt };
  },

  async login(email: string, password: string) {
    const user = await authRepository.findUserByEmail(
      email.trim().toLowerCase(),
    );

    const valid = await argon2.verify(
      user?.passwordHash ?? (await dummyPasswordHash),
      password,
    );

    if (!user?.active || !valid) {
      throw new Error("INVALID_CREDENTIALS");
    }

    return createSession(user.id);
  },

  async authenticate(token: string) {
    const session = await authRepository.findSession(hashToken(token));

    if (!session || session.expiresAt <= new Date()) {
      return null;
    }

    return session.userId;
  },

  async logout(token: string) {
    await authRepository.deleteSession(hashToken(token));
  },
};
