"use client";

import { usePathname } from "next/navigation";
import { SectionIcon, sectionFromPath } from "@/components/sections";

/** ページ上の見出し。画面の色の帯にアイコンを添える（2026-12-21 デザイン見直し 案2） */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  const section = sectionFromPath(usePathname());
  return (
    <div className="relative mb-6 flex items-center gap-4 overflow-hidden rounded-[22px] bg-[var(--accent)] px-6 py-5 text-[var(--accent-ink)]">
      {/* 右奥の大きな飾りアイコン */}
      {section ? (
        <div className="pointer-events-none absolute -right-4 -top-6 opacity-15" aria-hidden="true">
          <SectionIcon section={section} size={150} />
        </div>
      ) : null}
      {section ? (
        <div className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-[16px] bg-white/20">
          <SectionIcon section={section} size={28} />
        </div>
      ) : null}
      <div className="relative min-w-0">
        <p className="mb-0.5 text-[11.5px] font-bold uppercase tracking-[0.16em] opacity-80">{eyebrow}</p>
        <h1 className="text-[26px] font-bold leading-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-[14px] opacity-90">{subtitle}</p> : null}
      </div>
    </div>
  );
}
