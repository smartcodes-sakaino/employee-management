import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { applyImport, listEmployees, planImport } from "@/lib/business/employees";
import type { EmployeeCsvRow } from "@/lib/employeeCsv";
import type { SkippedHint } from "@/lib/business/employees";

/**
 * 社員リスト（SmartHRのExcel・CSV）の取り込み。ファイルの読み取りはブラウザ側で行い、
 * 社員番号・氏名・メールアドレスの3項目に読み替えた行と、読み飛ばした行の手がかりを受け取る。
 * mode=preview は何が起きるかだけを返し、mode=apply で実際に社員マスタへ反映する。
 */
export async function POST(req: Request) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as { mode?: string; rows?: EmployeeCsvRow[]; skipped?: SkippedHint[] };
  const rows = Array.isArray(body.rows)
    ? body.rows.map((r) => ({
        社員番号: String(r.社員番号 ?? "").trim(),
        氏名: String(r.氏名 ?? "").trim(),
        メールアドレス: String(r.メールアドレス ?? "").trim(),
      }))
    : [];
  if (rows.length === 0) {
    return NextResponse.json({ error: "取り込む行がありません" }, { status: 400 });
  }

  const skipped = Array.isArray(body.skipped)
    ? body.skipped.map((s) => ({ employeeNo: String(s.employeeNo ?? "").trim(), name: String(s.name ?? "").trim() }))
    : [];
  const selfEmployeeNo = session.user.employeeNo;
  if (body.mode === "apply") {
    const plan = await applyImport(rows, selfEmployeeNo, skipped);
    if (plan.errors.length > 0) return NextResponse.json({ plan }, { status: 400 });
    return NextResponse.json({ plan, employees: await listEmployees() });
  }

  const plan = planImport(await listEmployees(), rows, selfEmployeeNo, skipped);
  return NextResponse.json({ plan });
}
