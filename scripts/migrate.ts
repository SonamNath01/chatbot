import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const args = process.argv.slice(2);
const useTest = args.includes("--test");
const url = useTest ? process.env.TEST_DATABASE_URL : (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);
if (!url) throw new Error(useTest ? "TEST_DATABASE_URL is not set" : "DATABASE_URL is not set");

async function ensureDatabase(target: string) {
  const u = new URL(target);
  const name = u.pathname.slice(1);
  u.pathname = "/postgres";
  const admin = postgres(u.toString(), { max: 1, onnotice: () => {} });
  try {
    const rows = await admin`select 1 from pg_database where datname = ${name}`;
    if (!rows.length) await admin.unsafe(`create database "${name.replace(/"/g, "")}"`);
  } catch {
    // Managed hosts (Neon) may not allow this; the database already exists there.
  } finally {
    await admin.end();
  }
}

async function main() {
  await ensureDatabase(url!);
  const sql = postgres(url!, { max: 1, onnotice: () => {} });
  if (args.includes("--reset")) {
    await sql.unsafe(`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  }
  await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  await sql.end();
  console.log(`migrated ${useTest ? "test" : "main"} database`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
