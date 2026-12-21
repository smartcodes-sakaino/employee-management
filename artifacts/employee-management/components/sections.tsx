// 画面（申請の種類・管理の機能）ごとの色とアイコン（2026-12-21 デザイン見直し 案2「メニューごとに色分け」）
// 色そのものは app/globals.css の [data-sec="..."] で決める。ここは「どの画面がどの色か」と「アイコン」だけ。

import type { ReactNode } from "react";

export type SectionKey =
  | "commute"
  | "trip"
  | "heat"
  | "irregular"
  | "mypage"
  | "dashboard"
  | "logs"
  | "special"
  | "mail"
  | "heat-settings"
  | "acceptance"
  | "employees";

/** パスの先頭から画面の色を決める。当てはまらなければ undefined（既定の緑） */
export function sectionFromPath(pathname: string | null | undefined): SectionKey | undefined {
  if (!pathname) return undefined;
  const first = pathname.split("/")[1];
  const keys: SectionKey[] = [
    "commute",
    "trip",
    "heat",
    "irregular",
    "mypage",
    "dashboard",
    "logs",
    "special",
    "mail",
    "heat-settings",
    "acceptance",
    "employees",
  ];
  return keys.find((k) => k === first);
}

function Svg({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const ICON_PATHS: Record<SectionKey, ReactNode> = {
  // 電車
  commute: (
    <>
      <rect x="5" y="3" width="14" height="14" rx="3" />
      <path d="M5 11h14" />
      <path d="M9 14.5h.01M15 14.5h.01" />
      <path d="M8 21l2-4M16 21l-2-4" />
    </>
  ),
  // 歩く人
  trip: (
    <>
      <circle cx="13" cy="4.5" r="1.8" />
      <path d="M7 21l3-5 2.5 2V21" />
      <path d="M10 16l1-6 3 3h3" />
      <path d="M11 10l-3 1.5-1 3" />
    </>
  ),
  // 太陽
  heat: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  // きらきら
  irregular: (
    <>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
    </>
  ),
  // 人
  mypage: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </>
  ),
  // 棒グラフ
  dashboard: (
    <>
      <path d="M4 20h16" />
      <rect x="5.5" y="11" width="3" height="7" rx="1" />
      <rect x="10.5" y="6" width="3" height="12" rx="1" />
      <rect x="15.5" y="9" width="3" height="9" rx="1" />
    </>
  ),
  // 一覧
  logs: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
    </>
  ),
  // 星
  special: (
    <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" />
  ),
  // 封筒
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  // 温度計
  "heat-settings": (
    <>
      <path d="M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0z" />
      <path d="M12 9v6" />
    </>
  ),
  // チェック
  acceptance: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.7 2.7L16 9.8" />
    </>
  ),
  // 人たち
  employees: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c1-3.5 3.3-5.3 6-5.3s5 1.8 6 5.3" />
      <path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.9c1.6.7 2.8 2.4 3.5 5.1" />
    </>
  ),
};

export function SectionIcon({ section, size }: { section: SectionKey; size?: number }) {
  return <Svg size={size}>{ICON_PATHS[section]}</Svg>;
}

export function ExternalIcon() {
  return (
    <Svg size={16}>
      <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
    </Svg>
  );
}

export function LogoutIcon() {
  return (
    <Svg size={16}>
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />
    </Svg>
  );
}
