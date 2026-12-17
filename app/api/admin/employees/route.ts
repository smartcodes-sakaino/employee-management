import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { addEmployee, listEmployees } from "@/lib/business/employees";

export async function GET() {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json({ employees: await listEmployees() });
}

/** 社員を1人ずつ登録する */
export async function POST(req: Request) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = (await req.json()) as Record<string, unknown>;
  const result = await addEmployee({
    社員番号: String(body.社員番号 ?? "").trim(),
    社員コード: String(body.社員コード ?? "").trim(),
    氏名: String(body.氏名 ?? "").trim(),
    メールアドレス: String(body.メールアドレス ?? "").trim(),
  });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ employees: await listEmployees() });
}
