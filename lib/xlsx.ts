/**
 * Excel（.xlsx）の最初のシートを、文字の表（string[][]）として読む小さな読み取り処理。
 * 外部のライブラリを入れずに済むよう、ブラウザ標準の DecompressionStream で zip を開き、
 * シートのXMLを DOMParser で読む。ブラウザ専用（社員リストの取り込み画面で使う）。
 *
 * 対応：共有文字列・インライン文字列・数値・真偽値。数式は計算済みの値を読む。
 * 非対応：暗号化ファイル、zip64、日付の書式変換（数値のまま返る）。
 */

type ZipEntry = { name: string; method: number; compressedSize: number; localOffset: number };

function readEntries(buf: DataView): ZipEntry[] {
  // 末尾の「中央ディレクトリの終わり」レコード（0x06054b50）を探す
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
    if (buf.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error("Excelファイルとして読めませんでした");
  const count = buf.getUint16(eocd + 10, true);
  let p = buf.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];
  const decoder = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (buf.getUint32(p, true) !== 0x02014b50) throw new Error("Excelファイルの中身が壊れています");
    const method = buf.getUint16(p + 10, true);
    const compressedSize = buf.getUint32(p + 20, true);
    const nameLen = buf.getUint16(p + 28, true);
    const extraLen = buf.getUint16(p + 30, true);
    const commentLen = buf.getUint16(p + 32, true);
    const localOffset = buf.getUint32(p + 42, true);
    const name = decoder.decode(new Uint8Array(buf.buffer, buf.byteOffset + p + 46, nameLen));
    entries.push({ name, method, compressedSize, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function readEntryText(bytes: ArrayBuffer, entry: ZipEntry): Promise<string> {
  const view = new DataView(bytes);
  const p = entry.localOffset;
  const nameLen = view.getUint16(p + 26, true);
  const extraLen = view.getUint16(p + 28, true);
  const start = p + 30 + nameLen + extraLen;
  const data = new Uint8Array(bytes, start, entry.compressedSize);
  if (entry.method === 0) return new TextDecoder().decode(data);
  if (entry.method !== 8) throw new Error("このExcelファイルの圧縮形式には対応していません");
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).text();
}

function colIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** 要素の中の <t> をつなげた文字（ふりがな <rPh> は除く） */
function textOf(el: Element): string {
  let s = "";
  for (const t of Array.from(el.getElementsByTagName("t"))) {
    if (t.parentElement?.localName === "rPh") continue;
    s += t.textContent ?? "";
  }
  return s;
}

export async function readFirstSheet(bytes: ArrayBuffer): Promise<string[][]> {
  const entries = readEntries(new DataView(bytes));
  const find = (name: string) => entries.find((e) => e.name === name);
  const parser = new DOMParser();

  // 最初のシートの場所を workbook.xml と関係ファイルから決める（なければ sheet1.xml）
  let sheetPath = "xl/worksheets/sheet1.xml";
  const wbEntry = find("xl/workbook.xml");
  const relsEntry = find("xl/_rels/workbook.xml.rels");
  if (wbEntry && relsEntry) {
    const wb = parser.parseFromString(await readEntryText(bytes, wbEntry), "application/xml");
    const rels = parser.parseFromString(await readEntryText(bytes, relsEntry), "application/xml");
    const firstSheet = wb.getElementsByTagName("sheet")[0];
    const rid = firstSheet?.getAttribute("r:id") ?? firstSheet?.getAttributeNS(
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "id"
    );
    const rel = Array.from(rels.getElementsByTagName("Relationship")).find((r) => r.getAttribute("Id") === rid);
    const target = rel?.getAttribute("Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }

  const shared: string[] = [];
  const sstEntry = find("xl/sharedStrings.xml");
  if (sstEntry) {
    const sst = parser.parseFromString(await readEntryText(bytes, sstEntry), "application/xml");
    for (const si of Array.from(sst.getElementsByTagName("si"))) shared.push(textOf(si));
  }

  const sheetEntry = find(sheetPath);
  if (!sheetEntry) throw new Error("Excelファイルにシートが見つかりません");
  const sheet = parser.parseFromString(await readEntryText(bytes, sheetEntry), "application/xml");

  const table: string[][] = [];
  for (const row of Array.from(sheet.getElementsByTagName("row"))) {
    const cells: string[] = [];
    let next = 0;
    for (const c of Array.from(row.getElementsByTagName("c"))) {
      const ref = c.getAttribute("r");
      const idx = ref ? colIndex(ref) : next;
      next = idx + 1;
      const type = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      let value: string;
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = textOf(c);
      else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
      else value = v;
      cells[idx] = value;
    }
    table.push(Array.from(cells, (x) => x ?? ""));
  }
  return table.filter((r) => r.some((x) => x.trim() !== ""));
}
