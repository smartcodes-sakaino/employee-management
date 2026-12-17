import { getCurrentMonth } from "@/lib/business/acceptance";
import { listEmployees } from "@/lib/business/employees";
import { loadHistory, HISTORY_KIND_LABEL, type HistoryKind } from "@/lib/business/history";
import { buildMonthOptions } from "@/lib/months";
import { PageHeader } from "@/components/PageHeader";
import { LogsClient } from "@/components/LogsClient";
import { Card, PrimaryButton, Select } from "@/components/ui";

const KINDS = Object.keys(HISTORY_KIND_LABEL) as HistoryKind[];

/**
 * 管理者の申請ログ。月・社員・種類で絞り込み、外出の明細まで1件ずつ確認できる。
 * 誤申請・取り下げの問い合わせには、ここから申請を取り消す（記録は残る）。
 */
export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; employee?: string; kind?: string }>;
}) {
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : await getCurrentMonth();
  const employee = params.employee ?? "";
  const kind = KINDS.includes(params.kind as HistoryKind) ? (params.kind as HistoryKind) : undefined;

  const [entries, employees] = await Promise.all([
    loadHistory({ month, employeeNo: employee || undefined, kind }),
    listEmployees(),
  ]);
  const employeeNames = Object.fromEntries(employees.map((e) => [e.社員番号, e.氏名]));
  const monthOptions = buildMonthOptions({ monthsBack: 24, monthsAhead: 1, include: [month] });

  return (
    <>
      <PageHeader
        eyebrow="LOGS"
        title="申請ログ"
        subtitle="送られた申請を1件ずつ確認できます。誤申請や取り下げの連絡があったら、ここから取り消してください。"
      />
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[var(--ink-muted)]">
            対象月
            <Select name="month" defaultValue={month} className="!w-[160px]">
              {monthOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[var(--ink-muted)]">
            社員
            <Select name="employee" defaultValue={employee} className="!w-[220px]">
              <option value="">全員</option>
              {employees.map((e) => (
                <option key={e.社員番号} value={e.社員番号}>
                  {e.社員番号} {e.氏名}
                  {e.退職日 ? "（退職扱い）" : ""}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[var(--ink-muted)]">
            種類
            <Select name="kind" defaultValue={kind ?? ""} className="!w-[160px]">
              <option value="">すべて</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {HISTORY_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
          </label>
          <PrimaryButton type="submit">絞り込む</PrimaryButton>
        </form>
      </Card>
      <Card
        title={`申請・特殊申請の一覧（${entries.length}件）`}
        hint="管理部特殊申請の登録は、左のメニューの「管理部特殊申請」から行います。"
      >
        <LogsClient entries={entries} employeeNames={employeeNames} />
      </Card>
    </>
  );
}
