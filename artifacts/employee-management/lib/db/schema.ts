/**
 * PostgreSQL のテーブル定義（2026-12 スプレッドシートから引っ越し）。
 *
 * - 1テーブル＝もとのスプレッドシートの1タブ。業務の処理は今までどおり「日本語の列名」で行を扱い、
 *   DBの列名（英字）との対応はこのファイルだけが知っている。
 * - 値はすべて TEXT（空は ''）。シートのときと同じ扱いにして、"0012" のような番号が数値に化けないようにする。
 *   金額などを数値の型にするのは、公開して運用が落ち着いてからでよい。
 * - どのテーブルにも id（自動の通し番号）がある。並び順はこの id ＝ 登録した順で、シートの行の順と同じ意味。
 * - 対象月はすべて "yyyy-MM"（年込み）。移行スクリプトで形をそろえる。
 */
export type ColumnDef = { key: string; column: string };

export type TableDef = {
  /** もとのシート名。業務の処理はこの名前でテーブルを指す */
  name: string;
  table: string;
  columns: ColumnDef[];
  /** 重複を防ぐための一意制約（列名の組）。業務の処理側でも確かめているが、念のための止め */
  unique?: string[][];
  /** 検索を速くするための索引（列名の組） */
  indexes?: string[][];
};

function cols(pairs: [string, string][]): ColumnDef[] {
  return pairs.map(([key, column]) => ({ key, column }));
}

export const DB_SCHEMA: TableDef[] = [
  {
    name: "社員マスタ",
    table: "employees",
    columns: cols([
      ["社員番号", "employee_no"],
      ["社員コード", "employee_code"],
      ["氏名", "name"],
      ["メールアドレス", "email"],
      ["ロール", "role"],
      ["退職日", "retired_on"],
    ]),
    unique: [["employee_no"]],
  },
  {
    name: "通勤交通費申請",
    table: "commute_applications",
    columns: cols([
      ["申請ID", "application_id"],
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["通勤手段", "transport"],
      ["行先", "destination"],
      ["用件", "purpose"],
      ["出発地", "departure"],
      ["到着地", "arrival"],
      ["定期券利用", "uses_pass"],
      ["定期代", "pass_fee"],
      ["片道単価", "one_way_fare"],
      ["運賃改定有無", "fare_changed"],
      ["変更後料金", "new_fare"],
      ["運賃変更日", "fare_change_date"],
      ["備考", "note"],
      ["イレギュラー区分", "irregular"],
      ["送信日時", "submitted_at"],
    ]),
    indexes: [["month"], ["employee_no"]],
  },
  {
    name: "通勤交通費申請_出勤日",
    table: "commute_application_days",
    columns: cols([
      ["申請ID", "application_id"],
      ["日", "day"],
      ["種別", "kind"],
    ]),
    indexes: [["application_id"]],
  },
  {
    name: "外出交通費申請明細",
    table: "trip_entries",
    columns: cols([
      ["明細ID", "entry_id"],
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["日付", "date"],
      ["行先", "destination"],
      ["用件", "purpose"],
      ["交通機関", "transport"],
      ["出発地", "departure"],
      ["到着地", "arrival"],
      ["片道/往復", "trip_type"],
      ["利用料金", "fee"],
      ["熱中症アラート振替", "heat_transfer"],
      ["申請ID", "application_id"],
      ["イレギュラー区分", "irregular"],
      ["備考", "note"],
      ["送信日時", "submitted_at"],
    ]),
    indexes: [["month"], ["employee_no"]],
  },
  {
    name: "熱中症アラート申請",
    table: "heat_applications",
    columns: cols([
      ["申請ID", "application_id"],
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["拠点", "base"],
      ["自宅~最寄り駅経路", "home_station_route"],
      ["自宅~最寄り駅料金", "home_station_fee"],
      ["最寄り駅~オフィス経路", "station_office_route"],
      ["最寄り駅~オフィス料金", "station_office_fee"],
      ["備考", "note"],
      ["送信日時", "submitted_at"],
    ]),
    indexes: [["month"], ["employee_no"]],
  },
  {
    name: "熱中症アラート申請_利用日",
    table: "heat_application_days",
    columns: cols([
      ["申請ID", "application_id"],
      ["日", "day"],
    ]),
    indexes: [["application_id"]],
  },
  {
    name: "熱中症アラート対象日マスタ",
    table: "heat_target_days",
    columns: cols([
      ["拠点", "base"],
      ["対象月", "month"],
      ["対象日", "day"],
      ["設定者", "set_by"],
    ]),
  },
  {
    name: "集計結果",
    table: "aggregation_results",
    columns: cols([
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["通勤金額", "commute_amount"],
      ["外出金額", "trip_amount"],
      ["熱中症金額", "heat_amount"],
      ["ステータス", "status"],
      ["特記事項", "special_note"],
      ["更新日時", "updated_at"],
    ]),
  },
  {
    name: "受付管理",
    table: "acceptance",
    columns: cols([
      ["対象月", "month"],
      ["申請種別", "application_type"],
      ["状態", "status"],
      ["更新日時", "updated_at"],
    ]),
  },
  {
    name: "会社指定休日",
    table: "company_holidays",
    columns: cols([
      ["日付", "date"],
      ["備考", "note"],
    ]),
  },
  {
    name: "下書き",
    table: "drafts",
    columns: cols([
      ["社員番号", "employee_no"],
      ["申請種別", "application_type"],
      ["対象月", "month"],
      ["内容", "content"],
      ["更新日時", "updated_at"],
    ]),
    unique: [["employee_no", "application_type", "month"]],
  },
  {
    name: "調整",
    table: "adjustments",
    columns: cols([
      ["調整ID", "adjustment_id"],
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["区分", "category"],
      ["金額", "amount"],
      ["理由", "reason"],
      ["登録者", "registered_by"],
      ["登録日時", "registered_at"],
      ["元の月", "origin_month"],
      ["元申請ID", "origin_application_id"],
    ]),
    indexes: [["month"]],
  },
  {
    name: "取り消し記録",
    table: "cancellations",
    columns: cols([
      ["種別", "kind"],
      ["対象ID", "target_id"],
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["理由", "reason"],
      ["取り消した人", "cancelled_by"],
      ["取り消し日時", "cancelled_at"],
    ]),
    unique: [["target_id"]],
  },
  {
    name: "確認済み記録",
    table: "confirmations",
    columns: cols([
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["エラー種別", "error_type"],
      ["内容", "detail"],
      ["確認した人", "confirmed_by"],
      ["確認日時", "confirmed_at"],
    ]),
    unique: [["employee_no", "month", "error_type"]],
  },
  {
    name: "通知履歴",
    table: "notification_logs",
    columns: cols([
      ["ログID", "log_id"],
      ["社員番号", "employee_no"],
      ["対象月", "month"],
      ["エラー種別", "error_type"],
      ["件名", "subject"],
      ["本文", "body"],
      ["送信者", "sent_by"],
      ["送信日時", "sent_at"],
    ]),
  },
];

