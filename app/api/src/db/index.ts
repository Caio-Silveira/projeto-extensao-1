import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";

const url = process.env.DATABASE_URL;

if (!url) {
  throw new Error("DATABASE_URL is not defined");
}

if (
  process.env.NODE_ENV === "test" &&
  new URL(url).pathname !== "/studio_muller_test"
) {
  throw new Error("Test database required");
}

export const db = drizzle(url);
