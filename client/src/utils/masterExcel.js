/*
 * Writes the cleaned master (from buildMaster) to two .xlsx files with ExcelJS:
 *   MT212_Master_Clean_YYYY-MM-DD.xlsx and MT212_Removed_Log_YYYY-MM-DD.xlsx
 * Data cells are Text ("@"). Summary counts stay numeric so the OK/CHECK
 * formulas can compare them with the COUNTIFS results.
 */
import { METER_FIELDS } from "./masterData";

const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
const TOTAL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDDEBF7" } };
const HEADER_FONT = { bold: true, color: { argb: "FFFFFFFF" } };
const TEXT = "@";

// Lets the browser repaint between big sheets so the page does not look frozen.
const breathe = () => new Promise((r) => setTimeout(r, 0));

const sheetRef = (name) => `'${name.replace(/'/g, "''")}'`;
export const safeSheetName = (name) => String(name).replace(/[[\]:*?/\\]/g, "-").slice(0, 31);

/** Adds a sheet: Text columns, styled header, frozen, filtered, auto-sized. */
function addTableSheet(wb, name, headers, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  const widths = headers.map((h) => h.length);
  for (const r of rows) {
    for (let i = 0; i < r.length; i++) {
      const len = r[i] ? String(r[i]).length : 0;
      if (len > widths[i]) widths[i] = len;
    }
  }
  ws.columns = headers.map((h, i) => ({ header: h, width: Math.min(60, widths[i] + 2), style: { numFmt: TEXT } }));
  ws.addRows(rows);
  styleHeader(ws, headers.length);
  return ws;
}

function styleHeader(ws, count) {
  const row = ws.getRow(1);
  for (let c = 1; c <= count; c++) {
    const cell = row.getCell(c);
    cell.font = HEADER_FONT;
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: "middle" };
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: count } };
}

const meterValues = (r) => METER_FIELDS.map(([k]) => r[k] ?? "");
const METER_HEADERS = METER_FIELDS.map(([, label]) => label);

function download(buffer, filename) {
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Keep the file alive long enough for a "Save as" dialog on a large file.
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
}

