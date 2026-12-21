/**
 * DATABASE_URL のDBに、必要なテーブルと索引を作る（lib/db/schema.ts のとおり）。
 * 何度実行しても安全（あるものはそのまま、足りない列だけ足す）。データには触らない。
 * アプリも最初の接続のときに同じことをするので、普段は実行しなくてよい。
 *
 * 実行方法: npm run setup:db
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

import { openDb } from "../lib/db/client";
import { DB_SCHEMA } from "../lib/db/schema";

async function main() {
  const db = await openDb();
  try {
    for (const t of DB_SCHEMA) {
      const res = await db.query<{ n: string }>(`SELECT count(*)::text AS n FROM ${t.table}`);
      console.log(`  ${t.table.padEnd(26)} ${res.rows[0].n.padStart(5)} 件（${t.name}）`);
    }
    console.log("テーブルの準備ができました。");
  } finally {
    await db.close();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("失敗しました:", err);
    process.exit(1);
  });
