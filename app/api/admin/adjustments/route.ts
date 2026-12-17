import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { addAdjustment, validateAdjustment } from "@/lib/business/adjustments";
import { listEmployees } from "@/lib/business/employees";

/** 管理部特殊申請を登録する。払いすぎはマイナスの金額で入れる */
export async function POST(req: Request) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = (await req.json()) as Record<string, unknown>;
  const input = {
    employeeNo: String(body.employeeNo ?? "").trim(),
    month: String(body.month ?? "").trim(),
    category: String(body.category ?? "").trim(),
    amount: Number(body.amount),
    reason: String(body.reason ?? ""),
    originMonth: String(body.originMonth ?? "").trim(),
  };
  const error = validateAdjustment(input);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const employees = await listEmployees();
  if (!employees.some((e) => e.社員番号 === input.employeeNo)) {
    return NextResponse.json({ error: "社員が見つかりません" }, { status: 400 });
  }

  const id = await addAdjustment(input, session.user.email ?? session.user.name ?? "");
  return NextResponse.json({ id });
}
