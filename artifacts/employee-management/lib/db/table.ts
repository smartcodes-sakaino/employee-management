/**
 * 業務の処理から使う読み書きの部品（2026-12 にスプレッドシート版 lib/google/sheets.ts から置き換え。シート版は移行後に削除）。
 *
 * 関数の名前と使い方はシート版と同じにしてある。違いは「行番号」の中身だけで、
 * シート版は何行目か、こちらは DB の id（通し番号）。見つからないときに -1 を返すのも同じ。
 * 呼び出し側はこの番号を findRow… で受け取って updateRow / deleteRow に渡すだけで、中身は見ない。
 */
import { getDb } from "./client";
import { getTableDef, type TableDef } from "./schema";

type CellValue = string | number | boolean | null | undefined;

/** シート版と同じ書き方にそろえる（true/false は "TRUE"/"FALSE"、空は ""） */
export function formatCell(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value);
}

function toKeyed(def: TableDef, row: Record<string, unknown>): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const c of def.columns) {
    obj[c.key] = (row[c.column] as string | null) ?? "";
  }
  return obj;
}

function insertSql(def: TableDef, rowCount: number): string {
  const columns = def.columns.map((c) => c.column);
  const n = columns.length;
  const values = Array.from(
    { length: rowCount },
    (_, r) => `(${columns.map((_, i) => `$${r * n + i + 1}`).join(", ")})`
  ).join(", ");
  return `INSERT INTO ${def.table} (${columns.join(", ")}) VALUES ${values}`;
}

function insertParams(def: TableDef, rows: Record<string, CellValue>[]): string[] {
  return rows.flatMap((row) => def.columns.map((c) => formatCell(row[c.key])));
}

/** 1回の INSERT に入れる行数の上限（PostgreSQL のパラメータ上限 65535 を超えないように） */
const INSERT_CHUNK = 500;

async function insertMany(
  query: (sql: string, params?: unknown[]) => Promise<unknown>,
  def: TableDef,
  rows: Record<string, CellValue>[]
): Promise<void> {
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    const chunk = rows.slice(i, i + INSERT_CHUNK);
    await query(insertSql(def, chunk.length), insertParams(def, chunk));
  }
}

async function getRowsWithId(name: string): Promise<{ id: number; row: Record<string, string> }[]> {
  const def = getTableDef(name);
  const db = await getDb();
  const res = await db.query<Record<string, unknown>>(`SELECT * FROM ${def.table} ORDER BY id`);
  return res.rows.map((r) => ({ id: Number(r.id), row: toKeyed(def, r) }));
}

/** テーブルの全行を、日本語の列名をキーにしたオブジェクトの配列で返す（登録した順） */
export async function getRows<T extends Record<string, string>>(name: string): Promise<T[]> {
  const rows = await getRowsWithId(name);
  return rows.map((r) => r.row as T);
}

/** 1行足す。row のキーは日本語の列名。定義にないキーは無視する */
export async function appendRow(name: string, row: Record<string, CellValue>): Promise<void> {
  await appendRows(name, [row]);
}

/** 何行かまとめて足す */
export async function appendRows(name: string, rows: Record<string, CellValue>[]): Promise<void> {
  if (rows.length === 0) return;
  const def = getTableDef(name);
  const db = await getDb();
  if (rows.length <= INSERT_CHUNK) {
    await db.query(insertSql(def, rows.length), insertParams(def, rows));
    return;
  }
  await db.transaction((tx) => insertMany((s, p) => tx.query(s, p), def, rows));
}

/** 中身を全部入れ替える（社員マスタの取り込みなど）。途中で失敗したら元のまま */
export async function replaceRows(name: string, rows: Record<string, CellValue>[]): Promise<void> {
  const def = getTableDef(name);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.query(`DELETE FROM ${def.table}`);
    await insertMany((s, p) => tx.query(s, p), def, rows);
  });
}

/** id の行の、patch に入っている列だけを書き換える */
export async function updateRow(name: string, rowId: number, patch: Record<string, CellValue>): Promise<void> {
  const def = getTableDef(name);
  const entries = Object.entries(patch).flatMap(([key, value]) => {
    const col = def.columns.find((c) => c.key === key);
    return col ? [[col.column, formatCell(value)] as const] : [];
  });
  if (entries.length === 0) return;
  const sets = entries.map(([column], i) => `${column} = $${i + 2}`).join(", ");
  const db = await getDb();
  await db.query(`UPDATE ${def.table} SET ${sets} WHERE id = $1`, [rowId, ...entries.map(([, v]) => v)]);
}

/** 条件に合う最初の行の id。見つからなければ -1 */
export async function findRowNumberByMatch(
  name: string,
  predicate: (row: Record<string, string>) => boolean
): Promise<number> {
  const rows = await getRowsWithId(name);
  return rows.find((r) => predicate(r.row))?.id ?? -1;
}

/** matchKey 列が matchValue と同じ最初の行の id。見つからなければ -1 */
export async function findRowNumber(name: string, matchKey: string, matchValue: string): Promise<number> {
  return findRowNumberByMatch(name, (r) => r[matchKey] === matchValue);
}

/** id の行を消す */
export async function deleteRow(name: string, rowId: number): Promise<void> {
  const def = getTableDef(name);
  const db = await getDb();
  await db.query(`DELETE FROM ${def.table} WHERE id = $1`, [rowId]);
}
