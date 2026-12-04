/*
 * Short production summary as an editable Word file (.docx).
 * Takes the numbers already computed by useManagementDashboardData,
 * so the report always matches the management dashboard.
 */
import { buildAlerts } from "../components/dashboard/AttentionList";
import { fmtDate, num } from "../components/dashboard/dashTheme";
import { findStage } from "../constants/defectStages";
import { lineLabel } from "../constants/lines";
import { getTodayString } from "./date";

const NAVY = "142547";
const TEAL = "00AFAA";
const MUTED = "64748B";
const TEXT = "334155";
const BORDER = "E2E8F0";
const SOFT = "F4F7FA";
const GOOD = "16A34A";
const WARN = "D97706";
const BAD = "DC2626";
const FONT = "Arial";

const pctColor = (p) => (p >= 100 ? GOOD : p >= 85 ? WARN : BAD);
const pctTxt = (p) => `${Math.round(p || 0)}%`;

function addDays(dStr, n) {
  const [y, m, d] = dStr.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + n * 86400000);
  return t.toISOString().slice(0, 10);
}

/** All figures for the report, in one plain object (easy to check / test). */
export function buildSummary(data, isArabic) {
  const L = (ar, en) => (isArabic ? ar : en);
  const { forecast: f, targets, shiftTotals, lastCompleteDate, kitRunwayMetrics: kr, kitMetrics: km, defectMetrics: dm, namaDispatchPlan, downtimeSummary, topDefectCodes } = data;

  const dayTotal = (d) => {
    const t = shiftTotals[d];
    return t ? t.Morning + t.Evening + t.Unknown : 0;
  };

  // Last 7 calendar days ending on the last complete day
  let week = 0;
  for (let i = 0; i < 7; i++) week += dayTotal(addDays(lastCompleteDate, -i));
  const weekTarget = targets.dailyProd * 7;
  const lastDay = dayTotal(lastCompleteDate);

  const delivered = namaDispatchPlan.filter((b) => b.stage === "DELIVERED");
  const defined = namaDispatchPlan.filter((b) => b.stage === "DEFINED");
  const fat = namaDispatchPlan.filter((b) => b.stage === "FAT");
  const sumQty = (list) => list.reduce((s, b) => s + b.qty, 0);

  const next = km.nextIncomingBatch;
  const nextQty = next ? parseInt(next.kit_quantity ?? next.quantity, 10) || 0 : 0;
  const runwayDays = Math.floor(kr.runwayDays || 0);

  const challenges = buildAlerts({
    forecast: f,
    shiftTotals,
    lastCompleteDate,
    shiftTarget: targets.shiftProd,
    downtime: downtimeSummary,
    kitRunway: kr,
    kitMetrics: km,
    topDefects: topDefectCodes,
    isArabic,
  })
    .filter((a) => a.level !== "good")
    .slice(0, 4)
    .map((a) => ({ level: a.level, text: a.text.replace(/^[^\p{L}\p{N}]+/u, "") }));

  // Suggestions: the two most useful, picked from the data
  const ideas = [];
  if (f.remaining > 0 && f.requiredRate > f.dailyTarget * 1.02) {
    ideas.push(L(
      `رفع الإنتاج اليومي إلى ${num(f.requiredRate)} (بدل ${num(f.dailyTarget)}) عبر ساعات إضافية أو تقليل التوقفات، للحاق بموعد الإنجاز ${fmtDate(f.plannedFinish, true)}.`,
      `Raise daily output to ${num(f.requiredRate)} (from ${num(f.dailyTarget)}) with overtime or fewer stoppages to meet the ${fmtDate(f.plannedFinish, false)} finish date.`,
    ));
  }
  if (km.nearestIncomingDays != null && kr.received > 0 && runwayDays < km.nearestIncomingDays) {
    ideas.push(L(
      `التنسيق مع المورد لتقديم موعد شحنة الكت، المخزون يكفي ${runwayDays} يوم فقط.`,
      `Ask the supplier to bring the kit delivery forward; stock covers only ${runwayDays} days.`,
    ));
  } else if (km.nearestIncomingDays == null && kr.received > 0 && runwayDays < 21) {
    ideas.push(L(
      `جدولة شحنة كت جديدة الآن، المخزون يكفي ${runwayDays} يوم ولا توجد شحنة مسجلة.`,
      `Schedule a new kit delivery now; stock covers ${runwayDays} days and none is planned.`,
    ));
  }
  if (downtimeSummary.topStage7 && downtimeSummary.topStage7.minutes >= 60) {
    const st = findStage(downtimeSummary.topStage7.stage);
    ideas.push(L(
      `مراجعة أسباب التوقف في محطة ${st.arabic} (${num(downtimeSummary.topStage7.minutes)} دقيقة آخر 7 أيام) ووضع إجراء وقائي.`,
      `Review the stoppage causes at ${st.name} (${num(downtimeSummary.topStage7.minutes)} min in the last 7 days) and add a preventive action.`,
    ));
  }
  const topCode = topDefectCodes?.top4?.[0];
  if (topCode && topCode.pct >= 20) {
    ideas.push(L(
      `تحليل السبب الجذري لكود العطل ${topCode.code} في ${topCode.stationBadge}، لأنه ${pctTxt(topCode.pct)} من العيوب.`,
      `Root-cause defect code ${topCode.code} at ${topCode.stationBadge}; it is ${pctTxt(topCode.pct)} of all defects.`,
    ));
  }
  if (dm.liveLoggedDefects > 0) {
    ideas.push(L(
      `تسريع إصلاح الدفكت ميتر المسجلة (${num(dm.liveLoggedDefects)}) وإرجاعها للخط.`,
      `Speed up repair of the ${num(dm.liveLoggedDefects)} logged defective meters and return them to the line.`,
    ));
  }
  if (ideas.length === 0) {
    ideas.push(L("الحفاظ على المعدل الحالي ومتابعة الوردية الأضعف يومياً.", "Keep the current rate and follow up the weaker shift daily."));
  }

  return {
    title: L("تقرير الإنتاج المختصر", "Production summary"),
    line: lineLabel(data.line, isArabic),
    generated: fmtDate(getTodayString(), isArabic),
    production: [
      {
        label: L("الإنتاج الكلي", "Total production"),
        value: num(f.completed),
        detail: L(`من ${num(f.total)} · ${pctTxt((f.completed / (f.total || 1)) * 100)}`, `of ${num(f.total)} · ${pctTxt((f.completed / (f.total || 1)) * 100)}`),
        pct: null,
      },
      {
        label: L("آخر 7 أيام", "Last 7 days"),
        value: num(week),
        detail: L(`الهدف ${num(weekTarget)} · ${pctTxt((week / weekTarget) * 100)}`, `target ${num(weekTarget)} · ${pctTxt((week / weekTarget) * 100)}`),
        pct: (week / weekTarget) * 100,
      },
      {
        label: L(`آخر يوم (${fmtDate(lastCompleteDate, true, false)})`, `Last day (${fmtDate(lastCompleteDate, false, false)})`),
        value: num(lastDay),
        detail: L(`الهدف ${num(targets.dailyProd)} · ${pctTxt((lastDay / targets.dailyProd) * 100)}`, `target ${num(targets.dailyProd)} · ${pctTxt((lastDay / targets.dailyProd) * 100)}`),
        pct: (lastDay / targets.dailyProd) * 100,
      },
    ],
    status: f.remaining === 0
      ? L("المشروع مكتمل.", "The project is complete.")
      : f.variance >= 0
        ? L(`متقدمين على الخطة بـ ${num(f.variance)} عداد.`, `Ahead of plan by ${num(f.variance)} meters.`)
        : L(`متأخرين عن الخطة بـ ${num(-f.variance)} عداد (حوالي ${Math.ceil(-f.varianceDays)} يوم).`, `Behind plan by ${num(-f.variance)} meters (about ${Math.ceil(-f.varianceDays)} days).`),
    statusGood: f.variance >= 0,
    stock: [
      {
        label: L("كت ميتر متوفر", "Kits in stock"),
        value: num(kr.remaining),
        detail: L(`يكفي حوالي ${runwayDays} يوم`, `about ${runwayDays} days`),
      },
      ...(data.simMetrics?.tracked
        ? [{
            label: L("شرائح SIM متوفرة", "SIM cards in stock"),
            value: num(data.simMetrics.remaining),
            detail: L(`يكفي حوالي ${Math.floor(data.simMetrics.runwayDays || 0)} يوم`, `about ${Math.floor(data.simMetrics.runwayDays || 0)} days`),
          }]
        : []),
      {
        label: L("الشحنة القادمة", "Next kit delivery"),
        value: next ? fmtDate(next.date, isArabic) : "—",
        detail: next
          ? L(`${num(nextQty)} كت · بعد ${km.nearestIncomingDays} يوم`, `${num(nextQty)} kits · in ${km.nearestIncomingDays} days`)
          : L("لا توجد شحنة مسجلة", "none scheduled"),
      },
      {
        label: L("باتشات سُلّمت لنماء", "Batches delivered to Nama"),
        value: num(delivered.length),
        detail: L(`${num(sumQty(delivered))} عداد`, `${num(sumQty(delivered))} meters`),
      },
      {
        label: L("باتشات تم تحديدها", "Batches defined"),
        value: num(defined.length),
        detail: fat.length
          ? L(`${num(sumQty(defined))} عداد · و ${fat.length} قيد فحص FAT`, `${num(sumQty(defined))} meters · plus ${fat.length} under FAT`)
          : L(`${num(sumQty(defined))} عداد`, `${num(sumQty(defined))} meters`),
      },
      {
        label: L("دفكت ميتر", "Defective meters"),
        value: num(dm.actualPhysicalDefects),
        detail: L(`منها ${num(dm.liveLoggedDefects)} مسجلة في نظام التتبع`, `${num(dm.liveLoggedDefects)} logged in the tracker`),
      },
    ],
    challenges,
    ideas: ideas.slice(0, 2),
    labels: {
      production: L("الإنتاج", "Production"),
      stock: L("المخزون والشحنات", "Stock and shipments"),
      challenges: L("أهم التحديات", "Main challenges"),
      noChallenges: L("لا توجد تحديات بارزة، الإنتاج ماشي حسب الخطة.", "No major challenges; production is on plan."),
      ideas: L("مقترحات", "Suggestions"),
      generated: L("تاريخ التقرير", "Report date"),
    },
  };
}

