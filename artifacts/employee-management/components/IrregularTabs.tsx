"use client";

import { useState } from "react";
import { IrregularForm } from "@/components/IrregularForm";
import { TripForm } from "@/components/TripForm";

/** イレギュラー申請の「通勤交通費／外出交通費」の切り替え */
export function IrregularTabs() {
  const [tab, setTab] = useState<"commute" | "trip">("commute");
  const tabs = [
    { key: "commute" as const, label: "通勤交通費" },
    { key: "trip" as const, label: "外出交通費" },
  ];
  return (
    <>
      <div className="mb-4 inline-flex rounded-[12px] border border-[var(--line)] bg-[var(--surface-2)] p-1" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-[10px] px-4 py-1.5 text-[14.5px] font-bold ${
              tab === t.key ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm" : "text-[var(--ink-muted)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "commute" ? <IrregularForm /> : <TripForm month="" status="open" irregular />}
    </>
  );
}
