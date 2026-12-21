"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { HistoryList } from "@/components/HistoryList";
import type { HistoryEntry } from "@/lib/business/history";

/** 管理者の申請ログ：一覧に取り消し・取り消しを戻す操作を付ける */
export function LogsClient({
  entries,
  employeeNames,
}: {
  entries: HistoryEntry[];
  employeeNames: Record<string, string>;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 2600);
  }

  async function handleCancel(e: HistoryEntry) {
    const name = employeeNames[e.employeeNo] ?? e.employeeNo;
    const reason = window.prompt(
      `${name}さんの申請「${e.summary}」を取り消します。\n取り消した申請は集計から外れ、通勤申請なら本人が出し直せます。\n理由（任意）を入力してください。`,
      ""
    );
    if (reason === null) return;
    setBusyId(e.id);
    try {
      const res = await fetch(`/api/admin/applications/${encodeURIComponent(e.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? "取り消しに失敗しました");
        return;
      }
      showToast("申請を取り消しました");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestore(e: HistoryEntry) {
    if (!window.confirm(`申請「${e.summary}」の取り消しを戻します。よろしいですか？`)) return;
    setBusyId(e.id);
    try {
      const res = await fetch(`/api/admin/applications/${encodeURIComponent(e.id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? "戻せませんでした");
        return;
      }
      showToast("取り消しを戻しました");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <HistoryList
        entries={entries}
        employeeNames={employeeNames}
        busyId={busyId}
        onCancel={handleCancel}
        onRestore={handleRestore}
      />
      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] rounded-[10px] bg-[var(--ink)] px-4 py-3 text-[14.5px] font-semibold text-[var(--bg)] shadow-xl">
          {toast}
        </div>
      )}
    </>
  );
}
