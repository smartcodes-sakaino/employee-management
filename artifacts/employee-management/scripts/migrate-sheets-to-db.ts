/**
 * スプレッドシート（今までのDB）から PostgreSQL へデータを移すスクリプト（2026-12）。
 *
 * 使い方:
 *   npm run migrate:sheets                     … 試し運転。シートを読むだけで、件数と形をそろえた値を表示する（DBには書かない）
 *   npm run migrate:sheets -- --apply          … DATABASE_URL のDBへ書き込む。移す先のテーブルが空でないときは止まる
 *   npm run migrate:sheets -- --apply --replace … 移す先のテーブルを空にしてから書き込む（やり直し用）
 *   --target <URL>                              … DATABASE_URL の代わりに移す先を指定（例: pglite:./.pglite-test）
 *
 * シートは読むだけで、書き換えない。書き込みは1つのトランザクションで行い、途中で失敗したら何も入らない。
 * 書き込んだあと、テーブルごとに件数と中身がシートと一致するかを読み直して確かめる。
 *
 * 移すときに形をそろえるもの:
 *   - 対象月・元の月 … "2026/8" "2026年8月" "2026-8" などを "2026-08" に
 *   - 日付の列 … "2026/12/17" を "2026-12-17" に（シートが日付として表示を変えていた場合）
 *   - 全部の列が空の行は移さない
 * 起票ログ・ルールマスタのタブは、機能ごと消したので移さない（lib/db/schema.ts にない）。
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

import { getRows as getSheetRows } from "../lib/google/sheets";
import { openDb, type Db } from "../lib/db/client";
import { DB_SCHEMA, type TableDef } from "../lib/db/schema";
import { formatCell } from "../lib/db/table";

const MONTH_KEYS = new Set(["対象月", "元の月"]);
const DATE_KEYS = new Set(["退職日", "日付", "運賃変更日"]);

type Change = { table: string; line: number; key: string; from: string; to: string };

export function normalizeMonth(value: string): string | null {
  const v = value.trim();
  if (!v) return "";
  const m = v.match(/^(\d{4})\s*[-/年.]\s*(\d{1,2})\s*月?$/);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${m[1]}-${String(month).padStart(2, "0")}`;
}

export function normalizeDate(value: string): string | null {
  const v = value.trim();
  if (!v) return "";
  const m = v.match(/^(\d{4})\s*[-/年.]\s*(\d{1,2})\s*[-/月.]\s*(\d{1,2})\s*日?$/);
  if (!m) return null;
  return `${m[1]}-${String(Number(m[2])).padStart(2, "0")}-${String(Number(m[3])).padStart(2, "0")}`;
}

function parseArgs(argv: string[]) {
  const args = { apply: false, replace: false, target: process.env.DATABASE_URL ?? "" };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--apply") args.apply = true;
    else if (argv[i] === "--replace") args.replace = true;
    else if (argv[i] === "--target") args.target = argv[++i] ?? "";
  }
  return args;
}

type Prepared = { def: TableDef; rows: Record<string, string>[]; missingColumns: string[]; extraColumns: string[] };

async function readSheet(def: TableDef, changes: Change[], problems: string[]): Promise<Prepared> {
  const raw = await getSheetRows<Record<string, string>>(def.name);
  const keys = def.columns.map((c) => c.key);
  const sheetKeys = raw.length > 0 ? Object.keys(raw[0]) : [];
  const rows: Record<string, string>[] = [];
  raw.forEach((r, i) => {
    const line = i + 2; // シートの行番号（1行目は見出し）
    const row: Record<string, string> = {};
    for (const key of keys) {
      let value = formatCell(r[key]);
      if (MONTH_KEYS.has(key) && value) {
        const fixed = normalizeMonth(value);
        if (fixed === null) problems.push(`${def.name} ${line}行目 ${key}「${value}」が月の形ではありません（そのまま移します）`);
        else if (fixed !== value) {
          changes.push({ table: def.name, line, key, from: value, to: fixed });
          value = fixed;
        }
      }
      if (DATE_KEYS.has(key) && value) {
        const fixed = normalizeDate(value);
        if (fixed === null) problems.push(`${def.name} ${line}行目 ${key}「${value}」が日付の形ではありません（そのまま移します）`);
        else if (fixed !== value) {
          changes.push({ table: def.name, line, key, from: value, to: fixed });
          value = fixed;
        }
      }
      row[key] = value;
    }
    if (Object.values(row).every((v) => v === "")) return;
    rows.push(row);
  });
  return {
    def,
    rows,
    missingColumns: raw.length > 0 ? keys.filter((k) => !sheetKeys.includes(k)) : [],
    extraColumns: sheetKeys.filter((k) => k && !keys.includes(k)),
  };
}

function findDuplicates(p: Prepared): string[] {
  const out: string[] = [];
  for (const u of p.def.unique ?? []) {
    const keys = u.map((column) => p.def.columns.find((c) => c.column === column)!.key);
    const seen = new Map<string, number>();
    for (const row of p.rows) {
      const k = keys.map((key) => row[key]).join("\u0000");
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    for (const [k, n] of seen) {
      if (n > 1) out.push(`${p.def.name}：${keys.join("・")}「${k.split("\u0000").join(" / ")}」が ${n} 行あります`);
    }
  }
  return out;
}

async function writeAll(db: Db, prepared: Prepared[], replace: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    for (const p of prepared) {
      const count = await tx.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${p.def.table}`);
      const n = Number(count.rows[0]?.n ?? 0);
      if (n > 0 && !replace) {
        throw new Error(`移す先の ${p.def.table}（${p.def.name}）にすでに ${n} 行あります。やり直すときは --replace を付けてください`);
      }
      if (replace) await tx.query(`DELETE FROM ${p.def.table}`);
      const columns = p.def.columns.map((c) => c.column);
      for (const row of p.rows) {
        const params = p.def.columns.map((c) => row[c.key] ?? "");
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
        await tx.query(`INSERT INTO ${p.def.table} (${columns.join(", ")}) VALUES (${placeholders})`, params);
      }
    }
  });
}

async function verify(db: Db, prepared: Prepared[]): Promise<string[]> {
  const errors: string[] = [];
  for (const p of prepared) {
    const res = await db.query<Record<string, string>>(`SELECT * FROM ${p.def.table} ORDER BY id`);
    if (res.rows.length !== p.rows.length) {
      errors.push(`${p.def.name}：件数が違います（シート ${p.rows.length} / DB ${res.rows.length}）`);
      continue;
    }
    res.rows.forEach((dbRow, i) => {
      for (const c of p.def.columns) {
        if ((dbRow[c.column] ?? "") !== p.rows[i][c.key]) {
          errors.push(`${p.def.name} ${i + 1}件目 ${c.key}：シート「${p.rows[i][c.key]}」/ DB「${dbRow[c.column]}」`);
        }
      }
    });
  }
  return errors;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log(args.apply ? "【書き込み】シート → DB" : "【試し運転】シートを読むだけです（DBには書きません）");

  const changes: Change[] = [];
  const problems: string[] = [];
  const prepared: Prepared[] = [];
  for (const def of DB_SCHEMA) {
    try {
      prepared.push(await readSheet(def, changes, problems));
    } catch (err) {
      problems.push(`${def.name}：シートを読めませんでした（${(err as Error).message}）。0件として扱います`);
      prepared.push({ def, rows: [], missingColumns: [], extraColumns: [] });
    }
  }

  console.log("\n件数（シート → DBのテーブル）");
  for (const p of prepared) {
    console.log(`  ${p.def.name.padEnd(14, "　")} ${String(p.rows.length).padStart(5)} 件 → ${p.def.table}`);
    if (p.missingColumns.length) problems.push(`${p.def.name}：シートに無い列（空で移します）：${p.missingColumns.join("・")}`);
    if (p.extraColumns.length) problems.push(`${p.def.name}：DBに無いので移さない列：${p.extraColumns.join("・")}`);
  }
  const duplicates = prepared.flatMap(findDuplicates);

  if (changes.length) {
    console.log(`\n形をそろえた値（${changes.length} 件）`);
    for (const c of changes) console.log(`  ${c.table} ${c.line}行目 ${c.key}：「${c.from}」→「${c.to}」`);
  }
  if (problems.length) {
    console.log(`\n気になる点（${problems.length} 件）`);
    for (const p of problems) console.log(`  ${p}`);
  }
  if (duplicates.length) {
    console.log(`\n重複（${duplicates.length} 件）※DBでは1つしか入れられないので、このままでは書き込めません`);
    for (const d of duplicates) console.log(`  ${d}`);
  }

  if (!args.apply) {
    console.log("\n試し運転はここまでです。書き込むときは --apply を付けてください。");
    return;
  }
  if (duplicates.length) throw new Error("重複があるので書き込みを止めました。シートを直してからやり直してください");
  if (!args.target) throw new Error("移す先がありません。DATABASE_URL を設定するか --target を付けてください");

  const db = await openDb(args.target);
  try {
    await writeAll(db, prepared, args.replace);
    const errors = await verify(db, prepared);
    if (errors.length) {
      console.log(`\n読み直しで違いが見つかりました（${errors.length} 件）`);
      for (const e of errors.slice(0, 50)) console.log(`  ${e}`);
      process.exitCode = 1;
    } else {
      const total = prepared.reduce((s, p) => s + p.rows.length, 0);
      console.log(`\n書き込み完了：${prepared.length} テーブル・${total} 件。読み直して、件数と中身がシートと一致しました。`);
    }
  } finally {
    await db.close();
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error("\n移行に失敗しました:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
