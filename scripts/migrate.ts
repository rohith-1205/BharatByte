/**
 * Manual database migration runner (`npm run db:migrate`).
 * Uses the same advisory-locked Drizzle migrator as runtime initialization.
 */
import { runMigrationsWithLock } from "@/lib/db/client";

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set. Skipping migrations.");
    process.exit(1);
  }

  await runMigrationsWithLock(databaseUrl);
  console.log("Database migrations applied cleanly.");
}

main().catch((err) => {
  console.error("Database migration failed:", err);
  process.exit(1);
});
