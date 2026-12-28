import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/adminSession";
import { getCurrentMonth } from "@/lib/business/acceptance";
import { getMailQueue } from "@/lib/business/mailQueue";

export async function GET(req: Request) {
  const session = await requireAdminSession();
  if (!session) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month") || (await getCurrentMonth());

  const queue = await getMailQueue(month);
  return NextResponse.json({ month, queue });
}
