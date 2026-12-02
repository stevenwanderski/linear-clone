import { defineConfig } from "drizzle-kit";

import { existsSync } from "node:fs";

// Locally, read the env file. On the server, DATABASE_URL is already set and there is no file.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
