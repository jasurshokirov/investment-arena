import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const runtimeUrl = process.env.DATABASE_URL_POOLED?.trim() || process.env.DATABASE_URL?.trim();
const url = process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim() || runtimeUrl;
if (process.env.VERCEL && !process.env.CURSOR_APP_ID) {
  if (!runtimeUrl || !url) {
    console.error("migrate: connect a PostgreSQL database before deploying to Vercel");
    process.exit(1);
  }
  const googleId = process.env.GOOGLE_CLIENT_ID?.trim() || process.env.AUTH_GOOGLE_ID?.trim();
  const googleSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || process.env.AUTH_GOOGLE_SECRET?.trim();
  if (!process.env.AUTH_SECRET?.trim() || !googleId || !googleSecret || !process.env.ARENA_OWNER_EMAIL?.trim()) {
    console.error("migrate: set AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and ARENA_OWNER_EMAIL before deploying");
    process.exit(1);
  }
}
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (!url || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
