import { readFile } from "node:fs/promises";

import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required before database migration");
}

const sql = postgres(databaseUrl, {
  max: 1,
  connect_timeout: 15,
  idle_timeout: 5,
  prepare: false,
});

try {
  const schema = await readFile(
    new URL("../database/001_schema.sql", import.meta.url),
    "utf8",
  );
  const seed = await readFile(
    new URL("../database/seed-vehicles.sql", import.meta.url),
    "utf8",
  );

  await sql.begin(async (transaction) => {
    await transaction`SELECT pg_advisory_xact_lock(493672021)`;
    await transaction.unsafe(schema);
    const existingSeed = await transaction`
      SELECT value
      FROM app_metadata
      WHERE key = 'initial_vehicle_dataset'
    `;
    if (existingSeed.length === 0) {
      await transaction.unsafe(seed);
      await transaction`
        INSERT INTO app_metadata (key, value)
        VALUES ('initial_vehicle_dataset', '2026-07-30-594-records')
      `;
    }
  });

  const [result] = await sql`SELECT count(*)::integer AS count FROM vehicles`;
  console.log(`Database is ready with ${result.count} vehicle records.`);
} finally {
  await sql.end({ timeout: 5 });
}