/** Builds the Word document (docx Document object). */
export async function makeSummaryDoc(data, isArabic) {
  const s = buildSummary(data, isArabic);
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle, ShadingType } = d;
  const rtl = !!isArabic;

  const run = (text, o = {}) => new TextRun({ text: String(text), font: FONT, size: o.size || 22, bold: o.bold, color: o.color || TEXT, rightToLeft: rtl });
  const para = (children, o = {}) =>
    new Paragraph({
      children: Array.isArray(children) ? children : [children],
      bidirectional: rtl,
      alignment: o.align || AlignmentType.START,
      spacing: { before: o.before ?? 0, after: o.after ?? 0, line: o.line || 300 },
      ...(o.numbering ? { numbering: o.numbering } : {}),
      ...(o.border ? { border: o.border } : {}),
    });
  const heading = (text) =>
    para(run(text, { size: 26, bold: true, color: NAVY }), {
      before: 320,
      after: 120,
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: TEAL, space: 4 } },
    });

  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const line = { style: BorderStyle.SINGLE, size: 4, color: BORDER };
  const cell = (children, width, o = {}) =>
    new TableCell({
      children,
      width: { size: width, type: WidthType.PERCENTAGE },
      margins: { top: 90, bottom: 90, left: 140, right: 140 },
      borders: { top: none, left: none, right: none, bottom: line },
      ...(o.fill ? { shading: { type: ShadingType.CLEAR, color: "auto", fill: o.fill } } : {}),
    });

  // Three columns: label · big number · small detail
  const figTable = (rows) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: rtl,
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
      rows: rows.map(
        (r, i) =>
          new TableRow({
            children: [
              cell([para(run(r.label, { color: MUTED }))], 38, { fill: i % 2 ? undefined : SOFT }),
              cell([para(run(r.value, { size: 28, bold: true, color: r.pct != null ? pctColor(r.pct) : NAVY }))], 24, { fill: i % 2 ? undefined : SOFT }),
              cell([para(run(r.detail, { size: 20, color: MUTED }))], 38, { fill: i % 2 ? undefined : SOFT }),
            ],
          }),
      ),
    });

  const bullet = (text, color) =>
    para([run("●  ", { size: 18, color }), run(text)], { after: 80, line: 320 });

  const children = [
    para(run(s.title, { size: 40, bold: true, color: NAVY }), { after: 40 }),
    para([run(s.line, { size: 22, bold: true, color: TEAL }), run(`   ·   ${s.labels.generated}: ${s.generated}`, { size: 20, color: MUTED })], { after: 120 }),

    heading(s.labels.production),
    figTable(s.production),
    para(run(s.status, { bold: true, color: s.statusGood ? GOOD : BAD }), { before: 120 }),

    heading(s.labels.stock),
    figTable(s.stock),

    heading(s.labels.challenges),
    ...(s.challenges.length
      ? s.challenges.map((c) => bullet(c.text, c.level === "bad" ? BAD : WARN))
      : [para(run(s.labels.noChallenges, { color: GOOD }))]),

    heading(s.labels.ideas),
    ...s.ideas.map((t, i) => para([run(`${i + 1}.  `, { bold: true, color: TEAL }), run(t)], { after: 80, line: 320 })),
  ];

  const doc = new Document({
    creator: "ECTRON Production Control",
    title: s.title,
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } },
        children,
      },
    ],
  });

  return { doc, Packer };
}

/** Builds the .docx and starts the download. */
export async function downloadProductionSummary(data, isArabic) {
  const { doc, Packer } = await makeSummaryDoc(data, isArabic);
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${isArabic ? "تقرير-الإنتاج" : "production-summary"}-${data.line}-${getTodayString()}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
