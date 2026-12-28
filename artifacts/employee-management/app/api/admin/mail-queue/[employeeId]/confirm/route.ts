import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { getDashboardData } from "@/lib/business/aggregation";
import { CONFIRMABLE_ISSUES, confirmIssue, unconfirmIssue } from "@/lib/business/confirmations";

type Body = { month?: unknown; type?: unknown; detail?: unknown };

function parse(body: Body): { month: string; type: string; detail: string } | null {
  const { month, type, detail } = body;
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  if (typeof type !== "string" || !(CONFIRMABLE_ISSUES as readonly string[]).includes(type)) return null;
  return { month, type, detail: typeof detail === "string" ? detail : "" };
}

/** 要確認の1件に「確認済み」の印を付ける */
export async function POST(req: Request, context: { params: Promise<{ employeeId: string }> }) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { employeeId } = await context.params;
  const input = parse(await req.json());
  if (!input) return NextResponse.json({ error: "この種類は確認済みにできません" }, { status: 400 });

  // 画面を開いている間に申請が変わっていたら、見ていない内容に印が付かないように止める
  const rows = await getDashboardData(input.month);
  const issue = rows.find((r) => r.no === employeeId)?.issues.find((i) => i.type === input.type);
  if (!issue || issue.detail !== input.detail) {
    return NextResponse.json({ error: "申請の内容が変わっています。画面を開き直してください" }, { status: 409 });
  }

  await confirmIssue({ employeeNo: employeeId, ...input, by: session.user.employeeNo });
  return NextResponse.json({ ok: true });
}

/** 「確認済み」の印を外す */
export async function DELETE(req: Request, context: { params: Promise<{ employeeId: string }> }) {
  const session = await requireAdminSession();
  if (!session) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { employeeId } = await context.params;
  const input = parse(await req.json());
  if (!input) return NextResponse.json({ error: "内容が正しくありません" }, { status: 400 });

  await unconfirmIssue(employeeId, input.month, input.type);
  return NextResponse.json({ ok: true });
}
