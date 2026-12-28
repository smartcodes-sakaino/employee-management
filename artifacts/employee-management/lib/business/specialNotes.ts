import { appendRow, findRowNumberByMatch, getRows, updateRow } from "@/lib/db/table";

/**
 * 特記事項。書いた月から先の月にずっと出て、前の月には影響しない（2026-12-28 変更）。
 * 保存は「社員×書いた月」に1行。ある月に出るのは、その月までに書かれた中でいちばん新しい行。
 * 消すときは、その月に空の行を書く（その月から先は出なくなり、前の月には残る）。
 *
 * 以前は月を区別せずに1人1つだけ保存していた（対象月が空の行）。その行は、最後に書いた月の分として扱う。
 */
const TABLE = "集計結果";

type NoteRow = { 社員番号: string; 対象月: string; 特記事項: string; 更新日時: string };

export type SpecialNote = {
  content: string;
  /** 書いた月（yyyy-MM） */
  since: string;
};

function monthOf(row: Pick<NoteRow, "対象月" | "更新日時">): string {
  if (row.対象月) return row.対象月;
  const at = new Date(row.更新日時);
  if (Number.isNaN(at.getTime())) return "";
  // 更新日時はUTCなので、日本時間の月に直す
  return new Date(at.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

/** その月に出す特記事項（社員番号 → 内容と書いた月） */
export async function loadSpecialNotes(month: string): Promise<Map<string, SpecialNote>> {
  const rows = await getRows<NoteRow>(TABLE);
  const result = new Map<string, SpecialNote>();
  for (const r of rows) {
    const since = monthOf(r);
    if (!since || since > month) continue;
    const current = result.get(r.社員番号);
    if (!current || current.since <= since) result.set(r.社員番号, { content: r.特記事項, since });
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
