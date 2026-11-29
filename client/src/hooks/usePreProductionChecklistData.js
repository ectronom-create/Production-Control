// Pre-shift checklist: form state, history and saving.
//
// One record per date + shift + supervisor. Saving again updates that record.
// Rows live in `pre_production_checklists`, a table shared with crew snapshots
// (form_no = CREW_FORM_NO), which this page ignores.

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { supabase } from "../supabaseClient";
import {
  CHECKLIST_ITEMS,
  LOCAL_STORAGE_KEY,
  CHECKLIST_FORM_NO,
  CREW_FORM_NO,
  getInitialShift,
} from "../constants/checklistData";
import { getTodayString, toLocalDateStr } from "../utils/date";

const TABLE = "pre_production_checklists";
const TOAST_MS = 5000;

export const ITEM_STATUS = { PASS: "PASS", FAIL: "FAIL", PENDING: "PENDING" };
export const ATTENDANCE_STATUS = { PRESENT: "PRESENT", LATE: "LATE", ABSENT: "ABSENT", UNMARKED: "UNMARKED" };

// Stored status values — kept identical to older records.
const RECORD_STATUS = {
  READY: "LINE_CLEARED_PASS",
  NOT_READY: "CRITICAL_BLOCKER",
  INCOMPLETE: "IN_PROGRESS",
};

// ─── Pure helpers ────────────────────────────────────────────────────────────

// A night shift that runs past midnight still belongs to the previous day.
function getInitialDate() {
  const now = new Date();
  if (now.getHours() >= 6) return getTodayString();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return toLocalDateStr(yesterday);
}

const norm = (s) => (s || "").trim().toLowerCase();

function emptyItems() {
  return Object.fromEntries(
    CHECKLIST_ITEMS.map((it) => [it.id, { status: ITEM_STATUS.PENDING, note: "" }]),
  );
}

function supervisorOf(operator) {
  try {
    return JSON.parse(operator.team_name)?.supervisor || "";
  } catch {
    return "";
  }
}

function itemsFromRecord(record) {
  const items = emptyItems();
  const details = record?.item_details || {};
  CHECKLIST_ITEMS.forEach((it) => {
    const v = details[it.id];
    if (v && typeof v === "object") {
      items[it.id] = { status: v.status || ITEM_STATUS.PENDING, note: v.note || "" };
    }
  });
  return items;
}

// Old records kept attendance under item "chk-0".
export function attendanceOfRecord(record) {
  const d = record?.item_details || {};
  return d.attendance || d["chk-0"]?.attendance || [];
}

function attendanceMapFromRecord(record) {
  const map = {};
  attendanceOfRecord(record).forEach((a) => {
    if (a?.id != null && a.status && a.status !== ATTENDANCE_STATUS.UNMARKED) {
      map[a.id] = { status: a.status, reason: a.reason || "" };
    }
  });
  return map;
}

function computeStats(itemStatuses) {
  const total = CHECKLIST_ITEMS.length;
  let passed = 0;
  let failed = 0;
  CHECKLIST_ITEMS.forEach((it) => {
    const st = itemStatuses[it.id]?.status;
    if (st === ITEM_STATUS.PASS) passed++;
    else if (st === ITEM_STATUS.FAIL) failed++;
  });
  const pending = total - passed - failed;
  const overallStatus =
    failed > 0 ? RECORD_STATUS.NOT_READY : pending === 0 ? RECORD_STATUS.READY : RECORD_STATUS.INCOMPLETE;
  return {
    total,
    passed,
    failed,
    pending,
    checked: passed + failed,
    readinessPct: total ? Math.round((passed / total) * 100) : 0,
    overallStatus,
  };
}

function computeAttendanceStats(list) {
  const s = { total: list.length, present: 0, late: 0, absent: 0, unmarked: 0 };
  list.forEach((a) => {
    if (a.status === ATTENDANCE_STATUS.PRESENT) s.present++;
    else if (a.status === ATTENDANCE_STATUS.LATE) s.late++;
    else if (a.status === ATTENDANCE_STATUS.ABSENT) s.absent++;
    else s.unmarked++;
  });
  return s;
}

// Returns an error message, or "" when the form can be saved.
function validateForm({ itemStatuses, attendanceList, supervisorName }, isArabic) {
  if (!supervisorName.trim()) return isArabic ? "اختر المشرف." : "Select a supervisor.";

  const missingNote = CHECKLIST_ITEMS.find(
    (it) => itemStatuses[it.id]?.status === ITEM_STATUS.FAIL && !itemStatuses[it.id]?.note?.trim(),
  );
  if (missingNote) {
    return isArabic
      ? `اكتب وصف المشكلة في البند: ${missingNote.arabicTitle}`
      : `Describe the problem for: ${missingNote.title}`;
  }

  const absentNoReason = attendanceList.find(
    (a) => a.status === ATTENDANCE_STATUS.ABSENT && !a.reason.trim(),
  );
  if (absentNoReason) {
    return isArabic
      ? `اكتب سبب غياب ${absentNoReason.name}`
      : `Enter an absence reason for ${absentNoReason.name}`;
  }
  return "";
}

