import {
  AguinaldoYearRecord,
  CurrencyConfig,
  DailyTimeRecord,
  Employee,
  MonthlySettlementAdjustment,
  PaymentReceipt
} from '../types';
import {
  calculateEmployeeOvertimeBonus,
  calculateEmployeePeriodEarnings,
  formatCurrencyWithSymbol,
  formatDateDisplay,
  getAllDaysInMonth,
  getRecordHoursSummary
} from './timeUtils';

export const AGUINALDO_STORAGE_KEY = 'control_horas_aguinaldo_v1';

export type AguinaldoSourceMode = 'auto' | 'receipts';

export const MONTH_NAMES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export const MONTH_NAMES_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
];

export interface AguinaldoMonthBreakdown {
  monthKey: string;       // "01" .. "12"
  monthStr: string;       // "YYYY-MM"
  monthName: string;      // "Enero" .. "Diciembre"
  daysWorked: number;
  totalHours: number;
  autoBaseAmount: number; // Salario base / horas o recibos del mes
  overtimeBonus: number;  // Bono de horas extras
  settlementBonus: number;// Bonos/premios salariales de Liquidación
  receiptsCount: number;
  manualBaseAmount: number | null;
  extraSalaryBonus: number;
  hasManualOverride: boolean;
  computableBase: number; // Base efectiva para aguinaldo (manual si existe, sino autoBase)
  computableTotal: number;// Base efectiva + H. Extra (si auto) + Bonos salariales + Extra manual
  notes: string;
}

export interface AguinaldoEmployeeSummary {
  employee: Employee;
  year: number;
  isProportional: boolean;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;   // YYYY-MM-DD
  monthsActiveInYear: number;
  daysActiveInYear: number;
  monthsWithData: number;
  totalDaysWorked: number;
  totalHoursWorked: number;
  totalAutoBase: number;
  totalOvertimeBonus: number;
  totalBonuses: number;
  totalRemunerationYear: number;
  aguinaldoAmount: number; // totalRemunerationYear / 12
  months: AguinaldoMonthBreakdown[];
  record: AguinaldoYearRecord;
}