/** Builds both workbooks. Returns { master, removed } ExcelJS workbooks. */
export async function buildMasterWorkbooks(result) {
  const { default: ExcelJS } = await import("exceljs");
  const { batches, shipped, notShipped, removed, stats } = result;

  const wb = new ExcelJS.Workbook();
  wb.creator = "ECTRON Production Control";
  wb.calcProperties.fullCalcOnLoad = true; // formulas recalculate on open

  // ── Summary (first sheet) ──
  const sum = wb.addWorksheet("Summary", { views: [{ state: "frozen", ySplit: 1 }] });
  const sumHeaders = ["Group", "Meters", "Pallets", "Boxes", "Manufacturing from", "Manufacturing to", "Check: rows in Master", "Check: rows in own sheet", "Status"];
  sum.columns = sumHeaders.map((h, i) => ({ header: h, width: i === 0 ? 30 : Math.max(14, h.length + 2) }));
  ["A", "E", "F"].forEach((c) => (sum.getColumn(c).numFmt = TEXT));
  styleHeader(sum, sumHeaders.length);

  const status = (r) => ({ formula: `IF(AND(G${r}=B${r},H${r}=B${r}),"OK","CHECK")`, result: "OK" });
  let r = 2;
  const firstBatchRow = r;
  for (const b of batches) {
    const sheet = sheetRef(safeSheetName(b.name));
    sum.getRow(r).values = [
      b.name,
      b.meters,
      b.pallets,
      b.boxes,
      b.from,
      b.to,
      { formula: `COUNTIFS('Master Data'!A:A,"Shipped",'Master Data'!B:B,A${r})`, result: b.meters },
      { formula: `COUNTA(${sheet}!A:A)-1`, result: b.meters },
      status(r),
    ];
    r++;
  }
  const lastBatchRow = r - 1;
  const hasBatches = batches.length > 0;
  const range = (col) => (hasBatches ? `SUM(${col}${firstBatchRow}:${col}${lastBatchRow})` : "0");

  const totalRow = r++;
  sum.getRow(totalRow).values = [
    "Total shipped",
    { formula: range("B"), result: stats.shipped },
    stats.pallets,
    stats.boxes,
    batches.map((b) => b.from).filter(Boolean).sort()[0] || "",
    batches.map((b) => b.to).filter(Boolean).sort().pop() || "",
    { formula: `COUNTIF('Master Data'!A:A,"Shipped")`, result: stats.shipped },
    { formula: range("H"), result: stats.shipped },
    status(totalRow),
  ];
  const notRow = r++;
  sum.getRow(notRow).values = [
    "Not shipped",
    stats.notShipped,
    "",
    "",
    "",
    "",
    { formula: `COUNTIF('Master Data'!A:A,"Not shipped")`, result: stats.notShipped },
    { formula: `COUNTA('Not Shipped'!A:A)-1`, result: stats.notShipped },
    status(notRow),
  ];
  const grandRow = r++;
  sum.getRow(grandRow).values = [
    "Grand total",
    { formula: `B${totalRow}+B${notRow}`, result: stats.total },
    "",
    "",
    "",
    "",
    { formula: `COUNTA('Master Data'!A:A)-1`, result: stats.total },
    { formula: `H${totalRow}+H${notRow}`, result: stats.total },
    status(grandRow),
  ];
  const grand = sum.getRow(grandRow);
  for (let c = 1; c <= sumHeaders.length; c++) {
    grand.getCell(c).font = { bold: true };
    grand.getCell(c).fill = TOTAL_FILL;
  }
  r++;
  sum.getRow(r++).values = ["Unique ICCIDs", stats.uniqueIccids];
  sum.getRow(r++).values = ["Unique meter serial numbers", stats.uniqueSerials];

  // ── Master Data ──
  const masterRows = [
    ...shipped.map((m) => ["Shipped", m.batch, ...meterValues(m)]),
    ...notShipped.map((m) =>
      METER_FIELDS.reduce(
        (row, [k], i) => {
          if (k === "factory_serial_number" || k === "serial_number" || k === "module_iccid") row[i + 2] = m[k];
          return row;
        },
        ["Not shipped", "", ...METER_FIELDS.map(() => "")],
      ),
    ),
  ];
  await breathe();
  addTableSheet(wb, "Master Data", ["Status", "Batch", ...METER_HEADERS], masterRows);

  // ── One sheet per batch ──
  for (const b of batches) {
    await breathe();
    addTableSheet(wb, safeSheetName(b.name), ["Batch", ...METER_HEADERS], b.rows.map((m) => [m.batch, ...meterValues(m)]));
  }

  // ── Not Shipped (empty with headers when there is no registry; rows can be added by hand) ──
  addTableSheet(
    wb,
    "Not Shipped",
    ["Factory serial number", "Serial_number", "Module_ICCID"],
    notShipped.map((m) => [m.factory_serial_number, m.serial_number, m.module_iccid]),
  );

  // ── Removed log ──
  const log = new ExcelJS.Workbook();
  log.creator = "ECTRON Production Control";
  addTableSheet(
    log,
    "Removed",
    ["Status", "Factory serial number", "Serial_number", "Module_ICCID", "Reason"],
    removed.map((x) => [x.status, x.factory_serial_number, x.serial_number, x.module_iccid, x.reason]),
  );

  return { master: wb, removed: log };
}

export async function downloadMasterFiles(result, date) {
  const { master, removed } = await buildMasterWorkbooks(result);
  await breathe();
  download(await master.xlsx.writeBuffer(), `MT212_Master_Clean_${date}.xlsx`);
  // The removed log only downloads when something was actually removed.
  if (result.removed.length > 0) {
    download(await removed.xlsx.writeBuffer(), `MT212_Removed_Log_${date}.xlsx`);
  }
}
