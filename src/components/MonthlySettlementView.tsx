import React, { useState, useMemo } from 'react';
import { 
  Employee, 
  DailyTimeRecord, 
  MonthlySettlementAdjustment, 
  CurrencyConfig,
  SettlementPeriodType,
  SettlementPeriodConfig,
  PaymentReceipt,
  PaymentMethod
} from '../types';
import { 
  getAllDaysInMonth, 
  formatMonthSpanish, 
  formatHoursReadable, 
  getPrevMonthStr, 
  getNextMonthStr, 
  formatDateFriendlySpanish,
  formatDateShortSpanish,
  formatDateRangeSpanish,
  formatCurrencyAmount,
  formatCurrencyWithSymbol,
  getDaysInRange,
  getSettlementPeriods,
  calculateEndDateFor15Days,
  calculateEmployeePeriodEarnings,
  calculateEmployeeOvertimeBonus,
  getTodayDateStr,
  OvertimeBonusSummary
} from '../utils/timeUtils';
import { useCompanyLogo } from '../utils/companyLogo';
import { formatReceiptNumberOnly } from './MonochromeReceiptSheet';
import { 
  DollarSign, 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Printer, 
  Download, 
  CheckCircle2, 
  Circle, 
  Clock, 
  FileText, 
  X, 
  AlertCircle,
  Calendar,
  Layers,
  Filter,
  Check,
  ChevronDown,
  MessageCircle,
  Phone,
  Send,
  Copy,
  ExternalLink,
  Globe,
  Receipt,
  Banknote,
  Building2,
  CreditCard,
  Wallet
} from 'lucide-react';

interface MonthlySettlementViewProps {
  monthStr: string;
  setMonthStr: (month: string) => void;
  selectedEmployeeId?: string;
  setSelectedEmployeeId?: (id: string) => void;
  employees: Employee[];
  records: DailyTimeRecord[];
  adjustments: MonthlySettlementAdjustment[];
  currency: CurrencyConfig;
  paymentReceipts?: PaymentReceipt[];
  onUpdateEmployeeRate: (employeeId: string, newRate: number) => void;
  onUpdateAdjustment: (adj: MonthlySettlementAdjustment) => void;
  onUpdateEmployee?: (emp: Employee) => void;
  onSavePaymentReceipt?: (receipt: PaymentReceipt) => void;
  onGoToReceipts?: () => void;
}

// Format phone number for WhatsApp wa.me links
export function formatPhoneNumberForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  // If starts with 09 (e.g. 0981 123456 in Paraguay)
  if (digits.startsWith('09') && digits.length >= 9) {
    return '595' + digits.slice(1);
  }
  // If 9 digits starting with 9 (e.g. 981 123456)
  if (digits.startsWith('9') && digits.length === 9) {
    return '595' + digits;
  }
  return digits;
}

// Helper to format hours in German
export function formatHoursReadableGerman(decimalHours: number): string {
  if (!decimalHours || decimalHours <= 0) return '0 Std. 00 Min.';
  const hours = Math.floor(decimalHours);
  const minutes = Math.round((decimalHours - hours) * 60);
  return `${hours} Std. ${minutes.toString().padStart(2, '0')} Min.`;
}

// Helper to get German period description
export function getGermanPeriodLabel(periodConfig: SettlementPeriodConfig, monthStr: string): string {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthNumStr, 10);
  const lastDay = new Date(year, month, 0).getDate();
  const germanMonths = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
  ];
  const monthName = germanMonths[month - 1] || '';

  if (periodConfig.type === 'quincenal_1') {
    return `01. bis 15. ${monthName} ${year}`;
  }
  if (periodConfig.type === 'quincenal_2') {
    return `16. bis ${lastDay}. ${monthName} ${year}`;
  }
  if (periodConfig.type === 'mensual') {
    return `01. bis ${lastDay}. ${monthName} ${year}`;
  }
  return `${periodConfig.startDate} bis ${periodConfig.endDate}`;
}

// Build professional Spanish or German WhatsApp summary for employee payout
export function buildWhatsAppMessage(
  emp: Employee,
  periodLabel: string,
  stats: { 
    totalHours: number; 
    daysWorked: number; 
    totalProductDeductions?: number; 
    productDeductionsList?: { dateStr: string; description: string; amount: number }[] 
  },
  adj: MonthlySettlementAdjustment,
  gross: number,
  net: number,
  currency: CurrencyConfig,
  language: 'es' | 'de' = 'es',
  germanPeriodLabel?: string,
  rateDetail?: string,
  overtime?: OvertimeBonusSummary
): string {
  const lines: string[] = [];

  if (language === 'de') {
    lines.push(`📋 *LOHNABRECHNUNG & STUNDENNACHWEIS*`);
    lines.push(`👤 *Mitarbeiter:* ${emp.name}`);
    lines.push(`🗓️ *Abrechnungszeitraum:* ${germanPeriodLabel || periodLabel}`);
    lines.push(`⏱️ *Gearbeitete Tage:* ${stats.daysWorked} Tage`);
    lines.push(`⌛ *Gesamtstunden:* ${stats.totalHours.toFixed(2)} Std. (${formatHoursReadableGerman(stats.totalHours)})`);
    if (rateDetail) {
      lines.push(`💵 *Angewandte Stundensätze:* ${rateDetail}`);
    } else {
      lines.push(`💵 *Stundensatz:* ${formatCurrencyWithSymbol(emp.hourlyRate, currency.symbol, currency.code)} / Std.`);
    }
    lines.push(`💰 *Zwischensumme Stunden:* ${formatCurrencyWithSymbol(gross, currency.symbol, currency.code)}`);

    if (overtime && overtime.bonusAmount > 0) {
      lines.push(`⚡ *Überstunden-Bonus (${overtime.extraHours.toFixed(2)} Std. > ${overtime.normalHoursPerDay} Std./Tag):* +${formatCurrencyWithSymbol(overtime.bonusAmount, currency.symbol, currency.code)}`);
    }
    if ((adj.bonusAmount || 0) > 0) {
      lines.push(`🎁 *Prämien / Boni:* +${formatCurrencyWithSymbol(adj.bonusAmount, currency.symbol, currency.code)}`);
    }
    if ((adj.advanceAmount || 0) > 0) {
      lines.push(`🔻 *Vorschüsse / Abzüge:* -${formatCurrencyWithSymbol(adj.advanceAmount, currency.symbol, currency.code)}`);
    }
    if ((stats.totalProductDeductions || 0) > 0) {
      lines.push(`🛒 *Warenbezug / Abzüge:* -${formatCurrencyWithSymbol(stats.totalProductDeductions || 0, currency.symbol, currency.code)}`);
    }

    lines.push(`────────────────────`);
    lines.push(`⭐ *AUSZAHLUNGSBETRAG:* ${formatCurrencyWithSymbol(Math.max(0, net), currency.symbol, currency.code)}`);
    lines.push(`────────────────────`);

    lines.push(`📌 *Status:* ${adj.isPaid ? '✅ Ausbezahlt' : '⏳ Ausstehend'}`);
    if (adj.notes && adj.notes.trim()) {
      lines.push(`📝 *Bemerkung:* ${adj.notes.trim()}`);
    }

    const todayStrDe = new Date().toLocaleDateString('de-DE');
    lines.push(`\n_Abrechnungsbeleg ausgestellt am ${todayStrDe}_`);
  } else {
    lines.push(`📋 *LIQUIDACIÓN Y PAGO DE HORAS*`);
    lines.push(`👤 *Empleado:* ${emp.name}`);
    lines.push(`🗓️ *Período:* ${periodLabel}`);
    lines.push(`⏱️ *Días trabajados:* ${stats.daysWorked} días`);
    lines.push(`⌛ *Total horas:* ${stats.totalHours.toFixed(2)} hs (${formatHoursReadable(stats.totalHours)})`);
    if (rateDetail) {
      lines.push(`💵 *Tarifas aplicadas:* ${rateDetail}`);
    } else {
      lines.push(`💵 *Tarifa:* ${formatCurrencyWithSymbol(emp.hourlyRate, currency.symbol, currency.code)} / hora`);
    }
    lines.push(`💰 *Subtotal horas:* ${formatCurrencyWithSymbol(gross, currency.symbol, currency.code)}`);

    if (overtime && overtime.bonusAmount > 0) {
      lines.push(`⚡ *Bono Horas Extra (${overtime.extraHours.toFixed(2)} hs > ${overtime.normalHoursPerDay} h/día):* +${formatCurrencyWithSymbol(overtime.bonusAmount, currency.symbol, currency.code)}`);
    }
    if ((adj.bonusAmount || 0) > 0) {
      lines.push(`🎁 *Bonificaciones:* +${formatCurrencyWithSymbol(adj.bonusAmount, currency.symbol, currency.code)}`);
    }
    if ((adj.advanceAmount || 0) > 0) {
      lines.push(`🔻 *Adelantos:* -${formatCurrencyWithSymbol(adj.advanceAmount, currency.symbol, currency.code)}`);
    }
    if ((stats.totalProductDeductions || 0) > 0) {
      lines.push(`🛒 *Retiro de Productos:* -${formatCurrencyWithSymbol(stats.totalProductDeductions || 0, currency.symbol, currency.code)}`);
    }

    lines.push(`────────────────────`);
    lines.push(`⭐ *TOTAL A COBRAR:* ${formatCurrencyWithSymbol(Math.max(0, net), currency.symbol, currency.code)}`);
    lines.push(`────────────────────`);

    lines.push(`📌 *Estado:* ${adj.isPaid ? '✅ Pagado' : '⏳ Pendiente'}`);
    if (adj.notes && adj.notes.trim()) {
      lines.push(`📝 *Observación:* ${adj.notes.trim()}`);
    }

    const todayStr = new Date().toLocaleDateString('es-PY');
    lines.push(`\n_Comprobante de liquidación emitido el ${todayStr}_`);
  }

  return lines.join('\n');
}

