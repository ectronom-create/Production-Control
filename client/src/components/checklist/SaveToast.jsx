import { CheckCircle2, AlertTriangle } from "lucide-react";

// Floating message, kept above the 64px phone bottom menu bar so it is always
// visible next to the Save button (the page itself is long).
export default function SaveToast({ toast }) {
  if (!toast) return null;
  const ok = toast.type === "success";
  return (
    <div
      role={ok ? "status" : "alert"}
      style={{
        position: "fixed",
        bottom: 84,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 1000,
        maxWidth: "calc(100vw - 32px)",
        boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
        background: ok ? "#dcfce7" : "#fef2f2",
        color: ok ? "#15803d" : "#b91c1c",
        border: `1px solid ${ok ? "#bbf7d0" : "#fecaca"}`,
        padding: "12px 18px",
        borderRadius: 10,
        fontWeight: 700,
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      {ok ? <CheckCircle2 size={18} style={{ flexShrink: 0 }} /> : <AlertTriangle size={18} style={{ flexShrink: 0 }} />}
      <span>{toast.text}</span>
    </div>
  );
}
