import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL_POOLED?.trim() || process.env.DATABASE_URL?.trim() || "";
const published =
  (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" || (process.env.VERCEL?.trim() ?? "") !== "";

type Queryable = {
  query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }>;
};

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
};

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const client = await getClient();
  return (await client.query<T>(text, params)).rows;
}

export async function withTransaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
  if (databaseUrl !== "") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("begin");
      const result = await fn({
        query: async <R>(text: string, params: unknown[] = []) => {
          const res = await client.query(text, params);
          return { rows: res.rows as R[] };
        },
      });
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  const db = await getLocal();
  return db.transaction(async (tx) =>
    fn({
      query: async <R>(text: string, params: unknown[] = []) => {
        const res = await tx.query<R>(text, params);
        return { rows: res.rows };
      },
    }),
  );
}

async function getClient(): Promise<Queryable> {
  if (databaseUrl !== "") {
    return {
      query: async <T>(text: string, params: unknown[] = []) => {
        const res = await getPool().query(text, params);
        return { rows: res.rows as T[] };
      },
    };
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set. Add a Postgres connection string before opening the hosted app.");
  }
  const db = await getLocal();
  return {
    query: async <T>(text: string, params: unknown[] = []) => {
      const res = await db.query<T>(text, params);
      return { rows: res.rows };
    },
  };
}

function getPool(): pg.Pool {
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return cache.dbPool;
}

async function getLocal(): Promise<PGlite> {
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return cache.dbLocal;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
