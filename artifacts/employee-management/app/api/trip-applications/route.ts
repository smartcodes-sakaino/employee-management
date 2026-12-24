import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { appendRow } from "@/lib/db/table";
import { getAcceptanceStatus, getCurrentMonth } from "@/lib/business/acceptance";
import { clearDraftAfterSubmit } from "@/lib/business/drafts";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const month = await getCurrentMonth();
  const status = await getAcceptanceStatus("trip", month);
  return NextResponse.json({ month, status });
}

type TripEntry = {
  date: string; // yyyy-MM-dd
  destination?: string;
  purpose?: string;
  transportation: string;
  departure?: string;
  arrival?: string;
  tripType: "one" | "round";
  fee: number;
  isHeatstrokeTransfer: boolean;
};

function monthOf(dateStr: string): string {
  return dateStr.slice(0, 7); // "yyyy-MM"
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as { entries: TripEntry[]; note?: string; irregular?: boolean };
  // イレギュラー申請：通常の申請に漏れた外出の分。受付状態に関わらず送れ、集計には入らない
  // （管理部が管理部特殊申請の一覧から確かめて、集計する月を決めて登録する）
  const irregular = body.irregular === true;

  const currentMonth = await getCurrentMonth();
  if (!irregular) {
    const status = await getAcceptanceStatus("trip", currentMonth);
    if (status !== "open") {
      return NextResponse.json({ error: "現在は受付期間外です" }, { status: 409 });
    }
  }

  const entries = body.entries ?? [];
  if (entries.length === 0) {
    return NextResponse.json({ error: "明細を1件以上入力してください" }, { status: 400 });
  }
  // 日付が空だと、どの月の集計にも申請ログにも出ない申請になるので、ここで止める
  const today = new Date().toISOString().slice(0, 10);
  for (const [i, entry] of entries.entries()) {
    const nth = entries.length > 1 ? `${i + 1}件目の` : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date ?? "")) {
      return NextResponse.json({ error: `${nth}日付を入れてください` }, { status: 400 });
    }
    if (irregular && entry.date > today) {
      return NextResponse.json({ error: "先の日付はイレギュラー申請できません" }, { status: 400 });
    }
    if (!(Number(entry.fee) > 0)) {
      return NextResponse.json({ error: `${nth}利用料金を入れてください` }, { status: 400 });
    }
  }

  // 1回の送信の明細をまとめる番号。備考と送信日時も残す（以前は備考が保存されていなかった）
  const applicationId = randomUUID();
  const submittedAt = new Date().toISOString();
  for (const entry of entries) {
    await appendRow("外出交通費申請明細", {
      明細ID: randomUUID(),
      社員番号: session.user.employeeNo,
      対象月: monthOf(entry.date),
      日付: entry.date,
      行先: entry.destination,
      用件: entry.purpose,
      交通機関: entry.transportation,
      出発地: entry.departure,
      到着地: entry.arrival,
      "片道/往復": entry.tripType,
      利用料金: entry.fee,
      熱中症アラート振替: entry.transportation === "バス" ? entry.isHeatstrokeTransfer : false,
      申請ID: applicationId,
      イレギュラー区分: irregular,
      備考: body.note ?? "",
      送信日時: submittedAt,
    });
  }

  if (!irregular) await clearDraftAfterSubmit(session.user.employeeNo, "trip", currentMonth);

  return NextResponse.json({ count: entries.length });
}
