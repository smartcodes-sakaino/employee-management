/**
 * PostgreSQL への接続。
 *
 * DATABASE_URL の形で行き先が変わる:
 *   - postgres://... / postgresql://...  … 本番（Replit の PostgreSQL）。node-postgres でつなぐ
 *   - pglite:<フォルダ>                  … ローカルの試験用DB（PGlite。PCの中だけで動く PostgreSQL）
 *   - pglite:memory                      … メモリ上だけの使い捨てDB（スクリプトの試験用）
 *
 * 最初の1回だけ、テーブルが無ければ作る（lib/db/schema.ts。何度流しても安全）。
 */
import { schemaSql } from "./schema";

export type QueryResult<T> = { rows: T[] };

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  /** fn の中の query は1つのトランザクションで流れる（途中で失敗したら全部取り消し） */
  transaction<R>(fn: (tx: Pick<Db, "query">) => Promise<R>): Promise<R>;
  close(): Promise<void>;
}

type GlobalWithDb = typeof globalThis & { __kotsuhiDb?: Promise<Db> };

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) {
    throw new Error("DATABASE_URL が設定されていません(.env.local / Replit の Secrets を確認してください)");
  }
  return url;
}

async function openPglite(target: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = target === "memory" ? new PGlite() : new PGlite(target);
  await pg.waitReady;
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows };
    },
    async transaction<R>(fn: (tx: Pick<Db, "query">) => Promise<R>) {
      return pg.transaction(async (tx) =>
        fn({
          async query<T>(sql: string, params: unknown[] = []) {
            const res = await tx.query<T>(sql, params);
            return { rows: res.rows };
          },
        })
      );
    },
    async close() {
      await pg.close();
    },
  };
}

async function openPostgres(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 5 });
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await pool.query(sql, params);
      return { rows: res.rows as T[] };
    },
    async transaction<R>(fn: (tx: Pick<Db, "query">) => Promise<R>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          async query<T>(sql: string, params: unknown[] = []) {
            const res = await client.query(sql, params);
            return { rows: res.rows as T[] };
          },
        });
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

/** DATABASE_URL を見て新しく接続を開く（スクリプト用。アプリは getDb を使う） */
export async function openDb(url: string = getDatabaseUrl()): Promise<Db> {
  const db = url.startsWith("pglite:") ? await openPglite(url.slice("pglite:".length)) : await openPostgres(url);
  await ensureSchema(db);
  return db;
}

export async function ensureSchema(db: Db): Promise<void> {
  for (const sql of schemaSql()) {
    await db.query(sql);
  }
}

/** アプリ全体で1つの接続を使い回す（開発中の再読み込みでも増えないよう globalThis に置く） */
export function getDb(): Promise<Db> {
  const g = globalThis as GlobalWithDb;
  if (!g.__kotsuhiDb) {
    g.__kotsuhiDb = openDb().catch((err) => {
      g.__kotsuhiDb = undefined;
      throw err;
    });
  }
  return g.__kotsuhiDb;
}

/** 試験用：アプリが使う接続を差し替える */
export function setDbForTesting(db: Db | undefined): void {
  (globalThis as GlobalWithDb).__kotsuhiDb = db ? Promise.resolve(db) : undefined;
}
