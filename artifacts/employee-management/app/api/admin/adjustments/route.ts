import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { addAdjustment, listAdjustments, validateAdjustment } from "@/lib/business/adjustments";
import { listEmployees } from "@/lib/business/employees";
import { getCancelledIds } from "@/lib/business/cancellations";
import { findHistoryEntry } from "@/lib/business/history";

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
    sourceId: String(body.sourceId ?? "").trim(),
  };
  const error = validateAdjustment(input);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const employees = await listEmployees();
  if (!employees.some((e) => e.社員番号 === input.employeeNo)) {
    return NextResponse.json({ error: "社員が見つかりません" }, { status: 400 });
  }

  // イレギュラー申請から移した場合：申請が生きていること・同じ申請をまだ登録していないことを確かめる
  if (input.sourceId) {
    const source = await findHistoryEntry(input.sourceId);
    if (!source || source.kind !== "irregular") {
      return NextResponse.json({ error: "元のイレギュラー申請が見つかりません" }, { status: 400 });
    }
    if (source.cancelled) {
      return NextResponse.json({ error: "元のイレギュラー申請は取り消されています" }, { status: 409 });
    }
    if (source.employeeNo !== input.employeeNo) {
      return NextResponse.json({ error: "元のイレギュラー申請と社員が違います" }, { status: 400 });
    }
    const [adjustments, cancelled] = await Promise.all([listAdjustments(), getCancelledIds()]);
    if (adjustments.some((a) => a.sourceId === input.sourceId && !cancelled.has(a.id))) {
      return NextResponse.json({ error: "このイレギュラー申請はすでに特殊申請に登録されています" }, { status: 409 });
    }
  }

  const id = await addAdjustment(input, session.user.email ?? session.user.name ?? "");
  return NextResponse.json({ id });
}
