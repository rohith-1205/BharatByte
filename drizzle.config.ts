/**
 * Drizzle Kit configuration generating SQL migrations into ./drizzle from lib/db/schema.ts.
 */
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgres://bharatbyte:bharatbyte@localhost:5432/bharatbyte",
  },
});
