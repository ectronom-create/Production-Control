import { Users, UserX } from "lucide-react";
import { ATTENDANCE_OPTIONS, COLORS, card, sectionHeader, sectionTitle, toggleBtn } from "./checklistUi";

function NotOnLine({ people, isArabic }) {
  if (!people.length) return null;
  return (
    <div
      style={{
        background: "#fef2f2",
        border: "1px solid #fecaca",
        borderRadius: 10,
        padding: "10px 14px",
        marginBottom: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontWeight: 800,
          color: "#b91c1c",
          fontSize: "0.88rem",
          marginBottom: 6,
        }}
      >
        <UserX size={16} /> {isArabic ? "غير متواجدين الآن" : "Not on the line"}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {people.map((a) => {
          const opt = ATTENDANCE_OPTIONS[a.status];
          return (
            <span
              key={a.id}
              style={{
                background: "var(--white)",
                border: `1px solid ${opt.color}66`,
                color: opt.color,
                borderRadius: 20,
                padding: "3px 10px",
                fontSize: "0.8rem",
                fontWeight: 700,
              }}
            >
              {a.name} — {isArabic ? opt.ar : opt.en}
              {a.reason ? ` (${a.reason})` : ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function OperatorRow({ person, onStatus, onReason, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  const needsReason = person.status === "ABSENT" || person.status === "LATE";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        flexWrap: "wrap",
        padding: "9px 0",
        borderBottom: "1px solid var(--gray-100)",
      }}
    >
      <div style={{ flex: "1 1 160px", minWidth: 0 }}>
        <div style={{ fontWeight: 700, color: "var(--gray-900)", fontSize: "0.9rem" }}>{person.name}</div>
        {person.company_id && (
          <div style={{ fontSize: "0.72rem", color: "var(--gray-500)" }}>#{person.company_id}</div>
        )}
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        {Object.entries(ATTENDANCE_OPTIONS).map(([key, opt]) => (
          <button
            key={key}
            type="button"
            onClick={() => onStatus(person.id, key)}
            style={toggleBtn(person.status === key, opt.color, { padding: "6px 12px", fontSize: "0.8rem", radius: 8 })}
          >
            {isArabic ? opt.ar : opt.en}
          </button>
        ))}
      </div>
      {needsReason && (
        <input
          className="search-input"
          style={{ flex: "1 1 180px", padding: "7px 10px", fontSize: "0.82rem" }}
          placeholder={
            person.status === "ABSENT"
              ? L("سبب الغياب (مطلوب)", "Absence reason (required)")
              : L("سبب التأخير", "Reason for being late")
          }
          value={person.reason}
          onChange={(e) => onReason(person.id, e.target.value)}
        />
      )}
    </div>
  );
}

export default function AttendancePanel({ list, stats, onStatus, onReason, onRestPresent, isArabic }) {
  const L = (ar, en) => (isArabic ? ar : en);
  const notHere = list.filter((a) => a.status === "ABSENT" || a.status === "LATE");

  return (
    <div style={card}>
      <div style={{ ...sectionHeader, marginBottom: 12 }}>
        <h3 style={sectionTitle}>
          <Users size={20} color="var(--teal)" />
          {L("حضور الطاقم", "Crew Attendance")}
        </h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: "0.82rem", fontWeight: 700 }}>
          <span style={{ color: COLORS.pass }}>● {stats.present} {L("حاضر", "present")}</span>
          <span style={{ color: COLORS.late }}>● {stats.late} {L("متأخر", "late")}</span>
          <span style={{ color: COLORS.fail }}>● {stats.absent} {L("غائب", "absent")}</span>
          {stats.unmarked > 0 && (
            <>
              <span style={{ color: "var(--gray-500)" }}>○ {stats.unmarked} {L("لم يُسجل", "not marked")}</span>
              <button
                type="button"
                className="btn-secondary"
                onClick={onRestPresent}
                style={{ padding: "5px 12px", fontSize: "0.78rem" }}
              >
                {L("الباقي حاضرين", "Mark rest present")}
              </button>
            </>
          )}
        </div>
      </div>

      <NotOnLine people={notHere} isArabic={isArabic} />

      {list.length === 0 ? (
        <div style={{ padding: 20, textAlign: "center", color: "var(--gray-500)", fontSize: "0.88rem" }}>
          {L(
            "لا يوجد مشغلين مسجلين تحت هذا المشرف. أضفهم من صفحة طاقم العمل.",
            "No operators under this supervisor. Add them from the Line Crew page.",
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {list.map((a) => (
            <OperatorRow key={a.id} person={a} onStatus={onStatus} onReason={onReason} isArabic={isArabic} />
          ))}
        </div>
      )}
    </div>
  );
}
