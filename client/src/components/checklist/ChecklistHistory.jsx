import { useState } from "react";
import { FolderOpen, ClipboardCheck, Printer, Trash2 } from "lucide-react";
import { getChecklistStatusInfo } from "../../constants/checklistData";
import { attendanceOfRecord } from "../../hooks/usePreProductionChecklistData";
import { SHIFTS, card, iconBtn, sectionHeader, sectionTitle, shiftLabel } from "./checklistUi";

const cell = { padding: "9px 10px" };

function HistoryRow({ record, isAdmin, onOpen, onPrint, onDelete, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  const info = getChecklistStatusInfo(record.status, isArabic);
  const absentNames = attendanceOfRecord(record)
    .filter((a) => a.status === "ABSENT")
    .map((a) => a.name)
    .join("، ");

  return (
    <tr style={{ borderTop: "1px solid var(--gray-100)" }}>
      <td style={{ ...cell, fontWeight: 700 }}>{record.date}</td>
      <td style={cell}>{shiftLabel(record.shift, isArabic)}</td>
      <td style={cell}>{record.supervisor}</td>
      <td style={cell}>
        <span
          style={{
            color: info.color,
            background: info.bg,
            border: `1px solid ${info.color}44`,
            padding: "3px 10px",
            borderRadius: 20,
            fontWeight: 700,
            fontSize: "0.76rem",
            whiteSpace: "nowrap",
          }}
        >
          {info.label}
        </span>
      </td>
      <td style={{ ...cell, color: absentNames ? "#b91c1c" : "var(--gray-400)", fontWeight: 600 }} title={absentNames}>
        {absentNames || "—"}
      </td>
      <td style={{ ...cell, whiteSpace: "nowrap" }}>
        <button type="button" className="btn-icon" title={L("فتح", "Open")} onClick={() => onOpen(record)} style={iconBtn}>
          <ClipboardCheck size={15} />
        </button>
        <button type="button" className="btn-icon" title={L("طباعة", "Print")} onClick={() => onPrint(record)} style={iconBtn}>
          <Printer size={15} />
        </button>
        {isAdmin && (
          <button
            type="button"
            className="btn-icon"
            title={L("حذف", "Delete")}
            onClick={() => onDelete(record.id)}
            style={{ ...iconBtn, color: "#ef4444" }}
          >
            <Trash2 size={15} />
          </button>
        )}
      </td>
    </tr>
  );
}

export default function ChecklistHistory({ records, loading, isAdmin, onOpen, onPrint, onDelete, isArabic }) {
  const [shiftFilter, setShiftFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const L = (ar, en) => (isArabic ? ar : en);

  const q = search.trim().toLowerCase();
  const rows = records.filter(
    (r) =>
      (shiftFilter === "ALL" || r.shift === shiftFilter) &&
      (!q || (r.supervisor || "").toLowerCase().includes(q) || (r.date || "").includes(q)),
  );

  const headers = [L("التاريخ", "Date"), L("الوردية", "Shift"), L("المشرف", "Supervisor"), L("الحالة", "Status"), L("الغياب", "Absent"), ""];

  let body;
  if (loading) {
    body = <div style={{ padding: 20, textAlign: "center", color: "var(--gray-500)" }}>{L("جارٍ التحميل...", "Loading...")}</div>;
  } else if (rows.length === 0) {
    body = <div style={{ padding: 20, textAlign: "center", color: "var(--gray-500)" }}>{L("لا توجد سجلات.", "No records.")}</div>;
  } else {
    body = (
      <div className="table-wrap" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
          <thead>
            <tr style={{ background: "var(--gray-50)", color: "var(--gray-600)" }}>
              {headers.map((h, i) => (
                <th key={i} style={{ ...cell, textAlign: "start", fontWeight: 700 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <HistoryRow
                key={r.id}
                record={r}
                isAdmin={isAdmin}
                onOpen={onOpen}
                onPrint={onPrint}
                onDelete={onDelete}
                isArabic={isArabic}
              />
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div style={card}>
      <div style={{ ...sectionHeader, marginBottom: 12 }}>
        <h3 style={sectionTitle}>
          <FolderOpen size={20} color="var(--teal)" />
          {L("الفحوصات السابقة", "Previous Checklists")}
        </h3>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="search-input"
            style={{ padding: "7px 10px", width: 170 }}
            placeholder={L("بحث بالمشرف أو التاريخ", "Supervisor or date")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="form-select" value={shiftFilter} onChange={(e) => setShiftFilter(e.target.value)} style={{ padding: "7px 10px" }}>
            <option value="ALL">{L("كل الورديات", "All shifts")}</option>
            {SHIFTS.map((s) => (
              <option key={s.key} value={s.key}>{isArabic ? s.ar : s.en}</option>
            ))}
          </select>
        </div>
      </div>
      {body}
    </div>
  );
}
