import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

// Standard Postgres driver: the app runs as one long-lived server, so it keeps a small connection pool.
export const db = drizzle(postgres(process.env.DATABASE_URL!));
