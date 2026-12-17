"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner, Field, FieldRow, PrimaryButton, Select, TextInput } from "@/components/ui";
import type { MonthOption } from "@/lib/months";

const CATEGORIES = ["通勤", "外出", "熱中症アラート", "その他"];

/** イレギュラー申請から移したときの初期値 */
export type AdjustmentPrefill = {
  sourceId: string;
  employeeNo: string;
  originMonth: string;
  category: string;
  amount: number;
  reason: string;
  /** フォームの上に出す「何から移したか」の説明 */
  label: string;
};

const monthLabel = (m: string) => `${m.slice(0, 4)}年${Number(m.slice(5, 7))}月`;

/**
 * 管理部特殊申請の登録フォーム。翌月に回す分・払いすぎの減額（マイナス）などを入れる。
 * 登録した分は、対象月の集計ダッシュボードの「特殊申請」列と、本人のマイページに出る。
 */
export function AdjustmentForm({
  employees,
  monthOptions,
  defaultMonth,
  defaultEmployee,
  prefill = null,
  onClearPrefill,
  onRegistered,
}: {
  employees: { no: string; name: string; retired: boolean }[];
  monthOptions: MonthOption[];
  defaultMonth: string;
  defaultEmployee: string;
  prefill?: AdjustmentPrefill | null;
  onClearPrefill?: () => void;
  /** 登録できたときに呼ぶ（親がメッセージを出し、移した値を消すため） */
  onRegistered?: (message: string) => void;
}) {
  const router = useRouter();
  const [employeeNo, setEmployeeNo] = useState(prefill?.employeeNo ?? defaultEmployee);
  const [month, setMonth] = useState(defaultMonth);
  const [category, setCategory] = useState(prefill?.category ?? CATEGORIES[0]);
  const [originMonth, setOriginMonth] = useState(prefill?.originMonth ?? "");
  const [sign, setSign] = useState<"plus" | "minus">("plus");
  const [amount, setAmount] = useState(prefill ? String(Math.abs(prefill.amount)) : "");
  const [reason, setReason] = useState(prefill?.reason ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const amountNumber = Number(amount);
  const signedAmount = sign === "minus" ? -Math.abs(amountNumber) : Math.abs(amountNumber);
  const ready = employeeNo && Number.isInteger(amountNumber) && amountNumber > 0 && reason.trim();

  async function submit() {
    const name = employees.find((e) => e.no === employeeNo)?.name ?? employeeNo;
    const label = `${signedAmount < 0 ? "−" : "＋"}${Math.abs(signedAmount).toLocaleString("ja-JP")}円`;
    const origin = originMonth && originMonth !== month ? `（${monthLabel(originMonth)}分）` : "";
    if (!window.confirm(`${name}さんの${monthLabel(month)}の集計に、${category} ${label}${origin} を登録します。よろしいですか？`)) return;
    setSaving(true);
    setError(null);
    setDone(null);
    try {
      const res = await fetch("/api/admin/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeNo,
          month,
          category,
          amount: signedAmount,
          reason,
          originMonth,
          sourceId: prefill?.sourceId ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "登録に失敗しました");
        return;
      }
      const message = `${name}さんの特殊申請（${label}）を${monthLabel(month)}の集計に登録しました`;
      router.refresh();
      if (onRegistered) {
        onRegistered(message);
        return;
      }
      setDone(message);
      setAmount("");
      setReason("");
    } catch {
      setError("登録に失敗しました。時間をおいて再度お試しください。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {error && <Banner variant="danger">{error}</Banner>}
      {done && <Banner variant="ok">{done}</Banner>}
      {prefill && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[6px] bg-[var(--surface-2)] px-3 py-2 text-[12.5px] text-[var(--ink-muted)]">
          <span className="flex-1">
            {prefill.label} から移しました。対象月（どの月の集計に入れるか）を確かめて登録してください。
          </span>
          {onClearPrefill && (
            <button type="button" className="font-semibold underline" onClick={onClearPrefill}>
              移すのをやめる
            </button>
          )}
        </div>
      )}
      <FieldRow>
        <Field label="社員">
          <Select value={employeeNo} onChange={(e) => setEmployeeNo(e.target.value)}>
            <option value="">選んでください</option>
            {employees.map((e) => (
              <option key={e.no} value={e.no}>
                {e.no} {e.name}
                {e.retired ? "（退職扱い）" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="対象月（どの月の集計・支給に入れるか）">
          <Select value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="元の月（本来はいつの分か・任意）">
          <Select value={originMonth} onChange={(e) => setOriginMonth(e.target.value)}>
            <option value="">対象月と同じ</option>
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}分
              </option>
            ))}
          </Select>
        </Field>
        <Field label="区分">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="支給／減額">
          <Select value={sign} onChange={(e) => setSign(e.target.value as "plus" | "minus")}>
            <option value="plus">＋ 支給する（翌月に回した分・払い漏れ）</option>
            <option value="minus">− 減額する（払いすぎの調整）</option>
          </Select>
        </Field>
        <Field label={`金額（円）${amountNumber > 0 ? `→ ${signedAmount < 0 ? "−" : "＋"}${Math.abs(signedAmount).toLocaleString("ja-JP")}円で登録` : ""}`}>
          <TextInput
            type="number"
            min={1}
            placeholder="例：420"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="理由">
          <TextInput
            placeholder="例：11月分の申請が締切後だったため12月に支給／11月の定期代を二重に支給したため減額"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </FieldRow>
      <div className="mt-3 flex justify-end">
        <PrimaryButton type="button" onClick={submit} disabled={!ready || saving}>
          {saving ? "登録中…" : "特殊申請を登録する"}
        </PrimaryButton>
      </div>
    </>
  );
}
