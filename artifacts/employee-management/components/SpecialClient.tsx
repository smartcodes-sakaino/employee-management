"use client";

import { useState } from "react";
import { AdjustmentForm, type AdjustmentPrefill } from "@/components/AdjustmentForm";
import { Banner, Card, Chip, GhostButton } from "@/components/ui";
import type { MonthOption } from "@/lib/months";

export type IrregularItem = {
  id: string;
  employeeNo: string;
  name: string;
  /** 本来の月（イレギュラー申請の対象月） */
  month: string;
  amount: number;
  summary: string;
  note: string;
  submittedAt: string;
  /** 通勤のイレギュラーか外出のイレギュラーか */
  type: "commute" | "trip";
  /** 特殊申請に登録済みなら、その集計月と金額 */
  handled: { month: string; amount: number } | null;
};

const monthLabel = (m: string) => `${m.slice(0, 4)}年${Number(m.slice(5, 7))}月`;

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * 管理部特殊申請の上半分：社員から届いたイレギュラー申請の一覧と、登録フォーム。
 * 一覧の「フォームに移す」で金額などをフォームに写し、管理部が対象月を決めて登録する。
 * 登録した特殊申請は元の申請とつながり、一覧では「登録済み」になる（二重登録はサーバーで止める）。
 */
export function SpecialClient({
  irregulars,
  employees,
  monthOptions,
  defaultMonth,
  defaultEmployee,
}: {
  irregulars: IrregularItem[];
  employees: { no: string; name: string; retired: boolean }[];
  monthOptions: MonthOption[];
  defaultMonth: string;
  defaultEmployee: string;
}) {
  const [prefill, setPrefill] = useState<AdjustmentPrefill | null>(null);
  const [showHandled, setShowHandled] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const pending = irregulars.filter((i) => !i.handled);
  const handled = irregulars.filter((i) => i.handled);

  function moveToForm(item: IrregularItem) {
    setDoneMessage(null);
    setPrefill({
      sourceId: item.id,
      employeeNo: item.employeeNo,
      originMonth: item.month,
      category: item.type === "trip" ? "外出" : "通勤",
      amount: item.amount,
      reason: `イレギュラー申請（${monthLabel(item.month)}分）${item.note ? `：${item.note}` : ""}`,
      label: `${item.name}さんの${monthLabel(item.month)}分のイレギュラー申請（${item.summary}）`,
    });
    document.getElementById("special-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderItem(item: IrregularItem) {
    const selected = prefill?.sourceId === item.id;
    return (
      <li
        key={item.id}
        className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--line)] px-1 py-2.5 text-[14.5px] last:border-none ${
          selected ? "bg-[var(--surface-2)]" : ""
        }`}
      >
        <span className="whitespace-nowrap font-semibold text-[var(--ink)]">{monthLabel(item.month)}分</span>
        <Chip variant={item.type === "trip" ? "ok" : "info"}>{item.type === "trip" ? "外出" : "通勤"}</Chip>
        <span className="whitespace-nowrap">
          {item.employeeNo} {item.name}
        </span>
        <span className="min-w-[160px] flex-1 text-[var(--ink-muted)]">
          {item.summary}
          {item.note ? `／${item.note}` : ""}
        </span>
        <span className="whitespace-nowrap tabular-nums font-semibold">{item.amount.toLocaleString("ja-JP")}円</span>
        <span className="whitespace-nowrap text-[12.5px] text-[var(--ink-faint)]">{formatDateTime(item.submittedAt)} 送信</span>
        {item.handled ? (
          <Chip variant="ok">
            {monthLabel(item.handled.month)}の集計に登録済み（{item.handled.amount.toLocaleString("ja-JP")}円）
          </Chip>
        ) : (
          <GhostButton
            type="button"
            className="whitespace-nowrap !px-2.5 !py-1 text-[13px]"
            onClick={() => moveToForm(item)}
          >
            {selected ? "フォームに移しました" : "フォームに移す"}
          </GhostButton>
        )}
      </li>
    );
  }

  return (
    <>
      <Card
        title={`社員から届いたイレギュラー申請（未対応 ${pending.length}件）`}
        hint="通常の申請に間に合わなかった社員が出した申請です。内容を確かめて「フォームに移す」を押し、どの月の集計に入れるかを決めて登録してください。登録すると「登録済み」になり、同じ申請を二重に登録することはできません。"
      >
        {pending.length === 0 ? (
          <p className="text-[14.5px] text-[var(--ink-muted)]">未対応のイレギュラー申請はありません。</p>
        ) : (
          <ul>{pending.map(renderItem)}</ul>
        )}
        {handled.length > 0 && (
          <div className="mt-3">
            <button
              type="button"
              className="text-[14px] font-semibold text-[var(--ink-muted)] underline"
              onClick={() => setShowHandled(!showHandled)}
            >
              {showHandled ? "登録済みを隠す" : `登録済みも表示する（${handled.length}件）`}
            </button>
            {showHandled && <ul className="mt-2">{handled.map(renderItem)}</ul>}
          </div>
        )}
      </Card>

      <div id="special-form" className="scroll-mt-4">
        {doneMessage && <Banner variant="ok">{doneMessage}</Banner>}
        <Card
          title="特殊申請を登録する"
          hint="対象月には「どの月の集計・支給に入れるか」を選びます。本来の月が違う場合は「元の月」も選ぶと、本人のマイページに「○月分」と出ます。登録した分は、対象月の集計ダッシュボードの「特殊申請」列と、CSV出力・本人のマイページに出ます。"
        >
          <AdjustmentForm
            key={prefill?.sourceId ?? "blank"}
            employees={employees}
            monthOptions={monthOptions}
            defaultMonth={defaultMonth}
            defaultEmployee={defaultEmployee}
            prefill={prefill}
            onClearPrefill={() => setPrefill(null)}
            onRegistered={(message) => {
              setDoneMessage(message);
              setPrefill(null);
            }}
          />
        </Card>
      </div>
    </>
  );
}
