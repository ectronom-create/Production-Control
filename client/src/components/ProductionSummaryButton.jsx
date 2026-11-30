import { useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import { useLine } from "../context/LineContext";
import { useManagementDashboardData } from "../hooks/useManagementDashboardData";
import { downloadProductionSummary } from "../utils/productionSummaryDocx";
import { lineLabel } from "../constants/lines";
import { C } from "./dashboard/dashTheme";

// Mounted only while a report is being made, so the dashboard data
// (and its live subscriptions) load on click, not on every profile visit.
function Runner({ onDone }) {
  const { isArabic } = useLanguage();
  const { line } = useLine();
  const data = useManagementDashboardData();
  const started = useRef(false);

  useEffect(() => {
    if (data.loading || started.current) return;
    started.current = true;
    downloadProductionSummary({ ...data, line }, isArabic)
      .then(() => onDone(null))
      .catch((e) => {
        console.warn("Production summary failed:", e);
        onDone(e);
      });
  }, [data.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

export default function ProductionSummaryButton() {
  const { isArabic } = useLanguage();
  const { line } = useLine();
  const L = (ar, en) => (isArabic ? ar : en);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p style={{ margin: 0, color: C.muted, fontSize: "0.88rem" }}>
        {L(
          `ملف وورد قابل للتعديل لخط ${lineLabel(line, true)}: الإنتاج، الكت، الباتشات، الدفكت، التحديات ومقترحين.`,
          `Editable Word file for the ${lineLabel(line, false)} line: output, kits, batches, defects, challenges and two suggestions.`,
        )}
      </p>
      <button
        type="button"
        className="btn-primary"
        disabled={busy}
        onClick={() => {
          setError(false);
          setBusy(true);
        }}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, justifySelf: "start", minWidth: 200 }}
      >
        {busy ? <span className="spinner" /> : <FileText size={16} />}
        {busy ? L("جاري تجهيز التقرير…", "Preparing the report…") : L("تنزيل تقرير الإنتاج", "Download production report")}
      </button>
      {error && (
        <div style={{ color: C.bad, fontWeight: 600, fontSize: "0.85rem" }}>
          {L("تعذر إنشاء التقرير. حاول مرة ثانية.", "Could not create the report. Please try again.")}
        </div>
      )}
      {busy && (
        <Runner
          onDone={(e) => {
            setBusy(false);
            setError(!!e);
          }}
        />
      )}
    </div>
  );
}
