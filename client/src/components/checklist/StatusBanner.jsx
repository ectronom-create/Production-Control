import { CheckCircle2, XCircle, Clock } from "lucide-react";
import { getChecklistStatusInfo } from "../../constants/checklistData";
import { card, COLORS } from "./checklistUi";

const ICONS = { READY: CheckCircle2, NOT_READY: XCircle, INCOMPLETE: Clock };

function MiniStat({ label, value, color }) {
  return (
    <div
      style={{
        background: "var(--white)",
        border: "1px solid var(--gray-200)",
        borderRadius: 10,
        padding: "8px 14px",
        textAlign: "center",
        minWidth: 76,
      }}
    >
      <div style={{ fontSize: "1.2rem", fontWeight: 900, color: color || "var(--gray-900)" }}>{value}</div>
      <div style={{ fontSize: "0.72rem", color: "var(--gray-500)", fontWeight: 700 }}>{label}</div>
    </div>
  );
}

export default function StatusBanner({ stats, attendanceStats, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  const info = getChecklistStatusInfo(stats.overallStatus, isArabic);
  const Icon = ICONS[info.key] || Clock;
  const progress = stats.total ? (stats.checked / stats.total) * 100 : 0;

  return (
    <div
      style={{
        ...card,
        borderInlineStart: `6px solid ${info.color}`,
        background: info.bg,
        display: "flex",
        alignItems: "center",
        gap: 16,
        flexWrap: "wrap",
      }}
    >
      <Icon size={40} color={info.color} />
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontSize: "1.3rem", fontWeight: 900, color: info.color }}>{info.label}</div>
        <div style={{ fontSize: "0.88rem", color: "var(--gray-600)", fontWeight: 600, marginTop: 2 }}>
          {info.hint}
        </div>
        <div
          style={{
            height: 8,
            background: "rgba(0,0,0,0.06)",
            borderRadius: 6,
            overflow: "hidden",
            marginTop: 10,
            maxWidth: 420,
          }}
        >
          <div style={{ width: `${progress}%`, height: "100%", background: info.color, transition: "width .3s" }} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <MiniStat label={L("تم فحصه", "Checked")} value={`${stats.checked}/${stats.total}`} />
        <MiniStat label={L("مشاكل", "Problems")} value={stats.failed} color={stats.failed ? COLORS.fail : undefined} />
        <MiniStat
          label={L("غائبين", "Absent")}
          value={attendanceStats.absent}
          color={attendanceStats.absent ? COLORS.fail : undefined}
        />
      </div>
    </div>
  );
}
