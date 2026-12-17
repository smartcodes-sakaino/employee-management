import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { listEmployees, setEmployeeActive } from "@/lib/business/employees";
import { findRowNumber, updateRow } from "@/lib/google/sheets";

/**
 * 1人分の変更。{ role } で権限を、{ active } で在籍／退職扱いを切り替える。
 * どちらも自分自身には使えない（唯一の管理者が自分を締め出す事故を防ぐため）。
 */
export async function PATCH(req: Request, context: { params: Promise<{ employeeId: string }> }) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { employeeId } = await context.params;
  const body = (await req.json()) as { role?: string; active?: boolean };

  if (employeeId === session.user.employeeNo) {
    return NextResponse.json(
      { error: "自分自身の権限・在籍は変更できません。別の管理者に依頼してください。" },
      { status: 400 }
    );
  }

  if (typeof body.active === "boolean") {
    const found = await setEmployeeActive(employeeId, body.active);
    if (!found) return NextResponse.json({ error: "対象者が見つかりません" }, { status: 404 });
    return NextResponse.json({ ok: true, employees: await listEmployees() });
  }

  const { role } = body;
  if (role !== "employee" && role !== "admin") {
    return NextResponse.json({ error: "不正なロールです" }, { status: 400 });
  }
  const rowNumber = await findRowNumber("社員マスタ", "社員番号", employeeId);
  if (rowNumber === -1) {
    return NextResponse.json({ error: "対象者が見つかりません" }, { status: 404 });
  }
  await updateRow("社員マスタ", rowNumber, { ロール: role });
  return NextResponse.json({ ok: true });
}
