import { getDashboardData } from "@/lib/business/aggregation";
import { CONFIRMABLE_ISSUES, type IssueType } from "@/lib/business/confirmations";
import { buildTemplate } from "@/lib/business/mailTemplates";
import { getRows } from "@/lib/db/table";

type NotificationRow = { 社員番号: string; 対象月: string; エラー種別: string; 送信日時: string };

export type MailQueueItem = {
  no: string;
  name: string;
  type: IssueType;
  /** 要確認の中身（例：「通勤：6日」） */
  detail: string;
  /** 最後にメールを送った日時。まだなら空 */
  sentAt: string;
  sentCount: number;
  confirmable: boolean;
  confirmed: boolean;
  confirmedAt: string;
  subject: string;
  body: string;
};

/** エラーメール送信の一覧。1人に要確認が2種類あれば2行になる。確認済みの行も含む（画面で分けて出す） */
export async function getMailQueue(month: string): Promise<MailQueueItem[]> {
  const [rows, sentLogs] = await Promise.all([getDashboardData(month), getRows<NotificationRow>("通知履歴")]);
  return rows.flatMap((r) =>
    r.issues.map((issue) => {
      const sent = sentLogs.filter((l) => l.社員番号 === r.no && l.対象月 === month && l.エラー種別 === issue.type);
      const template = buildTemplate(issue.type, r.name);
      return {
        no: r.no,
        name: r.name,
        type: issue.type,
        detail: issue.detail,
        sentAt: sent.at(-1)?.送信日時 ?? "",
        sentCount: sent.length,
        confirmable: CONFIRMABLE_ISSUES.includes(issue.type),
        confirmed: issue.confirmed,
        confirmedAt: issue.confirmedAt,
        subject: template?.subject ?? "",
        body: template?.body ?? "",
      };
    })
  );
}
