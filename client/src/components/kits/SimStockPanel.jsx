import { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Plus, Trash2, X } from "lucide-react";
import { supabase } from "../../supabaseClient";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { useLine } from "../../context/LineContext";
import { fetchAllRows } from "../../utils/fetchAllRows";
import { getTodayString } from "../../utils/date";
import { C, card, sectionTitle } from "../dashboard/dashTheme";

const num = (v) => Math.round(v || 0).toLocaleString("en-US");

/**
 * SIM card stock for the current line.
 * In: sim_cards rows (deliveries / opening stock). Out: only the SIM count the
 * supervisor typed in each report (sims_used) from the first delivery date on.
 * The report's output is never used: it includes re-tested defective meters
 * that already got their SIM earlier.
 */
export function computeSimStock(allDeliveries, reports) {
  // History entries (counts_in_stock = false) are kept for the record only
  const deliveries = allDeliveries.filter((d) => d.counts_in_stock !== false);
  if (!deliveries.length) return null;
  const startDate = deliveries.reduce((m, d) => (d.date < m ? d.date : m), deliveries[0].date);
  const received = deliveries.reduce((s, d) => s + (parseInt(d.quantity, 10) || 0), 0);
  let used = 0;
  let missing = 0;
  for (const r of reports) {
    if (!r.date || r.date < startDate) continue;
    if (r.sims_used == null) missing += 1;
    else used += parseInt(r.sims_used, 10) || 0;
  }
  return { startDate, received, used, remaining: received - used, missing };
}

