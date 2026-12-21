import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { loadHistory } from "@/lib/business/history";
import { PageHeader } from "@/components/PageHeader";
import { HistoryList } from "@/components/HistoryList";
import { Card, PrimaryButton, Select } from "@/components/ui";

/** 自分の申請履歴（通勤・外出・熱中症・イレギュラー）を年ごとに見るページ */
export default async function MyPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const session = await getServerSession(authOptions);
  const employeeNo = session?.user.employeeNo ?? "";
  const thisYear = new Date().getFullYear();
  const params = await searchParams;
  const year = /^\d{4}$/.test(params.year ?? "") ? Number(params.year) : thisYear;

  // 社員番号がない（社員マスタ外の管理者）ときは、ほかの人の申請が混ざらないよう何も出さない
  const entries = employeeNo ? await loadHistory({ employeeNo, year: String(year) }) : [];
  const yearOptions = Array.from({ length: 4 }, (_, i) => thisYear - i);
  if (!yearOptions.includes(year)) yearOptions.push(year);

  return (
    <>
      <PageHeader
        eyebrow="MY PAGE"
        title="マイページ"
        subtitle="自分が送った申請の履歴です。1件ずつ開くと中身を確認できます。修正が必要な場合は管理部にご連絡ください。"
      />
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1.5 text-[14px] font-semibold text-[var(--ink-muted)]">
            対象年
            <Select name="year" defaultValue={String(year)} className="!w-[140px]">
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}年
                </option>
              ))}
            </Select>
          </label>
          <PrimaryButton type="submit">表示する</PrimaryButton>
        </form>
      </Card>
      <Card title={`${year}年の申請`}>
        {employeeNo ? (
          <HistoryList entries={entries} />
        ) : (
          <p className="text-[14.5px] text-[var(--ink-muted)]">
            このアカウントは社員マスタに登録されていないため、申請履歴はありません。
          </p>
        )}
      </Card>
    </>
  );
}
