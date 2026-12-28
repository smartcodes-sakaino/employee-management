import { appendRow, findRowNumberByMatch, getRows, updateRow } from "@/lib/db/table";

/**
 * 特記事項。社員×対象月ごとに持つ（2026-12-28 変更）。
 * 以前は月を区別せずに1人1つだけ保存していた（対象月が空の行）。その行は、最後に書いた月の分として扱う。
 */
const TABLE = "集計結果";

type NoteRow = { 社員番号: string; 対象月: string; 特記事項: string; 更新日時: string };

function monthOf(row: Pick<NoteRow, "対象月" | "更新日時">): string {
  if (row.対象月) return row.対象月;
  const at = new Date(row.更新日時);
  if (Number.isNaN(at.getTime())) return "";
  // 更新日時はUTCなので、日本時間の月に直す
  return new Date(at.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** その月の特記事項（社員番号 → 内容） */
export async function loadSpecialNotes(months: string[]): Promise<Map<string, Map<string, string>>> {
  const rows = await getRows<NoteRow>(TABLE);
  const result = new Map(months.map((m) => [m, new Map<string, string>()]));
  for (const r of rows) {
    result.get(monthOf(r))?.set(r.社員番号, r.特記事項);
  }
  return result;
}

export async function saveSpecialNote(employeeNo: string, month: string, content: string): Promise<void> {
  const now = new Date().toISOString();
  const rowId = await findRowNumberByMatch(
    TABLE,
    (r) => r.社員番号 === employeeNo && monthOf(r as NoteRow) === month
  );
  if (rowId === -1) {
    await appendRow(TABLE, { 社員番号: employeeNo, 対象月: month, 特記事項: content, 更新日時: now });
  } else {
    await updateRow(TABLE, rowId, { 対象月: month, 特記事項: content, 更新日時: now });
  }
}
