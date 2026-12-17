import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { applyImport, listEmployees, planImport } from "@/lib/business/employees";
import type { EmployeeCsvRow } from "@/lib/employeeCsv";

/**
 * 社員リストCSVの取り込み。CSVの読み取りはブラウザ側で行い、4項目に読み替えた行を受け取る。
 * mode=preview は何が起きるかだけを返し、mode=apply で実際に社員マスタへ反映する。
 */
export async function POST(req: Request) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as { mode?: string; rows?: EmployeeCsvRow[] };
  const rows = Array.isArray(body.rows)
    ? body.rows.map((r) => ({
        社員番号: String(r.社員番号 ?? "").trim(),
        社員コード: String(r.社員コード ?? "").trim(),
        氏名: String(r.氏名 ?? "").trim(),
        メールアドレス: String(r.メールアドレス ?? "").trim(),
      }))
    : [];
  if (rows.length === 0) {
    return NextResponse.json({ error: "取り込む行がありません" }, { status: 400 });
  }

  const selfEmployeeNo = session.user.employeeNo;
  if (body.mode === "apply") {
    const plan = await applyImport(rows, selfEmployeeNo);
    if (plan.errors.length > 0) return NextResponse.json({ plan }, { status: 400 });
    return NextResponse.json({ plan, employees: await listEmployees() });
  }

  const plan = planImport(await listEmployees(), rows, selfEmployeeNo);
  return NextResponse.json({ plan });
}
