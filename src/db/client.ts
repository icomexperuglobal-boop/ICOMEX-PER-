import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is not set");
}

declare global {
  // eslint-disable-next-line no-var
  var __rslPg: ReturnType<typeof postgres> | undefined;
}

// Reuse the connection across Next.js dev hot-reloads.
const client =
  global.__rslPg ??
  postgres(DATABASE_URL, {
    max: 1,
  });

if (process.env.NODE_ENV !== "production") {
  global.__rslPg = client;
}

export const db = drizzle(client, { schema });

export { client };