export default function SimStockPanel() {
  const { user } = useAuth();
  const { isArabic } = useLanguage();
  const { line } = useLine();
  const L = (ar, en) => (isArabic ? ar : en);
  const isAdmin = user?.access === "admin";

  const [deliveries, setDeliveries] = useState([]);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [qty, setQty] = useState("");
  const [date, setDate] = useState(getTodayString());
  const [notes, setNotes] = useState("");
  const [batchName, setBatchName] = useState("");
  const [provider, setProvider] = useState("Omantel");
  const [requestDate, setRequestDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showUsage, setShowUsage] = useState(false);

  const load = useCallback(async () => {
    const [d, r] = await Promise.all([
      supabase.from("sim_cards").select("*").eq("line", line).order("date", { ascending: false }),
      fetchAllRows(() => supabase.from("production_records").select("id, date, achieved, sims_used, team_name, entered_by, notes").eq("line", line).order("id", { ascending: true })),
    ]);
    if (d.error) {
      setError(L("جدول الشرائح غير موجود بعد في قاعدة البيانات.", "The SIM table is not in the database yet."));
      return;
    }
    setError("");
    setDeliveries(d.data || []);
    setReports(r.data || []);
  }, [line]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const stock = useMemo(() => computeSimStock(deliveries, reports), [deliveries, reports]);
  // Received per operator (Ooredoo / Omantel), all batches including history
  const byProvider = useMemo(() => {
    const m = {};
    deliveries.forEach((d) => {
      const k = d.provider || "";
      if (k) m[k] = (m[k] || 0) + (parseInt(d.quantity, 10) || 0);
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [deliveries]);
  const historyCount = deliveries.filter((d) => d.counts_in_stock === false).length;
  const historyTotal = useMemo(
    () => deliveries.filter((d) => d.counts_in_stock === false).reduce((s, d) => s + (parseInt(d.quantity, 10) || 0), 0),
    [deliveries],
  );

  // Usage history: every report with a SIM count since the stock started, newest first
  const usage = useMemo(() => {
    if (!stock) return [];
    return reports
      .filter((r) => r.date && r.date >= stock.startDate && r.sims_used != null)
      .map((r) => {
        const text = `${r.team_name || ""} ${r.notes || ""}`.toLowerCase();
        const shift = text.includes("evening") || text.includes("مسا") ? "Evening" : text.includes("morning") || text.includes("صباح") ? "Morning" : "";
        return {
          id: r.id,
          date: r.date,
          shift,
          team: (r.team_name || "").split(" - ")[0].replace(/\[.*?\]/, "").trim(),
          by: r.entered_by || "",
          qty: parseInt(r.sims_used, 10) || 0,
        };
      })
      .sort((a, b) => (a.date === b.date ? (a.shift === "Evening" ? -1 : 1) : a.date < b.date ? 1 : -1));
  }, [reports, stock]);

  async function addDelivery(e) {
    e.preventDefault();
    const q = parseInt(qty, 10);
    if (!q || q <= 0) {
      setError(L("اكتب كمية صحيحة.", "Enter a valid quantity."));
      return;
    }
    setSaving(true);
    const { error: err } = await supabase
      .from("sim_cards")
      .insert([{ line, date, quantity: q, notes: notes.trim(), batch_name: batchName.trim(), provider, request_date: requestDate, created_by: user?.name || "" }]);
    setSaving(false);
    if (err) {
      setError(L("تعذر الحفظ.", "Could not save.") + " " + (err.message || ""));
      return;
    }
    setShowForm(false);
    setQty("");
    setNotes("");
    setBatchName("");
    setRequestDate("");
    load();
  }

  async function remove(id) {
    if (!window.confirm(L("حذف هذا السجل؟", "Delete this entry?"))) return;
    const { error: err } = await supabase.from("sim_cards").delete().eq("id", id);
    if (err) setError(L("تعذر الحذف.", "Could not delete."));
    else load();
  }

  const tile = (label, value, color, sub) => (
    <div style={{ background: C.soft, borderRadius: 10, padding: "12px 14px", minWidth: 0 }}>
      <div style={{ fontSize: "0.78rem", color: C.muted }}>{label}</div>
      <div style={{ fontSize: "1.45rem", fontWeight: 800, color }}>{value}</div>
      {sub && <div style={{ fontSize: "0.74rem", color: C.muted }}>{sub}</div>}
    </div>
  );

  return (
    <section style={{ ...card, marginBottom: 20 }} dir={isArabic ? "rtl" : "ltr"}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <h3 style={{ ...sectionTitle, display: "flex", alignItems: "center", gap: 8 }}>
          <CreditCard size={18} color={C.teal} />
          {L("مخزون شرائح SIM", "SIM card stock")}
        </h3>
        {isAdmin && !error && (
          <button type="button" className="btn-outline" onClick={() => setShowForm((v) => !v)} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "white" }}>
            {showForm ? <X size={15} /> : <Plus size={15} />}
            {showForm ? L("إلغاء", "Cancel") : L("استلام شرائح", "Receive SIMs")}
          </button>
        )}
      </div>

      {error && <div style={{ color: C.bad, fontWeight: 600, fontSize: "0.86rem", marginBottom: 10 }}>{error}</div>}

      {showForm && (
        <form onSubmit={addDelivery} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 14, alignItems: "end" }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label>{L("رقم الدفعة", "Batch")}</label>
            <input value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="Batch 9" />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>{L("المشغّل", "Operator")}</label>
            <select value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="Omantel">Omantel</option>
              <option value="Ooredoo">Ooredoo</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>{L("تاريخ الطلب", "Request date")}</label>
            <input type="date" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>{L("الكمية", "Quantity")}</label>
            <input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>{L("تاريخ الاستلام", "Delivery date")}</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label>{L("ملاحظات", "Notes")}</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? <span className="spinner" /> : L("حفظ", "Save")}
          </button>
        </form>
      )}

      {!error && !stock && (
        <p style={{ margin: 0, color: C.muted, fontSize: "0.88rem" }}>
          {L("ما فيه رصيد شرائح مسجل لهالخط. سجل أول استلام عشان يبدأ الحساب.", "No SIM stock recorded for this line. Add the first delivery to start.")}
        </p>
      )}

      {stock && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            {tile(L("المتبقي", "Remaining"), num(stock.remaining), stock.remaining < 0 ? C.bad : C.navy)}
            {tile(L("المستلم", "Received"), num(stock.received), C.text, L(`من ${stock.startDate}`, `since ${stock.startDate}`))}
            {tile(L("المستخدم", "Used"), num(stock.used), C.text, L("من تقارير الإنتاج", "from production reports"))}
            {historyTotal > 0 &&
              tile(
                L("إجمالي المستلم من البداية", "Total received to date"),
                num(historyTotal + stock.received),
                C.text,
                L(`منها ${num(historyTotal)} قبل ${stock.startDate}`, `${num(historyTotal)} before ${stock.startDate}`),
              )}
          </div>
          {byProvider.length > 0 && (
            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", fontSize: "0.82rem" }}>
              <span style={{ color: C.muted }}>{L("المستلم حسب المشغّل:", "Received by operator:")}</span>
              {byProvider.map(([p, q]) => (
                <span key={p} style={{ background: C.soft, borderRadius: 6, padding: "2px 8px", color: C.text }}>
                  <strong>{p}</strong> {num(q)}
                </span>
              ))}
            </div>
          )}
          {stock.missing > 0 && (
            <div style={{ marginTop: 10, color: C.warn, fontWeight: 600, fontSize: "0.84rem" }}>
              {L(
                `${stock.missing} تقرير من ${stock.startDate} ما فيه عدد شرائح، فما انخصم منها شي. أضف العدد من «تعديل التقرير».`,
                `${stock.missing} report(s) since ${stock.startDate} have no SIM count, so nothing was deducted for them. Add it via Edit report.`,
              )}
            </div>
          )}
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: "0.82rem", fontWeight: 700, color: C.navy }}>
                {L("سجل الاستخدام", "Usage history")} ({usage.length})
              </span>
              {usage.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowUsage((v) => !v)}
                  style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "4px 10px", fontSize: "0.78rem", color: C.navy, cursor: "pointer" }}
                >
                  {showUsage ? L("إخفاء سجل الاستخدام", "Hide usage") : L(`عرض سجل الاستخدام (${usage.length})`, `Show usage (${usage.length})`)}
                </button>
              )}
            </div>
            {usage.length === 0 && (
              <div style={{ color: C.muted, fontSize: "0.84rem", padding: "6px 0" }}>{L("ما فيه استخدام مسجل للحين.", "No usage recorded yet.")}</div>
            )}
            <div style={{ maxHeight: 320, overflowY: "auto", display: showUsage ? "block" : "none" }}>
              {usage.map((u) => (
                <div key={u.id} style={{ display: "grid", gridTemplateColumns: "92px 70px minmax(0,1fr) minmax(0,1.3fr) auto", gap: 10, alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${C.border}`, fontSize: "0.85rem" }}>
                  <span style={{ color: C.muted }}>{u.date}</span>
                  <span style={{ color: C.muted }}>{u.shift === "Evening" ? L("مسائي", "Evening") : u.shift === "Morning" ? L("صباحي", "Morning") : "—"}</span>
                  <span style={{ color: C.text, fontWeight: 600 }}>{u.team || "—"}</span>
                  <span style={{ color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.by || "—"}</span>
                  <strong style={{ color: C.bad }}>−{num(u.qty)}</strong>
                </div>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <span style={{ fontSize: "0.82rem", fontWeight: 700, color: C.navy }}>
                {L("سجل الاستلام", "Deliveries")} ({deliveries.filter((d) => showHistory || d.counts_in_stock !== false).length})
              </span>
              {historyCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  style={{ background: "none", border: `1px solid ${C.border}`, borderRadius: 8, padding: "4px 10px", fontSize: "0.78rem", color: C.navy, cursor: "pointer" }}
                >
                  {showHistory
                    ? L("إخفاء السجل التاريخي", "Hide history")
                    : L(`عرض السجل التاريخي (${historyCount})`, `Show history (${historyCount})`)}
                </button>
              )}
            </div>
            <div style={{ maxHeight: 360, overflowY: "auto" }}>
              {deliveries.filter((d) => showHistory || d.counts_in_stock !== false).map((d) => {
                const hist = d.counts_in_stock === false;
                return (
                  <div key={d.id} style={{ display: "grid", gridTemplateColumns: "92px minmax(0,1fr) auto auto", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${C.border}`, fontSize: "0.86rem" }}>
                    <span style={{ color: C.muted }}>{d.date}</span>
                    <span style={{ color: C.text, minWidth: 0 }}>
                      <strong>{d.batch_name || (hist ? L("سابقاً", "Earlier") : L("استلام", "Delivery"))}</strong>
                      {d.provider && (
                        <span style={{ marginInlineStart: 8, fontSize: "0.76rem", fontWeight: 700, color: d.provider === "Ooredoo" ? "#b91c1c" : "#0369a1" }}>{d.provider}</span>
                      )}
                      {hist && (
                        <span style={{ marginInlineStart: 8, fontSize: "0.72rem", color: C.muted, background: C.soft, borderRadius: 6, padding: "1px 6px" }}>
                          {L("سجل تاريخي · ما ينحسب في المخزون", "History · not in stock")}
                        </span>
                      )}
                      {(d.request_date || (d.notes && !(hist && !d.batch_name))) && (
                        <div style={{ fontSize: "0.74rem", color: C.muted, marginTop: 2 }}>
                          {d.request_date && L(`تاريخ الطلب ${d.request_date}`, `Requested ${d.request_date}`)}
                          {d.request_date && d.notes ? " · " : ""}
                          {d.notes}
                        </div>
                      )}
                    </span>
                    <strong style={{ color: hist ? C.muted : C.navy }}>+{num(d.quantity)}</strong>
                    {isAdmin ? (
                      <button type="button" onClick={() => remove(d.id)} aria-label={L("حذف", "Delete")} style={{ background: "none", border: "none", cursor: "pointer", color: C.muted }}>
                        <Trash2 size={15} />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
