import fs from "node:fs";
import path from "node:path";

export async function runMigrations(client) {
  const migrationsDir = path.join(process.cwd(), "db", "migrations");
  const migrations = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .map((name) => {
      const match = name.match(/^(\d+)_.*\.sql$/);
      if (!match) {
        throw new Error(
          `Migration filename must start with a numeric sequence: ${name}`
        );
      }
      return { name, sequence: Number(match[1]) };
    })
    .sort(
      (left, right) =>
        left.sequence - right.sequence || left.name.localeCompare(right.name)
    );

  if (migrations.length === 0) {
    throw new Error(`No SQL migrations found in ${migrationsDir}`);
  }

  migrations.forEach((migration, index) => {
    const expectedSequence = index + 1;
    if (migration.sequence !== expectedSequence) {
      throw new Error(
        `Migration sequence must be contiguous: expected ${String(
          expectedSequence
        ).padStart(3, "0")}, found ${migration.name}`
      );
    }
  });

  for (const migration of migrations) {
    const migrationSql = fs.readFileSync(
      path.join(migrationsDir, migration.name),
      "utf8"
    );
    await client.query(migrationSql);
    console.log(`Applied ${migration.name}`);
  }
}
