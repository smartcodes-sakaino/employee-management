"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner, Field, FieldRow, PrimaryButton, Select, TextInput } from "@/components/ui";
import type { MonthOption } from "@/lib/months";

const CATEGORIES = ["通勤", "外出", "熱中症アラート", "その他"];

/**
 * 調整（イレギュラー）の登録フォーム。払いすぎはマイナスで入れる。
 * 登録した調整は、その月の集計ダッシュボードの「調整」列と、本人のマイページに出る。
 */
export function AdjustmentForm({
  employees,
  monthOptions,
  defaultMonth,
  defaultEmployee,
}: {
  employees: { no: string; name: string; retired: boolean }[];
  monthOptions: MonthOption[];
  defaultMonth: string;
  defaultEmployee: string;
}) {
  const router = useRouter();
  const [employeeNo, setEmployeeNo] = useState(defaultEmployee);
  const [month, setMonth] = useState(defaultMonth);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [sign, setSign] = useState<"plus" | "minus">("minus");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const amountNumber = Number(amount);
  const signedAmount = sign === "minus" ? -Math.abs(amountNumber) : Math.abs(amountNumber);
  const ready = employeeNo && Number.isInteger(amountNumber) && amountNumber > 0 && reason.trim();

  async function submit() {
    const name = employees.find((e) => e.no === employeeNo)?.name ?? employeeNo;
    const label = `${signedAmount < 0 ? "−" : "＋"}${Math.abs(signedAmount).toLocaleString("ja-JP")}円`;
    if (!window.confirm(`${name}さんの${month}分に、${category}の調整 ${label} を登録します。よろしいですか？`)) return;
    setSaving(true);
    setError(null);
    setDone(null);
    try {
      const res = await fetch("/api/admin/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeNo, month, category, amount: signedAmount, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "登録に失敗しました");
        return;
      }
      setDone(`${name}さんの調整（${label}）を登録しました`);
      setAmount("");
      setReason("");
      router.refresh();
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
        <Field label="対象月（どの月の集計に入れるか）">
          <Select value={month} onChange={(e) => setMonth(e.target.value)}>
            {monthOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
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
        <Field label="払いすぎ／払い漏れ">
          <Select value={sign} onChange={(e) => setSign(e.target.value as "plus" | "minus")}>
            <option value="minus">− 払いすぎ（差し引く）</option>
            <option value="plus">＋ 払い漏れ（足す）</option>
          </Select>
        </Field>
        <Field label={`金額（円）${amountNumber > 0 ? `→ ${signedAmount.toLocaleString("ja-JP")}円で登録` : ""}`}>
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
            placeholder="例：11月分の定期代を二重に支給したため"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
      </FieldRow>
      <div className="mt-3 flex justify-end">
        <PrimaryButton type="button" onClick={submit} disabled={!ready || saving}>
          {saving ? "登録中…" : "調整を登録する"}
        </PrimaryButton>
      </div>
    </>
  );
}