export function loadAguinaldoRecords(): Record<string, AguinaldoYearRecord> {
  try {
    const raw = localStorage.getItem(AGUINALDO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, AguinaldoYearRecord>;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function saveAguinaldoRecords(records: Record<string, AguinaldoYearRecord>): void {
  try {
    localStorage.setItem(AGUINALDO_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

export function getAguinaldoRecordKey(year: number, employeeId: string): string {
  return `${year}_${employeeId}`;
}

export function getDefaultAguinaldoRecord(year: number, employeeId: string): AguinaldoYearRecord {
  return {
    id: getAguinaldoRecordKey(year, employeeId),
    year,
    employeeId,
    months: {},
    isPaid: false
  };
}

/**
 * Determine which months (YYYY-MM) overlap with a receipt's period
 * so we attribute each receipt cleanly to a single month key (using endDate or startDate).
 */
function getReceiptMonthKey(receipt: PaymentReceipt, year: number): string | null {
  const refDate = receipt.endDate || receipt.startDate || receipt.paymentDate;
  if (!refDate || !refDate.startsWith(`${year}-`)) return null;
  const parts = refDate.split('-');
  if (parts.length < 2) return null;
  return parts[1]; // "01" .. "12"
}

function getAdjustmentMonthKey(adj: MonthlySettlementAdjustment, year: number): string | null {
  if (adj.monthStr && adj.monthStr.startsWith(`${year}-`)) {
    const mm = adj.monthStr.slice(5, 7);
    if (/^(0[1-9]|1[0-2])$/.test(mm)) return mm;
  }
  if (adj.startDate && adj.startDate.startsWith(`${year}-`)) {
    const mm = adj.startDate.slice(5, 7);
    if (/^(0[1-9]|1[0-2])$/.test(mm)) return mm;
  }
  if (adj.periodKey && adj.periodKey.includes(`${year}-`)) {
    const match = adj.periodKey.match(new RegExp(`${year}-(0[1-9]|1[0-2])`));
    if (match) return match[1];
  }
  return null;
}

/**
 * Calculate active calendar period for an employee inside a given year (Ley 213/93 Art. 243–244).
 */
function getEmployeeActiveYearPeriod(emp: Employee, year: number): {
  isProportional: boolean;
  periodStart: string;
  periodEnd: string;
  daysActiveInYear: number;
  monthsActiveInYear: number;
} {
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;

  let periodStart = yearStart;
  let periodEnd = yearEnd;
  let isProportional = false;

  if (emp.startDate && emp.startDate > yearStart && emp.startDate <= yearEnd) {
    periodStart = emp.startDate;
    isProportional = true;
  }

  if (emp.endDate && emp.endDate >= yearStart && emp.endDate < yearEnd) {
    periodEnd = emp.endDate;
    isProportional = true;
  } else if (!emp.active && emp.endDate && emp.endDate < yearStart) {
    // Left before this calendar year
    return {
      isProportional: true,
      periodStart: emp.startDate || yearStart,
      periodEnd: emp.endDate,
      daysActiveInYear: 0,
      monthsActiveInYear: 0
    };
  }

  const s = new Date(`${periodStart}T12:00:00`);
  const e = new Date(`${periodEnd}T12:00:00`);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) {
    return {
      isProportional,
      periodStart,
      periodEnd,
      daysActiveInYear: 0,
      monthsActiveInYear: 0
    };
  }

  const diffDays = Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const totalDaysInYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  const daysActiveInYear = Math.min(totalDaysInYear, Math.max(0, diffDays));

  // Count approximate months active (e.g. 1.0 - 12.0)
  const monthsActiveInYear = Number(Math.min(12, (daysActiveInYear / totalDaysInYear) * 12).toFixed(1));

  return {
    isProportional,
    periodStart,
    periodEnd,
    daysActiveInYear,
    monthsActiveInYear
  };
}

/**
 * Full Aguinaldo calculation for a single employee in a calendar year
 * strictly following Paraguay's Labor Code (Ley N° 213/93, Art. 243–245):
 * Aguinaldo = (Sum of all salary earnings Jan–Dec) / 12
 * - Excludes family bonus (bonificación familiar), viáticos, medical leave subsidies
 * - Does NOT deduct advances (adelantos) or product withdrawals (mercadería)
 * - Exempt from 9% IPS deduction and completely unattachable (inembargable)
 */
export function calculateEmployeeAguinaldoYear(params: {
  employee: Employee;
  year: number;
  records: DailyTimeRecord[];
  adjustments: MonthlySettlementAdjustment[];
  receipts: PaymentReceipt[];
  sourceMode: AguinaldoSourceMode;
  savedRecord?: AguinaldoYearRecord;
}): AguinaldoEmployeeSummary {
  const { employee, year, records, adjustments, receipts, sourceMode, savedRecord } = params;
  const rec = savedRecord || getDefaultAguinaldoRecord(year, employee.id);

  // Filter employee records for this year into a fast lookup map by dateStr
  const empYearRecords = records.filter(
    (r) => r.employeeId === employee.id && r.dateStr && r.dateStr.startsWith(`${year}-`)
  );
  const recordByDate = new Map<string, DailyTimeRecord>();
  empYearRecords.forEach((r) => recordByDate.set(r.dateStr, r));

  // Filter employee receipts for this year
  const empYearReceipts = receipts.filter(
    (rp) => rp.employeeId === employee.id && getReceiptMonthKey(rp, year) !== null
  );

  // Filter employee adjustments for this year
  const empYearAdjustments = adjustments.filter(
    (adj) => adj.employeeId === employee.id && getAdjustmentMonthKey(adj, year) !== null
  );

  const periodInfo = getEmployeeActiveYearPeriod(employee, year);

  const months: AguinaldoMonthBreakdown[] = [];
  let totalDaysWorked = 0;
  let totalHoursWorked = 0;
  let totalAutoBase = 0;
  let totalOvertimeBonus = 0;
  let totalBonuses = 0;
  let totalRemunerationYear = 0;
  let monthsWithData = 0;

  for (let m = 1; m <= 12; m++) {
    const monthKey = String(m).padStart(2, '0');
    const monthStr = `${year}-${monthKey}`;
    const override = rec.months?.[monthKey];
    const hasManualOverride =
      override?.manualBaseAmount !== undefined &&
      override?.manualBaseAmount !== null &&
      !isNaN(Number(override.manualBaseAmount));
    const manualBaseAmount = hasManualOverride ? Math.max(0, Number(override!.manualBaseAmount)) : null;
    const extraSalaryBonus = Math.max(0, Number(override?.extraSalaryBonus) || 0);

    let daysWorked = 0;
    let totalHours = 0;
    let autoBaseAmount = 0;
    let overtimeBonus = 0;
    let settlementBonus = 0;
    let receiptsCount = 0;

    if (sourceMode === 'receipts') {
      const monthReceipts = empYearReceipts.filter((rp) => getReceiptMonthKey(rp, year) === monthKey);
      receiptsCount = monthReceipts.length;
      monthReceipts.forEach((rp) => {
        daysWorked += Number(rp.daysWorked) || 0;
        totalHours += Number(rp.totalHours) || 0;
        autoBaseAmount += Number(rp.grossAmount) || 0;
        overtimeBonus += Number(rp.overtimeBonusAmount) || 0;
        settlementBonus += Number(rp.manualBonusAmount) || 0;
      });
    } else {
      const allDays = getAllDaysInMonth(monthStr);
      const dailyItems: { dateStr: string; hours: number }[] = [];

      allDays.forEach((d) => {
        const dayRec = recordByDate.get(d);
        if (!dayRec || dayRec.isAbsent) return;
        const summary = getRecordHoursSummary(dayRec);
        const h = summary.netHours > 0 ? summary.netHours : Number(dayRec.totalHours) || 0;
        if (h > 0) {
          daysWorked += 1;
          totalHours += h;
          dailyItems.push({ dateStr: d, hours: h });
        }
      });

      totalHours = Number(totalHours.toFixed(2));
      if (totalHours > 0) {
        const earnings = calculateEmployeePeriodEarnings(employee, totalHours, dailyItems);
        autoBaseAmount = Math.round(earnings.gross);
        const ot = calculateEmployeeOvertimeBonus(employee, dailyItems);
        overtimeBonus = Math.round(ot.bonusAmount);
      }

      const monthAdjs = empYearAdjustments.filter((adj) => getAdjustmentMonthKey(adj, year) === monthKey);
      monthAdjs.forEach((adj) => {
        settlementBonus += Number(adj.bonusAmount) || 0;
      });
    }

    autoBaseAmount = Math.round(autoBaseAmount);
    overtimeBonus = Math.round(overtimeBonus);
    settlementBonus = Math.round(settlementBonus);

    const computableBase = hasManualOverride && manualBaseAmount !== null ? manualBaseAmount : autoBaseAmount;
    const computableTotal = hasManualOverride
      ? Math.round(computableBase + extraSalaryBonus)
      : Math.round(computableBase + overtimeBonus + settlementBonus + extraSalaryBonus);

    if (computableTotal > 0 || daysWorked > 0 || hasManualOverride) {
      monthsWithData += 1;
    }

    totalDaysWorked += daysWorked;
    totalHoursWorked += totalHours;
    totalAutoBase += computableBase;
    totalOvertimeBonus += hasManualOverride ? 0 : overtimeBonus;
    totalBonuses += (hasManualOverride ? 0 : settlementBonus) + extraSalaryBonus;
    totalRemunerationYear += computableTotal;

    months.push({
      monthKey,
      monthStr,
      monthName: MONTH_NAMES_ES[m - 1],
      daysWorked,
      totalHours: Number(totalHours.toFixed(2)),
      autoBaseAmount,
      overtimeBonus,
      settlementBonus,
      receiptsCount,
      manualBaseAmount,
      extraSalaryBonus,
      hasManualOverride,
      computableBase,
      computableTotal,
      notes: override?.notes || ''
    });
  }

  const aguinaldoAmount = Math.round(totalRemunerationYear / 12);

  return {
    employee,
    year,
    isProportional: periodInfo.isProportional,
    periodStart: periodInfo.periodStart,
    periodEnd: periodInfo.periodEnd,
    monthsActiveInYear: periodInfo.monthsActiveInYear,
    daysActiveInYear: periodInfo.daysActiveInYear,
    monthsWithData,
    totalDaysWorked,
    totalHoursWorked: Number(totalHoursWorked.toFixed(2)),
    totalAutoBase: Math.round(totalAutoBase),
    totalOvertimeBonus: Math.round(totalOvertimeBonus),
    totalBonuses: Math.round(totalBonuses),
    totalRemunerationYear: Math.round(totalRemunerationYear),
    aguinaldoAmount,
    months,
    record: rec
  };
}

/**
 * Build WhatsApp message for an employee's Aguinaldo summary (Spanish or German).
 */
export function buildAguinaldoWhatsAppMessage(
  summary: AguinaldoEmployeeSummary,
  currency: CurrencyConfig,
  language: 'es' | 'de' = 'es'
): string {
  const lines: string[] = [];
  const fmt = (val: number) => formatCurrencyWithSymbol(val, currency.symbol, currency.code);

  if (language === 'de') {
    lines.push(`🧾 *AGUINALDO / JAHRESGRATIFIKATION ${summary.year}*`);
    lines.push(`👤 *Mitarbeiter:* ${summary.employee.name}`);
    lines.push(
      `📅 *Zeitraum:* ${formatDateDisplay(summary.periodStart)} bis ${formatDateDisplay(summary.periodEnd)} (${summary.isProportional ? 'Anteilig' : 'Volljahr'})`
    );
    lines.push(`━━━━━━━━━━━━━━━━━━`);
    summary.months
      .filter((m) => m.computableTotal > 0)
      .forEach((m) => {
        const idx = parseInt(m.monthKey, 10) - 1;
        lines.push(`• ${MONTH_NAMES_DE[idx]}: ${fmt(m.computableTotal)}`);
      });
    lines.push(`━━━━━━━━━━━━━━━━━━`);
    lines.push(`💰 *Jahressumme:* ${fmt(summary.totalRemunerationYear)}`);
    lines.push(`📐 *Berechnung (÷ 12):* ${fmt(summary.totalRemunerationYear)} ÷ 12`);
    lines.push(`✅ *AGUINALDO ZU ZAHLEN:* *${fmt(summary.aguinaldoAmount)}*`);
    lines.push(`_(Kein IPS-Abzug · Gesetz Nr. 213/93, Art. 243–245)_`);
  } else {
    lines.push(`🧾 *RESUMEN DE AGUINALDO ${summary.year}*`);
    lines.push(`👤 *Empleado:* ${summary.employee.name}`);
    lines.push(
      `📅 *Período computable:* ${formatDateDisplay(summary.periodStart)} al ${formatDateDisplay(summary.periodEnd)} (${summary.isProportional ? 'Proporcional' : 'Año completo'})`
    );
    lines.push(`━━━━━━━━━━━━━━━━━━`);
    summary.months
      .filter((m) => m.computableTotal > 0)
      .forEach((m) => {
        lines.push(`• ${m.monthName}: ${fmt(m.computableTotal)}`);
      });
    lines.push(`━━━━━━━━━━━━━━━━━━`);
    lines.push(`💰 *Total devengado en el año:* ${fmt(summary.totalRemunerationYear)}`);
    lines.push(`📐 *Fórmula legal (÷ 12):* ${fmt(summary.totalRemunerationYear)} ÷ 12`);
    lines.push(`✅ *AGUINALDO A COBRAR:* *${fmt(summary.aguinaldoAmount)}*`);
    lines.push(`_(Sin descuento de IPS · Inembargable · Ley N° 213/93, Art. 243–245)_`);
  }

  return lines.join('\n');
}
