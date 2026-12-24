import { getRows } from "@/lib/db/table";
import { fetchJapanesePublicHolidays, isHolidayDate } from "@/lib/business/holidays";
import { getCancelledIds } from "@/lib/business/cancellations";
import { listAdjustments } from "@/lib/business/adjustments";
import { commuteFareTotal } from "@/lib/business/fare";

type EmployeeRow = {
  社員番号: string;
  社員コード: string;
  氏名: string;
  メールアドレス: string;
  ロール: string;
  退職日: string;
};
type CommuteAppRow = {
  申請ID: string;
  社員番号: string;
  対象月: string;
  定期券利用: string;
  定期代: string;
  片道単価: string;
  運賃改定有無: string;
  変更後料金: string;
  運賃変更日: string;
  イレギュラー区分: string;
};
type CommuteDateRow = { 申請ID: string; 日: string; 種別: string };
type TripEntryRow = {
  明細ID: string;
  社員番号: string;
  対象月: string;
  日付: string;
  "片道/往復": string;
  利用料金: string;
  熱中症アラート振替: string;
  イレギュラー区分?: string;
};
type HeatAppRow = {
  申請ID: string;
  社員番号: string;
  対象月: string;
  "自宅~最寄り駅料金": string;
  "最寄り駅~オフィス料金": string;
};
type HeatDateRow = { 申請ID: string; 日: string };
type CompanyHolidayRow = { 日付: string };
type AggregationRow = { 社員番号: string; 対象月: string; 特記事項: string };

export type EmployeeStatus = "ok" | "pass" | "holiday" | "duplicate" | "heatMismatch" | "pending";

export type EmployeeAggregation = {
  no: string;
  code: number;
  name: string;
  /** 退職扱いの社員（過去の月に申請があるため表示している） */
  retired: boolean;
  commute: number | null;
  trip: number | null;
  heat: number | null;
  /** 管理部特殊申請の合計。マイナスもある */
  adjust: number | null;
  status: EmployeeStatus;
  specialNote: string;
};

/**
 * 全社員分の当月集計を、テーブルを一度ずつ読み込んでメモリ上で計算する。
 * (社員ごとに問い合わせを繰り返すと遅くなるため)
 */
