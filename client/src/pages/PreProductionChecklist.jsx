// Pre-shift checklist page: attendance → 7 checklist items → notes + save → history.
// All data and saving live in usePreProductionChecklistData; this file only lays out the page.

import { Circle, ClipboardCheck, Printer, Save } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { CHECKLIST_ITEMS } from "../constants/checklistData";
import { usePreProductionChecklistData } from "../hooks/usePreProductionChecklistData";
import ChecklistReportModal from "../components/checklist/ChecklistReportModal";
import StatusBanner from "../components/checklist/StatusBanner";
import AttendancePanel from "../components/checklist/AttendancePanel";
import ChecklistItemRow from "../components/checklist/ChecklistItemRow";
import ChecklistHistory from "../components/checklist/ChecklistHistory";
import SaveToast from "../components/checklist/SaveToast";
import { SHIFTS, card, sectionHeader, sectionTitle } from "../components/checklist/checklistUi";

function FormHeader({ d, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  return (
    <div
      className="page-header"
      style={{ marginBottom: 0, display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 14 }}
    >
      <div>
        <h1 className="page-title">{L("فحص ما قبل الوردية", "Pre-Shift Checklist")}</h1>
        <p className="page-subtitle">
          {L("سجّل الحضور، افحص البنود، ثم احفظ.", "Mark attendance, check each item, then save.")}
          {d.existingRecord && (
            <span style={{ color: "var(--teal-dark)", fontWeight: 700 }}>
              {" "}
              {L("— يتم تعديل فحص محفوظ مسبقاً لهذه الوردية.", "— editing the checklist already saved for this shift.")}
            </span>
          )}
        </p>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input
          type="date"
          className="search-input"
          style={{ width: 150, padding: "8px 10px" }}
          value={d.activeDate}
          onChange={(e) => e.target.value && d.setActiveDate(e.target.value)}
        />

        <div style={{ display: "flex", border: "1.5px solid var(--gray-300)", borderRadius: 10, overflow: "hidden" }}>
          {SHIFTS.map((s) => {
            const on = d.activeShift === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => d.setActiveShift(s.key)}
                style={{
                  padding: "8px 14px",
                  border: "none",
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "0.84rem",
                  background: on ? "var(--navy)" : "var(--white)",
                  color: on ? "#fff" : "var(--gray-600)",
                }}
              >
                {isArabic ? s.ar : s.en}
              </button>
            );
          })}
        </div>

        {d.isAdmin ? (
          <select
            className="form-select"
            value={d.supervisorName}
            onChange={(e) => d.setSupervisorName(e.target.value)}
            style={{ padding: "8px 10px" }}
          >
            {d.supervisors.length === 0 && <option value="">{L("لا يوجد مشرفين", "No supervisors")}</option>}
            {d.supervisorName && !d.supervisors.some((s) => s.name === d.supervisorName) && (
              <option value={d.supervisorName}>
                {L("المشرف: ", "Supervisor: ")}
                {d.supervisorName}
              </option>
            )}
            {d.supervisors.map((s) => (
              <option key={s.id} value={s.name}>
                {L("المشرف: ", "Supervisor: ")}
                {s.name}
              </option>
            ))}
          </select>
        ) : (
          <span style={{ fontWeight: 700, color: "var(--gray-700)", fontSize: "0.88rem" }}>
            {L("المشرف: ", "Supervisor: ")}
            {d.supervisorName}
          </span>
        )}
      </div>
    </div>
  );
}

function ChecklistItems({ d, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  return (
    <>
      <div style={{ ...sectionHeader, gap: 8 }}>
        <h3 style={sectionTitle}>
          <ClipboardCheck size={20} color="var(--teal)" />
          {L("بنود الفحص", "Checklist Items")}
        </h3>
        {d.stats.pending > 0 && (
          <button
            type="button"
            className="btn-secondary"
            onClick={d.markAllDone}
            style={{ padding: "6px 12px", fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: 5 }}
          >
            <Circle size={13} /> {L("الباقي كله تمام", "Mark the rest OK")}
          </button>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {CHECKLIST_ITEMS.map((item, i) => (
          <ChecklistItemRow
            key={item.id}
            item={item}
            index={i}
            value={d.itemStatuses[item.id]}
            onStatus={d.setItemStatus}
            onNote={d.setItemNote}
            isArabic={isArabic}
          />
        ))}
      </div>
    </>
  );
}

function NotesAndSave({ d, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  const saveLabel = d.isSaving
    ? L("جارٍ الحفظ...", "Saving...")
    : d.existingRecord
      ? L("تحديث الفحص", "Update Checklist")
      : L("حفظ الفحص", "Save Checklist");

  return (
    <div style={card}>
      <h3 style={{ ...sectionTitle, marginBottom: 8 }}>{L("ملاحظات الوردية", "Shift Notes")}</h3>
      <textarea
        rows={2}
        className="search-input"
        value={d.generalNotes}
        onChange={(e) => d.setGeneralNotes(e.target.value)}
        placeholder={L("أي ملاحظة للوردية القادمة أو للإدارة (اختياري)", "Any note for the next shift or management (optional)")}
        style={{ width: "100%", padding: 10, resize: "vertical", fontFamily: "inherit" }}
      />
      <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => d.setPrintRecord(null)}
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <Printer size={15} /> {L("طباعة", "Print")}
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={d.isSaving}
          onClick={() => d.handleSave(isArabic)}
          style={{ padding: "10px 26px", fontWeight: 800 }}
        >
          <Save size={16} />
          {saveLabel}
        </button>
      </div>
    </div>
  );
}

export default function PreProductionChecklist() {
  const { user } = useAuth();
  const { isArabic, t } = useLanguage();
  const d = usePreProductionChecklistData(user);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 60 }}>
      <FormHeader d={d} isArabic={isArabic} />

      <StatusBanner stats={d.stats} attendanceStats={d.attendanceStats} isArabic={isArabic} />

      <AttendancePanel
        list={d.attendanceList}
        stats={d.attendanceStats}
        onStatus={d.setOperatorStatus}
        onReason={d.setOperatorReason}
        onRestPresent={d.markRestPresent}
        isArabic={isArabic}
      />

      <ChecklistItems d={d} isArabic={isArabic} />

      <NotesAndSave d={d} isArabic={isArabic} />

      <ChecklistHistory
        records={d.historyRecords}
        loading={d.loading}
        isAdmin={d.isAdmin}
        onOpen={d.openRecord}
        onPrint={(r) => d.setPrintRecord(r)}
        onDelete={(id) => d.handleDeleteHistory(id, isArabic)}
        isArabic={isArabic}
      />

      <SaveToast toast={d.toast} />

      <ChecklistReportModal
        isOpen={d.printRecord !== undefined}
        onClose={() => d.setPrintRecord(undefined)}
        record={d.printRecord}
        activeData={{
          date: d.activeDate,
          shift: d.activeShift,
          supervisor: d.supervisorName,
          generalNotes: d.generalNotes,
          itemStatuses: d.itemStatuses,
          stats: d.stats,
          standupAttendance: d.attendanceList,
        }}
        isArabic={isArabic}
        t={t}
      />
    </div>
  );
}
