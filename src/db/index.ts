import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { __intervalSql?: postgres.Sql; __intervalDb?: DB };

function connectionString() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

export function getSql(): postgres.Sql {
  if (!globalForDb.__intervalSql) {
    globalForDb.__intervalSql = postgres(connectionString(), {
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
      onnotice: () => {},
    });
  }
  return globalForDb.__intervalSql;
}

export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    if (!globalForDb.__intervalDb) globalForDb.__intervalDb = drizzle(getSql(), { schema });
    return Reflect.get(globalForDb.__intervalDb, prop);
  },
});

export { schema };
