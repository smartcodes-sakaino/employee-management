import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { cancelApplication, restoreApplication } from "@/lib/business/cancellations";
import { findHistoryEntry } from "@/lib/business/history";

/** 申請（外出は明細1件）を取り消す。body: { reason } */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await context.params;
  const { reason } = (await req.json().catch(() => ({}))) as { reason?: string };

  const entry = await findHistoryEntry(id);
  if (!entry) {
    return NextResponse.json({ error: "申請が見つかりません" }, { status: 404 });
  }
  await cancelApplication({
    kind: entry.cancelKind,
    targetId: entry.id,
    employeeNo: entry.employeeNo,
    month: entry.month,
    reason: (reason ?? "").trim(),
    by: session.user.email ?? session.user.name ?? "",
  });
  return NextResponse.json({ ok: true });
}

/** 取り消しを戻す */
export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await context.params;
  const restored = await restoreApplication(id);
  if (!restored) {
    return NextResponse.json({ error: "取り消しの記録が見つかりません" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