export const MonthlySettlementView: React.FC<MonthlySettlementViewProps> = ({
  monthStr,
  setMonthStr,
  selectedEmployeeId,
  setSelectedEmployeeId,
  employees,
  records,
  adjustments,
  currency,
  paymentReceipts = [],
  onUpdateEmployeeRate,
  onUpdateAdjustment,
  onUpdateEmployee,
  onSavePaymentReceipt,
  onGoToReceipts
}) => {
  const companyLogoUrl = useCompanyLogo();
  const activeEmployees = useMemo(() => employees.filter(e => e.active), [employees]);

  const [fallbackEmpId, setFallbackEmpId] = useState<string>(() => activeEmployees[0]?.id || '');
  const activeSelectedId = selectedEmployeeId || fallbackEmpId;

  const handleSelectEmployeeId = (id: string) => {
    if (setSelectedEmployeeId) {
      setSelectedEmployeeId(id);
    } else {
      setFallbackEmpId(id);
    }
  };

  const selectedEmployee = useMemo(
    () =>
      activeEmployees.find(e => e.id === activeSelectedId) ||
      activeEmployees[0] ||
      null,
    [activeSelectedId, activeEmployees]
  );

  const getEmpCode = (emp: Employee) => {
    if (emp.code && emp.code.trim()) return emp.code.trim();
    const idx = activeEmployees.findIndex(e => e.id === emp.id);
    return idx >= 0 ? String(idx + 1) : '';
  };

  const [codeInput, setCodeInput] = useState<string>(() => (selectedEmployee ? getEmpCode(selectedEmployee) : ''));

  React.useEffect(() => {
    if (selectedEmployee) {
      setCodeInput(getEmpCode(selectedEmployee));
    } else {
      setCodeInput('');
    }
  }, [selectedEmployee?.id, selectedEmployee?.code, activeEmployees.length]);

  const handleCodeChange = (val: string) => {
    setCodeInput(val);
    const normalized = val.trim().toLowerCase();
    if (!normalized) return;
    const byExact = activeEmployees.find(e => getEmpCode(e).toLowerCase() === normalized);
    if (byExact) {
      handleSelectEmployeeId(byExact.id);
      return;
    }
    const num = parseInt(normalized, 10);
    if (!isNaN(num) && num >= 1 && num <= activeEmployees.length) {
      handleSelectEmployeeId(activeEmployees[num - 1].id);
    }
  };

  const [selectedReceiptEmp, setSelectedReceiptEmp] = useState<Employee | null>(null);

  // Preferred receipt language: Spanish ('es') or German ('de')
  const [receiptLanguage, setReceiptLanguage] = useState<'es' | 'de'>(() => {
    try {
      return (localStorage.getItem('receipt_language_pref') as 'es' | 'de') || 'es';
    } catch {
      return 'es';
    }
  });

  const handleSetReceiptLanguage = (lang: 'es' | 'de') => {
    setReceiptLanguage(lang);
    try {
      localStorage.setItem('receipt_language_pref', lang);
    } catch {
      // safe fallback
    }
  };

  // WhatsApp dialog state
  const [whatsappModalEmp, setWhatsappModalEmp] = useState<Employee | null>(null);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');
  const [savePhoneToProfile, setSavePhoneToProfile] = useState<boolean>(true);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);

  // Payment Receipt creation modal state
  const [isPayReceiptModalOpen, setIsPayReceiptModalOpen] = useState<boolean>(false);
  const [receiptPayDate, setReceiptPayDate] = useState<string>(() => getTodayDateStr());
  const [receiptPayAmount, setReceiptPayAmount] = useState<string>('');
  const [receiptPayMethod, setReceiptPayMethod] = useState<PaymentMethod>('Efectivo');
  const [receiptPayReference, setReceiptPayReference] = useState<string>('');
  const [receiptPayNotes, setReceiptPayNotes] = useState<string>('');
  const [markPeriodAsPaid, setMarkPeriodAsPaid] = useState<boolean>(true);
  const [savedReceiptBanner, setSavedReceiptBanner] = useState<PaymentReceipt | null>(null);

  // Period mode selection: 'quincenal_1' | 'quincenal_2' | 'mensual' | 'custom'
  const [selectedPeriodType, setSelectedPeriodType] = useState<SettlementPeriodType>('quincenal_1');

  // Custom date range state (when user selects 'custom' or wants custom 15-day window)
  const defaultPresets = useMemo(() => getSettlementPeriods(monthStr), [monthStr]);
  const [customStart, setCustomStart] = useState<string>(() => defaultPresets[0].startDate);
  const [customEnd, setCustomEnd] = useState<string>(() => defaultPresets[0].endDate);

  // Current active period configuration
  const currentPeriodConfig: SettlementPeriodConfig = useMemo(() => {
    if (selectedPeriodType === 'quincenal_1') {
      return defaultPresets[0]; // 1 al 15
    }
    if (selectedPeriodType === 'quincenal_2') {
      return defaultPresets[1]; // 16 al fin de mes
    }
    if (selectedPeriodType === 'mensual') {
      return defaultPresets[2]; // Mes completo
    }
    // Custom range
    const days = getDaysInRange(customStart, customEnd);
    return {
      type: 'custom',
      label: `Rango Personalizado (${formatDateRangeSpanish(customStart, customEnd)})`,
      shortLabel: `${days.length} días (${customStart.slice(8)} al ${customEnd.slice(8)})`,
      startDate: customStart,
      endDate: customEnd,
      periodKey: `custom_${customStart}_${customEnd}`,
      daysCount: days.length
    };
  }, [selectedPeriodType, defaultPresets, customStart, customEnd]);

  // All dates within the active period
  const periodDays = useMemo(() => {
    return getDaysInRange(currentPeriodConfig.startDate, currentPeriodConfig.endDate);
  }, [currentPeriodConfig]);

  // Quick 15-day calculation for custom range
  const handleSetCustom15Days = (newStartDate: string) => {
    setCustomStart(newStartDate);
    const newEnd = calculateEndDateFor15Days(newStartDate);
    setCustomEnd(newEnd);
  };

  // Helper to compute hours and product deductions for one employee in the active period
  const getEmployeePeriodStats = (employeeId: string) => {
    let totalHours = 0;
    let daysWorked = 0;
    let totalProductDeductions = 0;
    const productDeductionsList: { dateStr: string; description: string; amount: number }[] = [];
    const dailyItems: { dateStr: string; hours: number }[] = [];

    periodDays.forEach(dateStr => {
      const id = `${employeeId}_${dateStr}`;
      const rec = records.find(r => r.id === id || (r.employeeId === employeeId && r.dateStr === dateStr));
      if (rec) {
        if (rec.totalHours && rec.totalHours > 0) {
          totalHours += rec.totalHours;
          dailyItems.push({ dateStr, hours: rec.totalHours });
          if (!rec.isAbsent) {
            daysWorked += 1;
          }
        }
        if (rec.productDeductions && rec.productDeductions.length > 0) {
          rec.productDeductions.forEach(prod => {
            const amt = Number(prod.amount) || 0;
            if (amt > 0) {
              totalProductDeductions += amt;
              productDeductionsList.push({
                dateStr,
                description: prod.description || 'Retiro de producto',
                amount: amt
              });
            }
          });
        }
      }
    });

    return {
      totalHours: Number(totalHours.toFixed(2)),
      daysWorked,
      dailyItems,
      totalProductDeductions,
      productDeductionsList
    };
  };

  // Helper to get adjustment for employee in this specific period
  const getEmployeeAdjustment = (employeeId: string): MonthlySettlementAdjustment => {
    const periodKey = currentPeriodConfig.periodKey;

    const foundByPeriod = adjustments.find(
      a => a.employeeId === employeeId && (a.periodKey === periodKey || (currentPeriodConfig.type === 'mensual' && a.monthStr === monthStr && !a.periodKey))
    );
    if (foundByPeriod) return foundByPeriod;

    if (currentPeriodConfig.type === 'mensual') {
      const foundLegacy = adjustments.find(a => a.employeeId === employeeId && a.monthStr === monthStr);
      if (foundLegacy) return foundLegacy;
    }

    return {
      id: `${employeeId}_${periodKey}`,
      employeeId,
      monthStr,
      periodKey,
      startDate: currentPeriodConfig.startDate,
      endDate: currentPeriodConfig.endDate,
      advanceAmount: 0,
      bonusAmount: 0,
      notes: '',
      isPaid: false
    };
  };

  // Compute day-by-day payment status for the selected employee across periodDays
  const periodDayStatuses = useMemo(() => {
    if (!selectedEmployee) return [];
    const empReceipts = paymentReceipts.filter(r => r.employeeId === selectedEmployee.id);
    const empPaidAdjs = adjustments.filter(a => a.employeeId === selectedEmployee.id && a.isPaid);

    return periodDays.map(d => {
      const rec = records.find(
        r => r.id === `${selectedEmployee.id}_${d}` || (r.employeeId === selectedEmployee.id && r.dateStr === d)
      );
      const hours = rec?.totalHours || 0;

      const matchingReceipt = empReceipts.find(
        r => r.startDate && r.endDate && d >= r.startDate && d <= r.endDate
      );

      let isPaid = Boolean(matchingReceipt);
      if (!isPaid) {
        const matchingAdj = empPaidAdjs.find(a => {
          if (a.startDate && a.endDate) {
            return d >= a.startDate && d <= a.endDate;
          }
          const ym = d.slice(0, 7);
          const dayNum = parseInt(d.slice(8, 10), 10);
          if (a.periodKey === `${ym}-Q1`) return dayNum >= 1 && dayNum <= 15;
          if (a.periodKey === `${ym}-Q2`) return dayNum >= 16;
          if (a.monthStr === ym && (!a.periodKey || a.periodKey === ym)) return true;
          return false;
        });
        isPaid = Boolean(matchingAdj);
      }

      return {
        dateStr: d,
        hours,
        isPaid,
        receiptNumber: matchingReceipt?.receiptNumber
      };
    });
  }, [selectedEmployee, periodDays, paymentReceipts, adjustments, records]);

  const paidDaysList = useMemo(() => periodDayStatuses.filter(d => d.isPaid), [periodDayStatuses]);
  const pendingDaysList = useMemo(() => periodDayStatuses.filter(d => !d.isPaid), [periodDayStatuses]);
  const paidHoursTotal = useMemo(
    () => Number(paidDaysList.reduce((sum, d) => sum + d.hours, 0).toFixed(2)),
    [paidDaysList]
  );
  const pendingHoursTotal = useMemo(
    () => Number(pendingDaysList.reduce((sum, d) => sum + d.hours, 0).toFixed(2)),
    [pendingDaysList]
  );

  // Payment status derived solely from saved receipts / paid records (never toggled manually via button)
  const paymentStatusMode: 'paid' | 'partial' | 'pending' = useMemo(() => {
    if (periodDayStatuses.length === 0) return 'pending';
    if (paidDaysList.length === periodDayStatuses.length) return 'paid';
    if (paidDaysList.length > 0) return 'partial';
    return 'pending';
  }, [periodDayStatuses.length, paidDaysList.length]);

  // Compute settlement values exclusively for the selected employee
  const selectedStats = selectedEmployee ? getEmployeePeriodStats(selectedEmployee.id) : null;
  const selectedAdjRaw = selectedEmployee ? getEmployeeAdjustment(selectedEmployee.id) : null;
  const selectedAdj = selectedAdjRaw
    ? { ...selectedAdjRaw, isPaid: paymentStatusMode === 'paid' }
    : null;
  const selectedEarnings =
    selectedEmployee && selectedStats
      ? calculateEmployeePeriodEarnings(selectedEmployee, selectedStats.totalHours, selectedStats.dailyItems)
      : null;
  const selectedOvertime =
    selectedEmployee && selectedStats
      ? calculateEmployeeOvertimeBonus(selectedEmployee, selectedStats.dailyItems)
      : null;
  const selectedGross = selectedEarnings ? selectedEarnings.gross : 0;
  const selectedNet =
    selectedEmployee && selectedStats && selectedAdj && selectedOvertime
      ? selectedGross +
        (selectedAdj.bonusAmount || 0) +
        selectedOvertime.bonusAmount -
        (selectedAdj.advanceAmount || 0) -
        selectedStats.totalProductDeductions
      : 0;

  // Handle CSV export (only for the selected employee)
  const handleExportCSV = () => {
    if (!selectedEmployee || !selectedStats || !selectedAdj || !selectedEarnings || !selectedOvertime) return;
    const headers = [
      'Empleado',
      'Cargo',
      'Modalidad',
      'Período',
      'Desde',
      'Hasta',
      'Días Trabajados',
      'Horas Totales',
      'Horas Extra',
      'Precio Hora / Tarifas',
      'Subtotal Bruto',
      'Bono Horas Extra',
      'Bonos Manuales',
      'Adelantos',
      'Retiro Productos',
      'Total a Pagar (Neto)',
      'Estado'
    ];
    const rateLabel = selectedEarnings.hasMultipleRates
      ? selectedEarnings.detail
      : selectedEmployee.hourlyRate.toFixed(2);
    const row = [
      `"${selectedEmployee.name}"`,
      `"${selectedEmployee.role}"`,
      selectedEmployee.paymentFrequency === 'quincenal' ? 'Quincenal' : 'Mensual',
      `"${currentPeriodConfig.label}"`,
      currentPeriodConfig.startDate,
      currentPeriodConfig.endDate,
      selectedStats.daysWorked,
      selectedStats.totalHours.toFixed(2),
      selectedOvertime.extraHours.toFixed(2),
      `"${rateLabel}"`,
      selectedGross.toFixed(2),
      selectedOvertime.bonusAmount.toFixed(2),
      (selectedAdj.bonusAmount || 0).toFixed(2),
      (selectedAdj.advanceAmount || 0).toFixed(2),
      (selectedStats.totalProductDeductions || 0).toFixed(2),
      Math.max(0, selectedNet).toFixed(2),
      selectedAdj.isPaid ? 'Pagado' : 'Pendiente'
    ].join(',');

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), row].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `liquidacion_${selectedEmployee.name.replace(/\s+/g, '_')}_${currentPeriodConfig.periodKey}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const triggerPrint = () => {
    window.print();
  };

  const handleEnterNavigation = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.tagName === 'INPUT') {
      const allInputs = Array.from(document.querySelectorAll<HTMLElement>('.settlement-input')).filter(
        el => !el.hasAttribute('disabled')
      );
      const idx = allInputs.indexOf(e.target);
      if (idx >= 0 && idx < allInputs.length - 1) {
        e.preventDefault();
        const next = allInputs[idx + 1];
        next.focus();
        if (next instanceof HTMLInputElement) {
          next.select();
        }
      }
    }
  };

  const handleOpenWhatsAppModal = (emp: Employee) => {
    setWhatsappModalEmp(emp);
    setWhatsappPhone(emp.phone || '');
    setSavePhoneToProfile(true);
    setCopiedSuccess(false);
  };

  const handleSendWhatsApp = () => {
    if (!whatsappModalEmp) return;
    const stats = getEmployeePeriodStats(whatsappModalEmp.id);
    const adjRaw = getEmployeeAdjustment(whatsappModalEmp.id);
    const adj = whatsappModalEmp.id === selectedEmployee?.id ? { ...adjRaw, isPaid: paymentStatusMode === 'paid' } : adjRaw;
    const earnings = calculateEmployeePeriodEarnings(whatsappModalEmp, stats.totalHours, stats.dailyItems);
    const overtime = calculateEmployeeOvertimeBonus(whatsappModalEmp, stats.dailyItems);
    const gross = earnings.gross;
    const net = gross + (adj.bonusAmount || 0) + overtime.bonusAmount - (adj.advanceAmount || 0) - stats.totalProductDeductions;

    const trimmedPhone = whatsappPhone.trim();
    if (savePhoneToProfile && onUpdateEmployee && trimmedPhone && trimmedPhone !== (whatsappModalEmp.phone || '')) {
      onUpdateEmployee({
        ...whatsappModalEmp,
        phone: trimmedPhone
      });
    }

    const germanPeriod = getGermanPeriodLabel(currentPeriodConfig, monthStr);
    const msg = buildWhatsAppMessage(
      whatsappModalEmp,
      currentPeriodConfig.label,
      stats,
      adj,
      gross,
      net,
      currency,
      receiptLanguage,
      germanPeriod,
      earnings.hasMultipleRates ? earnings.detail : undefined,
      overtime
    );

    const formattedPhone = formatPhoneNumberForWhatsApp(trimmedPhone);
    const encodedMsg = encodeURIComponent(msg);
    const url = formattedPhone
      ? `https://wa.me/${formattedPhone}?text=${encodedMsg}`
      : `https://api.whatsapp.com/send?text=${encodedMsg}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyWhatsAppMessage = () => {
    if (!whatsappModalEmp) return;
    const stats = getEmployeePeriodStats(whatsappModalEmp.id);
    const adjRaw = getEmployeeAdjustment(whatsappModalEmp.id);
    const adj = whatsappModalEmp.id === selectedEmployee?.id ? { ...adjRaw, isPaid: paymentStatusMode === 'paid' } : adjRaw;
    const earnings = calculateEmployeePeriodEarnings(whatsappModalEmp, stats.totalHours, stats.dailyItems);
    const overtime = calculateEmployeeOvertimeBonus(whatsappModalEmp, stats.dailyItems);
    const gross = earnings.gross;
    const net = gross + (adj.bonusAmount || 0) + overtime.bonusAmount - (adj.advanceAmount || 0) - stats.totalProductDeductions;

    const germanPeriod = getGermanPeriodLabel(currentPeriodConfig, monthStr);
    const msg = buildWhatsAppMessage(
      whatsappModalEmp,
      currentPeriodConfig.label,
      stats,
      adj,
      gross,
      net,
      currency,
      receiptLanguage,
      germanPeriod,
      earnings.hasMultipleRates ? earnings.detail : undefined,
      overtime
    );

    navigator.clipboard.writeText(msg);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  const existingReceiptsForPeriod = useMemo(() => {
    if (!selectedEmployee) return [];
    return paymentReceipts.filter(
      r => r.employeeId === selectedEmployee.id && r.periodKey === currentPeriodConfig.periodKey
    );
  }, [paymentReceipts, selectedEmployee, currentPeriodConfig.periodKey]);

  const handleOpenPayReceiptModal = () => {
    if (!selectedEmployee || !selectedAdj) return;
    const defaultNet = Math.max(0, selectedNet);
    const formattedDefault =
      currency.code === 'PYG' || currency.code === 'GS'
        ? String(Math.round(defaultNet))
        : defaultNet.toFixed(2);
    setReceiptPayDate(getTodayDateStr());
    setReceiptPayAmount(formattedDefault);
    setReceiptPayMethod('Efectivo');
    setReceiptPayReference('');
    setReceiptPayNotes(selectedAdj.notes || '');
    setMarkPeriodAsPaid(true);
    setIsPayReceiptModalOpen(true);
  };

  const getNextReceiptNumber = () => {
    let maxNum = 0;
    paymentReceipts.forEach(r => {
      const m = r.receiptNumber?.match(/(\d+)$/);
      if (m) {
        const parsed = parseInt(m[1], 10);
        if (!isNaN(parsed) && parsed > maxNum) maxNum = parsed;
      }
    });
    const nextNum = Math.max(maxNum + 1, paymentReceipts.length + 1);
    return String(nextNum).padStart(4, '0');
  };

  const handleConfirmSaveReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee || !selectedStats || !selectedAdj || !selectedEarnings || !selectedOvertime) return;

    const parsedAmount = parseFloat(receiptPayAmount);
    const finalPaidAmount = isNaN(parsedAmount) ? Math.max(0, selectedNet) : Math.max(0, parsedAmount);

    const newReceipt: PaymentReceipt = {
      id: `rec-${Date.now()}`,
      receiptNumber: getNextReceiptNumber(),
      employeeId: selectedEmployee.id,
      employeeName: selectedEmployee.name,
      employeeCode: getEmpCode(selectedEmployee),
      employeeRole: selectedEmployee.role,
      employeePhone: selectedEmployee.phone,
      employeeCi: selectedEmployee.ci || undefined,
      paymentDate: receiptPayDate || getTodayDateStr(),
      createdAt: new Date().toISOString(),
      periodKey: currentPeriodConfig.periodKey,
      periodLabel: currentPeriodConfig.label,
      germanPeriodLabel: getGermanPeriodLabel(currentPeriodConfig, monthStr),
      startDate: currentPeriodConfig.startDate,
      endDate: currentPeriodConfig.endDate,
      daysWorked: selectedStats.daysWorked,
      totalHours: selectedStats.totalHours,
      hourlyRate: selectedEmployee.hourlyRate,
      rateDetail: selectedEarnings.hasMultipleRates ? selectedEarnings.detail : undefined,
      grossAmount: selectedGross,
      overtimeExtraHours: selectedOvertime.extraHours,
      overtimeBonusRate: selectedOvertime.overtimeBonusRate,
      overtimeBonusAmount: selectedOvertime.bonusAmount,
      manualBonusAmount: selectedAdj.bonusAmount || 0,
      advanceAmount: selectedAdj.advanceAmount || 0,
      productDeductionsTotal: selectedStats.totalProductDeductions || 0,
      productDeductionsList: selectedStats.productDeductionsList,
      calculatedNetAmount: Math.max(0, selectedNet),
      paidAmount: finalPaidAmount,
      paymentMethod: receiptPayMethod,
      paymentReference: receiptPayReference.trim() || undefined,
      notes: receiptPayNotes.trim() || undefined,
      language: receiptLanguage
    };

    if (onSavePaymentReceipt) {
      onSavePaymentReceipt(newReceipt);
    }

    if (markPeriodAsPaid) {
      onUpdateAdjustment({
        ...selectedAdj,
        periodKey: currentPeriodConfig.periodKey,
        startDate: currentPeriodConfig.startDate,
        endDate: currentPeriodConfig.endDate,
        notes: receiptPayNotes.trim() || selectedAdj.notes,
        isPaid: true,
        paidAt: new Date().toISOString()
      });
    }

    setSavedReceiptBanner(newReceipt);
    setIsPayReceiptModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {savedReceiptBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2.5 text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="font-bold">Recibo {formatReceiptNumberOnly(savedReceiptBanner.receiptNumber)} guardado</span>
              <span className="text-emerald-700 mx-1.5">·</span>
              <span>{savedReceiptBanner.employeeName}</span>
              <span className="text-emerald-700 mx-1.5">·</span>
              <strong className="font-mono tabular-nums">
                {formatCurrencyWithSymbol(savedReceiptBanner.paidAmount, currency.symbol, currency.code)}
              </strong>
              <span className="text-emerald-700 mx-1.5">·</span>
              <span>{savedReceiptBanner.paymentMethod}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onGoToReceipts && (
              <button
                type="button"
                onClick={onGoToReceipts}
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Ir a Recibos de Pagos
              </button>
            )}
            <button
              type="button"
              onClick={() => setSavedReceiptBanner(null)}
              className="p-1 text-emerald-600 hover:text-emerald-800 rounded-lg cursor-pointer"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SINGLE UNIFIED LIQUIDACIÓN CONTAINER & TABLE */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs">
        {/* 1. Compact Header Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-300 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Liquidación y Pago
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Picker */}
            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-300">
              <button
                type="button"
                onClick={() => setMonthStr(getPrevMonthStr(monthStr))}
                title="Mes anterior"
                className="p-1.5 hover:bg-white text-slate-600 rounded-md transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div className="px-2.5 py-0.5 font-bold text-xs text-slate-800 capitalize whitespace-nowrap">
                {formatMonthSpanish(monthStr)}
              </div>
              <button
                type="button"
                onClick={() => setMonthStr(getNextMonthStr(monthStr))}
                title="Mes siguiente"
                className="p-1.5 hover:bg-white text-slate-600 rounded-md transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Language Selector for Receipts & WhatsApp */}
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-300">
              <button
                type="button"
                onClick={() => handleSetReceiptLanguage('es')}
                title="Generar recibos y WhatsApp en Español"
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  receiptLanguage === 'es'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🇪🇸 ES
              </button>
              <button
                type="button"
                onClick={() => handleSetReceiptLanguage('de')}
                title="Abrechnungsbelege und WhatsApp auf Deutsch"
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  receiptLanguage === 'de'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🇩🇪 DE
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={!selectedEmployee}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        {/* 2. Controls Strip: Employee Selector (Code + Dropdown) + Period Selector */}
        <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-300 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            {/* Employee Code */}
            <div className="w-24 sm:w-[82px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Código
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="Cód."
                className="w-full h-9 px-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none text-center"
              />
            </div>

            {/* Employee Dropdown */}
            <div className="flex-1 sm:flex-none sm:w-[250px] min-w-[180px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Empleado Elegido
              </label>
              <select
                value={selectedEmployee?.id || ''}
                onChange={(e) => handleSelectEmployeeId(e.target.value)}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                {activeEmployees.length === 0 ? (
                  <option value="">Sin empleados activos</option>
                ) : (
                  activeEmployees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {getEmpCode(emp)} · {emp.name} ({emp.role || 'Operario'})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Period Single Dropdown */}
            <div className="w-full sm:w-[220px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Período a Liquidar
              </label>
              <select
                value={selectedPeriodType}
                onChange={(e) => setSelectedPeriodType(e.target.value as SettlementPeriodType)}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="quincenal_1">1ª Quincena (1-15)</option>
                <option value="quincenal_2">2ª Quincena (16-{defaultPresets[1].endDate.slice(8)})</option>
                <option value="mensual">Mes Completo</option>
                <option value="custom">Personalizado</option>
              </select>
            </div>
          </div>

          {selectedPeriodType === 'custom' && (
            <div className="pt-2 border-t border-slate-300 flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-semibold text-slate-700">Desde:</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomStart(val);
                    if (val && customEnd && val > customEnd) {
                      setCustomEnd(val);
                    }
                  }}
                  className="h-8 px-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-800"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Hasta:</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 px-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-800"
                />
              </div>
              <button
                type="button"
                onClick={() => handleSetCustom15Days(customStart)}
                className="h-8 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors cursor-pointer"
              >
                15 días exactos
              </button>
              <span className="text-slate-500 font-medium tabular-nums">
                {periodDays.length} {periodDays.length === 1 ? 'día' : 'días'}
              </span>
            </div>
          )}
        </div>

        {/* 3. SINGLE UNIFIED SETTLEMENT TABLE FOR SELECTED EMPLOYEE */}
        {!selectedEmployee || !selectedStats || !selectedAdj || !selectedEarnings || !selectedOvertime ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            No hay empleados registrados todavía. Agrega un empleado en la pestaña &quot;Empleados&quot;.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-400 text-slate-700 font-bold text-xs">
                    <th className="py-2.5 px-4 whitespace-nowrap">Concepto</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Detalle / Cantidad</th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">Tarifa / Monto</th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {/* 1. Horas trabajadas y Precio/Hora */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      1. Horas Trabajadas
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <span className="font-mono font-bold tabular-nums text-blue-700">
                        {selectedStats.totalHours.toFixed(2)} h
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-xs text-slate-600">
                        {formatHoursReadable(selectedStats.totalHours)}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-xs text-slate-600 tabular-nums">
                        {selectedStats.daysWorked} {selectedStats.daysWorked === 1 ? 'día trabajado' : 'días trabajados'}
                      </span>
                      {selectedEarnings.hasMultipleRates && (
                        <div className="text-[11px] text-blue-700 font-semibold mt-0.5">
                          Tarifas aplicadas: {selectedEarnings.detail}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end relative w-36">
                        <span className="absolute left-2.5 text-xs text-slate-500 font-bold pointer-events-none">
                          {currency.symbol}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={selectedEmployee.hourlyRate || ''}
                          onKeyDown={handleEnterNavigation}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onUpdateEmployeeRate(selectedEmployee.id, isNaN(val) ? 0 : val);
                          }}
                          aria-label="Precio por hora"
                          className="settlement-input w-full h-8 pl-7 pr-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-right text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatCurrencyWithSymbol(selectedGross, currency.symbol, currency.code)}
                    </td>
                  </tr>

                  {/* 2. Bono Horas Extra Automático (si está configurado o tiene horas extra) */}
                  {(selectedOvertime.bonusAmount > 0 ||
                    (selectedEmployee.normalHoursPerDay && selectedEmployee.overtimeBonusRate)) && (
                    <tr className="bg-blue-50/40 hover:bg-blue-50/70 transition-colors">
                      <td className="py-3 px-4 font-bold text-blue-900 whitespace-nowrap">
                        2. Bono Horas Extra (+)
                      </td>
                      <td className="py-3 px-4 text-blue-900 text-xs">
                        {selectedOvertime.extraHours > 0 ? (
                          <>
                            <span className="font-mono font-bold tabular-nums">
                              +{selectedOvertime.extraHours.toFixed(2)} h extra
                            </span>
                            <span className="text-blue-600 mx-1.5">·</span>
                            <span>
                              &gt;{selectedOvertime.normalHoursPerDay} h normales/día ({selectedOvertime.overtimeDaysCount}{' '}
                              {selectedOvertime.overtimeDaysCount === 1 ? 'día' : 'días'})
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">
                            Configurado (&gt;{selectedEmployee.normalHoursPerDay} h/día) · Sin horas extra en este período
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-blue-800 whitespace-nowrap text-xs">
                        {formatCurrencyWithSymbol(selectedOvertime.overtimeBonusRate, currency.symbol, currency.code)} / h
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-blue-800 whitespace-nowrap">
                        +{formatCurrencyWithSymbol(selectedOvertime.bonusAmount, currency.symbol, currency.code)}
                      </td>
                    </tr>
                  )}

                  {/* 3. Bonos Manuales (+) */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-emerald-700 whitespace-nowrap">
                      3. Bonos Manuales (+)
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      Premios o bonificaciones adicionales del período
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end relative w-36">
                        <span className="absolute left-2.5 text-xs text-emerald-600 font-bold pointer-events-none">
                          {currency.symbol}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={selectedAdj.bonusAmount || ''}
                          onKeyDown={handleEnterNavigation}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onUpdateAdjustment({
                              ...selectedAdj,
                              periodKey: currentPeriodConfig.periodKey,
                              startDate: currentPeriodConfig.startDate,
                              endDate: currentPeriodConfig.endDate,
                              bonusAmount: isNaN(val) ? 0 : val
                            });
                          }}
                          placeholder="0"
                          aria-label="Bonos manuales"
                          className="settlement-input w-full h-8 pl-7 pr-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-right text-emerald-700 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                      +{formatCurrencyWithSymbol(selectedAdj.bonusAmount || 0, currency.symbol, currency.code)}
                    </td>
                  </tr>

                  {/* 4. Adelantos (-) */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                      4. Adelantos (-)
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      Adelantos o retiros en efectivo a descontar
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end relative w-36">
                        <span className="absolute left-2.5 text-xs text-slate-500 font-bold pointer-events-none">
                          {currency.symbol}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={selectedAdj.advanceAmount || ''}
                          onKeyDown={handleEnterNavigation}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onUpdateAdjustment({
                              ...selectedAdj,
                              periodKey: currentPeriodConfig.periodKey,
                              startDate: currentPeriodConfig.startDate,
                              endDate: currentPeriodConfig.endDate,
                              advanceAmount: isNaN(val) ? 0 : val
                            });
                          }}
                          placeholder="0"
                          aria-label="Adelantos"
                          className="settlement-input w-full h-8 pl-7 pr-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-right text-slate-900 focus:ring-2 focus:ring-slate-500 focus:outline-none"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-800 whitespace-nowrap">
                      -{formatCurrencyWithSymbol(selectedAdj.advanceAmount || 0, currency.symbol, currency.code)}
                    </td>
                  </tr>

                  {/* 5. Retiro de Productos (-) */}
                  {selectedStats.totalProductDeductions > 0 && (
                    <tr className="bg-slate-100/70 hover:bg-slate-100 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                        5. Retiro de Productos (-)
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700" colSpan={2}>
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {selectedStats.productDeductionsList.map((item, idx) => (
                            <span key={idx} className="tabular-nums">
                              {formatDateShortSpanish(item.dateStr)}: <strong>{item.description}</strong> (-
                              {formatCurrencyWithSymbol(item.amount, currency.symbol, currency.code)})
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                        -{formatCurrencyWithSymbol(selectedStats.totalProductDeductions, currency.symbol, currency.code)}
                      </td>
                    </tr>
                  )}

                  {/* 6. Detalle de Días Pagados y Pendientes (visible en rango personalizado o cuando hay días ya pagados) */}
                  {(selectedPeriodType === 'custom' || paidDaysList.length > 0) && periodDayStatuses.length > 0 && (
                    <tr className="bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-700 align-top whitespace-nowrap">
                        Estado por Día
                      </td>
                      <td className="py-3 px-4" colSpan={3}>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-3 tabular-nums">
                            <span className="font-bold text-emerald-700">
                              ✓ Pagados: {paidDaysList.length} {paidDaysList.length === 1 ? 'día' : 'días'} ({paidHoursTotal.toFixed(2)} h)
                            </span>
                            <span className="text-slate-300" aria-hidden="true">|</span>
                            <span className="font-bold text-slate-700">
                              ⏳ Pendientes: {pendingDaysList.length} {pendingDaysList.length === 1 ? 'día' : 'días'} ({pendingHoursTotal.toFixed(2)} h)
                            </span>
                          </div>

                          {paidDaysList.length > 0 && pendingDaysList.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPeriodType('custom');
                                setCustomStart(pendingDaysList[0].dateStr);
                                setCustomEnd(pendingDaysList[pendingDaysList.length - 1].dateStr);
                              }}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Filtrar solo días pendientes ({formatDateShortSpanish(pendingDaysList[0].dateStr)} - {formatDateShortSpanish(pendingDaysList[pendingDaysList.length - 1].dateStr)})
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1.5">
                          {periodDayStatuses.map(day => (
                            <div
                              key={day.dateStr}
                              className={`px-2 py-1.5 rounded-lg border text-[11px] flex items-center justify-between gap-1.5 ${
                                day.isPaid
                                  ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                                  : 'bg-white border-slate-300 text-slate-700'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-semibold truncate">
                                  {day.dateStr.slice(8, 10)}/{day.dateStr.slice(5, 7)}
                                  {day.hours > 0 ? (
                                    <span className="font-mono text-slate-500 ml-1 tabular-nums">
                                      ({day.hours.toFixed(1)}h)
                                    </span>
                                  ) : null}
                                </div>
                                {day.receiptNumber && (
                                  <div className="text-[10px] font-mono text-emerald-700 truncate">
                                    {formatReceiptNumberOnly(day.receiptNumber)}
                                  </div>
                                )}
                              </div>
                              <span
                                className={`font-bold shrink-0 ${
                                  day.isPaid ? 'text-emerald-700' : 'text-slate-600'
                                }`}
                              >
                                {day.isPaid ? 'Pagado' : 'Pend.'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* 7. Nota / Observación */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-slate-600 whitespace-nowrap">
                      Observación
                    </td>
                    <td className="py-2.5 px-4" colSpan={3}>
                      <input
                        type="text"
                        value={selectedAdj.notes || ''}
                        onKeyDown={handleEnterNavigation}
                        onChange={(e) => {
                          onUpdateAdjustment({
                            ...selectedAdj,
                            periodKey: currentPeriodConfig.periodKey,
                            startDate: currentPeriodConfig.startDate,
                            endDate: currentPeriodConfig.endDate,
                            notes: e.target.value
                          });
                        }}
                        placeholder={`Observación opcional para ${currentPeriodConfig.shortLabel}...`}
                        className="settlement-input w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </td>
                  </tr>
                </tbody>

                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300">
                    <td className="py-3.5 px-4 font-extrabold text-slate-900 uppercase text-xs tracking-wider" colSpan={2}>
                      Total Neto a Pagar ({currentPeriodConfig.shortLabel})
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {paymentStatusMode === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border bg-emerald-50 border-emerald-200 text-emerald-800 whitespace-nowrap select-none">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span>Pagado</span>
                        </span>
                      ) : paymentStatusMode === 'partial' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border bg-blue-50 border-blue-200 text-blue-800 whitespace-nowrap tabular-nums select-none">
                          <Clock className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          <span>
                            {paidDaysList.length} Pagados · {pendingDaysList.length} Pendientes
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold border bg-white border-slate-300 text-slate-700 whitespace-nowrap select-none">
                          <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>Pendiente</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-lg sm:text-xl font-black tabular-nums text-blue-900 whitespace-nowrap">
                      {formatCurrencyWithSymbol(Math.max(0, selectedNet), currency.symbol, currency.code)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Bottom Actions Row */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-300 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {selectedEmployee.phone ? (
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppModal(selectedEmployee)}
                      className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      {selectedEmployee.phone}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppModal(selectedEmployee)}
                      className="text-slate-500 hover:text-slate-700 underline cursor-pointer"
                    >
                      Asignar celular para WhatsApp
                    </button>
                  )}
                </div>

                {existingReceiptsForPeriod.length > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">|</span>
                    <button
                      type="button"
                      onClick={onGoToReceipts}
                      className="font-semibold text-blue-700 hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      <span>
                        {existingReceiptsForPeriod.length}{' '}
                        {existingReceiptsForPeriod.length === 1 ? 'recibo guardado en este período' : 'recibos guardados en este período'}
                      </span>
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenPayReceiptModal}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Hacer Recibo / Registrar Pago</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedReceiptEmp(selectedEmployee)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{receiptLanguage === 'de' ? 'Beleg anzeigen / Drucken' : 'Ver Recibo / Imprimir'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenWhatsAppModal(selectedEmployee)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title={selectedEmployee.phone ? `Enviar liquidación a ${selectedEmployee.phone}` : 'Enviar liquidación por WhatsApp'}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    {receiptLanguage === 'de'
                      ? 'WhatsApp senden (🇩🇪)'
                      : 'Enviar por WhatsApp (🇪🇸)'}
                  </span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Printable Receipt Modal */}
      {selectedReceiptEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto print:p-0 print:bg-white print:fixed print:inset-0">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 border border-slate-300 relative animate-in fade-in zoom-in-95 duration-150 print:shadow-none print:border-none print:max-w-none print:w-full print:rounded-none">
            {/* Modal Top actions (hidden on print) */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-300 pb-4 mb-6 gap-3 print:hidden">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-blue-600" />
                  <span>
                    {receiptLanguage === 'de'
                      ? 'Lohn- & Stundenabrechnung'
                      : 'Recibo Oficial de Liquidación de Horas'}
                  </span>
                </h3>

                {/* Quick language toggle */}
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => handleSetReceiptLanguage('es')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      receiptLanguage === 'es'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>🇪🇸</span>
                    <span>Español</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetReceiptLanguage('de')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      receiptLanguage === 'de'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>🇩🇪</span>
                    <span>Deutsch</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenWhatsAppModal(selectedReceiptEmp)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm cursor-pointer"
                  title="Enviar este recibo por WhatsApp al empleado"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Enviar por WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={triggerPrint}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{receiptLanguage === 'de' ? 'Drucken / PDF' : 'Imprimir Recibo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedReceiptEmp(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* RECEIPT CONTENT (This prints cleanly) */}
            <div className="space-y-6 bg-white text-[#000000] font-['Times_New_Roman',Times,Georgia,serif] font-normal">
              {/* Receipt Header */}
              <div className="flex items-center justify-between gap-4 border-b-2 border-black pb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={companyLogoUrl}
                    alt="Logo de la Empresa"
                    className="h-12 sm:h-14 w-auto object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <h1 className="text-xl font-bold text-[#000000] uppercase tracking-tight">
                      {receiptLanguage === 'de'
                        ? 'LOHN- UND STUNDENABRECHNUNG'
                        : 'LIQUIDACIÓN Y ARREGLO DE HORAS'}
                    </h1>
                    <p className="text-[13px] font-normal text-[#000000] mt-0.5">
                      {receiptLanguage === 'de' ? 'Abrechnungszeitraum: ' : 'Período: '}
                      <span className="text-[#000000] font-semibold">
                        {receiptLanguage === 'de'
                          ? getGermanPeriodLabel(currentPeriodConfig, monthStr)
                          : currentPeriodConfig.label}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-block text-xs font-semibold px-2.5 py-1 bg-white text-[#000000] border border-black rounded-sm uppercase">
                    {receiptLanguage === 'de' ? 'ZAHLUNGSBELEG' : 'COMPROBANTE DE PAGO'}
                  </span>
                  <p className="text-xs text-[#000000] mt-1">
                    {receiptLanguage === 'de'
                      ? `Ausstellungsdatum: ${new Date().toLocaleDateString('de-DE')}`
                      : `Fecha de emisión: ${new Date().toLocaleDateString('es')}`}
                  </p>
                </div>
              </div>

              {/* Employee & Compensation Details box */}
              <div className="grid grid-cols-2 gap-4 bg-white p-4 border border-black rounded-md text-[13px]">
                <div>
                  <span className="block text-[11px] font-semibold uppercase text-[#000000]">
                    {receiptLanguage === 'de' ? 'Mitarbeiterdaten' : 'Datos del Empleado'}
                  </span>
                  <p className="font-bold text-[#000000] text-sm mt-0.5">{selectedReceiptEmp.name}</p>
                  <p className="text-[#000000] font-normal mt-0.5">
                    {receiptLanguage === 'de'
                      ? `Zahlungsmodus: ${selectedReceiptEmp.paymentFrequency === 'quincenal' ? '14-tägig (Quincenal)' : 'Monatlich (Mensual)'}`
                      : `Modalidad: ${selectedReceiptEmp.paymentFrequency === 'quincenal' ? 'Quincenal (Cada 15 días)' : 'Mensual (Cada 30 días)'}`}
                  </p>
                  {selectedReceiptEmp.phone && (
                    <p className="text-[#000000] mt-0.5 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-[#000000]" />
                      {selectedReceiptEmp.phone}
                    </p>
                  )}
                </div>
                <div>
                  <span className="block text-[11px] font-semibold uppercase text-[#000000]">
                    {receiptLanguage === 'de' ? 'Gehaltskonditionen' : 'Condiciones Salariales'}
                  </span>
                  <p className="text-[#000000] font-normal mt-0.5">
                    {receiptLanguage === 'de' ? 'Vereinbarter Stundensatz: ' : 'Tarifa pactada: '}
                    <span className="font-semibold text-[#000000] tabular-nums">
                      {formatCurrencyWithSymbol(selectedReceiptEmp.hourlyRate, currency.symbol, currency.code)}{' '}
                      {receiptLanguage === 'de' ? 'pro Std.' : 'por hora'}
                    </span>
                  </p>
                  {selectedReceiptEmp.monthlyBaseSalary && (
                    <p className="text-[#000000] mt-0.5 tabular-nums">
                      {receiptLanguage === 'de' ? 'Monatliches Grundgehalt: ' : 'Sueldo mensual base: '}
                      {formatCurrencyWithSymbol(selectedReceiptEmp.monthlyBaseSalary, currency.symbol, currency.code)}
                    </p>
                  )}
                </div>
              </div>

              {/* Breakdown Table */}
              {(() => {
                const stats = getEmployeePeriodStats(selectedReceiptEmp.id);
                const adj = getEmployeeAdjustment(selectedReceiptEmp.id);
                const earnings = calculateEmployeePeriodEarnings(selectedReceiptEmp, stats.totalHours, stats.dailyItems);
                const overtime = calculateEmployeeOvertimeBonus(selectedReceiptEmp, stats.dailyItems);
                const gross = earnings.gross;
                const net = gross + (adj.bonusAmount || 0) + overtime.bonusAmount - (adj.advanceAmount || 0) - (stats.totalProductDeductions || 0);

                return (
                  <div className="space-y-4">
                    <div className="border border-black rounded-md overflow-hidden bg-white">
                    <table className="w-full text-left text-[13px] border-collapse text-[#000000]">
                      <thead>
                        <tr className="bg-white border-b border-black text-[#000000] font-semibold">
                          <th className="py-2.5 px-3 font-semibold border-r border-black">
                            {receiptLanguage === 'de' ? 'Bezeichnung' : 'Concepto'}
                          </th>
                          <th className="py-2.5 px-3 text-center font-semibold border-r border-black">
                            {receiptLanguage === 'de' ? 'Menge' : 'Cantidad'}
                          </th>
                          <th className="py-2.5 px-3 text-right font-semibold border-r border-black">
                            {receiptLanguage === 'de' ? 'Einheitspreis' : 'Valor Unitario'}
                          </th>
                          <th className="py-2.5 px-3 text-right font-semibold">
                            {receiptLanguage === 'de' ? 'Zwischensumme' : 'Subtotal'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="font-normal">
                        <tr className="bg-white">
                          <td className="py-2.5 px-3 font-normal text-[#000000] border-r border-black">
                            {receiptLanguage === 'de'
                              ? `Geleistete Arbeitsstunden im Zeitraum (${stats.daysWorked} Tage)`
                              : `Horas Trabajadas en el Período (${stats.daysWorked} días)`}
                          </td>
                          <td className="py-2.5 px-3 text-center font-normal tabular-nums text-[#000000] border-r border-black">
                            {stats.totalHours.toFixed(2)} h (
                            {receiptLanguage === 'de'
                              ? formatHoursReadableGerman(stats.totalHours)
                              : formatHoursReadable(stats.totalHours)}
                            )
                          </td>
                          <td className="py-2.5 px-3 text-right font-normal tabular-nums text-[#000000] border-r border-black">
                            {earnings.hasMultipleRates ? (
                              <span className="text-[11px] font-normal text-[#000000] bg-white px-1.5 py-0.5 border border-black rounded-sm inline-block text-right">
                                {earnings.detail}
                              </span>
                            ) : (
                              `${formatCurrencyWithSymbol(selectedReceiptEmp.hourlyRate, currency.symbol, currency.code)} / ${receiptLanguage === 'de' ? 'Std.' : 'h'}`
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-normal tabular-nums text-[#000000]">
                            {formatCurrencyWithSymbol(gross, currency.symbol, currency.code)}
                          </td>
                        </tr>
                        {overtime.bonusAmount > 0 && (
                          <tr className="bg-white">
                            <td className="py-2.5 px-3 font-normal text-[#000000] border-r border-black">
                              {receiptLanguage === 'de'
                                ? `(+) Überstunden-Bonus (>${overtime.normalHoursPerDay} Std./Tag)`
                                : `(+) Bono Horas Extra (>${overtime.normalHoursPerDay} h/día)`}
                            </td>
                            <td className="py-2.5 px-3 text-center font-normal tabular-nums text-[#000000] border-r border-black">
                              {overtime.extraHours.toFixed(2)} h
                            </td>
                            <td className="py-2.5 px-3 text-right font-normal tabular-nums text-[#000000] border-r border-black">
                              {formatCurrencyWithSymbol(overtime.overtimeBonusRate, currency.symbol, currency.code)} / {receiptLanguage === 'de' ? 'Std.' : 'h'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-normal tabular-nums text-[#000000]">
                              + {formatCurrencyWithSymbol(overtime.bonusAmount, currency.symbol, currency.code)}
                            </td>
                          </tr>
                        )}
                        {(adj.bonusAmount || 0) > 0 && (
                          <tr className="bg-white">
                            <td className="py-2.5 px-3 font-normal text-[#000000] border-r border-black" colSpan={3}>
                              {receiptLanguage === 'de'
                                ? '(+) Prämien / Boni in diesem Zeitraum'
                                : '(+) Bonificaciones / Premios de este período'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-normal tabular-nums text-[#000000]">
                              + {formatCurrencyWithSymbol(adj.bonusAmount || 0, currency.symbol, currency.code)}
                            </td>
                          </tr>
                        )}
                        {(adj.advanceAmount || 0) > 0 && (
                          <tr className="bg-white">
                            <td className="py-2.5 px-3 font-normal text-[#000000] border-r border-black" colSpan={3}>
                              {receiptLanguage === 'de'
                                ? '(-) Vorschüsse / Abschlagszahlungen in diesem Zeitraum'
                                : '(-) Adelantos o retiros a cuenta en este período'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-normal tabular-nums text-[#000000]">
                              - {formatCurrencyWithSymbol(adj.advanceAmount || 0, currency.symbol, currency.code)}
                            </td>
                          </tr>
                        )}
                        {(stats.totalProductDeductions || 0) > 0 && (
                          <tr className="bg-white">
                            <td className="py-2.5 px-3 font-semibold text-black border-r border-black" colSpan={3}>
                              <div>
                                <span>
                                  {receiptLanguage === 'de'
                                    ? '(-) Warenbezug / Produktabzüge aus der täglichen Erfassung'
                                    : '(-) Retiro de Productos / Descuentos de Carga Diaria'}
                                </span>
                                {stats.productDeductionsList.length > 0 && (
                                  <div className="text-[10.5px] text-black font-normal mt-1 space-y-0.5 pl-2 border-l-2 border-black">
                                    {stats.productDeductionsList.map((item, idx) => (
                                      <div key={idx} className="flex justify-between max-w-xs">
                                        <span>• {item.description} ({formatDateShortSpanish(item.dateStr)}):</span>
                                        <span className="font-bold">-{formatCurrencyWithSymbol(item.amount, currency.symbol, currency.code)}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-black align-top">
                              - {formatCurrencyWithSymbol(stats.totalProductDeductions || 0, currency.symbol, currency.code)}
                            </td>
                          </tr>
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-white text-black border-t-2 border-black font-extrabold text-sm">
                          <td className="py-3 px-3 uppercase border-r border-black" colSpan={3}>
                            {receiptLanguage === 'de'
                              ? 'NETTO-AUSZAHLUNGSBETRAG'
                              : `TOTAL NETO A PAGAR (${currentPeriodConfig.shortLabel})`}
                          </td>
                          <td className="py-3 px-3 text-right text-base text-black font-black">
                            {formatCurrencyWithSymbol(Math.max(0, net), currency.symbol, currency.code)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                    </div>

                    {adj.notes && (
                      <div className="bg-white p-3 border border-black rounded-md text-xs text-black">
                        <strong className="text-black">
                          {receiptLanguage === 'de' ? 'Bemerkungen:' : 'Observaciones:'}
                        </strong>{' '}
                        {adj.notes}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Close button at bottom (hidden on print) */}
            <div className="mt-8 pt-4 border-t border-slate-300 flex flex-wrap items-center justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setSelectedReceiptEmp(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                {receiptLanguage === 'de' ? 'Schließen' : 'Cerrar'}
              </button>
              <button
                type="button"
                onClick={() => handleOpenWhatsAppModal(selectedReceiptEmp)}
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Enviar por WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={triggerPrint}
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{receiptLanguage === 'de' ? 'Drucken / PDF' : 'Imprimir / Guardar PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Send Modal */}
      {whatsappModalEmp && (() => {
        const stats = getEmployeePeriodStats(whatsappModalEmp.id);
        const adjRaw = getEmployeeAdjustment(whatsappModalEmp.id);
        const adj = whatsappModalEmp.id === selectedEmployee?.id ? { ...adjRaw, isPaid: paymentStatusMode === 'paid' } : adjRaw;
        const earnings = calculateEmployeePeriodEarnings(whatsappModalEmp, stats.totalHours, stats.dailyItems);
        const overtime = calculateEmployeeOvertimeBonus(whatsappModalEmp, stats.dailyItems);
        const gross = earnings.gross;
        const net = gross + (adj.bonusAmount || 0) + overtime.bonusAmount - (adj.advanceAmount || 0) - (stats.totalProductDeductions || 0);
        const germanPeriod = getGermanPeriodLabel(currentPeriodConfig, monthStr);
        const previewMsg = buildWhatsAppMessage(
          whatsappModalEmp,
          currentPeriodConfig.label,
          stats,
          adj,
          gross,
          net,
          currency,
          receiptLanguage,
          germanPeriod,
          earnings.hasMultipleRates ? earnings.detail : undefined,
          overtime
        );

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-300 relative animate-in fade-in zoom-in-95 duration-150">
              {/* Modal Top */}
              <div className="flex items-center justify-between border-b border-slate-300 pb-3.5 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      Enviar Liquidación por WhatsApp
                    </h3>
                    <p className="text-xs text-slate-500">
                      {whatsappModalEmp.name} • {currentPeriodConfig.shortLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setWhatsappModalEmp(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                {/* 1. Language Selector: Español vs Alemán (Prominent first step) */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-emerald-600" />
                      <span>1. Elige el Idioma del Recibo / Belegsprache</span>
                    </label>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-white border border-slate-300 text-slate-800 shadow-2xs">
                      {receiptLanguage === 'es' ? '🇪🇸 Español activo' : '🇩🇪 Deutsch aktiv'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSetReceiptLanguage('es')}
                      className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 text-xs font-black transition-all cursor-pointer ${
                        receiptLanguage === 'es'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-300'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-xl leading-none">🇪🇸</span>
                      <div className="text-left">
                        <div className="leading-tight">Español</div>
                        <div className="text-[10px] font-normal opacity-90">Recibo en español</div>
                      </div>
                      {receiptLanguage === 'es' && <Check className="w-4 h-4 ml-auto" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetReceiptLanguage('de')}
                      className={`flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 text-xs font-black transition-all cursor-pointer ${
                        receiptLanguage === 'de'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-300'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-xl leading-none">🇩🇪</span>
                      <div className="text-left">
                        <div className="leading-tight">Alemán</div>
                        <div className="text-[10px] font-normal opacity-90">Deutsch</div>
                      </div>
                      {receiptLanguage === 'de' && <Check className="w-4 h-4 ml-auto" />}
                    </button>
                  </div>
                </div>

                {/* 2. Employee Phone Input */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    2. Número de Celular (WhatsApp)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="Ej: 0981 123 456 o +595981123456"
                      className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id="savePhoneCheck"
                      type="checkbox"
                      checked={savePhoneToProfile}
                      onChange={(e) => setSavePhoneToProfile(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-3.5 h-3.5 cursor-pointer"
                    />
                    <label htmlFor="savePhoneCheck" className="text-xs text-slate-600 select-none cursor-pointer">
                      Guardar este número en la ficha del empleado
                    </label>
                  </div>
                </div>

                {/* Message preview styled like WhatsApp */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                      Vista Previa del Mensaje
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyWhatsAppMessage}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                    >
                      {copiedSuccess ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar texto</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="bg-slate-100 p-3.5 rounded-xl border border-slate-300 max-h-56 overflow-y-auto">
                    <div className="bg-white rounded-lg p-3 shadow-xs border border-slate-300 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed select-text">
                      {previewMsg}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="mt-5 pt-3.5 border-t border-slate-300 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setWhatsappModalEmp(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Abrir WhatsApp y Enviar 📲</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Modal: Registrar Pago y Guardar Recibo */}
      {isPayReceiptModalOpen && selectedEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-300 relative">
            <div className="flex items-center justify-between border-b border-slate-300 pb-3.5 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">
                    Hacer Recibo de Pago
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedEmployee.name} · {currentPeriodConfig.shortLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPayReceiptModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSaveReceipt} className="space-y-4">
              {/* Summary Strip */}
              <div className="bg-slate-50 border border-slate-300 rounded-xl p-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">Neto calculado del período:</span>
                <span className="font-mono font-black text-base tabular-nums text-blue-900">
                  {formatCurrencyWithSymbol(Math.max(0, selectedNet), currency.symbol, currency.code)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Payment Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Fecha de Pago
                  </label>
                  <input
                    type="date"
                    required
                    value={receiptPayDate}
                    onChange={(e) => setReceiptPayDate(e.target.value)}
                    className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {/* Paid Amount */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Monto Pagado ({currency.code})
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-sm text-slate-500 font-bold pointer-events-none">
                      {currency.symbol}
                    </span>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={receiptPayAmount}
                      onChange={(e) => setReceiptPayAmount(e.target.value)}
                      className="w-full h-9 pl-8 pr-3 bg-white border border-slate-300 rounded-lg text-sm font-mono font-bold tabular-nums text-right text-emerald-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ¿Cómo se pagó? (Forma de Pago)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'Efectivo', label: 'Efectivo', icon: <Banknote className="w-4 h-4 shrink-0" /> },
                      { id: 'Transferencia Bancaria', label: 'Transferencia', icon: <Building2 className="w-4 h-4 shrink-0" /> },
                      { id: 'Cheque', label: 'Cheque', icon: <CreditCard className="w-4 h-4 shrink-0" /> },
                      { id: 'Giros / Billetera', label: 'Giros / Billetera', icon: <Wallet className="w-4 h-4 shrink-0" /> },
                      { id: 'Otro', label: 'Otro', icon: <Receipt className="w-4 h-4 shrink-0" /> }
                    ] as { id: PaymentMethod; label: string; icon: React.ReactNode }[]
                  ).map(option => {
                    const selected = receiptPayMethod === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setReceiptPayMethod(option.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {option.icon}
                        <span className="truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Reference / Comprobante */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Referencia / Comprobante (opcional)
                </label>
                <input
                  type="text"
                  value={receiptPayReference}
                  onChange={(e) => setReceiptPayReference(e.target.value)}
                  placeholder="Ej: Banco Itaú · Transf. #84920, Cheque #410, Caja..."
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Optional Note */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observación / Nota (opcional)
                </label>
                <input
                  type="text"
                  value={receiptPayNotes}
                  onChange={(e) => setReceiptPayNotes(e.target.value)}
                  placeholder="Detalle adicional del pago..."
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Mark as Paid Checkbox */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  id="markPeriodPaidCheck"
                  type="checkbox"
                  checked={markPeriodAsPaid}
                  onChange={(e) => setMarkPeriodAsPaid(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="markPeriodPaidCheck" className="text-xs font-medium text-slate-700 cursor-pointer">
                  Marcar este período como &quot;Pagado&quot; en Liquidación
                </label>
              </div>

              <div className="pt-3 border-t border-slate-300 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPayReceiptModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Guardar Recibo de Pago</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
