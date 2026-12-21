import { getCurrentMonth } from "@/lib/business/acceptance";
import { getDashboardData } from "@/lib/business/aggregation";
import { buildTemplate } from "@/lib/business/mailTemplates";
import { getRows } from "@/lib/google/sheets";
import { MailClient, type MailQueueItem } from "@/components/MailClient";

type NotificationRow = { 社員番号: string; 対象月: string; エラー種別: string };

export default async function MailPage() {
  const month = await getCurrentMonth();
  const [rows, sentLogs] = await Promise.all([
    getDashboardData(month),
    getRows<NotificationRow>("通知履歴"),
  ]);

  const attention = rows.filter(
    (r) => r.status === "holiday" || r.status === "duplicate" || r.status === "heatMismatch"
  );

  const queue: MailQueueItem[] = attention.map((r) => {
    const sent = sentLogs.some((l) => l.社員番号 === r.no && l.対象月 === month && l.エラー種別 === r.status);
    const template = buildTemplate(r.status, r.name);
    return {
      no: r.no,
      name: r.name,
      status: r.status,
      sent,
      subject: template?.subject ?? "",
      body: template?.body ?? "",
    };
  });

  return <MailClient month={month} initialQueue={queue} />;
}
