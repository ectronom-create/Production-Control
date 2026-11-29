// Shared labels and styles for the pre-shift checklist page.

export const SHIFTS = [
  { key: "Day", ar: "☀️ صباحية", en: "☀️ Day" },
  { key: "Night", ar: "🌙 مسائية", en: "🌙 Night" },
];

export const ATTENDANCE_OPTIONS = {
  PRESENT: { ar: "حاضر", en: "Present", color: "#10b981" },
  LATE: { ar: "متأخر", en: "Late", color: "#f59e0b" },
  ABSENT: { ar: "غائب", en: "Absent", color: "#ef4444" },
};

export const COLORS = {
  pass: "#10b981",
  fail: "#ef4444",
  late: "#f59e0b",
};

export function shiftLabel(key, isArabic) {
  const s = SHIFTS.find((x) => x.key === key);
  return s ? (isArabic ? s.ar : s.en) : key;
}

export const card = {
  background: "var(--white)",
  border: "1px solid var(--gray-200)",
  borderRadius: 14,
  boxShadow: "var(--shadow-sm)",
  padding: 18,
};

export const sectionTitle = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontWeight: 800,
  color: "var(--navy)",
  fontSize: "1rem",
  margin: 0,
};

export const sectionHeader = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 10,
};

// A toggle button that fills with `color` when active.
export function toggleBtn(active, color, { padding = "8px 14px", fontSize = "0.82rem", radius = 9 } = {}) {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    padding,
    borderRadius: radius,
    fontWeight: 800,
    fontSize,
    cursor: "pointer",
    border: `1.5px solid ${active ? color : "var(--gray-300)"}`,
    background: active ? color : "var(--white)",
    color: active ? "#fff" : "var(--gray-600)",
  };
}

export const iconBtn = {
  background: "none",
  border: "1px solid var(--gray-200)",
  borderRadius: 7,
  padding: 6,
  marginInlineEnd: 4,
  cursor: "pointer",
  color: "var(--gray-600)",
};
