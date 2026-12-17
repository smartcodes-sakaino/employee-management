import { getRows } from "@/lib/google/sheets";
import { listCancellations, type CancelKind, type Cancellation } from "@/lib/business/cancellations";
import { listAdjustments } from "@/lib/business/adjustments";

/**
 * 申請の履歴を、種類（通勤・イレギュラー・外出・熱中症）をそろえた形で読み出す。
 * 社員のマイページと、管理者の申請ログの両方で使う。シートは1回ずつだけ読む。
 */

export type HistoryKind = "commute" | "irregular" | "trip" | "heat" | "adjust";

export const HISTORY_KIND_LABEL: Record<HistoryKind, string> = {
  commute: "通勤",
  irregular: "イレギュラー申請",
  trip: "外出",
  heat: "熱中症アラート",
  adjust: "管理部特殊申請",
};

export type HistoryEntry = {
  kind: HistoryKind;
  /** 取り消しに使う種別（イレギュラーは通勤申請の一種なので commute） */
  cancelKind: CancelKind;
  /** 申請ID（外出は明細ID） */
  id: string;
  employeeNo: string;
  month: string;
  submittedAt: string;
  summary: string;
  amount: number | null;
  details: { label: string; value: string }[];
  cancelled: Pick<Cancellation, "reason" | "by" | "at"> | null;
};

type CommuteAppRow = Record<string, string> & {
  申請ID: string;
  社員番号: string;
  対象月: string;
  定期券利用: string;
  定期代: string;
  片道単価: string;
  イレギュラー区分: string;
  送信日時: string;
};
type CommuteDateRow = { 申請ID: string; 日: string; 種別: string };
type TripEntryRow = Record<string, string> & {
  明細ID: string;
  社員番号: string;
  対象月: string;
  日付: string;
  利用料金: string;
  熱中症アラート振替: string;
};
type HeatAppRow = Record<string, string> & {
  申請ID: string;
  社員番号: string;
  対象月: string;
  送信日時: string;
};
type HeatDateRow = { 申請ID: string; 日: string };

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;
const num = (s: string | undefined) => Number(s) || 0;
const yesNo = (s: string) => (s === "TRUE" ? "はい" : "いいえ");

export type HistoryFilter = {
  employeeNo?: string;
  /** "2026-12" のように1か月だけ */
  month?: string;
  /** "2026" のように1年ぶん */
  year?: string;
  kind?: HistoryKind;
};

function matchesFilter(e: { employeeNo: string; month: string; kind: HistoryKind }, f: HistoryFilter): boolean {
  if (f.employeeNo !== undefined && e.employeeNo !== f.employeeNo) return false;
  if (f.month && e.month !== f.month) return false;
  if (f.year && !e.month.startsWith(`${f.year}-`)) return false;
  if (f.kind && e.kind !== f.kind) return false;
  return true;
}