function buildPayload({ activeDate, activeShift, supervisorName, stats, itemStatuses, attendanceList, generalNotes }) {
  return {
    form_no: CHECKLIST_FORM_NO,
    rev: "01",
    date: activeDate,
    shift: activeShift,
    supervisor: supervisorName.trim(),
    status: stats.overallStatus,
    readiness_pct: stats.readinessPct,
    passed_count: stats.passed,
    failed_count: stats.failed,
    total_items: stats.total,
    item_details: {
      ...itemStatuses,
      attendance: attendanceList.map(({ id, name, company_id, status, reason }) => ({
        id,
        name,
        company_id,
        status,
        reason,
      })),
    },
    general_notes: generalNotes.trim(),
  };
}

// Writes the record. Throws when the database refuses it — including the silent
// case where RLS lets the request through but changes no row.
async function writeRecord(existingId, payload) {
  const query = existingId
    ? supabase.from(TABLE).update(payload).eq("id", existingId).select()
    : supabase.from(TABLE).insert([{ ...payload, created_at: new Date().toISOString() }]).select();
  const { data, error } = await query;
  if (error) throw error;
  if (!data?.length) {
    throw new Error(existingId ? "No permission to update this record" : "Record was not stored");
  }
  return data[0];
}

// Records cached from an old offline save carry a Date.now() id, not a DB id.
const isDbId = (id) => Number.isInteger(id) && id < 1e12;

function readCache() {
  try {
    const rows = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "[]");
    return Array.isArray(rows) ? rows.filter((r) => r.form_no !== CREW_FORM_NO) : [];
  } catch {
    return [];
  }
}

