import { appendRow, deleteRow, findRowNumberByMatch, getRows, updateRow } from "@/lib/google/sheets";

/**
 * 申請の下書き。社員×申請種別×対象月で1行。入力途中の内容をJSONのまま保存する。
 * 月に1回まとめて申請する運用（2026-12 管理部と合意）のため、月の途中で何度でも上書き保存できる。
 * 申請を送信したら、その月の下書きは消す。
 */
const SHEET = "下書き";

export const DRAFT_TYPES = ["commute", "trip", "heat"] as const;
export type DraftType = (typeof DRAFT_TYPES)[number];

export function isDraftType(value: unknown): value is DraftType {
  return typeof value === "string" && (DRAFT_TYPES as readonly string[]).includes(value);
}

type DraftRow = {
  社員番号: string;
  申請種別: string;
  対象月: string;
  内容: string;
  更新日時: string;
};

export type Draft = { data: unknown; updatedAt: string };

function matches(employeeNo: string, type: DraftType, month: string) {
  return (r: Record<string, string>) => r.社員番号 === employeeNo && r.申請種別 === type && r.対象月 === month;
}

export async function getDraft(employeeNo: string, type: DraftType, month: string): Promise<Draft | null> {
  const rows = await getRows<DraftRow>(SHEET);
  const row = rows.find(matches(employeeNo, type, month));
  if (!row?.内容) return null;
  try {
    return { data: JSON.parse(row.内容), updatedAt: row.更新日時 };
  } catch {
    return null;
  }
}

export async function saveDraft(
  employeeNo: string,
  type: DraftType,
  month: string,
  data: unknown
): Promise<string> {
  const now = new Date().toISOString();
  const content = JSON.stringify(data);
  const rowNumber = await findRowNumberByMatch(SHEET, matches(employeeNo, type, month));
  if (rowNumber === -1) {
    await appendRow(SHEET, { 社員番号: employeeNo, 申請種別: type, 対象月: month, 内容: content, 更新日時: now });
  } else {
    await updateRow(SHEET, rowNumber, { 内容: content, 更新日時: now });
  }
  return now;
}

/**
 * 申請の送信が終わったあとに下書きを消す。ここで失敗しても申請そのものは成功しているので、
 * エラーは記録だけして呼び出し元には投げない（「下書き」タブが未作成の環境でも申請できるように）。
 */
export async function clearDraftAfterSubmit(employeeNo: string, type: DraftType, month: string): Promise<void> {
  try {
    await deleteDraft(employeeNo, type, month);
  } catch (err) {
    console.error("下書きの削除に失敗しました", err);
  }
}

export async function deleteDraft(employeeNo: string, type: DraftType, month: string): Promise<void> {
  const rowNumber = await findRowNumberByMatch(SHEET, matches(employeeNo, type, month));
  if (rowNumber !== -1) {
    await deleteRow(SHEET, rowNumber);
  }
}
