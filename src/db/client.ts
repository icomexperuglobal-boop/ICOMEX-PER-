import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "path";
import * as schema from "./schema";

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "rsl.db");

declare global {
  // eslint-disable-next-line no-var
  var __rslSqlite: Database.Database | undefined;
}

function createConnection() {
  const fs = require("fs") as typeof import("fs");
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  return sqlite;
}

// Reuse the connection across Next.js dev hot-reloads.
const sqlite = global.__rslSqlite ?? createConnection();
if (process.env.NODE_ENV !== "production") global.__rslSqlite = sqlite;

export const db = drizzle(sqlite, { schema });
export { sqlite };
