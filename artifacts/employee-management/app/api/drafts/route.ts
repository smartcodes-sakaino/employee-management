import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAcceptanceStatus, getCurrentMonth } from "@/lib/business/acceptance";
import { deleteDraft, getDraft, isDraftType, saveDraft } from "@/lib/business/drafts";

/** 下書きの対象月は、申請と同じく「現在の受付月」に固定する */

async function requireEmployee() {
  const session = await getServerSession(authOptions);
  if (!session?.user.employeeNo) return null;
  return session.user.employeeNo;
}

export async function GET(req: Request) {
  const employeeNo = await requireEmployee();
  if (!employeeNo) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const type = new URL(req.url).searchParams.get("type");
  if (!isDraftType(type)) return NextResponse.json({ error: "申請種別が正しくありません" }, { status: 400 });

  const month = await getCurrentMonth();
  const draft = await getDraft(employeeNo, type, month);
  return NextResponse.json({ month, draft });
}

export async function PUT(req: Request) {
  const employeeNo = await requireEmployee();
  if (!employeeNo) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json()) as { type?: unknown; data?: unknown };
  if (!isDraftType(body.type)) {
    return NextResponse.json({ error: "申請種別が正しくありません" }, { status: 400 });
  }
  if (body.data === undefined || body.data === null || typeof body.data !== "object") {
    return NextResponse.json({ error: "保存する内容がありません" }, { status: 400 });
  }

  const month = await getCurrentMonth();
  // 締切後は申請そのものを受け付けないので、下書きも保存しない（受付前・受付中は保存できる）
  if ((await getAcceptanceStatus(body.type, month)) === "closed") {
    return NextResponse.json({ error: "受付は締め切られています" }, { status: 409 });
  }

  const updatedAt = await saveDraft(employeeNo, body.type, month, body.data);
  return NextResponse.json({ month, updatedAt });
}

export async function DELETE(req: Request) {
  const employeeNo = await requireEmployee();
  if (!employeeNo) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const type = new URL(req.url).searchParams.get("type");
  if (!isDraftType(type)) return NextResponse.json({ error: "申請種別が正しくありません" }, { status: 400 });

  const month = await getCurrentMonth();
  await deleteDraft(employeeNo, type, month);
  return NextResponse.json({ ok: true });
}
