import { getCurrentMonth } from "@/lib/business/acceptance";
import { listEmployees } from "@/lib/business/employees";
import { loadHistory } from "@/lib/business/history";
import { buildMonthOptions, formatMonthLabel } from "@/lib/months";
import { PageHeader } from "@/components/PageHeader";
import { LogsClient } from "@/components/LogsClient";
import { AdjustmentForm } from "@/components/AdjustmentForm";
import { Card, PrimaryButton, Select } from "@/components/ui";

/**
 * 管理部特殊申請。社員の申請では表せない金額を、管理部が社員×対象月で入れる画面。
 * 例：締切後に届いた申請を翌月分に回して支給する、払いすぎを翌月の支給から減額する（マイナス）。
 * 入れた分は対象月の集計ダッシュボードの「特殊申請」列・CSV出力・本人のマイページに出る。
 */
export default async function SpecialPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; employee?: string }>;
}) {
  const params = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : await getCurrentMonth();
  const employee = params.employee ?? "";

  const [entries, employees] = await Promise.all([
    loadHistory({ month, employeeNo: employee || undefined, kind: "adjust" }),
    listEmployees(),
  ]);
  const employeeNames = Object.fromEntries(employees.map((e) => [e.社員番号, e.氏名]));
  const monthOptions = buildMonthOptions({ monthsBack: 24, monthsAhead: 2, include: [month] });

  return (
    <>
      <PageHeader
        eyebrow="SPECIAL"
        title="管理部特殊申請"
        subtitle="翌月に回して支給する分や、払いすぎを翌月で減額する分（マイナス）など、社員の申請では表せない金額を管理部が入れます。"
      />
      <Card
        title="特殊申請を登録する"
        hint="対象月には「どの月の集計・支給に入れるか」を選びます。本来の月が違う場合は「元の月」も選ぶと、本人のマイページに「○月分」と出ます。登録した分は、対象月の集計ダッシュボードの「特殊申請」列と、CSV出力・本人のマイページに出ます。"
      >
        <AdjustmentForm
          employees={employees.map((e) => ({ no: e.社員番号, name: e.氏名, retired: Boolean(e.退職日) }))}
          monthOptions={monthOptions}
          defaultMonth={month}
          defaultEmployee={employee}
        />
      </Card>
      <Card
        title={`${formatMonthLabel(month)}の特殊申請（${entries.length}件）`}
        hint="間違えて登録したものは、開いて「取り消す」を押すと集計から外れます（記録は残り、戻すこともできます）。"
      >
        <form method="get" className="mb-4 flex flex-wrap items-end gap-2.5">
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
          <PrimaryButton type="submit">表示する</PrimaryButton>
        </form>
        <LogsClient entries={entries} employeeNames={employeeNames} />
      </Card>
    </>
  );
}
