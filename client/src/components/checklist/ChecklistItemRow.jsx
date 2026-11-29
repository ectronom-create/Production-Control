import { useState } from "react";
import { CheckCircle2, XCircle, ChevronDown, ChevronUp } from "lucide-react";
import { COLORS, card, toggleBtn } from "./checklistUi";

export default function ChecklistItemRow({ item, index, value, onStatus, onNote, isArabic }) {
  const [open, setOpen] = useState(false);
  const L = (ar, en) => (isArabic ? ar : en);

  const status = value?.status || "PENDING";
  const isPass = status === "PASS";
  const isFail = status === "FAIL";
  const color = isPass ? COLORS.pass : isFail ? COLORS.fail : "var(--gray-300)";
  const details = isArabic ? item.arabicDetails : item.details;
  const noteMissing = isFail && !value?.note?.trim();

  // Clicking the active button again clears it back to "not checked".
  const toggle = (target) => onStatus(item.id, status === target ? "PENDING" : target);

  return (
    <div style={{ ...card, padding: 14, borderInlineStart: `5px solid ${color}` }}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div
          style={{
            width: 30,
            height: 30,
            borderRadius: "50%",
            background: status === "PENDING" ? "var(--gray-100)" : color,
            color: status === "PENDING" ? "var(--gray-500)" : "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            flexShrink: 0,
          }}
        >
          {isPass ? "✓" : isFail ? "✗" : index + 1}
        </div>

        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ fontWeight: 800, color: "var(--navy)", fontSize: "0.95rem" }}>
            {isArabic ? item.arabicTitle : item.title}
          </div>
          <div style={{ fontSize: "0.82rem", color: "var(--gray-600)", marginTop: 3, lineHeight: 1.6 }}>
            {isArabic ? item.arabicSummary : item.summary}
          </div>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            style={{
              background: "none",
              border: "none",
              color: "var(--teal-dark)",
              fontWeight: 700,
              fontSize: "0.78rem",
              cursor: "pointer",
              padding: "6px 0 0",
              display: "inline-flex",
              alignItems: "center",
              gap: 3,
            }}
          >
            {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {open
              ? L("إخفاء النقاط", "Hide points")
              : L(`ماذا أفحص؟ (${details.length} نقاط)`, `What to check? (${details.length})`)}
          </button>
          {open && (
            <ul style={{ margin: "6px 0 0", paddingInlineStart: 20, fontSize: "0.82rem", color: "var(--gray-700)", lineHeight: 1.8 }}>
              {details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
          <button type="button" onClick={() => toggle("PASS")} style={toggleBtn(isPass, COLORS.pass)}>
            <CheckCircle2 size={16} /> {L("تمام", "OK")}
          </button>
          <button type="button" onClick={() => toggle("FAIL")} style={toggleBtn(isFail, COLORS.fail)}>
            <XCircle size={16} /> {L("فيه مشكلة", "Problem")}
          </button>
        </div>
      </div>

      {isFail && (
        <input
          className="search-input"
          style={{ marginTop: 10, width: "100%", borderColor: noteMissing ? "#fca5a5" : undefined }}
          placeholder={L("اكتب وش المشكلة وإيش الإجراء (مطلوب)", "Describe the problem and action taken (required)")}
          value={value?.note || ""}
          onChange={(e) => onNote(item.id, e.target.value)}
        />
      )}
    </div>
  );
}
