import { getCurrentMonth } from "@/lib/business/acceptance";
import { listEmployees } from "@/lib/business/employees";
import { loadHistory, HISTORY_KIND_LABEL, type HistoryKind } from "@/lib/business/history";
import { buildMonthOptions } from "@/lib/months";
import { PageHeader } from "@/components/PageHeader";
import { LogsClient } from "@/components/LogsClient";
import { AdjustmentForm } from "@/components/AdjustmentForm";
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
        title="調整（イレギュラー）を登録する"
        hint="払いすぎ・払い漏れなど、申請では表せない金額を入れます。登録した調整は、その月の集計ダッシュボードの「調整」列と、本人のマイページに出ます。間違えたら下の一覧から取り消せます。"
      >
        <AdjustmentForm
          employees={employees.map((e) => ({ no: e.社員番号, name: e.氏名, retired: Boolean(e.退職日) }))}
          monthOptions={monthOptions}
          defaultMonth={month}
          defaultEmployee={employee}
        />
      </Card>
      <Card title={`申請・調整の一覧（${entries.length}件）`}>
        <LogsClient entries={entries} employeeNames={employeeNames} />
      </Card>
    </>
  );
}