function writeCache(rows) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(rows));
  } catch {
    /* storage full or blocked — the cache is only a fallback */
  }
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function usePreProductionChecklistData(user) {
  const isAdmin = user?.access === "admin";
  const isSupervisor = user?.access === "supervisor";

  // Form header
  const [activeDate, setActiveDate] = useState(getInitialDate);
  const [activeShift, setActiveShift] = useState(getInitialShift);
  // A supervisor fills their own form; an admin picks one from the list.
  const [supervisorName, setSupervisorName] = useState(isSupervisor ? user?.name || "" : "");
  const [generalNotes, setGeneralNotes] = useState("");

  // { [itemId]: { status: PASS|FAIL|PENDING, note } }
  const [itemStatuses, setItemStatuses] = useState(emptyItems);
  // { [operatorId]: { status: PRESENT|LATE|ABSENT, reason } }
  const [attendance, setAttendance] = useState({});

  // People
  const [allOperators, setAllOperators] = useState([]);
  const [supervisors, setSupervisors] = useState([]);

  // History + UI
  const [historyRecords, setHistoryRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState(null); // { type: 'success'|'error', text }
  const [printRecord, setPrintRecord] = useState(undefined); // undefined = closed, null = current form

  const toastTimer = useRef(null);
  const showToast = useCallback((type, text) => {
    clearTimeout(toastTimer.current);
    setToast({ type, text });
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // ── People ──
  useEffect(() => {
    let alive = true;
    supabase
      .from("users")
      .select("id,name,company_id,access,team_name")
      .in("access", ["operator", "supervisor"])
      .order("name")
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) console.warn("Checklist: could not load users", error);
        const rows = data || [];
        setAllOperators(rows.filter((u) => u.access === "operator"));
        setSupervisors(rows.filter((u) => u.access === "supervisor"));
      });
    return () => {
      alive = false;
    };
  }, []);

  // A supervisor always works on their own team.
  useEffect(() => {
    if (isSupervisor && user?.name) setSupervisorName(user.name);
  }, [isSupervisor, user?.name]);

  // An admin starts on the first supervisor. A name picked by opening an old
  // record is kept even if that supervisor is no longer in the list.
  useEffect(() => {
    if (isAdmin && !supervisorName && supervisors.length) setSupervisorName(supervisors[0].name);
  }, [isAdmin, supervisorName, supervisors]);

  const attendanceList = useMemo(() => {
    const key = norm(supervisorName);
    return allOperators
      .filter((op) => norm(supervisorOf(op)) === key)
      .map((op) => ({
        id: op.id,
        name: op.name,
        company_id: op.company_id,
        status: attendance[op.id]?.status || ATTENDANCE_STATUS.UNMARKED,
        reason: attendance[op.id]?.reason || "",
      }));
  }, [allOperators, supervisorName, attendance]);

  const attendanceStats = useMemo(() => computeAttendanceStats(attendanceList), [attendanceList]);

  const setOperatorStatus = (opId, status) =>
    setAttendance((prev) => ({
      ...prev,
      [opId]: { status, reason: status === ATTENDANCE_STATUS.PRESENT ? "" : prev[opId]?.reason || "" },
    }));

  const setOperatorReason = (opId, reason) =>
    setAttendance((prev) => ({
      ...prev,
      [opId]: { status: prev[opId]?.status || ATTENDANCE_STATUS.ABSENT, reason },
    }));

  const markRestPresent = () =>
    setAttendance((prev) => {
      const next = { ...prev };
      attendanceList.forEach((a) => {
        if (!next[a.id]?.status) next[a.id] = { status: ATTENDANCE_STATUS.PRESENT, reason: "" };
      });
      return next;
    });

  // ── History ──
  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .neq("form_no", CREW_FORM_NO)
        .order("date", { ascending: false })
        .order("id", { ascending: false });
      if (error) throw error;
      setHistoryRecords(data || []);
      writeCache(data || []);
    } catch (e) {
      console.warn("Checklist: could not load history, using cache", e);
      setHistoryRecords(readCache());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // The saved record for the selected date + shift + supervisor, if any.
  const existingRecord = useMemo(
    () =>
      historyRecords.find(
        (r) =>
          r.date === activeDate &&
          r.shift === activeShift &&
          norm(r.supervisor) === norm(supervisorName),
      ) || null,
    [historyRecords, activeDate, activeShift, supervisorName],
  );

  // Switching date / shift / supervisor shows what was saved, or a blank form.
  const existingId = existingRecord?.id;
  useEffect(() => {
    setItemStatuses(itemsFromRecord(existingRecord));
    setAttendance(attendanceMapFromRecord(existingRecord));
    setGeneralNotes(existingRecord?.general_notes || "");
    // Only reload the form when the selection changes, not on every history refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingId, activeDate, activeShift, supervisorName]);

  // ── Items ──
  const setItemStatus = (itemId, status) =>
    setItemStatuses((prev) => ({ ...prev, [itemId]: { ...prev[itemId], status } }));

  const setItemNote = (itemId, note) =>
    setItemStatuses((prev) => ({ ...prev, [itemId]: { ...prev[itemId], note } }));

  const markAllDone = () =>
    setItemStatuses((prev) => {
      const next = { ...prev };
      CHECKLIST_ITEMS.forEach((it) => {
        if (next[it.id].status === ITEM_STATUS.PENDING) {
          next[it.id] = { ...next[it.id], status: ITEM_STATUS.PASS };
        }
      });
      return next;
    });

  const stats = useMemo(() => computeStats(itemStatuses), [itemStatuses]);

  // ── Save ──
  const handleSave = async (isArabic) => {
    if (isSaving) return;
    const form = { activeDate, activeShift, supervisorName, stats, itemStatuses, attendanceList, generalNotes };

    const err = validateForm(form, isArabic);
    if (err) {
      showToast("error", err);
      return;
    }

    setIsSaving(true);
    try {
      const updateId = existingRecord && isDbId(existingRecord.id) ? existingRecord.id : null;
      const saved = await writeRecord(updateId, buildPayload(form));
      setHistoryRecords((prev) => {
        const next = [saved, ...prev.filter((r) => r.id !== saved.id && r.id !== existingRecord?.id)];
        writeCache(next);
        return next;
      });
      showToast("success", isArabic ? "تم حفظ الفحص بنجاح." : "Checklist saved successfully.");
    } catch (e) {
      console.warn("Checklist save error:", e);
      const base = isArabic
        ? "تعذر الحفظ — تحقق من الاتصال وحاول مرة أخرى."
        : "Save failed — check the connection and try again.";
      showToast("error", e?.message ? `${base} (${e.message})` : base);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteHistory = async (id, isArabic) => {
    if (!isAdmin) return;
    if (!window.confirm(isArabic ? "حذف هذا السجل؟" : "Delete this record?")) return;
    const { error } = await supabase.from(TABLE).delete().eq("id", id);
    if (error) {
      showToast("error", isArabic ? "تعذر الحذف." : "Delete failed.");
      return;
    }
    setHistoryRecords((prev) => {
      const next = prev.filter((r) => r.id !== id);
      writeCache(next);
      return next;
    });
  };

  const openRecord = (rec) => {
    setActiveDate(rec.date);
    setActiveShift(rec.shift);
    if (isAdmin) setSupervisorName(rec.supervisor || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return {
    isAdmin,
    isSupervisor,
    activeDate,
    setActiveDate,
    activeShift,
    setActiveShift,
    supervisorName,
    setSupervisorName,
    supervisors,
    generalNotes,
    setGeneralNotes,
    itemStatuses,
    setItemStatus,
    setItemNote,
    markAllDone,
    attendanceList,
    attendanceStats,
    setOperatorStatus,
    setOperatorReason,
    markRestPresent,
    stats,
    existingRecord,
    historyRecords,
    loading,
    isSaving,
    toast,
    handleSave,
    handleDeleteHistory,
    openRecord,
    printRecord,
    setPrintRecord,
  };
}
