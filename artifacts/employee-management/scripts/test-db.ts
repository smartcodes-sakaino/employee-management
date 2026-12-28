/**
 * DB版の読み書きを、使い捨てのDB（PGlite のメモリ上のDB）で通して確かめる試験。
 * 本番のDBにもシートにも触らない。
 *
 * 実行方法: npm run test:db
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());
process.env.DATABASE_URL = "pglite:memory";

import { openDb, setDbForTesting } from "../lib/db/client";
import { appendRow, appendRows, getRows, replaceRows } from "../lib/db/table";
import {
  getAcceptanceStatus,
  getCurrentMonth,
  setAcceptanceStatus,
  setCurrentMonth,
} from "../lib/business/acceptance";
import { addAdjustment, listAdjustments } from "../lib/business/adjustments";
import { getDashboardData } from "../lib/business/aggregation";
import { cancelApplication, getCancelledIds, restoreApplication } from "../lib/business/cancellations";
import { hasSubmittedThisMonth } from "../lib/business/commute";
import { deleteDraft, getDraft, saveDraft } from "../lib/business/drafts";
import { addEmployee, applyImport, listEmployees, setEmployeeActive } from "../lib/business/employees";
import { addTargetDay, getTargetDays, removeTargetDay } from "../lib/business/heatTargetDates";
import { loadHistory } from "../lib/business/history";
import { commuteFareTotal } from "../lib/business/fare";
import { confirmIssue, unconfirmIssue } from "../lib/business/confirmations";
import { getMailQueue } from "../lib/business/mailQueue";
import { saveSpecialNote } from "../lib/business/specialNotes";

let passed = 0;
const failures: string[] = [];
function check(label: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failures.push(`${label}${detail ? `（${detail}）` : ""}`);
  console.log(`${ok ? "  OK " : "  NG "} ${label}${!ok && detail ? ` … ${detail}` : ""}`);
}

const MONTH = "2026-12";
const domain = process.env.GOOGLE_WORKSPACE_DOMAIN || "example.com";

async function main() {
  const db = await openDb("pglite:memory");
  setDbForTesting(db);

  console.log("社員マスタ");
  await appendRow("社員マスタ", {
    社員番号: "0012",
    社員コード: "12",
    氏名: "試験 一郎",
    メールアドレス: `test.ichiro@${domain}`,
    ロール: "admin",
    退職日: "",
  });
  const added = await addEmployee({ 社員番号: "test0002", 氏名: "試験二郎", メールアドレス: `test.jiro@${domain}` });
  check("1人登録できる", added.ok, JSON.stringify(added));
  const dup = await addEmployee({ 社員番号: "test0002", 氏名: "試験二郎", メールアドレス: `x@${domain}` });
  check("同じ社員番号は断る", !dup.ok);
  let emps = await listEmployees();
  check('"0012" が数値に化けない', emps.some((e) => e.社員番号 === "0012"), emps.map((e) => e.社員番号).join(","));
  check("真偽は TRUE/FALSE で入る", (await (async () => {
    await appendRow("会社指定休日", { 日付: "2026-12-29", 備考: true });
    const rows = await getRows<{ 備考: string }>("会社指定休日");
    return rows[0]?.備考 === "TRUE";
  })()));
  check("退職扱いにできる", await setEmployeeActive("test0002", false));
  emps = await listEmployees();
  check("退職日が入る", !!emps.find((e) => e.社員番号 === "test0002")?.退職日);
  await setEmployeeActive("test0002", true);
  emps = await listEmployees();
  check("在籍に戻せる", emps.find((e) => e.社員番号 === "test0002")?.退職日 === "");
  check("いない人は false", !(await setEmployeeActive("nobody", true)));

  const plan = await applyImport(
    [
      { 社員番号: "0012", 氏名: "試験一郎", メールアドレス: `test.ichiro@${domain}` },
      { 社員番号: "test0003", 氏名: "試験三郎", メールアドレス: `test.saburo@${domain}` },
    ],
    "0012"
  );
  emps = await listEmployees();
  check("取り込みで追加される", emps.some((e) => e.社員番号 === "test0003"), JSON.stringify(plan.added));
  check("取り込みでファイルにいない人は退職扱い", !!emps.find((e) => e.社員番号 === "test0002")?.退職日);
  check("取り込みでロールは残る", emps.find((e) => e.社員番号 === "0012")?.ロール === "admin");

  let rolledBack = false;
  try {
    await replaceRows("社員マスタ", [
      { 社員番号: "dup", 氏名: "a" },
      { 社員番号: "dup", 氏名: "b" },
    ]);
  } catch {
    rolledBack = true;
  }
  const afterFail = await listEmployees();
  check("入れ替えが失敗したら元のまま", rolledBack && afterFail.length === emps.length, `${afterFail.length}人`);

  console.log("受付管理");
  await setCurrentMonth(MONTH);
  check("受付月を保存できる", (await getCurrentMonth()) === MONTH);
  await setCurrentMonth("2027-01");
  check("受付月を上書きできる（行は1つ）", (await getCurrentMonth()) === "2027-01" &&
    (await getRows<{ 申請種別: string }>("受付管理")).filter((r) => r.申請種別 === "_current").length === 1);
  check("未設定は受付前", (await getAcceptanceStatus("commute", MONTH)) === "before");
  await setAcceptanceStatus("commute", MONTH, "open");
  await setAcceptanceStatus("commute", MONTH, "closed");
  await setAcceptanceStatus("commute", MONTH, "open");
  check("受付状態を切り替えられる", (await getAcceptanceStatus("commute", MONTH)) === "open");
  check("受付状態の行は1つ", (await getRows<{ 申請種別: string; 対象月: string }>("受付管理")).filter(
    (r) => r.申請種別 === "commute" && r.対象月 === MONTH
  ).length === 1);

  console.log("下書き");
  await saveDraft("0012", "commute", MONTH, { a: 1 });
  await saveDraft("0012", "commute", MONTH, { a: 2 });
  const draft = await getDraft("0012", "commute", MONTH);
  check("下書きを上書き保存できる", JSON.stringify(draft?.data) === '{"a":2}');
  check("下書きは1行", (await getRows("下書き")).length === 1);
  await deleteDraft("0012", "commute", MONTH);
  check("下書きを消せる", (await getDraft("0012", "commute", MONTH)) === null);

  console.log("申請・集計");
  await appendRow("通勤交通費申請", {
    申請ID: "app-1",
    社員番号: "0012",
    対象月: MONTH,
    通勤手段: "電車",
    定期券利用: false,
    定期代: "",
    片道単価: 210,
    イレギュラー区分: false,
    送信日時: new Date().toISOString(),
  });
  await appendRows("通勤交通費申請_出勤日", [
    { 申請ID: "app-1", 日: 1, 種別: "round" },
    { 申請ID: "app-1", 日: 2, 種別: "round" },
  ]);
  check("申請済みと判定される", await hasSubmittedThisMonth("0012", MONTH));
  await addAdjustment(
    { employeeNo: "0012", month: MONTH, category: "その他", amount: -420, reason: "試験", originMonth: "", sourceId: "" },
    "test"
  );
  const adjustments = await listAdjustments();
  check("特殊申請（マイナス）を登録できる", adjustments.length === 1 && adjustments[0].amount === -420);

  const dash = await getDashboardData(MONTH);
  const me = dash.find((d) => d.no === "0012");
  console.log(`    集計：通勤=${me?.commute} 特殊申請=${me?.adjust} 状態=${me?.status}`);
  check("集計に出る（通勤と特殊申請）", me?.commute != null && me.commute > 0 && me.adjust === -420, JSON.stringify(me));

  const history = await loadHistory({ employeeNo: "0012", year: "2026" });
  check("マイページの履歴に出る", history.some((h) => h.kind === "commute"), history.map((h) => h.kind).join(","));

  console.log("運賃改定");
  const days = [
    { 日: "9", 種別: "round" },
    { 日: "10", 種別: "round" },
    { 日: "11", 種別: "one" },
  ];
  const fare = { 対象月: "2026-12", 片道単価: "200", 運賃改定有無: "TRUE", 変更後料金: "250", 運賃変更日: "2026-12-10" };
  check("変更日から新しい料金になる", commuteFareTotal(fare, days) === 400 + 500 + 250);
  check("改定なしは元の料金", commuteFareTotal({ ...fare, 運賃改定有無: "FALSE" }, days) === 1000);
  check("前の月に変わっていれば全部新しい料金", commuteFareTotal({ ...fare, 運賃変更日: "2026-11-20" }, days) === 1250);
  check("次の月に変わるなら全部元の料金", commuteFareTotal({ ...fare, 運賃変更日: "2027-01-05" }, days) === 1000);
  check("変更後の料金か日付が空なら元の料金", commuteFareTotal({ ...fare, 変更後料金: "" }, days) === 1000 &&
    commuteFareTotal({ ...fare, 運賃変更日: "" }, days) === 1000);

  console.log("取り消し");
  await cancelApplication({ kind: "commute", targetId: "app-1", employeeNo: "0012", month: MONTH, reason: "試験", by: "test" });
  await cancelApplication({ kind: "commute", targetId: "app-1", employeeNo: "0012", month: MONTH, reason: "試験", by: "test" });
  check("取り消しは1回だけ記録", (await getRows("取り消し記録")).length === 1);
  check("取り消すと申請済みでなくなる", !(await hasSubmittedThisMonth("0012", MONTH)));
  const dash2 = await getDashboardData(MONTH);
  check("取り消すと集計から外れる", !dash2.find((d) => d.no === "0012")?.commute);
  check("取り消しを戻せる", await restoreApplication("app-1"));
  check("戻すと記録が消える", (await getCancelledIds()).size === 0);

  console.log("熱中症アラートの集計");
  const HEAT_MONTH = "2026-08";
  const heatStaff = [
    { no: "heat1", pass: false, commuteDays: [3, 4] },
    { no: "heat2", pass: true, commuteDays: [] },
    { no: "heat3", pass: false, commuteDays: [3] },
  ];
  for (const s of heatStaff) {
    await appendRow("社員マスタ", {
      社員番号: s.no,
      社員コード: "",
      氏名: `試験 ${s.no}`,
      メールアドレス: `${s.no}@${domain}`,
      ロール: "employee",
      退職日: "",
    });
    await appendRow("通勤交通費申請", {
      申請ID: `commute-${s.no}`,
      社員番号: s.no,
      対象月: HEAT_MONTH,
      定期券利用: s.pass,
      定期代: s.pass ? 10000 : "",
      片道単価: s.pass ? "" : 200,
      イレギュラー区分: false,
    });
    await appendRows(
      "通勤交通費申請_出勤日",
      s.commuteDays.map((日) => ({ 申請ID: `commute-${s.no}`, 日, 種別: "round" }))
    );
  }
  const sendHeat = async (id: string, no: string, fee: number, days: number[]) => {
    await appendRow("熱中症アラート申請", {
      申請ID: id,
      社員番号: no,
      対象月: HEAT_MONTH,
      拠点: "東京",
      "自宅~最寄り駅料金": fee,
      "最寄り駅~オフィス料金": 0,
    });
    await appendRows("熱中症アラート申請_利用日", days.map((日) => ({ 申請ID: id, 日 })));
  };
  const heatOf = async (no: string) => (await getDashboardData(HEAT_MONTH)).find((d) => d.no === no);
  await sendHeat("heat-1a", "heat1", 100, [3]);
  await sendHeat("heat-1b", "heat1", 300, [3, 4]);
  await sendHeat("heat-2", "heat2", 500, [3]);
  await sendHeat("heat-3", "heat3", 100, [3, 5]);
  const h1 = await heatOf("heat1");
  check("2回送ると、あとの申請だけで計算する", h1?.heat === 600 && h1.status === "ok", JSON.stringify(h1));
  await cancelApplication({ kind: "heat", targetId: "heat-1b", employeeNo: "heat1", month: HEAT_MONTH, reason: "試験", by: "test" });
  check("あとの申請を取り消すと、前の申請に戻る", (await heatOf("heat1"))?.heat === 100);
  const h2 = await heatOf("heat2");
  check("定期券の人は不整合にならず、金額は入る", h2?.status === "pass" && h2.heat === 500 && h2.commute === 10000, JSON.stringify(h2));
  check("定期券でない人の、出勤日にない利用日は不整合", (await heatOf("heat3"))?.status === "heatMismatch");

  console.log("確認済みの印");
  const h3 = await heatOf("heat3");
  check("どの日が要確認か分かる", h3?.issues[0]?.detail === "熱中症：5日", JSON.stringify(h3?.issues));
  const mark = { employeeNo: "heat3", month: HEAT_MONTH, type: "heatMismatch", by: "test" };
  await confirmIssue({ ...mark, detail: "熱中症：5日" });
  await confirmIssue({ ...mark, detail: "熱中症：5日" });
  check("印は1つだけ残る", (await getRows("確認済み記録")).length === 1);
  check("印を付けると確認済みになり、金額は変わらない",
    (await heatOf("heat3"))?.status === "confirmed" && (await heatOf("heat3"))?.heat === h3?.heat);
  check("印はほかの人に効かない", (await heatOf("heat1"))?.status === "ok");
  const queued = (await getMailQueue(HEAT_MONTH)).filter((q) => q.no === "heat3");
  check("エラーメールの一覧で確認済みに分かれる", queued.length === 1 && queued[0].confirmed);
  await sendHeat("heat-3b", "heat3", 100, [3, 6]);
  check("申請が変わって別の日が要確認になると、もう一度出る", (await heatOf("heat3"))?.status === "heatMismatch");
  await confirmIssue({ ...mark, detail: "熱中症：6日" });
  check("新しい内容で印を付け直せる", (await heatOf("heat3"))?.status === "confirmed");
  await unconfirmIssue("heat3", HEAT_MONTH, "heatMismatch");
  check("印を外すと要確認に戻る", (await heatOf("heat3"))?.status === "heatMismatch");

  // 休日（8/2は日曜）の外出を足す：1人に要確認が2種類
  await appendRow("外出交通費申請明細", {
    明細ID: "trip-h3", 社員番号: "heat3", 対象月: HEAT_MONTH, 日付: "2026-08-02",
    "片道/往復": "round", 利用料金: 150, 熱中症アラート振替: false, イレギュラー区分: false,
  });
  const both = await heatOf("heat3");
  check("要確認が2種類なら両方出る", both?.issues.map((i) => i.type).join(",") === "holiday,heatMismatch" && both.status === "holiday");
  await confirmIssue({ ...mark, type: "holiday", detail: "外出：2日" });
  check("片方を確認済みにすると、もう片方が残る", (await heatOf("heat3"))?.status === "heatMismatch");
  check("外出交通費合計は外出＋熱中症", (await heatOf("heat3"))?.outingTotal === 300 + 200, JSON.stringify(await heatOf("heat3")));
  check("外出も熱中症もなければ合計は空", (await getDashboardData(HEAT_MONTH)).find((d) => d.no === "test0003")?.outingTotal === null);

  await appendRow("通勤交通費申請", {
    申請ID: "dup-1", 社員番号: "test0003", 対象月: HEAT_MONTH, 定期券利用: false, 片道単価: 200, イレギュラー区分: false,
  });
  await appendRows("通勤交通費申請_出勤日", [
    { 申請ID: "dup-1", 日: 4, 種別: "one" },
    { 申請ID: "dup-1", 日: 4, 種別: "round" },
  ]);
  await confirmIssue({ employeeNo: "test0003", month: HEAT_MONTH, type: "duplicate", detail: "通勤：4日", by: "test" });
  check("日付重複は確認済みにならない", (await heatOf("test0003"))?.status === "duplicate");

  console.log("特記事項");
  const noteOf = async (month: string) =>
    (await getDashboardData(month)).find((d) => d.no === "0012")?.specialNote;
  await appendRow("集計結果", { 社員番号: "0012", 対象月: "", 特記事項: "前の形", 更新日時: "2026-10-31T16:00:00.000Z" });
  check("月のない前の特記事項は、書いた月（日本時間）の分になる", (await noteOf("2026-11")) === "前の形" && (await noteOf("2026-10")) === "");
  await saveSpecialNote("0012", "2026-12", "12月の分");
  check("書いた月から先に出て、前の月は変わらない",
    (await noteOf("2026-12")) === "12月の分" && (await noteOf("2027-03")) === "12月の分" && (await noteOf("2026-11")) === "前の形");
  await saveSpecialNote("0012", "2027-02", "");
  check("消すと、その月から先だけ出なくなる",
    (await noteOf("2027-02")) === "" && (await noteOf("2027-03")) === "" && (await noteOf("2027-01")) === "12月の分");
  check("いつ書いたか分かる", (await getDashboardData("2027-01")).find((d) => d.no === "0012")?.specialNoteSince === "2026-12");
  await saveSpecialNote("0012", "2026-11", "直した");
  check("前の形の行も直せる（行は増えず、先の月の内容はそのまま）",
    (await noteOf("2026-11")) === "直した" && (await noteOf("2026-12")) === "12月の分" && (await getRows("集計結果")).length === 3);

  console.log("熱中症アラート対象日");
  await addTargetDay("東京", MONTH, 5, "test");
  await addTargetDay("東京", MONTH, 3, "test");
  await addTargetDay("東京", MONTH, 5, "test");
  check("対象日を足せる（重複なし・並び順）", JSON.stringify(await getTargetDays("東京", MONTH)) === "[3,5]");
  await removeTargetDay("東京", MONTH, 5);
  check("対象日を消せる", JSON.stringify(await getTargetDays("東京", MONTH)) === "[3]");

  await db.close();
  console.log(`\n結果：${passed} 件 OK / ${failures.length} 件 NG`);
  if (failures.length) {
    for (const f of failures) console.log(`  NG ${f}`);
    process.exitCode = 1;
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error("試験が途中で止まりました:", err);
    process.exit(1);
  });
