"use client";

import { useState, type ChangeEvent } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Banner, Card, Chip, Field, FieldRow, GhostButton, Modal, PrimaryButton, Select, TextInput } from "@/components/ui";
import { decodeCsvBytes } from "@/lib/csv";
import { parseEmployeeCsv, type EmployeeCsvRow } from "@/lib/employeeCsv";

type EmployeeRow = {
  社員番号: string;
  社員コード: string;
  氏名: string;
  メールアドレス: string;
  ロール: string;
  退職日: string;
};

type ImportPlan = {
  added: EmployeeCsvRow[];
  updated: { before: EmployeeRow; after: EmployeeCsvRow }[];
  reactivated: EmployeeRow[];
  deactivated: EmployeeRow[];
  keptSelf: EmployeeRow | null;
  unchangedCount: number;
  errors: string[];
};

const EMPTY_FORM: EmployeeCsvRow = { 社員番号: "", 社員コード: "", 氏名: "", メールアドレス: "" };

const thClass =
  "border-b border-[var(--line)] px-2.5 pb-2.5 text-left text-[11.5px] font-bold uppercase tracking-[0.03em] text-[var(--ink-faint)]";

function PlanList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mb-3">
      <p className="mb-1 text-[13px] font-bold text-[var(--ink)]">
        {title}（{items.length}人）
      </p>
      <ul className="max-h-[140px] overflow-y-auto rounded-[6px] bg-[var(--surface-2)] px-3 py-2 text-[12.5px] text-[var(--ink-muted)]">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function EmployeesClient({
  initialEmployees,
  currentEmployeeNo,
}: {
  initialEmployees: EmployeeRow[];
  currentEmployeeNo: string;
}) {
  const [employees, setEmployees] = useState(initialEmployees);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // CSV取り込み
  const [csvRows, setCsvRows] = useState<EmployeeCsvRow[] | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [importing, setImporting] = useState(false);

  // 個別登録
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<EmployeeCsvRow>(EMPTY_FORM);
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 2600);
  }

  async function changeRole(employeeNo: string, role: string) {
    const prev = employees;
    setEmployees(employees.map((e) => (e.社員番号 === employeeNo ? { ...e, ロール: role } : e)));
    setSavingId(employeeNo);
    try {
      const res = await fetch(`/api/admin/employees/${encodeURIComponent(employeeNo)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEmployees(prev);
        showToast(data.error ?? "更新に失敗しました");
        return;
      }
      showToast("権限を更新しました");
    } finally {
      setSavingId(null);
    }
  }

  async function changeActive(e: EmployeeRow, active: boolean) {
    const label = active ? "在籍に戻します" : "退職扱いにします";
    if (!window.confirm(`${e.氏名}（${e.社員番号}）を${label}。よろしいですか？`)) return;
    setSavingId(e.社員番号);
    try {
      const res = await fetch(`/api/admin/employees/${encodeURIComponent(e.社員番号)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? "更新に失敗しました");
        return;
      }
      setEmployees(data.employees);
      showToast(active ? "在籍に戻しました" : "退職扱いにしました");
    } finally {
      setSavingId(null);
    }
  }

  async function handleCsvFile(ev: ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    setCsvError(null);
    setPlan(null);
    setCsvRows(null);
    if (!file) return;

    const parsed = parseEmployeeCsv(decodeCsvBytes(await file.arrayBuffer()));
    if (!parsed.ok) {
      setCsvError(parsed.error);
      return;
    }
    setCsvRows(parsed.rows);
    setImporting(true);
    try {
      const res = await fetch("/api/admin/employees/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", rows: parsed.rows }),
      });
      const data = await res.json();
      if (!res.ok && !data.plan) {
        setCsvError(data.error ?? "CSVの確認に失敗しました");
        return;
      }
      setPlan(data.plan);
    } catch {
      setCsvError("CSVの確認に失敗しました。時間をおいて再度お試しください。");
    } finally {
      setImporting(false);
    }
  }

  async function applyCsv() {
    if (!csvRows) return;
    setImporting(true);
    try {
      const res = await fetch("/api/admin/employees/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "apply", rows: csvRows }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.plan) setPlan(data.plan);
        else setCsvError(data.error ?? "取り込みに失敗しました");
        return;
      }
      setEmployees(data.employees);
      setPlan(null);
      setCsvRows(null);
      showToast("社員リストを取り込みました");
    } catch {
      setCsvError("取り込みに失敗しました。時間をおいて再度お試しください。");
    } finally {
      setImporting(false);
    }
  }

  async function submitAdd() {
    setAdding(true);
    setAddError(null);
    try {
      const res = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error ?? "登録に失敗しました");
        return;
      }
      setEmployees(data.employees);
      setAddOpen(false);
      setForm(EMPTY_FORM);
      showToast("社員を登録しました");
    } catch {
      setAddError("登録に失敗しました。時間をおいて再度お試しください。");
    } finally {
      setAdding(false);
    }
  }

  const active = employees.filter((e) => !e.退職日);
  const retired = employees.filter((e) => e.退職日);
  const planHasChanges =
    plan !== null &&
    plan.errors.length === 0 &&
    plan.added.length + plan.updated.length + plan.reactivated.length + plan.deactivated.length > 0;

  function renderRow(e: EmployeeRow) {
    const isSelf = e.社員番号 === currentEmployeeNo;
    const busy = savingId === e.社員番号;
    return (
      <tr key={e.社員番号} className="border-b border-[var(--line)] last:border-none">
        <td className="px-2.5 py-2.5">{e.社員番号}</td>
        <td className="px-2.5 py-2.5">{e.社員コード}</td>
        <td className="px-2.5 py-2.5">{e.氏名}</td>
        <td className="px-2.5 py-2.5">{e.メールアドレス}</td>
        <td className="whitespace-nowrap px-2.5 py-2.5">
          {e.退職日 ? (
            <Chip variant="neutral">退職扱い（{e.退職日}）</Chip>
          ) : isSelf ? (
            <div className="flex items-center gap-2">
              <Chip variant={e.ロール === "admin" ? "info" : "neutral"}>
                {e.ロール === "admin" ? "管理者" : "一般社員"}
              </Chip>
              <span className="text-[11.5px] text-[var(--ink-faint)]">(自分自身は変更不可)</span>
            </div>
          ) : (
            <Select
              value={e.ロール === "admin" ? "admin" : "employee"}
              disabled={busy}
              onChange={(ev) => changeRole(e.社員番号, ev.target.value)}
              className="!w-[140px]"
            >
              <option value="employee">一般社員</option>
              <option value="admin">管理者</option>
            </Select>
          )}
        </td>
        <td className="whitespace-nowrap px-2.5 py-2.5 text-right">
          {!isSelf && (
            <GhostButton
              type="button"
              className="whitespace-nowrap !px-2.5 !py-1 text-[12px]"
              disabled={busy}
              onClick={() => changeActive(e, Boolean(e.退職日))}
            >
              {e.退職日 ? "在籍に戻す" : "退職扱いにする"}
            </GhostButton>
          )}
        </td>
      </tr>
    );
  }

  function renderTable(rows: EmployeeRow[]) {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {["社員ID", "社員コード", "氏名", "メールアドレス", "権限", ""].map((h) => (
                <th key={h} className={`whitespace-nowrap ${thClass}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{rows.map(renderRow)}</tbody>
        </table>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="EMPLOYEES"
        title="社員・権限管理"
        subtitle="社員リストの取り込み・登録と、各社員の権限(一般社員／管理者)の変更ができます。"
      />

      <Card
        title="社員リストの取り込み（CSV）"
        hint="SmartHRなどから書き出したCSVを選ぶと、取り込む前に変更内容を表示します。列は 社員ID・社員コード・氏名・メールアドレス。CSVにいない在籍中の社員は退職扱いになります（あとから「在籍に戻す」で戻せます）。権限は変わりません。"
      >
        {csvError && <Banner variant="danger">{csvError}</Banner>}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="cursor-pointer rounded-[6px] border border-[var(--line-strong)] px-4 py-2.5 text-[13.5px] font-bold text-[var(--ink)] hover:bg-[var(--surface-2)]">
            CSVファイルを選ぶ
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvFile} />
          </label>
          <GhostButton type="button" onClick={() => setAddOpen(true)}>
            + 1人ずつ登録する
          </GhostButton>
          {importing && <span className="text-[12.5px] text-[var(--ink-muted)]">確認中…</span>}
        </div>

        {plan && (
          <div className="mt-4 rounded-[8px] border border-[var(--line)] p-4">
            {plan.errors.length > 0 ? (
              <>
                <Banner variant="danger">CSVに直すところがあるため、取り込めません</Banner>
                <PlanList title="直すところ" items={plan.errors} />
              </>
            ) : (
              <>
                <PlanList title="新しく追加" items={plan.added.map((r) => `${r.社員番号} ${r.氏名}（${r.メールアドレス}）`)} />
                <PlanList
                  title="情報を更新"
                  items={plan.updated.map(
                    (u) => `${u.before.社員番号} ${u.before.氏名} → ${u.after.氏名}（${u.after.メールアドレス}）`
                  )}
                />
                <PlanList title="在籍に戻す" items={plan.reactivated.map((e) => `${e.社員番号} ${e.氏名}`)} />
                <PlanList title="退職扱いにする" items={plan.deactivated.map((e) => `${e.社員番号} ${e.氏名}`)} />
                {plan.keptSelf && (
                  <Banner variant="warn">
                    {plan.keptSelf.氏名}さん（取り込みを行っているご本人）はCSVにいませんが、ログインできなくなるため退職扱いにしません
                  </Banner>
                )}
                <p className="mb-3 text-[12.5px] text-[var(--ink-muted)]">変更なし：{plan.unchangedCount}人</p>
                <div className="flex justify-end gap-2.5">
                  <GhostButton
                    type="button"
                    onClick={() => {
                      setPlan(null);
                      setCsvRows(null);
                    }}
                  >
                    やめる
                  </GhostButton>
                  <PrimaryButton type="button" onClick={applyCsv} disabled={!planHasChanges || importing}>
                    {importing ? "取り込み中…" : planHasChanges ? "この内容で取り込む" : "変更はありません"}
                  </PrimaryButton>
                </div>
              </>
            )}
          </div>
        )}
      </Card>

      <Card
        title={`在籍中の社員（${active.length}人）`}
        hint="権限を「管理者」に変更すると、集計ダッシュボードなどの管理メニューにアクセスできるようになります。"
      >
        {renderTable(active)}
      </Card>

      {retired.length > 0 && (
        <Card
          title={`退職扱いの社員（${retired.length}人）`}
          hint="ログインできません。過去の申請・集計には名前が残ります。「在籍に戻す」で元に戻せます。"
        >
          {renderTable(retired)}
        </Card>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="社員を1人登録する"
        hint="一般社員として登録されます。権限はあとから一覧で変更できます。"
      >
        {addError && <Banner variant="danger">{addError}</Banner>}
        <FieldRow>
          <Field label="社員ID">
            <TextInput value={form.社員番号} onChange={(e) => setForm({ ...form, 社員番号: e.target.value })} />
          </Field>
          <Field label="社員コード">
            <TextInput value={form.社員コード} onChange={(e) => setForm({ ...form, 社員コード: e.target.value })} />
          </Field>
          <Field label="氏名">
            <TextInput value={form.氏名} onChange={(e) => setForm({ ...form, 氏名: e.target.value })} />
          </Field>
          <Field label="メールアドレス">
            <TextInput
              type="email"
              value={form.メールアドレス}
              onChange={(e) => setForm({ ...form, メールアドレス: e.target.value })}
            />
          </Field>
        </FieldRow>
        <div className="mt-4 flex justify-end gap-2.5">
          <GhostButton type="button" onClick={() => setAddOpen(false)}>
            キャンセル
          </GhostButton>
          <PrimaryButton
            type="button"
            onClick={submitAdd}
            disabled={adding || !form.社員番号 || !form.氏名 || !form.メールアドレス}
          >
            {adding ? "登録中…" : "登録する"}
          </PrimaryButton>
        </div>
      </Modal>

      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] rounded-[6px] bg-[var(--ink)] px-4 py-3 text-[13px] font-semibold text-[var(--bg)] shadow-xl">
          {toast}
        </div>
      )}
    </>
  );
}
