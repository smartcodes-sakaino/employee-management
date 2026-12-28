import { appendRow, deleteRow, findRowNumberByMatch, getRows, updateRow } from "@/lib/db/table";

/**
 * 要確認の申請について、管理部が付ける「確認済み」の印（2026-12-28 追加。以前のシートの「通勤確認」「外出確認」にあたる）。
 *
 * 印は「社員×対象月×エラーの種類」に1つ。付けたときの中身（どの日が要確認だったか）も一緒に残し、
 * あとから申請が変わって要確認の日が変わったときは、印を無効にしてもう一度知らせる。
 */
const TABLE = "確認済み記録";

export type IssueType = "holiday" | "duplicate" | "heatMismatch";

/** 日付重複は通勤の金額が出ない（直してもらわないと払えない）ので、確認済みにはできない */
export const CONFIRMABLE_ISSUES: readonly IssueType[] = ["holiday", "heatMismatch"];

type ConfirmationRow = {
  社員番号: string;
  対象月: string;
  エラー種別: string;
  内容: string;
  確認した人: string;
  確認日時: string;
};

export type Confirmation = {
  employeeNo: string;
  month: string;
  type: string;
  detail: string;
  by: string;
  at: string;
};

export async function listConfirmations(month: string): Promise<Confirmation[]> {
  const rows = await getRows<ConfirmationRow>(TABLE);
  return rows
    .filter((r) => r.対象月 === month)
    .map((r) => ({
      employeeNo: r.社員番号,
      month: r.対象月,
      type: r.エラー種別,
      detail: r.内容,
      by: r.確認した人,
      at: r.確認日時,
    }));
}

function findConfirmation(employeeNo: string, month: string, type: string): Promise<number> {
  return findRowNumberByMatch(
    TABLE,
    (r) => r.社員番号 === employeeNo && r.対象月 === month && r.エラー種別 === type
  );
}

export async function confirmIssue(input: Omit<Confirmation, "at">): Promise<void> {
  const patch = { 内容: input.detail, 確認した人: input.by, 確認日時: new Date().toISOString() };
  const rowId = await findConfirmation(input.employeeNo, input.month, input.type);
  if (rowId === -1) {
    await appendRow(TABLE, {
      社員番号: input.employeeNo,
      対象月: input.month,
      エラー種別: input.type,
      ...patch,
    });
  } else {
    await updateRow(TABLE, rowId, patch);
  }
}

export async function unconfirmIssue(employeeNo: string, month: string, type: string): Promise<boolean> {
  const rowId = await findConfirmation(employeeNo, month, type);
  if (rowId === -1) return false;
  await deleteRow(TABLE, rowId);
  return true;
}
