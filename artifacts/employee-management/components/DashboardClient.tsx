"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card, Chip, GhostButton, IconCopyButton, Modal, PrimaryButton, Select, Textarea } from "@/components/ui";
import type { EmployeeAggregation, EmployeeStatus } from "@/lib/business/aggregation";
import { buildMonthOptions, formatMonthLabel as monthLabel } from "@/lib/months";

const STATUS_META: Record<EmployeeStatus, { label: string; variant: "ok" | "info" | "warn" | "danger" | "neutral" }> = {
  ok: { label: "正常", variant: "ok" },
  pass: { label: "定期券", variant: "info" },
  holiday: { label: "休日出勤 要確認", variant: "danger" },
  duplicate: { label: "日付重複", variant: "warn" },
  heatMismatch: { label: "熱中症 不整合", variant: "danger" },
  pending: { label: "未提出", variant: "neutral" },
  confirmed: { label: "確認済み", variant: "ok" },
};

function fmt(v: number | null): string {
  if (v === null) return "—";
  return v < 0 ? `−¥${Math.abs(v).toLocaleString()}` : `¥${v.toLocaleString()}`;
}

type Filter = "all" | "attention" | "pending";

const COLUMNS: { key: keyof EmployeeAggregation; label: string; copy: boolean }[] = [
  { key: "no", label: "社員番号", copy: true },
  { key: "name", label: "氏名", copy: true },
  { key: "commute", label: "通勤交通費", copy: true },
  { key: "trip", label: "外出交通費", copy: true },
  { key: "heat", label: "熱中症アラート", copy: true },
  { key: "outingTotal", label: "外出交通費合計", copy: true },
  { key: "adjust", label: "特殊申請", copy: true },
  { key: "status", label: "状態", copy: false },
  { key: "specialNote", label: "特記事項", copy: true },
];

