/**
 * 通勤交通費（定期券でない人）の合計。
 * 運賃改定があれば、変更日より前の出勤日は元の料金、変更日からは変更後の料金で足す。
 * 集計と申請ログの金額がずれないよう、どちらもこの計算を使う。
 */
export function commuteFareTotal(
  app: { 対象月: string; 片道単価: string; 運賃改定有無: string; 変更後料金: string; 運賃変更日: string },
  dates: { 日: string; 種別: string }[]
): number {
  const baseFee = Number(app.片道単価) || 0;
  // 変更後の料金か日付が空の申請（入力の確認を入れる前のもの）は、元の料金のまま計算する
  const changed = app.運賃改定有無 === "TRUE" && Boolean(app.変更後料金) && Boolean(app.運賃変更日);
  const newFee = Number(app.変更後料金) || 0;

  return dates.reduce((sum, d) => {
    const date = `${app.対象月}-${String(d.日).padStart(2, "0")}`;
    const fee = changed && date >= app.運賃変更日 ? newFee : baseFee;
    return sum + (d.種別 === "round" ? fee * 2 : d.種別 === "one" ? fee : 0);
  }, 0);
}
