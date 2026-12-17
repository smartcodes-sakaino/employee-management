import { appendRow, findRowNumber, getRows, replaceRows, updateRow } from "@/lib/google/sheets";
import type { EmployeeCsvRow } from "@/lib/employeeCsv";

/**
 * 社員マスタ。在籍／退職（アクティブ／非アクティブ）は「退職日」が空かどうかで表す。
 * 退職扱いにしても行は消さないので、過去の申請や集計から名前を引ける。
 */
const SHEET = "社員マスタ";

export type EmployeeRow = {
  社員番号: string;
  社員コード: string;
  氏名: string;
  メールアドレス: string;
  ロール: string;
  退職日: string;
};

export async function listEmployees(): Promise<EmployeeRow[]> {
  return getRows<EmployeeRow>(SHEET);
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 数字だけの番号は、スプレッドシートに数値として解釈されると先頭の0が消える（"0012"→12）。
 * 先頭に ' を付けて文字として保存する（読み出すときは ' は付かない）。
 */
function asText(value: string): string {
  return /^\d+$/.test(value) ? `'${value}` : value;
}

function toSheetRow(e: EmployeeRow) {
  return {
    社員番号: asText(e.社員番号),
    社員コード: asText(e.社員コード),
    氏名: e.氏名,
    メールアドレス: e.メールアドレス,
    ロール: e.ロール || "employee",
    退職日: e.退職日,
  };
}

const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** 氏名の空白（半角・全角）を取り除き、文字の形をそろえる。「山田 太郎」と「山田太郎」を同じ人として比べるため */
const squash = (s: string) => s.normalize("NFKC").replace(/\s/g, "");
const sameName = (a: string, b: string) => squash(a) === squash(b);

/** 読み取りで飛ばした行の手がかり（退職扱いにしないために使う） */
export type SkippedHint = { employeeNo: string; name: string };

export type ImportPlan = {
  /** CSVにあって社員マスタにいない人（新しく追加） */
  added: EmployeeCsvRow[];
  /** 氏名（空白の違いは除く）かメールアドレスが変わった人 */
  updated: { before: EmployeeRow; after: EmployeeCsvRow }[];
  /** 退職扱いだったが、CSVにいるので在籍に戻す人 */
  reactivated: EmployeeRow[];
  /** 在籍中だが、CSVにいないので退職扱いにする人 */
  deactivated: EmployeeRow[];
  /** CSVにいないが、取り込み中の管理者本人なので退職扱いにしない人 */
  keptSelf: EmployeeRow | null;
  /** ファイルにはいるが社員番号・メールがなく取り込めなかったため、退職扱いにせずそのままにした人 */
  keptSkipped: EmployeeRow[];
  unchangedCount: number;
  errors: string[];
};

function validate(rows: EmployeeCsvRow[]): string[] {
  const errors: string[] = [];
  const ids = new Map<string, number>();
  const emails = new Map<string, number>();
  const domain = process.env.GOOGLE_WORKSPACE_DOMAIN?.toLowerCase();

  // 社員番号・メールがない行は読み取りの段階で飛ばしているので、ここでは番号と名前で示す
  rows.forEach((r, i) => {
    const who = r.社員番号 ? `社員番号 ${r.社員番号}（${r.氏名 || "氏名なし"}）` : `${i + 1}人目（${r.氏名 || "氏名なし"}）`;
    if (!r.社員番号) errors.push(`${who}：社員番号が空です`);
    if (!r.氏名) errors.push(`${who}：氏名が空です`);
    if (!r.メールアドレス) {
      errors.push(`${who}：メールアドレスが空です`);
    } else if (domain && !r.メールアドレス.toLowerCase().endsWith(`@${domain}`)) {
      errors.push(`${who}：メールアドレスが @${domain} ではありません（${r.メールアドレス}）`);
    }
    if (r.社員番号) {
      if (ids.has(r.社員番号)) errors.push(`${who}：社員番号が重複しています`);
      else ids.set(r.社員番号, i);
    }
    const mail = r.メールアドレス.toLowerCase();
    if (mail) {
      if (emails.has(mail)) errors.push(`${who}：メールアドレス ${r.メールアドレス} が重複しています`);
      else emails.set(mail, i);
    }
  });
  return errors;
}

/**
 * CSVと今の社員マスタを比べて、取り込むと何が起きるかを返す（まだ何も書き込まない）。
 * 上書きではなく、追加・変更・在籍に戻す・退職扱いの4種類だけを行う。ロールは変えない。
 */
export function planImport(
  current: EmployeeRow[],
  csv: EmployeeCsvRow[],
  selfEmployeeNo: string,
  skipped: SkippedHint[] = []
): ImportPlan {
  const plan: ImportPlan = {
    added: [],
    updated: [],
    reactivated: [],
    deactivated: [],
    keptSelf: null,
    keptSkipped: [],
    unchangedCount: 0,
    errors: validate(csv),
  };
  if (plan.errors.length > 0) return plan;

  const byId = new Map(current.map((e) => [e.社員番号, e]));
  const csvIds = new Set(csv.map((r) => r.社員番号));

  for (const r of csv) {
    const existing = byId.get(r.社員番号);
    if (!existing) {
      const emailOwner = current.find((e) => sameEmail(e.メールアドレス, r.メールアドレス));
      if (emailOwner) {
        plan.errors.push(
          `社員ID ${r.社員番号} のメールアドレス ${r.メールアドレス} は、社員ID ${emailOwner.社員番号}（${emailOwner.氏名}）がすでに使っています`
        );
        continue;
      }
      plan.added.push(r);
      continue;
    }
    if (existing.退職日) plan.reactivated.push(existing);
    const changed = !sameName(existing.氏名, r.氏名) || !sameEmail(existing.メールアドレス, r.メールアドレス);
    if (changed) plan.updated.push({ before: existing, after: r });
    if (!changed && !existing.退職日) plan.unchangedCount++;
  }

  // ファイルにはいるが社員番号・メールがなく飛ばした人は、社員マスタにいても退職扱いにしない
  const skippedIds = new Set(skipped.map((s) => s.employeeNo).filter(Boolean));
  const skippedNames = new Set(skipped.map((s) => squash(s.name)).filter(Boolean));

  for (const e of current) {
    if (e.退職日 || csvIds.has(e.社員番号)) continue;
    if (e.社員番号 === selfEmployeeNo) {
      plan.keptSelf = e;
      continue;
    }
    if (skippedIds.has(e.社員番号) || skippedNames.has(squash(e.氏名))) {
      plan.keptSkipped.push(e);
      continue;
    }
    plan.deactivated.push(e);
  }
  return plan;
}

/** 取り込みを実行する。社員マスタ全体を1回で書き直す（行ごとに書くとAPIの回数制限にかかるため） */
export async function applyImport(
  csv: EmployeeCsvRow[],
  selfEmployeeNo: string,
  skipped: SkippedHint[] = []
): Promise<ImportPlan> {
  const current = await listEmployees();
  const plan = planImport(current, csv, selfEmployeeNo, skipped);
  if (plan.errors.length > 0) return plan;

  const csvById = new Map(csv.map((r) => [r.社員番号, r]));
  const deactivateIds = new Set(plan.deactivated.map((e) => e.社員番号));
  const retiredOn = today();

  const next: EmployeeRow[] = current.map((e) => {
    const r = csvById.get(e.社員番号);
    if (r) {
      // 空白だけの違いなら今の氏名の書き方を残す。社員コードは取り込まず、今の値を残す
      const name = sameName(e.氏名, r.氏名) ? e.氏名 : r.氏名;
      return { ...e, 氏名: name, メールアドレス: r.メールアドレス, 退職日: "" };
    }
    if (deactivateIds.has(e.社員番号)) return { ...e, 退職日: retiredOn };
    return e;
  });
  for (const r of plan.added) {
    next.push({ ...r, 社員コード: "", ロール: "employee", 退職日: "" });
  }

  await replaceRows(SHEET, next.map(toSheetRow));
  return plan;
}

/** 1人ずつ登録する */
export async function addEmployee(input: EmployeeCsvRow): Promise<{ ok: true } | { ok: false; error: string }> {
  const errors = validate([input]).map((e) => e.replace(/^[^：]*：/, ""));
  if (errors.length > 0) return { ok: false, error: errors.join("／") };

  const current = await listEmployees();
  if (current.some((e) => e.社員番号 === input.社員番号)) {
    return { ok: false, error: `社員ID ${input.社員番号} はすでに登録されています` };
  }
  const emailOwner = current.find((e) => sameEmail(e.メールアドレス, input.メールアドレス));
  if (emailOwner) {
    return { ok: false, error: `メールアドレスは社員ID ${emailOwner.社員番号}（${emailOwner.氏名}）がすでに使っています` };
  }
  await appendRow(SHEET, toSheetRow({ ...input, 社員コード: "", ロール: "employee", 退職日: "" }));
  return { ok: true };
}

/** 在籍／退職扱いを手で切り替える（CSVの取り込みで退職扱いになった人を戻すときなど） */
export async function setEmployeeActive(employeeNo: string, active: boolean): Promise<boolean> {
  const rowNumber = await findRowNumber(SHEET, "社員番号", employeeNo);
  if (rowNumber === -1) return false;
  await updateRow(SHEET, rowNumber, { 退職日: active ? "" : today() });
  return true;
}
