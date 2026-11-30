import { useState } from "react";
import { Database, X } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { useLanguage } from "../../context/LanguageContext";
import { useLine } from "../../context/LineContext";
import { SUPABASE_PAGE_SIZE as PAGE } from "../../utils/fetchAllRows";
import { getTodayString } from "../../utils/date";
import { buildMaster, METER_FIELDS } from "../../utils/masterData";

/*
 * "Download Master": all shipment batches of the current line → one cleaned
 * master .xlsx + a removed-rows log. Read-only: nothing is written to Supabase.
 */
export default function DownloadMasterButton() {
  const { isArabic } = useLanguage();
  const { line } = useLine();
  const L = (ar, en) => (isArabic ? ar : en);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState(null); // { message, duplicates? }
  const [done, setDone] = useState(null);

  async function run() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setProgress(L("تحميل الباتشات…", "Loading batches…"));
      const { data: batches, error: bErr } = await supabase.from("shipment_batches").select("id, batch_name").eq("line", line);
      if (bErr) throw bErr;
      const nameById = new Map((batches || []).map((b) => [b.id, b.batch_name]));
      if (!nameById.size) throw new Error(L("لا توجد باتشات لهذا الخط.", "No batches for this line."));

      // Keyset paging (id > last id), one chain per batch in parallel. Offset
      // paging re-scans every earlier row (and runs the RLS check on each), so
      // the last pages of a 100k table hit the statement timeout.
      const cols = ["id", "batch_id", ...METER_FIELDS.map(([k]) => k)].join(", ");
      let loaded = 0;
      const showLoaded = () =>
        setProgress(L(`تحميل العدادات… ${loaded.toLocaleString("en-US")}`, `Loading meters… ${loaded.toLocaleString("en-US")}`));
      showLoaded();
      const loadBatch = async (batchId) => {
        const out = [];
        let lastId = 0;
        for (;;) {
          let res;
          for (let attempt = 0; attempt < 3; attempt++) {
            res = await supabase
              .from("batch_meter_records")
              .select(cols)
              .eq("batch_id", batchId)
              .gt("id", lastId)
              .order("id", { ascending: true })
              .limit(PAGE);
            if (!res.error) break;
          }
          if (res.error) throw res.error;
          const rows = res.data || [];
          out.push(...rows);
          loaded += rows.length;
          showLoaded();
          if (rows.length < PAGE) return out;
          lastId = rows[rows.length - 1].id;
        }
      };
      const meters = (await Promise.all([...nameById.keys()].map(loadBatch))).flat();

      setProgress(L(`تنظيف ${meters.length.toLocaleString("en-US")} عداد…`, `Cleaning ${meters.length.toLocaleString("en-US")} meters…`));
      const result = buildMaster({ shipped: meters.map((m) => ({ ...m, batch: nameById.get(m.batch_id) })) });
      if (!result.ok) {
        setError({
          message: L("في تكرار في بيانات الشحنات، ما تم إنشاء الملف.", "Duplicates found in the shipments; the file was not created."),
          duplicates: result.duplicates,
        });
        return;
      }

      setProgress(L("كتابة ملف الإكسل…", "Writing the Excel file…"));
      const { downloadMasterFiles } = await import("../../utils/masterExcel");
      await downloadMasterFiles(result, getTodayString());
      setDone(result.stats);
    } catch (e) {
      console.warn("Download master failed:", e);
      setError({ message: e?.message || L("تعذر إنشاء الملف.", "Could not create the file.") });
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  const n = (v) => Number(v || 0).toLocaleString("en-US");

  return (
    <>
      <button
        type="button"
        className="btn-outline"
        onClick={run}
        disabled={busy}
        title={L("ملف ماستر نظيف لكل الباتشات", "Clean master of all batches")}
        style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "white", opacity: busy ? 0.7 : 1 }}
      >
        {busy ? <span className="spinner" /> : <Database size={15} />}
        {busy ? progress || L("جاري التجهيز…", "Preparing…") : L("تنزيل الماستر", "Download Master")}
      </button>

      {(error || done) && (
        <div className="modal-backdrop" onClick={() => { setError(null); setDone(null); }}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            dir={isArabic ? "rtl" : "ltr"}
            style={{ maxWidth: 720, width: "95%", maxHeight: "85vh", overflow: "auto", padding: 22 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0, color: error ? "#dc2626" : "#16a34a" }}>
                {error ? L("تعذر إنشاء الماستر", "Master not created") : L("تم تنزيل الماستر", "Master downloaded")}
              </h3>
              <button type="button" className="btn-close" onClick={() => { setError(null); setDone(null); }}>
                <X size={18} />
              </button>
            </div>

            {done && (
              <div style={{ display: "grid", gap: 6, fontSize: "0.9rem" }}>
                <div>{L("مشحون", "Shipped")}: <b>{n(done.shipped)}</b> · {L("بليت", "pallets")} {n(done.pallets)} · {L("بوكس", "boxes")} {n(done.boxes)}</div>
                <div>{L("غير مشحون", "Not shipped")}: <b>{n(done.notShipped)}</b> · {L("الإجمالي", "Grand total")}: <b>{n(done.total)}</b></div>
                <div>{L("ICCID فريدة", "Unique ICCIDs")}: {n(done.uniqueIccids)} · {L("سيريالات فريدة", "Unique serials")}: {n(done.uniqueSerials)}</div>
                <div>{L("محذوف", "Removed")}: {n(done.removed)} · {L("سيريال أضيف له صفر", "Serials padded")}: {n(done.padded)} · {L("ICCID أضيف له F", "ICCIDs given F")}: {n(done.iccidFixed)}</div>
              </div>
            )}

            {error && (
              <>
                <p style={{ margin: "0 0 10px", fontWeight: 600 }}>{error.message}</p>
                {error.duplicates && (
                  <table style={{ width: "100%", fontSize: "0.82rem" }}>
                    <thead>
                      <tr>
                        <th>{L("الحقل", "Field")}</th>
                        <th>{L("القيمة", "Value")}</th>
                        <th>{L("الباتش / البليت / البوكس", "Batch / Pallet / Box")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {error.duplicates.slice(0, 200).map((d, i) => (
                        <tr key={i}>
                          <td>{d.field}</td>
                          <td style={{ fontFamily: "monospace" }}>{d.value}</td>
                          <td>{d.rows.map((x) => `${x.batch} / ${x.pallet || "—"} / ${x.box || "—"}`).join(" · ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {error.duplicates?.length > 200 && (
                  <p style={{ color: "#64748b", fontSize: "0.8rem" }}>
                    {L(`يظهر أول 200 من ${error.duplicates.length}`, `Showing the first 200 of ${error.duplicates.length}`)}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
