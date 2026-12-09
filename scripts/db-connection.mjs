import pg from "pg";

const { Pool } = pg;

export function createDatabasePool(connectionString) {
  const parsedUrl = new URL(connectionString);
  if (parsedUrl.searchParams.get("channel_binding") === "require") {
    parsedUrl.searchParams.delete("channel_binding");
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]";

  return new Pool({
    connectionString: parsedUrl.toString(),
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}
