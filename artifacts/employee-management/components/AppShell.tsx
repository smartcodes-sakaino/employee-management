"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import type { ReactNode } from "react";
import { ExternalIcon, LogoutIcon, SectionIcon, sectionFromPath, type SectionKey } from "@/components/sections";

type NavItem = {
  href: string;
  label: string;
  section?: SectionKey;
  divider?: boolean;
  external?: boolean;
};

const EMPLOYEE_NAV: NavItem[] = [
  { href: "/commute", label: "通勤交通費申請", section: "commute" },
  { href: "/trip", label: "外出交通費申請", section: "trip" },
  { href: "/heat", label: "熱中症アラート申請", section: "heat" },
  { href: "/irregular", label: "イレギュラー申請", section: "irregular" },
];
// マイページ（申請履歴）は、左下の名前のところから開く（2026-12-21 本人の要望でメニューから移した）

const ADMIN_NAV: NavItem[] = [
  { href: "/dashboard", label: "集計ダッシュボード", section: "dashboard" },
  { href: "/logs", label: "申請ログ", section: "logs" },
  { href: "/special", label: "管理部特殊申請", section: "special" },
  { href: "/mail", label: "エラーメール送信", section: "mail" },
  { href: "/heat-settings", label: "熱中症アラート設定", section: "heat-settings" },
  { href: "/acceptance", label: "受付管理", section: "acceptance" },
  { href: "/employees", label: "社員・権限管理", section: "employees" },
];

export function AppShell({
  role,
  userName,
  userEmail,
  dbSheetUrl,
  children,
}: {
  role: "employee" | "admin";
  userName: string;
  userEmail: string;
  dbSheetUrl?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // 管理者も1人の社員として自分の交通費を申請するため、adminの場合は
  // 「申請メニュー」と「管理メニュー」の両方を表示する(社員は申請メニューのみ)。
  const adminNav = dbSheetUrl
    ? [...ADMIN_NAV, { href: dbSheetUrl, label: "DBスプレッドシートを開く", external: true, divider: true }]
    : ADMIN_NAV;
  const groups = role === "admin"
    ? [
        { label: "申請メニュー", items: EMPLOYEE_NAV },
        { label: "管理メニュー", items: adminNav },
      ]
    : [{ label: "申請メニュー", items: EMPLOYEE_NAV }];
  const initial = userName ? userName.slice(0, 1) : "?";
  // 今いる画面の色。この下の --accent がその色になる（色は app/globals.css）
  const currentSection = sectionFromPath(pathname);
  const onMypage = pathname?.startsWith("/mypage") ?? false;

  return (
    <div className="flex min-h-screen" data-sec={currentSection}>
      <aside className="sticky top-0 flex h-screen w-[264px] flex-none flex-col gap-5 overflow-y-auto border-r border-[var(--line)] bg-[var(--surface)] px-4 py-5">
        <div className="flex items-center gap-2.5 px-2">
          <div
            data-sec="commute"
            className="flex h-9 w-9 flex-none items-center justify-center rounded-[12px] bg-[var(--accent)] text-[var(--accent-ink)]"
          >
            <SectionIcon section="commute" size={20} />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[17px] font-bold text-[var(--ink)]">交通費精算</span>
            <span className="text-[11.5px] tracking-[0.06em] text-[var(--ink-faint)]">Expense Portal</span>
          </div>
        </div>

        {groups.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 text-[12px] font-bold tracking-[0.06em] text-[var(--ink-faint)]">
              {group.label}
            </div>
            <nav className="flex flex-col gap-1">
              {group.items.map((item) => {
                // 「/heat」と「/heat-settings」のように頭が同じものを取り違えないよう、区切り（/）まで含めて比べる
                const active =
                  !item.external &&
                  (pathname === item.href || (pathname?.startsWith(`${item.href}/`) ?? false));
                return (
                  <div key={item.href}>
                    {item.divider && <div className="mx-2 my-2 h-px bg-[var(--line)]" />}
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2.5 rounded-full px-3 py-2 text-[14.5px] text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                      >
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-[10px] bg-[var(--surface-2)]">
                          <ExternalIcon />
                        </span>
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        data-sec={item.section}
                        className={`group flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3 text-[14.5px] transition-colors ${
                          active
                            ? "bg-[var(--accent-soft)] font-bold text-[var(--accent-soft-ink)]"
                            : "text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 flex-none items-center justify-center rounded-full transition-transform group-hover:scale-110 ${
                            active
                              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "bg-[var(--accent-soft)] text-[var(--accent)]"
                          }`}
                        >
                          {item.section ? <SectionIcon section={item.section} /> : null}
                        </span>
                        {item.label}
                      </Link>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>
        ))}

        <div className="mt-auto border-t border-[var(--line)] pt-3">
          <Link
            href="/mypage"
            data-sec="mypage"
            title="マイページ（申請履歴）を開く"
            className={`group flex items-center gap-2.5 rounded-[16px] p-2 transition-colors ${
              onMypage ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"
            }`}
          >
            <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[var(--accent)] text-[14px] font-bold text-[var(--accent-ink)]">
              {initial}
            </div>
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
              <strong className="truncate text-[14px] text-[var(--ink)]">{userName}</strong>
              <span className="truncate text-[11.5px] text-[var(--ink-faint)]">{userEmail}</span>
            </div>
            <span className="flex-none text-[18px] font-bold leading-none text-[var(--accent)] transition-transform group-hover:translate-x-0.5" aria-hidden="true">›</span>
          </Link>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="mt-1 flex w-full items-center gap-2 rounded-full px-3 py-2 text-left text-[13px] text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
          >
            <LogoutIcon />
            ログアウト
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="max-w-[1040px] px-10 py-7">{children}</div>
      </main>
    </div>
  );
}
