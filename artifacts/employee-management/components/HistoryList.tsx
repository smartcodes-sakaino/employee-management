"use client";

import { Chip, GhostButton } from "@/components/ui";
import type { HistoryEntry } from "@/lib/business/history";
import { formatMonthLabel } from "@/lib/months";

const KIND_LABEL: Record<HistoryEntry["kind"], string> = {
  commute: "通勤",
  irregular: "イレギュラー申請",
  trip: "外出",
  heat: "熱中症アラート",
  adjust: "管理部特殊申請",
};

const KIND_VARIANT: Record<HistoryEntry["kind"], "info" | "ok" | "warn" | "neutral" | "danger"> = {
  commute: "info",
  irregular: "warn",
  trip: "ok",
  heat: "neutral",
  adjust: "danger",
};

function formatDateTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * 申請履歴の一覧。月ごとにまとめ、1件ずつ開くと明細が見える。
 * employeeNames を渡すと社員名の列を出し、onCancel/onRestore を渡すと取り消しボタンを出す（管理者用）。
 */
export function HistoryList({
  entries,
  employeeNames,
  busyId,
  onCancel,
  onRestore,
}: {
  entries: HistoryEntry[];
  employeeNames?: Record<string, string>;
  busyId?: string | null;
  onCancel?: (entry: HistoryEntry) => void;
  onRestore?: (entry: HistoryEntry) => void;
}) {
  if (entries.length === 0) {
    return <p className="text-[14.5px] text-[var(--ink-muted)]">該当する申請はありません。</p>;
  }

  const months = [...new Set(entries.map((e) => e.month))];

  return (
    <div className="flex flex-col gap-5">
      {months.map((month) => {
        const items = entries.filter((e) => e.month === month);
        const total = items.reduce((sum, e) => sum + (e.cancelled ? 0 : e.amount ?? 0), 0);
        return (
          <section key={month}>
            <div className="mb-2 flex items-baseline justify-between border-b border-[var(--line)] pb-1.5">
              <h3 className="text-[15.5px] font-bold text-[var(--ink)]">{formatMonthLabel(month)}</h3>
              <span className="text-[14px] text-[var(--ink-muted)]">
                {items.length}件／合計 {total.toLocaleString("ja-JP")}円（取り消し分を除く）
              </span>
            </div>
            <ul className="flex flex-col gap-1.5">
              {items.map((e) => (
                <li
                  key={`${e.kind}-${e.id}`}
                  className={`rounded-[10px] border border-[var(--line)] ${e.cancelled ? "opacity-60" : ""}`}
                >
                  <details>
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2.5 px-3 py-2.5 text-[14.5px]">
                      <Chip variant={KIND_VARIANT[e.kind]}>{KIND_LABEL[e.kind]}</Chip>
                      {employeeNames && (
                        <span className="font-semibold text-[var(--ink)]">
                          {employeeNames[e.employeeNo] ?? (e.employeeNo || "（社員番号なし）")}
                        </span>
                      )}
                      <span className={`flex-1 text-[var(--ink)] ${e.cancelled ? "line-through" : ""}`}>{e.summary}</span>
                      {e.cancelled && <Chip variant="danger">取り消し済み</Chip>}
                      <span className="font-bold text-[var(--ink)]">
                        {e.amount === null ? "-" : `${e.amount < 0 ? "−" : ""}${Math.abs(e.amount).toLocaleString("ja-JP")}円`}
                      </span>
                      {e.submittedAt && (
                        <span className="text-[12.5px] text-[var(--ink-faint)]">{formatDateTime(e.submittedAt)} {e.kind === "adjust" ? "登録" : "送信"}</span>
                      )}
                    </summary>
                    <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-3 py-2.5">
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
                        {e.details.map((d) => (
                          <div key={d.label} className="contents">
                            <dt className="font-semibold text-[var(--ink-muted)]">{d.label}</dt>
                            <dd className="text-[var(--ink)]">{d.value}</dd>
                          </div>
                        ))}
                        {e.cancelled && (
                          <div className="contents">
                            <dt className="font-semibold text-[var(--danger-ink)]">取り消し</dt>
                            <dd className="text-[var(--danger-ink)]">
                              {formatDateTime(e.cancelled.at)}
                              {e.cancelled.reason ? `／理由：${e.cancelled.reason}` : ""}
                            </dd>
                          </div>
                        )}
                      </dl>
                      {(onCancel || onRestore) && (
                        <div className="mt-2.5 flex justify-end">
                          {e.cancelled
                            ? onRestore && (
                                <GhostButton
                                  type="button"
                                  className="!px-2.5 !py-1 text-[13px]"
                                  disabled={busyId === e.id}
                                  onClick={() => onRestore(e)}
                                >
                                  取り消しを戻す
                                </GhostButton>
                              )
                            : onCancel && (
                                <GhostButton
                                  type="button"
                                  className="!px-2.5 !py-1 text-[13px]"
                                  disabled={busyId === e.id}
                                  onClick={() => onCancel(e)}
                                >
                                  この申請を取り消す
                                </GhostButton>
                              )}
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
