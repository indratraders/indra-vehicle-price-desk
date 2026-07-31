import { mkdir } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

type SqlClient = ReturnType<typeof postgres>;
type AppDb =
  | ReturnType<typeof drizzlePostgres<typeof schema>>
  | ReturnType<typeof drizzlePglite<typeof schema>>;

declare global {
  var indraSqlClient: SqlClient | undefined;
  var indraPglite: PGlite | undefined;
  var indraDb: AppDb | undefined;
  var indraDbReady: Promise<AppDb> | undefined;
}

function getDatabaseUrl() {
  return process.env.DATABASE_URL?.trim() ?? "";
}

function usesPglite(databaseUrl: string) {
  return databaseUrl === "" || databaseUrl === "pglite" || databaseUrl.startsWith("pglite:");
}

async function bootstrapPglite(databaseUrl: string) {
  const dataDir =
    databaseUrl.startsWith("pglite:") && databaseUrl !== "pglite:"
      ? databaseUrl.slice("pglite:".length)
      : path.join(process.cwd(), ".data", "pglite");

  await mkdir(path.dirname(dataDir), { recursive: true });
  await mkdir(dataDir, { recursive: true });

  const client = new PGlite(dataDir);
  await client.waitReady;

  const schemaSql = await readFile(path.join(process.cwd(), "database", "001_schema.sql"), "utf8");
  await client.exec(schemaSql);

  const existing = await client.query<{ value: string }>(
    "SELECT value FROM app_metadata WHERE key = 'initial_vehicle_dataset'",
  );
  if (existing.rows.length === 0) {
    const seedSql = await readFile(path.join(process.cwd(), "database", "seed-vehicles.sql"), "utf8");
    await client.exec(seedSql);
    await client.query(
      "INSERT INTO app_metadata (key, value) VALUES ('initial_vehicle_dataset', '2026-07-30-594-records')",
    );
  }

  globalThis.indraPglite = client;
  globalThis.indraDb = drizzlePglite(client, { schema });
  return globalThis.indraDb;
}

function bootstrapPostgres(databaseUrl: string) {
  globalThis.indraSqlClient = postgres(databaseUrl, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });
  globalThis.indraDb = drizzlePostgres(globalThis.indraSqlClient, { schema });
  return globalThis.indraDb;
}

export async function ensureDatabaseReady() {
  if (globalThis.indraDb) return globalThis.indraDb;
  if (!globalThis.indraDbReady) {
    globalThis.indraDbReady = (async () => {
      const databaseUrl = getDatabaseUrl();
      if (usesPglite(databaseUrl)) {
        return bootstrapPglite(databaseUrl);
      }
      return bootstrapPostgres(databaseUrl);
    })().catch((error) => {
      globalThis.indraDbReady = undefined;
      throw error;
    });
  }
  return globalThis.indraDbReady;
}

export function getSqlClient() {
  if (globalThis.indraPglite) {
    const client = globalThis.indraPglite;
    return (strings: TemplateStringsArray, ...values: unknown[]) => {
      let text = strings[0] ?? "";
      const params: unknown[] = [];
      for (let index = 0; index < values.length; index += 1) {
        params.push(values[index]);
        text += `$${params.length}${strings[index + 1] ?? ""}`;
      }
      return client.query(text, params);
    };
  }
  if (!globalThis.indraSqlClient) {
    throw new Error("Database is not ready. Call ensureDatabaseReady() first.");
  }
  return globalThis.indraSqlClient;
}

export function getDb() {
  if (!globalThis.indraDb) {
    throw new Error("Database is not ready. Call ensureDatabaseReady() first.");
  }
  return globalThis.indraDb;
}