export function DashboardClient({
  month,
  currentMonth,
  initialRows,
}: {
  month: string;
  currentMonth: string;
  initialRows: EmployeeAggregation[];
}) {
  const monthOptions = buildMonthOptions({ monthsBack: 24, monthsAhead: 1, include: [month, currentMonth] });
  const [rows, setRows] = useState(initialRows);
  const [filter, setFilter] = useState<Filter>("all");
  const [toast, setToast] = useState<string | null>(null);

  const [noteTarget, setNoteTarget] = useState<EmployeeAggregation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [exportOpen, setExportOpen] = useState(false);

  const total = rows.length;
  const submitted = rows.filter((r) => r.status !== "pending").length;

  const visibleRows = useMemo(() => {
    if (filter === "attention") {
      return rows.filter((r) => r.status === "holiday" || r.status === "duplicate" || r.status === "heatMismatch");
    }
    if (filter === "pending") {
      return rows.filter((r) => r.status === "pending");
    }
    return rows;
  }, [rows, filter]);

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 2600);
  }

  function rawValue(r: EmployeeAggregation, key: keyof EmployeeAggregation): string {
    const v = r[key];
    return v === null || v === undefined ? "" : String(v);
  }

  async function copyColumn(key: keyof EmployeeAggregation, label: string) {
    const text = rows.map((r) => rawValue(r, key)).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast(`「${label}」列を社員${rows.length}名分コピーしました(未提出は空欄)`);
    } catch {
      showToast("コピーに失敗しました");
    }
  }

  function buildExportTSV(): string {
    const header = ["社員番号", "氏名", "通勤交通費", "外出交通費", "熱中症アラート", "外出交通費合計", "特殊申請", "特記事項"];
    const body = rows.map((r) => [
      r.no,
      r.name,
      rawValue(r, "commute"),
      rawValue(r, "trip"),
      rawValue(r, "heat"),
      rawValue(r, "outingTotal"),
      rawValue(r, "adjust"),
      r.specialNote,
    ]);
    return [header, ...body].map((r) => r.join("\t")).join("\n");
  }

  async function copyExport() {
    try {
      await navigator.clipboard.writeText(buildExportTSV());
      showToast(`社員リスト(${rows.length}名分)をコピーしました`);
    } catch {
      showToast("コピーに失敗しました");
    }
  }

  function openNoteModal(row: EmployeeAggregation) {
    setNoteTarget(row);
    setNoteDraft(row.specialNote);
  }

  async function saveNote(content: string) {
    if (!noteTarget) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/admin/special-notes/${encodeURIComponent(noteTarget.no)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, month }),
      });
      if (!res.ok) {
        showToast("特記事項の保存に失敗しました");
        return;
      }
      setRows(rows.map((r) => (r.no === noteTarget.no ? { ...r, specialNote: content, specialNoteSince: month } : r)));
      showToast(content ? "特記事項を保存しました" : `${monthLabel(month)}から先の特記事項を消しました`);
      setNoteTarget(null);
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="DASHBOARD"
        title={`${monthLabel(month)} 集計状況`}
        subtitle="色分けで要確認の申請者が一目で分かります。"
      />

      <Card>
        <form method="get" className="mb-4 flex flex-wrap items-center gap-2.5">
          <span className="text-[14px] font-semibold text-[var(--ink-muted)]">表示する月</span>
          <Select name="month" defaultValue={month} className="!w-[260px]">
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
                {o.value === currentMonth ? "（受付中の月）" : ""}
              </option>
            ))}
          </Select>
          <GhostButton type="submit" className="!px-3 !py-1.5 text-[14px]">
            切り替える
          </GhostButton>
          {month !== currentMonth && (
            <span className="text-[13px] text-[var(--warn-ink)]">
              受付中の月とは別の月を表示中です（退職扱いの人も、この月に申請があれば表示されます）
            </span>
          )}
        </form>
        <p className="mb-3 text-[14px] text-[var(--ink-muted)]">
          社員{total}名中 {submitted}名 提出済み({total - submitted}名 未提出)
        </p>
        <p className="mb-4 text-[14px] text-[var(--ink-muted)]">
          緑=正常・確認済み、青=定期券、赤=休日出勤または熱中症不整合、黄=片道と往復の日付重複。並び順は社員番号順です。「外出交通費合計」は、外出と熱中症アラートの合計です。
        </p>

        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <PrimaryButton type="button" onClick={() => setExportOpen(true)}>
            社員リスト形式でエクスポート
          </PrimaryButton>
          <span className="text-[14px] text-[var(--ink-muted)]">
            絞り込みに関わらず、未提出の方も含めた社員全員分(社員番号順)を出力します。
          </span>
        </div>

        <div className="mb-3.5 flex flex-wrap gap-2">
          {(["all", "attention", "pending"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3.5 py-1.5 text-[14px] font-semibold ${
                filter === f
                  ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]"
                  : "border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink-muted)]"
              }`}
            >
              {f === "all" ? "すべて" : f === "attention" ? "要確認のみ" : "未提出のみ"}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr>
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className="border-b border-[var(--line)] px-1 pb-2.5 text-left align-bottom text-[12.5px] font-bold uppercase text-[var(--ink-faint)]"
                  >
                    <span className="flex items-center gap-1 whitespace-nowrap">
                      {col.label}
                      {col.copy && (
                        <IconCopyButton
                          title={`この列を社員全員分コピー`}
                          onClick={() => copyColumn(col.key, col.label)}
                        />
                      )}
                    </span>
                    {col.key === "outingTotal" && (
                      <span className="block whitespace-nowrap text-[11.5px] font-normal">外出＋熱中症</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => {
                const meta = STATUS_META[r.status];
                return (
                  <tr key={r.no} className="border-b border-[var(--line)] last:border-none">
                    <td className="px-1 py-2.5">{r.no}</td>
                    <td className="whitespace-nowrap px-1 py-2.5">
                      {r.name}
                      {r.retired && <span className="ml-1.5 text-[12px] text-[var(--ink-faint)]">（退職扱い）</span>}
                    </td>
                    <td className="px-1 py-2.5 text-right tabular-nums">{fmt(r.commute)}</td>
                    <td className="px-1 py-2.5 text-right tabular-nums">{fmt(r.trip)}</td>
                    <td className="px-1 py-2.5 text-right tabular-nums">{fmt(r.heat)}</td>
                    <td className="px-1 py-2.5 text-right font-bold tabular-nums">{fmt(r.outingTotal)}</td>
                    <td
                      className={`px-1 py-2.5 text-right tabular-nums ${
                        r.adjust !== null && r.adjust < 0 ? "text-[var(--danger-ink)]" : ""
                      }`}
                    >
                      {fmt(r.adjust)}
                    </td>
                    <td className="px-1 py-2.5">
                      <Chip variant={meta.variant}>{meta.label}</Chip>
                    </td>
                    <td className="px-1 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Chip variant={r.specialNote ? "info" : "neutral"}>
                          {r.specialNote ? "特記あり" : "なし"}
                        </Chip>
                        <GhostButton type="button" className="!px-2 !py-1 text-[13px]" onClick={() => openNoteModal(r)}>
                          編集
                        </GhostButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(noteTarget)}
        onClose={() => setNoteTarget(null)}
        title="特記事項の編集"
        hint={noteTarget ? `${noteTarget.name}(${noteTarget.no})・${monthLabel(month)}から、消すまで出ます` : undefined}
      >
        <Textarea
          className="mb-4 min-h-[110px]"
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="例：規定の上限を超過しても特例で承認済み"
        />
        <p className="mb-2 text-[14px] text-[var(--ink-muted)]">書き直しても消しても、前の月の内容は変わりません。</p>
        {noteTarget?.specialNote && noteTarget.specialNoteSince !== month && (
          <p className="mb-4 text-[14px] text-[var(--ink-muted)]">
            {monthLabel(noteTarget.specialNoteSince)}に書いた内容が続いています。
          </p>
        )}
        <div className="flex justify-end gap-2.5">
          <GhostButton type="button" onClick={() => setNoteTarget(null)}>
            キャンセル
          </GhostButton>
          {noteTarget?.specialNote && (
            <GhostButton type="button" onClick={() => saveNote("")} disabled={savingNote}>
              この月から消す
            </GhostButton>
          )}
          <PrimaryButton type="button" onClick={() => saveNote(noteDraft.trim())} disabled={savingNote}>
            {savingNote ? "保存中…" : "保存する"}
          </PrimaryButton>
        </div>
      </Modal>

      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="社員リスト形式でエクスポート"
        hint="タブ区切り(TSV)形式です。承認者が管理するシートにそのまま貼り付けられます。未提出の方は空欄になります。"
        maxWidthClass="max-w-[660px]"
      >
        <Textarea readOnly value={buildExportTSV()} className="mb-4 min-h-[280px] font-mono text-[13px] tabular-nums" />
        <div className="flex flex-wrap justify-end gap-2.5">
          <GhostButton type="button" onClick={() => setExportOpen(false)}>
            閉じる
          </GhostButton>
          <a href={`/api/admin/dashboard/export?month=${month}&format=csv`}>
            <GhostButton type="button">CSVをダウンロード</GhostButton>
          </a>
          <PrimaryButton type="button" onClick={copyExport}>
            クリップボードにコピー
          </PrimaryButton>
        </div>
      </Modal>

      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] rounded-[10px] bg-[var(--ink)] px-4 py-3 text-[14.5px] font-semibold text-[var(--bg)] shadow-xl">
          {toast}
        </div>
      )}
    </>
  );
}
