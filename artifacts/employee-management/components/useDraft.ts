"use client";

import { useEffect, useRef, useState } from "react";

type DraftType = "commute" | "trip" | "heat";

function formatSavedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * 申請フォームの下書き保存。画面を開いたときに今月の下書きがあれば restore で入力欄に戻し、
 * save() で今の入力内容（snapshot() の戻り値）をサーバーに保存する。
 * 送信が成功したら、サーバー側で下書きを消す（各申請APIの中で消している）。
 */
export function useDraft<T extends object>({
  type,
  enabled,
  snapshot,
  restore,
}: {
  type: DraftType;
  enabled: boolean;
  snapshot: () => T;
  restore: (data: T) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [draftMessage, setDraftMessage] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  // 読み込みが終わった時点の最新の restore を呼ぶため、描画のたびに差し替えておく
  const restoreRef = useRef(restore);
  useEffect(() => {
    restoreRef.current = restore;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/drafts?type=${type}`);
        if (!res.ok) return;
        const data = (await res.json()) as { draft: { data: T; updatedAt: string } | null };
        if (cancelled || !data.draft) return;
        restoreRef.current(data.draft.data);
        setDraftMessage(`${formatSavedAt(data.draft.updatedAt)} に保存した下書きを読み込みました`);
      } catch {
        // 下書きが読めなくても入力はできるので、何もしない
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [type, enabled]);

  async function save() {
    setSaving(true);
    setDraftError(null);
    setDraftMessage(null);
    try {
      const res = await fetch("/api/drafts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, data: snapshot() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDraftError(data.error ?? "下書きの保存に失敗しました");
        return;
      }
      setDraftMessage(`${formatSavedAt(data.updatedAt)} に下書きを保存しました`);
    } catch {
      setDraftError("下書きの保存に失敗しました。時間をおいて再度お試しください。");
    } finally {
      setSaving(false);
    }
  }

  return { save, saving, draftMessage, draftError };
}