const byName = new Map(DB_SCHEMA.map((t) => [t.name, t]));

export function getTableDef(name: string): TableDef {
  const def = byName.get(name);
  if (!def) throw new Error(`テーブル「${name}」の定義がありません（lib/db/schema.ts）`);
  return def;
}

/** CREATE TABLE / 索引の SQL。何度流しても安全（IF NOT EXISTS）。足りない列も足す */
export function schemaSql(): string[] {
  const sql: string[] = [];
  for (const t of DB_SCHEMA) {
    const columns = t.columns.map((c) => `  ${c.column} TEXT NOT NULL DEFAULT ''`).join(",\n");
    sql.push(`CREATE TABLE IF NOT EXISTS ${t.table} (\n  id BIGSERIAL PRIMARY KEY,\n${columns}\n)`);
    for (const c of t.columns) {
      sql.push(`ALTER TABLE ${t.table} ADD COLUMN IF NOT EXISTS ${c.column} TEXT NOT NULL DEFAULT ''`);
    }
    for (const u of t.unique ?? []) {
      sql.push(`CREATE UNIQUE INDEX IF NOT EXISTS ${t.table}_${u.join("_")}_key ON ${t.table} (${u.join(", ")})`);
    }
    for (const i of t.indexes ?? []) {
      sql.push(`CREATE INDEX IF NOT EXISTS ${t.table}_${i.join("_")}_idx ON ${t.table} (${i.join(", ")})`);
    }
  }
  return sql;
}
