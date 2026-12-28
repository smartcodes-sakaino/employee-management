"use client";

import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card, Chip, GhostButton, Modal, PrimaryButton, TextInput, Textarea } from "@/components/ui";
import type { MailQueueItem } from "@/lib/business/mailQueue";
import { formatMonthLabel } from "@/lib/months";

const STATUS_META: Record<string, { label: string; variant: "danger" | "warn" }> = {
  holiday: { label: "休日出勤 要確認", variant: "danger" },
  duplicate: { label: "日付重複", variant: "warn" },
  heatMismatch: { label: "熱中症 不整合", variant: "danger" },
};

function keyOf(item: Pick<MailQueueItem, "no" | "type">): string {
  return `${item.no}:${item.type}`;
}

function formatAt(iso: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MailClient({ month, initialQueue }: { month: string; initialQueue: MailQueueItem[] }) {
  const [queue, setQueue] = useState(initialQueue);
  const [target, setTarget] = useState<MailQueueItem | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [showConfirmed, setShowConfirmed] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 2600);
  }

  function openModal(item: MailQueueItem) {
    setTarget(item);
    setSubject(item.subject);
    setBody(item.body);
  }

  async function handleSend() {
    if (!target) return;
    setSending(true);
    try {
      const res = await fetch(`/api/admin/mail-queue/${encodeURIComponent(target.no)}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, body, type: target.type }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(data?.error ?? "送信に失敗しました");
        return;
      }
      const now = new Date().toISOString();
      setQueue((prev) =>
        prev.map((q) => (keyOf(q) === keyOf(target) ? { ...q, sentAt: now, sentCount: q.sentCount + 1 } : q))
      );
      setTarget(null);
      showToast("メールを送信しました");
    } catch {
      showToast("送信に失敗しました");
    } finally {
      setSending(false);
    }
  }

  async function setConfirmed(item: MailQueueItem, confirmed: boolean) {
    setSavingKey(keyOf(item));
    try {
      const res = await fetch(`/api/admin/mail-queue/${encodeURIComponent(item.no)}/confirm`, {
        method: confirmed ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, type: item.type, detail: item.detail }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        showToast(data?.error ?? "保存に失敗しました");
        return;
      }
      setQueue((prev) =>
        prev.map((q) =>
          keyOf(q) === keyOf(item)
            ? { ...q, confirmed, confirmedAt: confirmed ? new Date().toISOString() : "" }
            : q
        )
      );
      showToast(confirmed ? `${item.name}さんを確認済みにしました` : `${item.name}さんを要確認に戻しました`);
    } catch {
      showToast("保存に失敗しました");
    } finally {
      setSavingKey(null);
    }
  }

  const openItems = queue.filter((q) => !q.confirmed);
  const confirmedItems = queue.filter((q) => q.confirmed);

  return (
    <>
      <PageHeader
        eyebrow="NOTIFY"
        title="エラーメール送信"
        subtitle={`${formatMonthLabel(month)}の要確認の申請者に、1人ずつ内容を確認して送信します。`}
      />

      <Card
        title="要確認の申請者"
        hint="文面は送信前に編集できます。確かめ終わったら「確認済みにする」を押すと、この一覧から消えます。日付重複だけは、出し直しが必要です。"
      >
        {openItems.length === 0 ? (
          <p className="text-[14.5px] text-[var(--ink-muted)]">現在、要確認の申請者はいません。</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {openItems.map((item) => {
              const meta = STATUS_META[item.type];
              const sent = item.sentCount > 0;
              return (
                <div
                  key={keyOf(item)}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--line)] bg-[var(--surface-2)] p-4"
                >
                  <div>
                    <div className="mb-1 flex flex-wrap items-center gap-2.5">
                      <strong className="text-[15.5px] text-[var(--ink)]">{item.name}</strong>
                      {meta && <Chip variant={meta.variant}>{meta.label}</Chip>}
                      {sent && <Chip variant="info">送信済み</Chip>}
                    </div>
                    <p className="text-[14px] text-[var(--ink-muted)]">
                      {item.detail}
                      {sent &&
                        `　／　最後の送信：${formatAt(item.sentAt)}${item.sentCount > 1 ? `（${item.sentCount}回目）` : ""}`}
                    </p>
                    {!item.confirmable && (
                      <p className="mt-1 text-[14px] font-semibold text-[var(--warn-ink)]">
                        通勤の金額が出ていません。「申請ログ」で取り消し、出し直してもらうと、この一覧から消えます。
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {sent ? (
                      <GhostButton type="button" onClick={() => openModal(item)}>
                        再送信
                      </GhostButton>
                    ) : (
                      <PrimaryButton type="button" onClick={() => openModal(item)}>
                        メール送信
                      </PrimaryButton>
                    )}
                    {item.confirmable && (
                      <GhostButton
                        type="button"
                        disabled={savingKey === keyOf(item)}
                        onClick={() => setConfirmed(item, true)}
                      >
                        確認済みにする
                      </GhostButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {confirmedItems.length > 0 && (
          <div className="mt-5 border-t border-[var(--line)] pt-4">
            <GhostButton
              type="button"
              className="!px-3.5 !py-1.5 text-[14px]"
              aria-expanded={showConfirmed}
              onClick={() => setShowConfirmed((v) => !v)}
            >
              {showConfirmed ? "確認済みを隠す" : `確認済みを見る（${confirmedItems.length}件）`}
            </GhostButton>
            {showConfirmed && (
              <ul className="mt-3 flex flex-col gap-2">
                {confirmedItems.map((item) => (
                  <li
                    key={keyOf(item)}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--line)] px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 text-[14px] text-[var(--ink-muted)]">
                      <strong className="text-[15px] text-[var(--ink)]">{item.name}</strong>
                      <Chip variant="ok">確認済み</Chip>
                      <span>
                        {STATUS_META[item.type]?.label}　{item.detail}　／　確認：{formatAt(item.confirmedAt)}
                      </span>
                    </div>
                    <GhostButton
                      type="button"
                      className="!px-3 !py-1.5 text-[13px]"
                      disabled={savingKey === keyOf(item)}
                      onClick={() => setConfirmed(item, false)}
                    >
                      要確認に戻す
                    </GhostButton>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Modal open={Boolean(target)} onClose={() => setTarget(null)} title="メール送信内容の確認" hint="送信前に文面を編集できます。">
        <div className="mb-3 flex flex-col gap-1.5">
          <label className="text-[14px] font-semibold text-[var(--ink-muted)]">宛先</label>
          <TextInput readOnly value={target ? `${target.name} 様` : ""} />
        </div>
        <div className="mb-3 flex flex-col gap-1.5">
          <label className="text-[14px] font-semibold text-[var(--ink-muted)]">件名</label>
          <TextInput value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="mb-4 flex flex-col gap-1.5">
          <label className="text-[14px] font-semibold text-[var(--ink-muted)]">本文</label>
          <Textarea className="min-h-[150px]" value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <div className="flex justify-end gap-2.5">
          <GhostButton type="button" onClick={() => setTarget(null)}>
            キャンセル
          </GhostButton>
          <PrimaryButton type="button" onClick={handleSend} disabled={sending}>
            {sending ? "送信中…" : "送信する"}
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
