import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { saveSpecialNote } from "@/lib/business/specialNotes";

export async function PUT(req: Request, context: { params: Promise<{ employeeId: string }> }) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { employeeId } = await context.params;
  const { content, month } = (await req.json()) as { content?: unknown; month?: unknown };
  if (typeof content !== "string" || typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return NextResponse.json({ error: "内容か対象月が正しくありません" }, { status: 400 });
  }

  await saveSpecialNote(employeeId, month, content);
  return NextResponse.json({ ok: true });
}
