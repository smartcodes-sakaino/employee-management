import { parseCsv } from "@/lib/csv";

/**
 * 社員リストCSV（SmartHRの書き出しを想定）を、取り込み用の4項目に読み替える。
 * 項目は 社員ID（=社員番号）・社員コード・氏名・メールアドレス（2026-12-17 管理部と合意）。
 * 見出しの名前が少し違っても読めるよう、よくある別名を受け付ける。
 * NOTE: SmartHRの実際の見出しは、徳田さんのサンプルが届いたら合わせ直す。
 */

export type EmployeeCsvRow = {
  社員番号: string;
  社員コード: string;
  氏名: string;
  メールアドレス: string;
};

const ALIASES: Record<keyof EmployeeCsvRow, string[]> = {
  社員番号: ["社員番号", "社員ID", "社員id", "従業員番号", "従業員ID"],
  社員コード: ["社員コード", "従業員コード"],
  氏名: ["氏名", "名前", "姓名", "ビジネスネーム"],
  メールアドレス: ["メールアドレス", "メール", "email", "e-mail", "Eメール"],
};

function normalize(header: string): string {
  return header.replace(/\s/g, "").toLowerCase();
}

function findColumn(headers: string[], names: string[]): number {
  const wanted = names.map(normalize);
  return headers.findIndex((h) => wanted.includes(normalize(h)));
}

export type EmployeeCsvParseResult =
  | { ok: true; rows: EmployeeCsvRow[] }
  | { ok: false; error: string };

export function parseEmployeeCsv(text: string): EmployeeCsvParseResult {
  const table = parseCsv(text);
  if (table.length < 2) {
    return { ok: false, error: "CSVに見出し行とデータ行がありません" };
  }
  const [headers, ...body] = table;

  const idx = {
    社員番号: findColumn(headers, ALIASES.社員番号),
    社員コード: findColumn(headers, ALIASES.社員コード),
    氏名: findColumn(headers, ALIASES.氏名),
    メールアドレス: findColumn(headers, ALIASES.メールアドレス),
  };
  // 氏名が1列にない場合は「姓」「名」を足して作る
  const lastNameIdx = findColumn(headers, ["姓"]);
  const firstNameIdx = findColumn(headers, ["名"]);

  const missing: string[] = [];
  if (idx.社員番号 === -1) missing.push("社員ID（社員番号）");
  if (idx.メールアドレス === -1) missing.push("メールアドレス");
  if (idx.氏名 === -1 && (lastNameIdx === -1 || firstNameIdx === -1)) missing.push("氏名");
  if (missing.length > 0) {
    return { ok: false, error: `CSVに次の列が見つかりません：${missing.join("、")}` };
  }

  const cell = (r: string[], i: number) => (i === -1 ? "" : (r[i] ?? "").trim());
  const rows = body.map((r) => ({
    社員番号: cell(r, idx.社員番号),
    社員コード: cell(r, idx.社員コード),
    氏名:
      idx.氏名 !== -1
        ? cell(r, idx.氏名)
        : `${cell(r, lastNameIdx)} ${cell(r, firstNameIdx)}`.trim(),
    メールアドレス: cell(r, idx.メールアドレス),
  }));
  return { ok: true, rows };
}
