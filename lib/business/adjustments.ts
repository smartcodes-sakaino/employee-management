import { randomUUID } from "crypto";
import { appendRow, getRows } from "@/lib/db/table";

/**
 * 管理部が入れる「管理部特殊申請」（テーブルの名前は「調整」＝ adjustments）。払いすぎ・払い漏れ・翌月に回す分など、
 * 申請では表せない金額を社員×対象月（集計に入れる月）で登録する。払いすぎはマイナスの金額で入れ、
 * 翌月の支給から減額する（2026-12-17 管理部と合意）。元の月は「本来はいつの分か」のメモ（任意）。
 * 間違えた登録は、行を消さずに「取り消し記録」で取り消す（申請と同じ仕組み）。
 */
const SHEET = "調整";

export const ADJUST_CATEGORIES = ["通勤", "外出", "熱中症アラート", "その他"] as const;
export type AdjustCategory = (typeof ADJUST_CATEGORIES)[number];

type AdjustmentRow = {
  調整ID: string;
  社員番号: string;
  対象月: string;
  区分: string;
  金額: string;
  理由: string;
  登録者: string;
  登録日時: string;
  元の月?: string;
  元申請ID?: string;
};

export type Adjustment = {
  id: string;
  employeeNo: string;
  month: string;
  category: string;
  amount: number;
  reason: string;
  by: string;
  at: string;
  /** 本来はいつの分か（翌月に回した場合など）。空なら対象月と同じ */
  originMonth: string;
  /** イレギュラー申請から登録した場合の、その申請のID */
  sourceId: string;
};

/** 調整を全部読む。「調整」タブがまだない環境でも集計が止まらないよう、読めないときは空にする */
export async function listAdjustments(): Promise<Adjustment[]> {
  try {
    const rows = await getRows<AdjustmentRow>(SHEET);
    return rows
      .filter((r) => r.調整ID)
      .map((r) => ({
        id: r.調整ID,
        employeeNo: r.社員番号,
        month: r.対象月,
        category: r.区分,
        amount: Number(String(r.金額).replace(/[,¥円\s]/g, "")) || 0,
        reason: r.理由,
        by: r.登録者,
        at: r.登録日時,
        originMonth: r.元の月 ?? "",
        sourceId: r.元申請ID ?? "",
      }));
  } catch (err) {
    console.warn("調整タブを読めませんでした（タブが未作成の可能性）", err);
    return [];
  }
}

export type NewAdjustment = {
  employeeNo: string;
  month: string;
  category: string;
  amount: number;
  reason: string;
  originMonth: string;
  sourceId: string;
};

export function validateAdjustment(input: NewAdjustment): string | null {
  if (!input.employeeNo) return "社員を選んでください";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) return "対象月が正しくありません";
  if (input.originMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.originMonth)) return "元の月が正しくありません";
  if (!(ADJUST_CATEGORIES as readonly string[]).includes(input.category)) return "区分が正しくありません";
  if (!Number.isInteger(input.amount) || input.amount === 0) return "金額は0以外の整数で入れてください（払いすぎはマイナス）";
  if (Math.abs(input.amount) > 1_000_000) return "金額が大きすぎます（100万円まで）";
  if (!input.reason.trim()) return "理由を入れてください";
  return null;
}

export async function addAdjustment(input: NewAdjustment, by: string): Promise<string> {
  const id = randomUUID();
  await appendRow(SHEET, {
    調整ID: id,
    社員番号: input.employeeNo,
    対象月: input.month,
    区分: input.category,
    金額: input.amount,
    理由: input.reason.trim(),
    登録者: by,
    登録日時: new Date().toISOString(),
    元の月: input.originMonth === input.month ? "" : input.originMonth,
    元申請ID: input.sourceId,
  });
  return id;
}
