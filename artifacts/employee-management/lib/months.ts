/**
 * 対象月(yyyy-MM)まわりの共通処理。クライアント・サーバーどちらからも使える。
 * 年をまたいでも前の月を選べるように、選択肢は「今日の月」を基準に前後へ広げて作る。
 */

export type MonthOption = { value: string; label: string };

export function toMonthValue(year: number, month1to12: number): string {
  return `${year}-${String(month1to12).padStart(2, "0")}`;
}

/** 今日の日付から見た月(yyyy-MM)。offset=-1 で先月 */
export function monthFromToday(offset = 0, today: Date = new Date()): string {
  const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  return toMonthValue(d.getFullYear(), d.getMonth() + 1);
}

/** "2026-12" → "2026年12月"。形式が違うときはそのまま返す */
export function formatMonthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return month;
  return `${y}年${m}月`;
}

/**
 * 月の選択肢を新しい順に返す。monthsBack か月前〜monthsAhead か月先まで。
 * include に渡した月(今保存されている値など)が範囲の外でも、必ず選択肢に入れる。
 */
export function buildMonthOptions({
  monthsBack = 12,
  monthsAhead = 2,
  include = [],
  today = new Date(),
}: {
  monthsBack?: number;
  monthsAhead?: number;
  include?: string[];
  today?: Date;
} = {}): MonthOption[] {
  const values = new Set<string>();
  for (let offset = monthsAhead; offset >= -monthsBack; offset--) {
    values.add(monthFromToday(offset, today));
  }
  for (const v of include) {
    if (/^\d{4}-\d{2}$/.test(v)) values.add(v);
  }
  return [...values]
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((value) => ({ value, label: formatMonthLabel(value) }));
}
