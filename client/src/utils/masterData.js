/*
 * Master data cleaning — pure functions, no Supabase, no Excel.
 *
 * Shipments (batch_meter_records) are the source of truth. An optional
 * registry of produced meters adds the "Not shipped" rows; without one the
 * master is the shipped meters only.
 */

export const METER_FIELDS = [
  ["device_pallet_number", "Device_pallet_number"],
  ["device_box_number", "Device_box_number"],
  ["factory_serial_number", "Factory serial number"],
  ["date_of_manufactory", "Date_of_manufactory"],
  ["hardware_version", "Hardware_version"],
  ["lot_number", "Lot_number"],
  ["serial_number", "Serial_number"],
  ["logic_device_name", "Logic_device_name"],
  ["app_software_version", "App_software_version"],
  ["legal_software_version", "Legal_software_version"],
  ["module_software_version", "Module_software_version"],
  ["module_imei", "Module_IMEI"],
  ["module_iccid", "Module_ICCID"],
];

export const SERIAL_RE = /^062621\d{9}$/;

export const REASONS = {
  badSerial: "Serial number not in 062621xxxxxxxxx format",
  iccidShipped: "ICCID belongs to a shipped meter (shipment is correct)",
  serialShipped: "Serial number belongs to a shipped meter",
  noIccid: "No ICCID",
  iccidRepeated: "ICCID repeated on several unshipped meters, not in any shipment",
};

const text = (v) => (v == null ? "" : String(v).trim());

/** Digits-only serials shorter than 15 get leading zeros. */
export function normSerial(v) {
  const s = text(v);
  return /^\d{1,14}$/.test(s) ? s.padStart(15, "0") : s;
}

/** 19-digit ICCIDs get the trailing "F"; anything else stays as it is. */
export function normIccid(v) {
  const s = text(v);
  return /^\d{19}$/.test(s) ? `${s}F` : s;
}

/** Comparison key for ICCIDs: uppercase, no trailing F. */
export function iccidKey(v) {
  return text(v).toUpperCase().replace(/F$/, "");
}

/** "Batch 12" → 12 (batches without a number sort last). */
export function batchNumber(name) {
  const m = String(name || "").match(/\d+/);
  return m ? parseInt(m[0], 10) : Number.MAX_SAFE_INTEGER;
}

const cmpText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function findDuplicates(rows, checks) {
  const out = [];
  for (const [label, get] of checks) {
    const seen = new Map();
    for (const r of rows) {
      const v = get(r);
      if (!v) continue;
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v).push(r);
    }
    for (const [value, list] of seen) {
      if (list.length > 1) {
        out.push({
          field: label,
          value,
          rows: list.map((r) => ({ batch: r.batch, pallet: r.device_pallet_number, box: r.device_box_number })),
        });
      }
    }
  }
  return out;
}

/**
 * @param {object}   input
 * @param {object[]} input.shipped   rows with `batch` + the 13 meter fields (snake_case)
 * @param {object[]} [input.registry] rows with factory_serial_number, serial_number, module_iccid
 * @returns {{ok: true, shipped, notShipped, removed, batches, stats} | {ok: false, error, duplicates}}
 */
