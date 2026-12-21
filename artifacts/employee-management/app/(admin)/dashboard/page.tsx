import { getCurrentMonth } from "@/lib/business/acceptance";
import { getDashboardData } from "@/lib/business/aggregation";
import { DashboardClient } from "@/components/DashboardClient";

/** 集計ダッシュボード。?month=2026-11 のように指定すると、過去の月の集計も見られる */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const params = await searchParams;
  const currentMonth = await getCurrentMonth();
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : currentMonth;
  const rows = await getDashboardData(month);
  // 月を切り替えたときに画面の状態（絞り込み・行）を作り直すため、key に月を渡す
  return <DashboardClient key={month} month={month} currentMonth={currentMonth} initialRows={rows} />;
}
