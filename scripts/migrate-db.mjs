import nextEnv from "@next/env";
import { createDatabasePool } from "./db-connection.mjs";
import { runMigrations } from "./db-migrations.mjs";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run database migrations.");
}

const pool = createDatabasePool(connectionString);

async function main() {
  let client;
  let transactionStarted = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;
    await runMigrations(client);
    await client.query("COMMIT");
    transactionStarted = false;
    console.log("Database migrations completed.");
  } catch (error) {
    if (client && transactionStarted) {
      await client.query("ROLLBACK");
    }
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Database migration failed:", error);
  process.exitCode = 1;
});
