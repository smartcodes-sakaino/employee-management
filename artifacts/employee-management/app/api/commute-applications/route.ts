import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { appendRow } from "@/lib/db/table";
import { getAcceptanceStatus, getCurrentMonth } from "@/lib/business/acceptance";
import { hasSubmittedThisMonth } from "@/lib/business/commute";
import { clearDraftAfterSubmit } from "@/lib/business/drafts";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const month = await getCurrentMonth();
  const [status, submitted] = await Promise.all([
    getAcceptanceStatus("commute", month),
    hasSubmittedThisMonth(session.user.employeeNo, month),
  ]);
  return NextResponse.json({ month, status, submitted });
}

type SubmitBody = {
  isIrregular?: boolean;
  month?: string;
  transportation: string;
  destination: string;
  purpose?: string;
  departure?: string;
  arrival?: string;
  useCommuterPass: boolean;
  commuterPassFee?: number;
  oneWayFee?: number;
  fareChanged?: boolean;
  newFee?: number;
  fareChangeDate?: string;
  note?: string;
  dates?: { day: number; type: "round" | "one" }[];
};

/** 料金の入れ忘れを止める。車・自転車は交通費がかからないことがあるので、0と入れれば送れる */
function checkFees(body: SubmitBody): string | null {
  if (body.useCommuterPass) {
    return Number(body.commuterPassFee) > 0 ? null : "定期代を入れてください";
  }
  const zeroOk = body.transportation === "車" || body.transportation === "自転車";
  const filled = (fee?: number | null) => fee != null && (Number(fee) > 0 || (zeroOk && Number(fee) === 0));
  if (!filled(body.oneWayFee)) {
    return zeroOk ? "片道の利用料金を入れてください（かからないときは0）" : "片道の利用料金を入れてください";
  }
  if (body.fareChanged) {
    if (!filled(body.newFee)) return "運賃改定の「変更後の利用料金」を入れてください";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.fareChangeDate ?? "")) {
      return "運賃改定の「運賃が変化した日付」を入れてください";
    }
  }
  return null;
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as SubmitBody;
  const isIrregular = Boolean(body.isIrregular);
  const month = isIrregular ? body.month : await getCurrentMonth();

  if (!month) {
    return NextResponse.json({ error: "対象月が指定されていません" }, { status: 400 });
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return NextResponse.json({ error: "対象月の形式が正しくありません" }, { status: 400 });
  }

  const inputError = checkFees(body);
  if (inputError) {
    return NextResponse.json({ error: inputError }, { status: 400 });
  }

  if (!isIrregular) {
    const status = await getAcceptanceStatus("commute", month);
    if (status !== "open") {
      return NextResponse.json({ error: "現在は受付期間外です" }, { status: 409 });
    }
    if (await hasSubmittedThisMonth(session.user.employeeNo, month)) {
      return NextResponse.json({ error: "今月分は既に申請済みです" }, { status: 409 });
    }
  }

  const applicationId = randomUUID();
  await appendRow("通勤交通費申請", {
    申請ID: applicationId,
    社員番号: session.user.employeeNo,
    対象月: month,
    通勤手段: body.transportation,
    行先: body.destination,
    用件: body.purpose,
    出発地: body.departure,
    到着地: body.arrival,
    定期券利用: body.useCommuterPass,
    定期代: body.commuterPassFee,
    片道単価: body.oneWayFee,
    運賃改定有無: body.fareChanged ?? false,
    変更後料金: body.newFee,
    運賃変更日: body.fareChangeDate,
    備考: body.note,
    イレギュラー区分: isIrregular,
    送信日時: new Date().toISOString(),
  });

  if (Array.isArray(body.dates)) {
    for (const d of body.dates) {
      await appendRow("通勤交通費申請_出勤日", {
        申請ID: applicationId,
        日: d.day,
        種別: d.type,
      });
    }
  }

  if (!isIrregular) {
    await clearDraftAfterSubmit(session.user.employeeNo, "commute", month);
  }

  return NextResponse.json({ id: applicationId, month });
}