export function buildMaster({ shipped = [], registry = [] }) {
  let padded = 0;
  let iccidFixed = 0;

  // Step 1 — normalize everything as text
  const ship = shipped.map((raw) => {
    const r = { batch: text(raw.batch) };
    for (const [k] of METER_FIELDS) r[k] = text(raw[k]);
    const sn = normSerial(r.serial_number);
    if (sn !== r.serial_number) padded++;
    r.serial_number = sn;
    const ic = normIccid(r.module_iccid);
    if (ic !== r.module_iccid) iccidFixed++;
    r.module_iccid = ic;
    return r;
  });

  // Step 2 — shipments must be unique
  const shipDups = findDuplicates(ship, [
    ["Factory serial number", (r) => r.factory_serial_number],
    ["Serial_number", (r) => r.serial_number],
    ["Module_IMEI", (r) => r.module_imei],
    ["Module_ICCID", (r) => iccidKey(r.module_iccid)],
  ]);
  if (shipDups.length) return { ok: false, error: "duplicates_in_shipments", duplicates: shipDups };

  const removed = [];
  const drop = (status, r, reason) =>
    removed.push({
      status,
      factory_serial_number: r.factory_serial_number,
      serial_number: r.serial_number,
      module_iccid: r.module_iccid,
      reason,
    });

  // Step 3 — serial format, then unshipped rules
  const keptShip = [];
  for (const r of ship) {
    if (SERIAL_RE.test(r.serial_number)) keptShip.push(r);
    else drop("Shipped", r, REASONS.badSerial);
  }

  const shipFsn = new Set(ship.map((r) => r.factory_serial_number).filter(Boolean));
  const shipIccid = new Set(keptShip.map((r) => iccidKey(r.module_iccid)).filter(Boolean));
  const shipSerial = new Set(keptShip.map((r) => r.serial_number));

  const candidates = [];
  for (const raw of registry) {
    const r = {
      factory_serial_number: text(raw.factory_serial_number),
      serial_number: normSerial(raw.serial_number),
      module_iccid: normIccid(raw.module_iccid),
    };
    if (shipFsn.has(r.factory_serial_number)) continue; // already shipped
    if (r.serial_number !== text(raw.serial_number)) padded++;
    if (r.module_iccid !== text(raw.module_iccid)) iccidFixed++;
    if (!SERIAL_RE.test(r.serial_number)) drop("Not shipped", r, REASONS.badSerial);
    else if (r.module_iccid && shipIccid.has(iccidKey(r.module_iccid))) drop("Not shipped", r, REASONS.iccidShipped);
    else if (shipSerial.has(r.serial_number)) drop("Not shipped", r, REASONS.serialShipped);
    else if (!r.module_iccid) drop("Not shipped", r, REASONS.noIccid);
    else candidates.push(r);
  }
  const keyCount = new Map();
  for (const r of candidates) {
    const k = iccidKey(r.module_iccid);
    keyCount.set(k, (keyCount.get(k) || 0) + 1);
  }
  const notShipped = [];
  for (const r of candidates) {
    if (keyCount.get(iccidKey(r.module_iccid)) > 1) drop("Not shipped", r, REASONS.iccidRepeated);
    else notShipped.push(r);
  }

  // Sort: shipped by batch number, pallet, box, factory serial; unshipped by factory serial
  keptShip.sort(
    (a, b) =>
      batchNumber(a.batch) - batchNumber(b.batch) ||
      cmpText(a.batch, b.batch) ||
      cmpText(a.device_pallet_number, b.device_pallet_number) ||
      cmpText(a.device_box_number, b.device_box_number) ||
      cmpText(a.factory_serial_number, b.factory_serial_number),
  );
  notShipped.sort((a, b) => cmpText(a.factory_serial_number, b.factory_serial_number));

  // Final check across the whole master
  const all = [...keptShip.map((r) => ({ ...r })), ...notShipped.map((r) => ({ ...r, batch: "Not shipped" }))];
  const finalDups = findDuplicates(all, [
    ["Factory serial number", (r) => r.factory_serial_number],
    ["Serial_number", (r) => r.serial_number],
    ["Module_ICCID", (r) => iccidKey(r.module_iccid)],
  ]);
  if (finalDups.length) return { ok: false, error: "duplicates_in_master", duplicates: finalDups };

  // Per-batch summary
  const byBatch = new Map();
  for (const r of keptShip) {
    if (!byBatch.has(r.batch)) byBatch.set(r.batch, []);
    byBatch.get(r.batch).push(r);
  }
  const batches = [...byBatch.entries()].map(([name, rows]) => {
    const dates = rows.map((r) => r.date_of_manufactory).filter(Boolean).sort();
    return {
      name,
      rows,
      meters: rows.length,
      pallets: new Set(rows.map((r) => r.device_pallet_number)).size,
      boxes: new Set(rows.map((r) => r.device_box_number)).size,
      from: dates[0] || "",
      to: dates[dates.length - 1] || "",
    };
  });

  const removedBy = {};
  for (const r of removed) removedBy[r.reason] = (removedBy[r.reason] || 0) + 1;

  return {
    ok: true,
    shipped: keptShip,
    notShipped,
    removed,
    batches,
    stats: {
      shipped: keptShip.length,
      notShipped: notShipped.length,
      total: keptShip.length + notShipped.length,
      pallets: new Set(keptShip.map((r) => r.device_pallet_number)).size,
      boxes: new Set(keptShip.map((r) => r.device_box_number)).size,
      uniqueIccids: new Set(all.map((r) => iccidKey(r.module_iccid)).filter(Boolean)).size,
      uniqueSerials: new Set(all.map((r) => r.serial_number)).size,
      removed: removed.length,
      removedBy,
      padded,
      iccidFixed,
    },
  };
}