export async function getDashboardData(month: string): Promise<EmployeeAggregation[]> {
  const [
    employees,
    allCommuteApps,
    commuteDates,
    allTripEntries,
    allHeatApps,
    heatDates,
    holidayRows,
    aggRows,
    publicHolidays,
    cancelledIds,
    allAdjustments,
  ] = await Promise.all([
    getRows<EmployeeRow>("社員マスタ"),
    getRows<CommuteAppRow>("通勤交通費申請"),
    getRows<CommuteDateRow>("通勤交通費申請_出勤日"),
    getRows<TripEntryRow>("外出交通費申請明細"),
    getRows<HeatAppRow>("熱中症アラート申請"),
    getRows<HeatDateRow>("熱中症アラート申請_利用日"),
    getRows<CompanyHolidayRow>("会社指定休日"),
    getRows<AggregationRow>("集計結果"),
    fetchJapanesePublicHolidays(),
    getCancelledIds(),
    listAdjustments(),
  ]);

  // 管理部が取り消した申請・明細は集計に入れない
  const commuteApps = allCommuteApps.filter((a) => !cancelledIds.has(a.申請ID));
  // イレギュラーの外出は集計に入れない（管理部が特殊申請として登録した分だけが入る）
  const tripEntries = allTripEntries.filter((e) => !cancelledIds.has(e.明細ID) && e.イレギュラー区分 !== "TRUE");
  const heatApps = allHeatApps.filter((a) => !cancelledIds.has(a.申請ID));
  const adjustments = allAdjustments.filter((a) => a.month === month && !cancelledIds.has(a.id));

  // 休日判定は「土日 + 日本の祝日 + 会社指定休日」で統一する
  const nonWorkingDates = new Set([...holidayRows.map((h) => h.日付), ...publicHolidays]);
  const [year, m] = month.split("-").map(Number);

  // 在籍中の社員に加え、退職扱いでもその月に申請がある人は表示する（過去の月を見返すため）
  const appliedThisMonth = new Set([
    ...commuteApps.filter((a) => a.対象月 === month).map((a) => a.社員番号),
    ...tripEntries.filter((e) => e.対象月 === month).map((e) => e.社員番号),
    ...heatApps.filter((a) => a.対象月 === month).map((a) => a.社員番号),
    ...adjustments.map((a) => a.employeeNo),
  ]);
  const targets = employees.filter((e) => !e.退職日 || appliedThisMonth.has(e.社員番号));

  return targets
    .map((emp) => {
      const commuteApp = commuteApps.find(
        (a) => a.社員番号 === emp.社員番号 && a.対象月 === month && a.イレギュラー区分 !== "TRUE"
      );

      let commuteAmount: number | null = null;
      let commuteStatus: "ok" | "pass" | "holiday" | "duplicate" | null = null;

      if (commuteApp) {
        if (commuteApp.定期券利用 === "TRUE") {
          commuteAmount = Number(commuteApp.定期代) || 0;
          commuteStatus = "pass";
        } else {
          const myDates = commuteDates.filter((d) => d.申請ID === commuteApp.申請ID);
          const oneWayDays = myDates.filter((d) => d.種別 === "one").map((d) => Number(d.日));
          const roundDays = myDates.filter((d) => d.種別 === "round").map((d) => Number(d.日));
          const duplicate = oneWayDays.some((d) => roundDays.includes(d));
          if (duplicate) {
            commuteAmount = null;
            commuteStatus = "duplicate";
          } else {
            commuteAmount = commuteFareTotal(commuteApp, myDates);
            const hasHoliday = [...oneWayDays, ...roundDays].some((d) =>
              isHolidayDate(year, m, d, nonWorkingDates)
            );
            commuteStatus = hasHoliday ? "holiday" : "ok";
          }
        }
      }

      const myTripEntries = tripEntries.filter(
        (e) => e.社員番号 === emp.社員番号 && e.対象月 === month && e.熱中症アラート振替 !== "TRUE"
      );
      let tripAmount: number | null = null;
      let tripStatus: "ok" | "holiday" | null = null;
      if (myTripEntries.length > 0) {
        tripAmount = myTripEntries.reduce((sum, e) => {
          const fee = Number(e.利用料金) || 0;
          return sum + (e["片道/往復"] === "round" ? fee * 2 : fee);
        }, 0);
        const hasHoliday = myTripEntries.some((e) => {
          const day = Number(e.日付?.split("-")[2]);
          return day && isHolidayDate(year, m, day, nonWorkingDates);
        });
        tripStatus = hasHoliday ? "holiday" : "ok";
      }

      // 同じ月に2回送られたときは、あとの申請だけを使う（getRows は登録した順に返す）
      const heatApp = heatApps.filter((a) => a.社員番号 === emp.社員番号 && a.対象月 === month).at(-1);
      const transferredTrips = tripEntries.filter(
        (e) => e.社員番号 === emp.社員番号 && e.対象月 === month && e.熱中症アラート振替 === "TRUE"
      );
      let heatAmount: number | null = null;
      let heatStatus: "ok" | "heatMismatch" | null = null;
      if (heatApp || transferredTrips.length > 0) {
        heatAmount = 0;
        let heatUsedDays: number[] = [];
        if (heatApp) {
          const perDayFee =
            (Number(heatApp["自宅~最寄り駅料金"]) || 0) + (Number(heatApp["最寄り駅~オフィス料金"]) || 0);
          heatUsedDays = heatDates.filter((d) => d.申請ID === heatApp.申請ID).map((d) => Number(d.日));
          heatAmount += perDayFee * heatUsedDays.length;
        }
        for (const e of transferredTrips) {
          const fee = Number(e.利用料金) || 0;
          heatAmount += e["片道/往復"] === "round" ? fee * 2 : fee;
        }
        const workedDays = new Set(
          commuteApp ? commuteDates.filter((d) => d.申請ID === commuteApp.申請ID).map((d) => Number(d.日)) : []
        );
        // 定期券の人は出勤日を入力しないので、突き合わせの対象にしない
        const mismatch = commuteStatus !== "pass" && heatUsedDays.some((d) => !workedDays.has(d));
        heatStatus = mismatch ? "heatMismatch" : "ok";
      }

      let status: EmployeeStatus;
      if (commuteStatus === "duplicate") status = "duplicate";
      else if (commuteStatus === "holiday" || tripStatus === "holiday") status = "holiday";
      else if (heatStatus === "heatMismatch") status = "heatMismatch";
      else if (commuteStatus === "pass") status = "pass";
      else if (!commuteApp && myTripEntries.length === 0 && !heatApp && transferredTrips.length === 0)
        status = "pending";
      else status = "ok";

      const myAdjustments = adjustments.filter((a) => a.employeeNo === emp.社員番号);
      const adjustAmount = myAdjustments.length > 0 ? myAdjustments.reduce((sum, a) => sum + a.amount, 0) : null;

      const specialNoteRow = aggRows.find((r) => r.社員番号 === emp.社員番号);

      return {
        no: emp.社員番号,
        code: Number(emp.社員コード) || 0,
        name: emp.氏名,
        retired: Boolean(emp.退職日),
        commute: commuteAmount,
        trip: tripAmount,
        heat: heatAmount,
        adjust: adjustAmount,
        status,
        specialNote: specialNoteRow?.特記事項 ?? "",
      };
    })
    // 社員コードは使わなくなったので社員番号順（番号は入社年順なので、以前の社員コード順とほぼ同じ）
    .sort((a, b) => a.no.localeCompare(b.no, "ja", { numeric: true }));
}
