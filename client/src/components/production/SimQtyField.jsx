import { CreditCard } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

/*
 * SIM cards used in the shift — typed by the supervisor when the report is
 * uploaded. Only this number comes off the SIM stock (and the kit stock): the
 * report's output also counts re-tested defective meters that already had a SIM.
 */
export default function SimQtyField({ value, onChange, achieved, disabled, required = true }) {
  const { isArabic } = useLanguage();
  const L = (ar, en) => (isArabic ? ar : en);

  return (
    <div className="form-group">
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
        <CreditCard size={15} color="#0284c7" />
        {L("عدد شرائح SIM المستخدمة", "SIM cards used")}
        {required && " *"}
      </label>
      <input
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value === "" ? "" : Math.max(0, parseInt(e.target.value, 10) || 0))}
        disabled={disabled}
        placeholder={L("اكتب عدد الشرائح", "Enter the SIM count")}
        style={{ fontWeight: 800, fontSize: "1.1rem", color: "#0369a1", background: "#f0f9ff" }}
      />
      <span style={{ fontSize: "0.74rem", color: "#475569", marginTop: 4, display: "block" }}>
        {L(
          "هذا العدد بس ينخصم من مخزون الشرائح. لا تحسب العدادات المعيبة اللي أعيد فحصها وفيها شريحة من قبل.",
          "Only this number comes off the SIM stock. Leave out re-tested defective meters that already had a SIM.",
        )}
        {achieved != null && (
          <>
            {" "}
            {L(`الإنتاج في التقرير: ${achieved.toLocaleString("en-US")}.`, `Output in the report: ${achieved.toLocaleString("en-US")}.`)}
          </>
        )}
      </span>
    </div>
  );
}
