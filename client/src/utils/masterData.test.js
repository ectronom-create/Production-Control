import { describe, it, expect } from "vitest";
import { buildMaster, normSerial, normIccid, iccidKey, REASONS } from "./masterData";

let n = 0;
const meter = (batch, o = {}) => {
  n++;
  return {
    batch,
    device_pallet_number: "P1",
    device_box_number: "B1",
    factory_serial_number: `FSN${String(n).padStart(6, "0")}`,
    date_of_manufactory: "2026-10-01",
    serial_number: `062621${String(n).padStart(9, "0")}`,
    module_imei: `IMEI${n}`,
    module_iccid: `8996800000000${String(n).padStart(6, "0")}F`,
    ...o,
  };
};

describe("normalizers", () => {
  it("pads short digit serials to 15 and keeps others", () => {
    expect(normSerial("62621000029442")).toBe("062621000029442");
    expect(normSerial(" 062621000029442 ")).toBe("062621000029442");
    expect(normSerial("ABC123")).toBe("ABC123");
  });
  it("adds F to 19-digit ICCIDs only", () => {
    expect(normIccid("8996800000000000001")).toBe("8996800000000000001F");
    expect(normIccid("8996800000000000001F")).toBe("8996800000000000001F");
    expect(normIccid("89968000000000000012")).toBe("89968000000000000012");
  });
  it("ICCID key ignores case and trailing F", () => {
    expect(iccidKey("8996800000000000001f")).toBe("8996800000000000001");
    expect(iccidKey("8996800000000000001")).toBe("8996800000000000001");
  });
});

describe("buildMaster", () => {
  it("keeps every shipped meter, sorted by batch number", () => {
    const res = buildMaster({ shipped: [meter("Batch 10"), meter("Batch 2"), meter("Batch 1")] });
    expect(res.ok).toBe(true);
    expect(res.shipped.map((r) => r.batch)).toEqual(["Batch 1", "Batch 2", "Batch 10"]);
    expect(res.stats.total).toBe(3);
    expect(res.notShipped).toEqual([]);
  });

  it("counts serial padding and ICCID fixes", () => {
    const res = buildMaster({
      shipped: [meter("Batch 1", { serial_number: "62621000000999", module_iccid: "8996800000000000999" })],
    });
    expect(res.shipped[0].serial_number).toBe("062621000000999");
    expect(res.shipped[0].module_iccid).toBe("8996800000000000999F");
    expect(res.stats.padded).toBe(1);
    expect(res.stats.iccidFixed).toBe(1);
  });

  it("fails on duplicates across batches, with batch / pallet / box", () => {
    const a = meter("Batch 1", { device_pallet_number: "PA", device_box_number: "BA" });
    const b = meter("Batch 2", { module_iccid: a.module_iccid.replace(/F$/, ""), device_pallet_number: "PB" });
    const res = buildMaster({ shipped: [a, b] });
    expect(res.ok).toBe(false);
    expect(res.duplicates[0].field).toBe("Module_ICCID");
    expect(res.duplicates[0].rows).toEqual([
      { batch: "Batch 1", pallet: "PA", box: "BA" },
      { batch: "Batch 2", pallet: "PB", box: "B1" },
    ]);
  });

  it("logs shipped meters with a bad serial format", () => {
    const res = buildMaster({ shipped: [meter("Batch 1"), meter("Batch 1", { serial_number: "999999999999999" })] });
    expect(res.stats.shipped).toBe(1);
    expect(res.removed).toHaveLength(1);
    expect(res.removed[0].reason).toBe(REASONS.badSerial);
  });

  it("applies the unshipped rules a–d", () => {
    const s = meter("Batch 1");
    const reg = [
      { factory_serial_number: s.factory_serial_number, serial_number: s.serial_number, module_iccid: s.module_iccid }, // shipped itself
      { factory_serial_number: "U1", serial_number: "062621900000001", module_iccid: s.module_iccid.replace(/F$/, "") }, // a
      { factory_serial_number: "U2", serial_number: s.serial_number, module_iccid: "8996800000000777777F" }, // b
      { factory_serial_number: "U3", serial_number: "062621900000003", module_iccid: "" }, // c
      { factory_serial_number: "U4", serial_number: "062621900000004", module_iccid: "8996800000000888888F" }, // d
      { factory_serial_number: "U5", serial_number: "062621900000005", module_iccid: "8996800000000888888" }, // d
      { factory_serial_number: "U6", serial_number: "12345", module_iccid: "8996800000000555555F" }, // bad format
      { factory_serial_number: "U7", serial_number: "062621900000007", module_iccid: "8996800000000666666F" }, // kept
    ];
    const res = buildMaster({ shipped: [s], registry: reg });
    expect(res.ok).toBe(true);
    expect(res.notShipped.map((r) => r.factory_serial_number)).toEqual(["U7"]);
    expect(res.stats.removedBy).toEqual({
      [REASONS.iccidShipped]: 1,
      [REASONS.serialShipped]: 1,
      [REASONS.noIccid]: 1,
      [REASONS.iccidRepeated]: 2,
      [REASONS.badSerial]: 1,
    });
    expect(res.stats.total).toBe(2);
    expect(res.stats.uniqueIccids).toBe(2);
  });

  it("summarises each batch", () => {
    const res = buildMaster({
      shipped: [
        meter("Batch 1", { device_pallet_number: "P1", device_box_number: "B1", date_of_manufactory: "2026-09-02" }),
        meter("Batch 1", { device_pallet_number: "P1", device_box_number: "B2", date_of_manufactory: "2026-08-02" }),
        meter("Batch 1", { device_pallet_number: "P2", device_box_number: "B3", date_of_manufactory: "2026-10-01" }),
      ],
    });
    expect(res.batches[0]).toMatchObject({ name: "Batch 1", meters: 3, pallets: 2, boxes: 3, from: "2026-08-02", to: "2026-10-01" });
  });
});
