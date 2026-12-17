import { parseCsv } from "@/lib/csv";

/**
 * 社員リスト（SmartHRの書き出し）を、取り込み用の3項目に読み替える。
 * SmartHRの書き出しは「社員番号・姓・名・メールアドレス」の4列（2026-12-17 徳田さんの見本で確認）。
 * 社員コードは使われていないので取り込まない（社員マスタの既存の値はそのまま残す）。
 * 氏名は「姓」と「名」を空白なしでつなぐ（今の社員マスタの書き方に合わせる）。
 */

export type EmployeeCsvRow = {
  社員番号: string;
  氏名: string;
  メールアドレス: string;
};

/** 社員番号かメールアドレスがなく、取り込めない行（ログインに使えないため飛ばす） */
export type SkippedRow = { line: number; employeeNo: string; name: string; reason: string };

const ALIASES = {
  社員番号: ["社員番号", "社員ID", "社員id", "従業員番号", "従業員ID"],
  氏名: ["氏名", "名前", "姓名", "ビジネスネーム"],
  姓: ["姓", "苗字", "名字"],
  名: ["名", "名前（名）"],
  メールアドレス: ["メールアドレス", "メール", "email", "e-mail", "Eメール"],
};

function normalize(header: string): string {
  return header.replace(/\s/g, "").toLowerCase();
}

function findColumn(headers: string[], names: string[]): number {
  const wanted = names.map(normalize);
  return headers.findIndex((h) => wanted.includes(normalize(h)));
}

export type EmployeeTableParseResult =
  | { ok: true; rows: EmployeeCsvRow[]; skipped: SkippedRow[] }
  | { ok: false; error: string };

/** 見出し行つきの表（CSVでもExcelでも）を読む */
export function parseEmployeeTable(table: string[][]): EmployeeTableParseResult {
  if (table.length < 2) {
    return { ok: false, error: "ファイルに見出し行とデータ行がありません" };
  }
  const [headers, ...body] = table;

  const idNo = findColumn(headers, ALIASES.社員番号);
  const mail = findColumn(headers, ALIASES.メールアドレス);
  const full = findColumn(headers, ALIASES.氏名);
  const last = findColumn(headers, ALIASES.姓);
  const first = findColumn(headers, ALIASES.名);

  const missing: string[] = [];
  if (idNo === -1) missing.push("社員番号");
  if (mail === -1) missing.push("メールアドレス");
  if (full === -1 && last === -1) missing.push("姓・名（または氏名）");
  if (missing.length > 0) {
    return { ok: false, error: `ファイルに次の列が見つかりません：${missing.join("、")}` };
  }

  // NFKC：部首用の文字（⼰など）や全角英数を、ふつうの文字にそろえる（SmartHRの氏名に混じっていた）
  const cell = (r: string[], i: number) => (i === -1 ? "" : String(r[i] ?? "").normalize("NFKC").trim());
  const rows: EmployeeCsvRow[] = [];
  const skipped: SkippedRow[] = [];

  body.forEach((r, i) => {
    const line = i + 2; // 見出しが1行目
    const name = full !== -1 && cell(r, full) ? cell(r, full) : `${cell(r, last)}${cell(r, first)}`;
    const row = { 社員番号: cell(r, idNo), 氏名: name, メールアドレス: cell(r, mail) };
    const reasons: string[] = [];
    if (!row.社員番号) reasons.push("社員番号がない");
    if (!row.メールアドレス) reasons.push("メールアドレスがない");
    if (reasons.length > 0) {
      skipped.push({ line, employeeNo: row.社員番号, name: name || "（氏名なし）", reason: reasons.join("・") });
      return;
    }
    rows.push(row);
  });

  return { ok: true, rows, skipped };
}

export function parseEmployeeCsv(text: string): EmployeeTableParseResult {
  return parseEmployeeTable(parseCsv(text));
}
