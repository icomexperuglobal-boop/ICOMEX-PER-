// Drops and recreates the public schema, then Drizzle push (run separately
// via `npm run db:push`) recreates all tables. Run with `npm run db:reset`.
import { client } from "./client";

async function main() {
  await client`DROP SCHEMA public CASCADE`;
  await client`CREATE SCHEMA public`;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    client.end();
  });