export async function loadHistory(filter: HistoryFilter): Promise<HistoryEntry[]> {
  const [commuteApps, commuteDates, tripEntries, heatApps, heatDates, cancellations, adjustments] = await Promise.all([
    getRows<CommuteAppRow>("通勤交通費申請"),
    getRows<CommuteDateRow>("通勤交通費申請_出勤日"),
    getRows<TripEntryRow>("外出交通費申請明細"),
    getRows<HeatAppRow>("熱中症アラート申請"),
    getRows<HeatDateRow>("熱中症アラート申請_利用日"),
    listCancellations(),
    listAdjustments(),
  ]);
  const cancelledById = new Map(cancellations.map((c) => [c.targetId, c]));
  const cancelInfo = (id: string) => {
    const c = cancelledById.get(id);
    return c ? { reason: c.reason, by: c.by, at: c.at } : null;
  };

  const entries: HistoryEntry[] = [];

  for (const a of commuteApps) {
    const kind: HistoryKind = a.イレギュラー区分 === "TRUE" ? "irregular" : "commute";
    if (!matchesFilter({ employeeNo: a.社員番号, month: a.対象月, kind }, filter)) continue;

    const usePass = a.定期券利用 === "TRUE";
    const dates = commuteDates.filter((d) => d.申請ID === a.申請ID);
    const oneWay = dates.filter((d) => d.種別 === "one").length;
    const round = dates.filter((d) => d.種別 === "round").length;
    const fee = num(a.片道単価);
    const amount = usePass ? num(a.定期代) : fee * oneWay + fee * 2 * round;
    const dayList = dates
      .map((d) => `${d.日}日${d.種別 === "one" ? "(片)" : ""}`)
      .join("、");

    entries.push({
      kind,
      cancelKind: "commute",
      id: a.申請ID,
      employeeNo: a.社員番号,
      month: a.対象月,
      submittedAt: a.送信日時,
      summary: usePass ? `定期券 ${yen(num(a.定期代))}` : `${a.出発地 || "?"}→${a.到着地 || "?"}／出勤${dates.length}日`,
      amount,
      details: [
        { label: "通勤手段", value: a.通勤手段 },
        { label: "行先", value: a.行先 },
        { label: "経路", value: `${a.出発地}→${a.到着地}` },
        { label: "定期券利用", value: yesNo(a.定期券利用) },
        ...(usePass
          ? [{ label: "定期代", value: yen(num(a.定期代)) }]
          : [
              { label: "片道単価", value: yen(fee) },
              { label: "出勤日", value: dayList || "なし" },
            ]),
        ...(a.運賃改定有無 === "TRUE"
          ? [{ label: "運賃改定", value: `${a.運賃変更日}から ${yen(num(a.変更後料金))}` }]
          : []),
        { label: "備考", value: a.備考 },
      ].filter((d) => d.value),
      cancelled: cancelInfo(a.申請ID),
    });
  }

  for (const t of tripEntries) {
    const kind: HistoryKind = "trip";
    if (!matchesFilter({ employeeNo: t.社員番号, month: t.対象月, kind }, filter)) continue;
    const round = t["片道/往復"] === "round";
    const fee = num(t.利用料金);
    entries.push({
      kind,
      cancelKind: "trip",
      id: t.明細ID,
      employeeNo: t.社員番号,
      month: t.対象月,
      submittedAt: "",
      summary: `${t.日付} ${t.出発地}→${t.到着地}（${t.用件 || t.行先}）`,
      amount: round ? fee * 2 : fee,
      details: [
        { label: "日付", value: t.日付 },
        { label: "行先", value: t.行先 },
        { label: "用件", value: t.用件 },
        { label: "交通機関", value: t.交通機関 },
        { label: "経路", value: `${t.出発地}→${t.到着地}` },
        { label: "片道/往復", value: round ? "往復" : "片道" },
        { label: "利用料金", value: yen(fee) },
        { label: "熱中症アラートに振替", value: yesNo(t.熱中症アラート振替) },
      ].filter((d) => d.value),
      cancelled: cancelInfo(t.明細ID),
    });
  }

  for (const h of heatApps) {
    const kind: HistoryKind = "heat";
    if (!matchesFilter({ employeeNo: h.社員番号, month: h.対象月, kind }, filter)) continue;
    const days = heatDates.filter((d) => d.申請ID === h.申請ID).map((d) => Number(d.日)).sort((x, y) => x - y);
    const perDay = num(h["自宅~最寄り駅料金"]) + num(h["最寄り駅~オフィス料金"]);
    entries.push({
      kind,
      cancelKind: "heat",
      id: h.申請ID,
      employeeNo: h.社員番号,
      month: h.対象月,
      submittedAt: h.送信日時,
      summary: `${h.拠点}／${days.length}日`,
      amount: perDay * days.length,
      details: [
        { label: "拠点", value: h.拠点 },
        { label: "自宅~最寄り駅", value: `${h["自宅~最寄り駅経路"]} ${yen(num(h["自宅~最寄り駅料金"]))}` },
        { label: "最寄り駅~オフィス", value: `${h["最寄り駅~オフィス経路"]} ${yen(num(h["最寄り駅~オフィス料金"]))}` },
        { label: "利用日", value: days.map((d) => `${d}日`).join("、") || "なし" },
        { label: "備考", value: h.備考 },
      ].filter((d) => d.value),
      cancelled: cancelInfo(h.申請ID),
    });
  }

  for (const a of adjustments) {
    const kind: HistoryKind = "adjust";
    if (!matchesFilter({ employeeNo: a.employeeNo, month: a.month, kind }, filter)) continue;
    const sign = a.amount < 0 ? "−" : "＋";
    entries.push({
      kind,
      cancelKind: "adjust",
      id: a.id,
      employeeNo: a.employeeNo,
      month: a.month,
      submittedAt: a.at,
      summary: `${a.category} ${sign}${yen(Math.abs(a.amount))}${a.originMonth ? `（${a.originMonth.replace("-", "年")}月分）` : ""}（${a.reason}）`,
      amount: a.amount,
      details: [
        { label: "区分", value: a.category },
        { label: "元の月", value: a.originMonth ? `${a.originMonth.replace("-", "年")}月分` : "" },
        { label: "金額", value: `${a.amount < 0 ? "−" : ""}${yen(Math.abs(a.amount))}` },
        { label: "理由", value: a.reason },
        { label: "登録者", value: a.by },
      ].filter((d) => d.value),
      cancelled: cancelInfo(a.id),
    });
  }

  // 新しい月が上、同じ月の中は送信日時（外出は日付）の新しい順
  return entries.sort((a, b) => {
    if (a.month !== b.month) return a.month < b.month ? 1 : -1;
    const ka = a.submittedAt || a.summary;
    const kb = b.submittedAt || b.summary;
    return ka < kb ? 1 : ka > kb ? -1 : 0;
  });
}

/** 申請1件を探す（管理者の取り消し用） */
export async function findHistoryEntry(id: string): Promise<HistoryEntry | undefined> {
  const all = await loadHistory({});
  return all.find((e) => e.id === id);
}
