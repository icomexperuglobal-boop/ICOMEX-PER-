// Deletes the local SQLite database. Drizzle push recreates the tables.
import fs from "fs";
import path from "path";

async function main() {
  const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "rsl.db");
  for (const file of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
