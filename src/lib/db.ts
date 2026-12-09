import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";

const globalForPg = globalThis as unknown as {
  pgPool?: Pool;
};

function getConnectionString(): string {
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.NEON_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!url) {
    return "postgresql://postgres:postgres@localhost:5432/she_integrated_system";
  }

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.searchParams.get("channel_binding") === "require") {
      parsedUrl.searchParams.delete("channel_binding");
      return parsedUrl.toString();
    }
  } catch {
    return url;
  }

  return url;
}

export function getMaskedDatabaseHost(): string {
  try {
    const hostname = new URL(getConnectionString()).hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return hostname;
    }
    const labels = hostname.split(".");
    return labels.length > 1 ? `***.${labels.slice(1).join(".")}` : "***";
  } catch {
    return "unknown";
  }
}

function createPool(): Pool {
  const connectionString = getConnectionString();
  let hostname = "";
  try {
    hostname = new URL(connectionString).hostname.toLowerCase();
  } catch {
    // Keep malformed/non-URL connections on the secure SSL path.
  }
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";

  return new Pool({
    connectionString,
    max: 10,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

export const pool: Pool = globalForPg.pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForPg.pgPool = pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}