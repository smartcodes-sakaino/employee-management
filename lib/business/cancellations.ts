import { appendRow, findRowNumberByMatch, getRows, deleteRow } from "@/lib/google/sheets";

/**
 * 申請の取り消し記録。誤申請・取り下げの問い合わせがあったとき、管理部が申請を取り消す。
 * 申請の行そのものは消さずにここへ記録し、集計・申請済み判定から外す（あとで追えるように）。
 * 取り消しを戻すときは、この記録の行を消す。
 */
const SHEET = "取り消し記録";

export type CancelKind = "commute" | "trip" | "heat" | "adjust";

type CancellationRow = {
  種別: string;
  対象ID: string;
  社員番号: string;
  対象月: string;
  理由: string;
  取り消した人: string;
  取り消し日時: string;
};

export type Cancellation = {
  kind: CancelKind;
  targetId: string;
  employeeNo: string;
  month: string;
  reason: string;
  by: string;
  at: string;
};

function toCancellation(r: CancellationRow): Cancellation {
  return {
    kind: r.種別 as CancelKind,
    targetId: r.対象ID,
    employeeNo: r.社員番号,
    month: r.対象月,
    reason: r.理由,
    by: r.取り消した人,
    at: r.取り消し日時,
  };
}

/**
 * 取り消し記録を全部読む。「取り消し記録」タブがまだない環境（setup:sheets 未実行）でも
 * 申請や集計が止まらないよう、読めないときは空として扱う。
 */
export async function listCancellations(): Promise<Cancellation[]> {
  try {
    const rows = await getRows<CancellationRow>(SHEET);
    return rows.filter((r) => r.対象ID).map(toCancellation);
  } catch (err) {
    console.warn("取り消し記録を読めませんでした（タブが未作成の可能性）", err);
    return [];
  }
}

/** 取り消された申請ID・明細IDの集合 */
export async function getCancelledIds(): Promise<Set<string>> {
  const list = await listCancellations();
  return new Set(list.map((c) => c.targetId));
}

export async function cancelApplication(input: Omit<Cancellation, "at">): Promise<void> {
  const already = await findRowNumberByMatch(SHEET, (r) => r.対象ID === input.targetId);
  if (already !== -1) return;
  await appendRow(SHEET, {
    種別: input.kind,
    対象ID: input.targetId,
    社員番号: input.employeeNo,
    対象月: input.month,
    理由: input.reason,
    取り消した人: input.by,
    取り消し日時: new Date().toISOString(),
  });
}

export async function restoreApplication(targetId: string): Promise<boolean> {
  const rowNumber = await findRowNumberByMatch(SHEET, (r) => r.対象ID === targetId);
  if (rowNumber === -1) return false;
  await deleteRow(SHEET, rowNumber);
  return true;
}
