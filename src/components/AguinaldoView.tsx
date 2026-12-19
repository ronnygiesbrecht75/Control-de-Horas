import React, { useEffect, useMemo, useState } from 'react';
import {
  AguinaldoYearRecord,
  CurrencyConfig,
  DailyTimeRecord,
  Employee,
  MonthlySettlementAdjustment,
  PaymentMethod,
  PaymentReceipt
} from '../types';
import {
  formatCurrencyWithSymbol,
  formatDateDisplay,
  getTodayDateStr
} from '../utils/timeUtils';
import {
  AguinaldoEmployeeSummary,
  AguinaldoSourceMode,
  MONTH_NAMES_DE,
  buildAguinaldoWhatsAppMessage,
  calculateEmployeeAguinaldoYear,
  getAguinaldoRecordKey,
  getDefaultAguinaldoRecord,
  loadAguinaldoRecords,
  saveAguinaldoRecords
} from '../utils/aguinaldoUtils';
import { useCompanyLogo } from '../utils/companyLogo';
import { formatPhoneNumberForWhatsApp } from './MonthlySettlementView';
import { ConfirmDialog } from './ConfirmDialog';
import {
  Banknote,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  FileText,
  Globe,
  Info,
  Landmark,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  Search,
  Wallet,
  X
} from 'lucide-react';

interface AguinaldoViewProps {
  employees: Employee[];
  records: DailyTimeRecord[];
  adjustments: MonthlySettlementAdjustment[];
  receipts: PaymentReceipt[];
  currency: CurrencyConfig;
  onUpdateEmployee?: (emp: Employee) => void;
  initialEmployeeId?: string | null;
  onConsumeInitialEmployee?: () => void;
  employeeScope?: 'active' | 'ex';
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo',
  'Transferencia Bancaria',
  'Cheque',
  'Giros / Billetera',
  'Otro'
];

function getMethodIcon(method?: PaymentMethod) {
  switch (method) {
    case 'Efectivo':
      return <Banknote className="w-3.5 h-3.5 text-emerald-700 shrink-0" />;
    case 'Transferencia Bancaria':
      return <Building2 className="w-3.5 h-3.5 text-blue-700 shrink-0" />;
    case 'Cheque':
      return <CreditCard className="w-3.5 h-3.5 text-slate-700 shrink-0" />;
    case 'Giros / Billetera':
      return <Wallet className="w-3.5 h-3.5 text-blue-700 shrink-0" />;
    default:
      return <Banknote className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
  }
}

export const AguinaldoView: React.FC<AguinaldoViewProps> = ({
  employees,
  records,
  adjustments,
  receipts,
  currency,
  onUpdateEmployee,
  initialEmployeeId,
  onConsumeInitialEmployee,
  employeeScope = 'active'
}) => {
  const companyLogoUrl = useCompanyLogo();
  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  } | null>(null);
  const [sourceMode, setSourceMode] = useState<AguinaldoSourceMode>(() => {
    try {
      return (localStorage.getItem('aguinaldo_source_mode') as AguinaldoSourceMode) || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [aguinaldoMap, setAguinaldoMap] = useState<Record<string, AguinaldoYearRecord>>(() =>
    loadAguinaldoRecords()
  );

  // Language preference for receipts & WhatsApp
  const [receiptLanguage, setReceiptLanguage] = useState<'es' | 'de'>(() => {
    try {
      return (localStorage.getItem('receipt_language_pref') as 'es' | 'de') || 'es';
    } catch {
      return 'es';
    }
  });

  // Modals
  const [detailEmpId, setDetailEmpId] = useState<string | null>(null);
  const [receiptEmpId, setReceiptEmpId] = useState<string | null>(null);
  const [payingEmpId, setPayingEmpId] = useState<string | null>(null);
  const [payDate, setPayDate] = useState<string>(getTodayDateStr());
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Efectivo');
  const [payReference, setPayReference] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');

  const [waEmpId, setWaEmpId] = useState<string | null>(null);
  const [waPhone, setWaPhone] = useState<string>('');
  const [waMessage, setWaMessage] = useState<string>('');
  const [waCopied, setWaCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!initialEmployeeId) return;
    const emp = employees.find((e) => e.id === initialEmployeeId);
    if (emp) {
      if (!emp.active && emp.endDate) {
        const endYear = parseInt(emp.endDate.slice(0, 4), 10);
        if (!isNaN(endYear) && endYear < currentYear) {
          setSelectedYear(endYear);
        }
      }
      setSearchQuery(emp.name);
      setDetailEmpId(emp.id);
    }
    onConsumeInitialEmployee?.();
  }, [initialEmployeeId, employees, currentYear, onConsumeInitialEmployee]);

  const handleSetSourceMode = (mode: AguinaldoSourceMode) => {
    setSourceMode(mode);
    try {
      localStorage.setItem('aguinaldo_source_mode', mode);
    } catch {
      // ignore
    }
  };

  const handleSetLanguage = (lang: 'es' | 'de') => {
    setReceiptLanguage(lang);
    try {
      localStorage.setItem('receipt_language_pref', lang);
    } catch {
      // ignore
    }
    if (waEmpId) {
      const target = summaries.find((s) => s.employee.id === waEmpId);
      if (target) {
        setWaMessage(buildAguinaldoWhatsAppMessage(target, currency, lang));
      }
    }
  };

  const updateAguinaldoRecord = (
    year: number,
    employeeId: string,
    updater: (prev: AguinaldoYearRecord) => AguinaldoYearRecord
  ) => {
    const key = getAguinaldoRecordKey(year, employeeId);
    setAguinaldoMap((prev) => {
      const current = prev[key] || getDefaultAguinaldoRecord(year, employeeId);
      const next = updater(current);
      const updatedMap = { ...prev, [key]: next };
      saveAguinaldoRecords(updatedMap);
      return updatedMap;
    });
  };

  const eligibleEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (employeeScope === 'ex') {
        if (emp.active) return false;
        if (!emp.endDate) return true;
        const endYear = parseInt(emp.endDate.slice(0, 4), 10);
        return !isNaN(endYear) && endYear >= selectedYear;
      }
      return emp.active;
    });
  }, [employees, employeeScope, selectedYear]);

  const summaries = useMemo<AguinaldoEmployeeSummary[]>(() => {
    return eligibleEmployees.map((emp) => {
      const key = getAguinaldoRecordKey(selectedYear, emp.id);
      return calculateEmployeeAguinaldoYear({
        employee: emp,
        year: selectedYear,
        records,
        adjustments,
        receipts,
        sourceMode,
        savedRecord: aguinaldoMap[key]
      });
    });
  }, [eligibleEmployees, selectedYear, records, adjustments, receipts, sourceMode, aguinaldoMap]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter((s) => {
      const code = (s.employee.code || '').toLowerCase();
      return (
        s.employee.name.toLowerCase().includes(q) ||
        code.includes(q) ||
        (s.employee.role || '').toLowerCase().includes(q)
      );
    });
  }, [summaries, searchQuery]);

  const kpis = useMemo(() => {
    let totalRemuneration = 0;
    let totalAguinaldo = 0;
    let totalPaid = 0;
    let paidCount = 0;
    filteredSummaries.forEach((s) => {
      totalRemuneration += s.totalRemunerationYear;
      totalAguinaldo += s.aguinaldoAmount;
      if (s.record.isPaid) {
        totalPaid += s.aguinaldoAmount;
        paidCount += 1;
      }
    });
    return {
      count: filteredSummaries.length,
      paidCount,
      pendingCount: filteredSummaries.length - paidCount,
      totalRemuneration,
      totalAguinaldo,
      totalPaid
    };
  }, [filteredSummaries]);

  const activeDetail = useMemo(
    () => (detailEmpId ? summaries.find((s) => s.employee.id === detailEmpId) || null : null),
    [detailEmpId, summaries]
  );

  const activeReceipt = useMemo(
    () => (receiptEmpId ? summaries.find((s) => s.employee.id === receiptEmpId) || null : null),
    [receiptEmpId, summaries]
  );

  const activePaying = useMemo(
    () => (payingEmpId ? summaries.find((s) => s.employee.id === payingEmpId) || null : null),
    [payingEmpId, summaries]
  );

  const activeWa = useMemo(
    () => (waEmpId ? summaries.find((s) => s.employee.id === waEmpId) || null : null),
    [waEmpId, summaries]
  );

  const fmt = (val: number) => formatCurrencyWithSymbol(val, currency.symbol, currency.code);

  const handleOpenPayModal = (s: AguinaldoEmployeeSummary) => {
    setPayingEmpId(s.employee.id);
    setPayDate(s.record.paidAt || getTodayDateStr());
    setPayMethod(s.record.paymentMethod || 'Efectivo');
    setPayReference(s.record.paymentReference || '');
    setPayNotes(s.record.notes || '');
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePaying) return;
    updateAguinaldoRecord(selectedYear, activePaying.employee.id, (prev) => ({
      ...prev,
      isPaid: true,
      paidAt: payDate || getTodayDateStr(),
      paymentMethod: payMethod,
      paymentReference: payReference.trim(),
      notes: payNotes.trim()
    }));
    setPayingEmpId(null);
  };

  const handleRevertPayment = (employeeId: string) => {
    setConfirmAction({
      title: '¿Marcar aguinaldo como pendiente?',
      message: 'Se quitará la fecha y referencia de pago registradas para este empleado.',
      onConfirm: () => {
        updateAguinaldoRecord(selectedYear, employeeId, (prev) => ({
          ...prev,
          isPaid: false,
          paidAt: undefined,
          paymentReference: undefined
        }));
        setPayingEmpId(null);
        setConfirmAction(null);
      }
    });
  };

  const handleOpenWhatsApp = (s: AguinaldoEmployeeSummary) => {
    setWaEmpId(s.employee.id);
    setWaPhone(s.employee.phone || '');
    setWaMessage(buildAguinaldoWhatsAppMessage(s, currency, receiptLanguage));
    setWaCopied(false);
  };

  const handleSendWhatsApp = () => {
    if (!activeWa) return;
    const cleanPhone = waPhone.trim();
    if (cleanPhone && cleanPhone !== (activeWa.employee.phone || '') && onUpdateEmployee) {
      onUpdateEmployee({ ...activeWa.employee, phone: cleanPhone });
    }
    const formatted = formatPhoneNumberForWhatsApp(cleanPhone);
    const url = formatted
      ? `https://wa.me/${formatted}?text=${encodeURIComponent(waMessage)}`
      : `https://wa.me/?text=${encodeURIComponent(waMessage)}`;
    window.open(url, '_blank');
  };

  const handleCopyWaText = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setWaCopied(true);
      setTimeout(() => setWaCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleMonthManualChange = (employeeId: string, monthKey: string, rawValue: string) => {
    const trimmed = rawValue.trim();
    const numericVal = trimmed === '' ? null : Math.max(0, Number(trimmed.replace(/\D/g, '')) || 0);
    updateAguinaldoRecord(selectedYear, employeeId, (prev) => ({
      ...prev,
      months: {
        ...prev.months,
        [monthKey]: {
          ...prev.months?.[monthKey],
          manualBaseAmount: numericVal
        }
      }
    }));
  };

  const handleMonthExtraBonusChange = (employeeId: string, monthKey: string, rawValue: string) => {
    const trimmed = rawValue.trim();
    const numericVal = trimmed === '' ? 0 : Math.max(0, Number(trimmed.replace(/\D/g, '')) || 0);
    updateAguinaldoRecord(selectedYear, employeeId, (prev) => ({
      ...prev,
      months: {
        ...prev.months,
        [monthKey]: {
          ...prev.months?.[monthKey],
          extraSalaryBonus: numericVal
        }
      }
    }));
  };

  const handleResetMonthOverride = (employeeId: string, monthKey: string) => {
    updateAguinaldoRecord(selectedYear, employeeId, (prev) => {
      const nextMonths = { ...prev.months };
      delete nextMonths[monthKey];
      return { ...prev, months: nextMonths };
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Año',
      'Código',
      'Empleado',
      'Cargo',
      'Estado Empleado',
      'Tipo Cálculo',
      'Desde',
      'Hasta',
      'Meses con Datos',
      'Total Devengado Año',
      'Aguinaldo (1/12)',
      'Estado Pago',
      'Fecha Pago',
      'Forma Pago',
      'Referencia'
    ];

    const rows = filteredSummaries.map((s) => [
      s.year,
      s.employee.code || '',
      s.employee.name,
      s.employee.role || '',
      s.employee.active ? 'Activo' : 'Ex Empleado',
      s.isProportional ? 'Proporcional (Art. 244)' : 'Año Completo (Art. 243)',
      formatDateDisplay(s.periodStart),
      formatDateDisplay(s.periodEnd),
      s.monthsWithData,
      Math.round(s.totalRemunerationYear),
      Math.round(s.aguinaldoAmount),
      s.record.isPaid ? 'Pagado' : 'Pendiente',
      s.record.paidAt ? formatDateDisplay(s.record.paidAt) : '',
      s.record.paymentMethod || '',
      s.record.paymentReference || ''
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aguinaldo_${selectedYear}_paraguay.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Main Unified Workspace Card */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs">
        {/* 1. Header & Controls Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-300 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {employeeScope === 'ex' ? 'Aguinaldo · Ex Empleados' : 'Aguinaldo'}
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                  Ley N° 213/93 · Art. 243–245
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Remuneración anual complementaria (Total Ene–Dic ÷ 12) · Vence el 31/12/{selectedYear}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Year Switcher */}
            <div className="inline-flex items-center bg-slate-100 border border-slate-300 rounded-lg h-9 px-1">
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y - 1)}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors cursor-pointer"
                title="Año anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-3 flex items-center gap-1.5 text-xs font-extrabold text-slate-900 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span>{selectedYear}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedYear((y) => y + 1)}
                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors cursor-pointer"
                title="Año siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Source Mode Toggle */}
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-300 h-9">
              <button
                type="button"
                onClick={() => handleSetSourceMode('auto')}
                className={`px-2.5 h-full rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  sourceMode === 'auto'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Horas
              </button>
              <button
                type="button"
                onClick={() => handleSetSourceMode('receipts')}
                className={`px-2.5 h-full rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  sourceMode === 'receipts'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Por Recibos
              </button>
            </div>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        {/* 2. KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-300 border-b border-slate-300">
          <div className="p-3.5 sm:px-5 bg-white">
            <span className="text-[11px] font-semibold text-slate-500 block">
              Empleados ({selectedYear})
            </span>
            <p className="text-lg sm:text-xl font-black text-slate-900 tabular-nums mt-0.5">
              {kpis.count}
            </p>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {kpis.paidCount} pagados · {kpis.pendingCount} pendientes
            </span>
          </div>

          <div className="p-3.5 sm:px-5 bg-white">
            <span className="text-[11px] font-semibold text-slate-500 block">
              Total Devengado (Ene–Dic)
            </span>
            <p className="text-lg sm:text-xl font-black text-slate-900 font-mono tabular-nums mt-0.5">
              {fmt(kpis.totalRemuneration)}
            </p>
            <span className="text-[11px] text-slate-500">
              {sourceMode === 'auto' ? 'Horas + H. Extra + Bonos' : 'Según recibos guardados'}
            </span>
          </div>

          <div className="p-3.5 sm:px-5 bg-blue-600 text-white">
            <span className="text-[11px] font-semibold text-blue-100 block">
              Total Aguinaldo (÷ 12)
            </span>
            <p className="text-lg sm:text-xl font-black font-mono tabular-nums mt-0.5">
              {fmt(kpis.totalAguinaldo)}
            </p>
            <span className="text-[11px] text-blue-100">
              Sin descuento IPS · Inembargable
            </span>
          </div>

          <div className="p-3.5 sm:px-5 bg-emerald-50/70">
            <span className="text-[11px] font-semibold text-emerald-800 block">
              Total Ya Pagado
            </span>
            <p className="text-lg sm:text-xl font-black text-emerald-800 font-mono tabular-nums mt-0.5">
              {fmt(kpis.totalPaid)}
            </p>
            <span className="text-[11px] text-emerald-700 tabular-nums">
              Pendiente: {fmt(Math.max(0, kpis.totalAguinaldo - kpis.totalPaid))}
            </span>
          </div>
        </div>

        {/* 3. Search Bar & Concise Legal Reminder */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-300 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="relative w-full md:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar empleado por nombre o código..."
              className="w-full h-8 pl-8 pr-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>
              <strong>Ley Paraguay:</strong> Suma salarios, h. extras y comisiones ÷ 12. Excluye bonificación familiar, viáticos y adelantos. No lleva IPS (9%).
            </span>
          </div>
        </div>

        {/* 4. Compact Employee Aguinaldo Table */}
        {filteredSummaries.length === 0 ? (
          <div className="p-10 text-center">
            <Landmark className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              No hay empleados para mostrar en {selectedYear}.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Prueba limpiando el buscador o activando "Ex empleados".
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400 text-slate-700 font-bold text-[11px]">
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Cód.</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Empleado</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Tipo / Período</th>
                  <th className="py-1.5 px-2.5 text-center whitespace-nowrap">Meses</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Total Año</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Aguinaldo (÷12)</th>
                  <th className="py-1.5 px-2.5 text-center whitespace-nowrap">Estado</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSummaries.map((s) => {
                  const hasManualMonths = s.months.some((m) => m.hasManualOverride);
                  return (
                    <tr
                      key={s.employee.id}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                      onClick={() => setDetailEmpId(s.employee.id)}
                    >
                      <td className="py-1.5 px-2.5 font-mono font-bold tabular-nums text-slate-500 text-[11px] whitespace-nowrap">
                        {s.employee.code ? `#${s.employee.code}` : '—'}
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <span className="font-bold text-slate-900">{s.employee.name}</span>
                        {!s.employee.active && (
                          <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            Ex
                          </span>
                        )}
                        {hasManualMonths && (
                          <span
                            className="ml-1.5 text-[10px] font-semibold text-blue-700"
                            title="Tiene meses con monto manual"
                          >
                            · Manual
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap text-[11px]">
                        <span
                          className={`font-bold ${
                            s.isProportional ? 'text-blue-700' : 'text-slate-700'
                          }`}
                        >
                          {s.isProportional ? 'Proporcional' : 'Año completo'}
                        </span>
                        <span className="text-slate-500 ml-1.5 tabular-nums">
                          {formatDateDisplay(s.periodStart)} – {formatDateDisplay(s.periodEnd)}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono tabular-nums text-slate-700 text-[11px] whitespace-nowrap">
                        {s.monthsWithData}/12
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {fmt(s.totalRemunerationYear)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono font-extrabold tabular-nums text-blue-700 whitespace-nowrap">
                        {fmt(s.aguinaldoAmount)}
                      </td>
                      <td className="py-1.5 px-2.5 text-center whitespace-nowrap">
                        {s.record.isPaid ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Pagado</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">
                            Pendiente
                          </span>
                        )}
                      </td>
                      <td
                        className="py-1.5 px-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailEmpId(s.employee.id)}
                            title="Ver / Editar desglose Enero–Diciembre"
                            className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-md text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            Detalle
                          </button>
                          <button
                            type="button"
                            onClick={() => setReceiptEmpId(s.employee.id)}
                            title="Ver / Imprimir Recibo de Aguinaldo"
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Recibo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenWhatsApp(s)}
                            title="Enviar resumen por WhatsApp"
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenPayModal(s)}
                            title={s.record.isPaid ? 'Ver / editar pago' : 'Registrar pago'}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer border ${
                              s.record.isPaid
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                                : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
                            }`}
                          >
                            {s.record.isPaid ? 'Pagado' : 'Pagar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900 text-xs">
                  <td colSpan={4} className="py-2 px-2.5 uppercase text-[11px] tracking-wider">
                    Totales ({filteredSummaries.length} {filteredSummaries.length === 1 ? 'empleado' : 'empleados'})
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {fmt(kpis.totalRemuneration)}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono tabular-nums text-blue-700 whitespace-nowrap">
                    {fmt(kpis.totalAguinaldo)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: Desglose Mensual Enero–Diciembre (Editable para meses previos sin carga) */}
      {activeDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col border border-slate-300 overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold truncate">
                  Desglose Aguinaldo {selectedYear} — {activeDetail.employee.name}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>
                    {activeDetail.isProportional ? 'Proporcional (Art. 244)' : 'Año Completo (Art. 243)'}
                  </span>
                  <span>·</span>
                  <span>
                    {formatDateDisplay(activeDetail.periodStart)} al {formatDateDisplay(activeDetail.periodEnd)}
                  </span>
                  <span>·</span>
                  <span>{activeDetail.monthsActiveInYear} meses aprox.</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailEmpId(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Editable 12-Month Breakdown */}
            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-blue-900">
                  Si empezaste a usar la app a mitad de año, escribe el <strong>Monto Manual</strong> pagado en los meses anteriores. Al dejarlo vacío, se usa el cálculo automático.
                </span>
                <span className="font-mono font-extrabold text-blue-800 whitespace-nowrap shrink-0">
                  {fmt(activeDetail.totalRemunerationYear)} ÷ 12 = {fmt(activeDetail.aguinaldoAmount)}
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-300 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 font-bold text-[11px]">
                      <th className="py-1.5 px-2.5 whitespace-nowrap">Mes</th>
                      <th className="py-1.5 px-2 text-center whitespace-nowrap">Días / Hs</th>
                      <th className="py-1.5 px-2 text-right whitespace-nowrap">
                        {sourceMode === 'receipts' ? 'Recibos' : 'Horas (Auto)'}
                      </th>
                      <th className="py-1.5 px-2 text-right whitespace-nowrap">H. Extra + Bonos</th>
                      <th className="py-1.5 px-2 text-right whitespace-nowrap">Monto Manual (opc.)</th>
                      <th className="py-1.5 px-2 text-right whitespace-nowrap">Comisión / Extra</th>
                      <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Total Mes</th>
                      <th className="py-1.5 px-2 text-center whitespace-nowrap w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeDetail.months.map((m) => (
                      <tr key={m.monthKey} className={m.hasManualOverride ? 'bg-blue-50/40' : 'hover:bg-slate-50'}>
                        <td className="py-1 px-2.5 font-bold text-slate-900 whitespace-nowrap">
                          {m.monthName}
                        </td>
                        <td className="py-1 px-2 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                          {m.daysWorked > 0 ? `${m.daysWorked}d · ${m.totalHours.toFixed(1)}h` : '—'}
                        </td>
                        <td className="py-1 px-2 text-right font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                          {m.autoBaseAmount > 0 ? fmt(m.autoBaseAmount) : '—'}
                        </td>
                        <td className="py-1 px-2 text-right font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                          {m.overtimeBonus + m.settlementBonus > 0
                            ? fmt(m.overtimeBonus + m.settlementBonus)
                            : '—'}
                        </td>
                        <td className="py-1 px-2 text-right">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={m.hasManualOverride && m.manualBaseAmount !== null ? String(m.manualBaseAmount) : ''}
                            onChange={(e) =>
                              handleMonthManualChange(activeDetail.employee.id, m.monthKey, e.target.value)
                            }
                            placeholder={m.autoBaseAmount > 0 ? 'Auto' : '0'}
                            className="w-28 h-7 px-2 text-right bg-white border border-slate-300 rounded-md font-mono text-[11px] font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-1 px-2 text-right">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={m.extraSalaryBonus > 0 ? String(m.extraSalaryBonus) : ''}
                            onChange={(e) =>
                              handleMonthExtraBonusChange(activeDetail.employee.id, m.monthKey, e.target.value)
                            }
                            placeholder="0"
                            className="w-24 h-7 px-2 text-right bg-white border border-slate-300 rounded-md font-mono text-[11px] tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-1 px-2.5 text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                          {m.computableTotal > 0 ? fmt(m.computableTotal) : '—'}
                        </td>
                        <td className="py-1 px-2 text-center">
                          {(m.hasManualOverride || m.extraSalaryBonus > 0) && (
                            <button
                              type="button"
                              onClick={() => handleResetMonthOverride(activeDetail.employee.id, m.monthKey)}
                              title="Volver al cálculo automático"
                              className="p-1 text-slate-400 hover:text-blue-700 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                      <td colSpan={6} className="py-2 px-2.5 text-right uppercase text-[11px]">
                        Total Remuneraciones Devengadas en {selectedYear}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-black tabular-nums whitespace-nowrap">
                        {fmt(activeDetail.totalRemunerationYear)}
                      </td>
                      <td />
                    </tr>
                    <tr className="bg-blue-600 text-white font-black">
                      <td colSpan={6} className="py-2 px-2.5 text-right uppercase text-xs">
                        Aguinaldo a Pagar (Total ÷ 12) — Sin descuento de IPS
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono text-sm tabular-nums whitespace-nowrap">
                        {fmt(activeDetail.aguinaldoAmount)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <p className="text-[11px] text-slate-500">
                Nota legal (Código Laboral del Paraguay, Ley N° 213/93, Art. 243–245): No se incluyen bonificación familiar, viáticos ni subsidios/reposos médicos. No se descuentan adelantos, retiro de mercadería ni aporte IPS (9%). Es inembargable.
              </p>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-300 flex flex-wrap items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenWhatsApp(activeDetail)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptEmpId(activeDetail.employee.id)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Recibo / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenPayModal(activeDetail)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                {activeDetail.record.isPaid ? 'Ver Pago' : 'Marcar Pagado'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Recibo Imprimible / PDF de Aguinaldo */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto print:p-0 print:bg-white print:fixed print:inset-0">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 sm:p-8 border border-slate-300 relative print:shadow-none print:border-none print:max-w-none print:w-full print:rounded-none">
            {/* Toolbar (hidden on print) */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-300 pb-4 mb-5 gap-3 print:hidden">
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-blue-600" />
                  <span>
                    {receiptLanguage === 'de'
                      ? `Aguinaldo-Beleg ${activeReceipt.year}`
                      : `Recibo de Aguinaldo ${activeReceipt.year}`}
                  </span>
                </h3>
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => handleSetLanguage('es')}
                    className={`px-2 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      receiptLanguage === 'es' ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    ES
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetLanguage('de')}
                    className={`px-2 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      receiptLanguage === 'de' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    DE
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{receiptLanguage === 'de' ? 'Drucken / PDF' : 'Imprimir / PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptEmpId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Content */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={companyLogoUrl}
                    alt="Logo de la Empresa"
                    className="h-12 sm:h-14 w-auto object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 uppercase tracking-tight">
                      {receiptLanguage === 'de'
                        ? 'JAHRESGRATIFIKATION / AGUINALDO'
                        : 'RECIBO DE PAGO DE AGUINALDO'}
                    </h1>
                    <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      {receiptLanguage === 'de'
                        ? 'Gesetz Nr. 213/93 · Art. 243–245 Arbeitsgesetzbuch Paraguay'
                        : 'Ley N° 213/93 · Art. 243, 244 y 245 del Código Laboral del Paraguay'}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-block font-mono text-xs font-bold px-2.5 py-1 bg-slate-100 text-slate-900 rounded-lg border border-slate-300">
                    AGU-{activeReceipt.year}
                  </span>
                  <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
                    {receiptLanguage === 'de' ? 'Datum: ' : 'Fecha: '}
                    <strong>{formatDateDisplay(activeReceipt.record.paidAt || getTodayDateStr())}</strong>
                  </p>
                </div>
              </div>

              {/* Employee Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-300 text-xs">
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    {receiptLanguage === 'de' ? 'Mitarbeiter' : 'Empleado'}
                  </span>
                  <p className="font-extrabold text-slate-900 text-sm mt-0.5">
                    {activeReceipt.employee.code ? `#${activeReceipt.employee.code} ` : ''}
                    {activeReceipt.employee.name}
                  </p>
                  {activeReceipt.employee.role && (
                    <p className="text-slate-600">{activeReceipt.employee.role}</p>
                  )}
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                    {receiptLanguage === 'de' ? 'Zeitraum & Zahlungsart' : 'Período y Forma de Pago'}
                  </span>
                  <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                    {formatDateDisplay(activeReceipt.periodStart)} – {formatDateDisplay(activeReceipt.periodEnd)}
                  </p>
                  <p className="text-slate-600">
                    {activeReceipt.isProportional
                      ? receiptLanguage === 'de'
                        ? 'Anteilig (Art. 244)'
                        : 'Proporcional (Art. 244)'
                      : receiptLanguage === 'de'
                        ? 'Volljahr (Art. 243)'
                        : 'Año Completo (Art. 243)'}
                    {activeReceipt.record.paymentMethod
                      ? ` · ${activeReceipt.record.paymentMethod}`
                      : ''}
                    {activeReceipt.record.paymentReference
                      ? ` (Ref. ${activeReceipt.record.paymentReference})`
                      : ''}
                  </p>
                </div>
              </div>

              {/* 12-Month Summary Table */}
              <table className="w-full text-left border-collapse text-xs border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 text-[11px] font-bold text-slate-700">
                    <th className="py-1 px-2.5">{receiptLanguage === 'de' ? 'Monat' : 'Mes'}</th>
                    <th className="py-1 px-2.5 text-right">{receiptLanguage === 'de' ? 'Summe' : 'Remuneración Computable'}</th>
                    <th className="py-1 px-2.5 border-l border-slate-300">{receiptLanguage === 'de' ? 'Monat' : 'Mes'}</th>
                    <th className="py-1 px-2.5 text-right">{receiptLanguage === 'de' ? 'Summe' : 'Remuneración Computable'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {[0, 1, 2, 3, 4, 5].map((i) => {
                    const left = activeReceipt.months[i];
                    const right = activeReceipt.months[i + 6];
                    return (
                      <tr key={i}>
                        <td className="py-1 px-2.5 font-semibold text-slate-800">
                          {receiptLanguage === 'de' ? MONTH_NAMES_DE[i] : left.monthName}
                        </td>
                        <td className="py-1 px-2.5 text-right font-mono tabular-nums text-slate-900">
                          {fmt(left.computableTotal)}
                        </td>
                        <td className="py-1 px-2.5 border-l border-slate-300 font-semibold text-slate-800">
                          {receiptLanguage === 'de' ? MONTH_NAMES_DE[i + 6] : right.monthName}
                        </td>
                        <td className="py-1 px-2.5 text-right font-mono tabular-nums text-slate-900">
                          {fmt(right.computableTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Totals Box */}
              <div className="border-2 border-slate-900 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs">
                  <span className="font-semibold text-slate-700">
                    {receiptLanguage === 'de'
                      ? `Summe der Jahresvergütung (${activeReceipt.year})`
                      : `Total de remuneraciones devengadas (${activeReceipt.year})`}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900">
                    {fmt(activeReceipt.totalRemunerationYear)}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-2 bg-slate-50 border-b border-slate-300 text-xs">
                  <span className="font-semibold text-slate-700">
                    {receiptLanguage === 'de'
                      ? 'Abzug IPS (9%) / Pfändungen (Art. 245)'
                      : 'Descuento IPS (9%) / Embargos (Art. 245)'}
                  </span>
                  <span className="font-mono font-bold text-emerald-700">
                    {receiptLanguage === 'de' ? '0 (Befreit)' : '0 (Exento)'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white">
                  <span className="font-extrabold text-sm uppercase tracking-wide">
                    {receiptLanguage === 'de'
                      ? 'AGUINALDO ZU ZAHLEN (÷ 12)'
                      : 'AGUINALDO NETO A COBRAR (÷ 12)'}
                  </span>
                  <span className="font-mono font-black text-lg tabular-nums">
                    {fmt(activeReceipt.aguinaldoAmount)}
                  </span>
                </div>
              </div>

              <p className="text-[10.5px] text-slate-600 leading-snug">
                {receiptLanguage === 'de'
                  ? 'Der Empfänger bestätigt den vollständigen Erhalt der oben genannten Jahresgratifikation (Aguinaldo) gemäß Art. 243–245 des paraguayischen Arbeitsgesetzbuches.'
                  : 'Dejo constancia de haber recibido íntegramente el importe arriba indicado en concepto de Aguinaldo correspondiente al ejercicio mencionado, conforme a los artículos 243, 244 y 245 del Código Laboral del Paraguay (inembargable y exento de aporte IPS).'}
              </p>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs">
                <div className="border-t border-slate-800 pt-1.5 font-semibold text-slate-700">
                  {receiptLanguage === 'de' ? 'Unterschrift Arbeitgeber' : 'Firma del Empleador'}
                </div>
                <div className="border-t border-slate-800 pt-1.5 font-semibold text-slate-700">
                  {receiptLanguage === 'de' ? 'Unterschrift Mitarbeiter' : 'Firma del Empleado'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Registrar Pago de Aguinaldo */}
      {activePaying && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <form
            onSubmit={handleConfirmPayment}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-300 overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {activePaying.record.isPaid ? 'Pago Registrado' : 'Registrar Pago de Aguinaldo'}
              </h3>
              <button
                type="button"
                onClick={() => setPayingEmpId(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 block text-sm">
                    {activePaying.employee.name}
                  </span>
                  <span className="text-blue-700 font-semibold">Aguinaldo {selectedYear}</span>
                </div>
                <span className="font-mono font-black text-base text-blue-800 tabular-nums">
                  {fmt(activePaying.aguinaldoAmount)}
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fecha de pago</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Forma de pago</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`px-2.5 py-2 rounded-lg border text-left flex items-center gap-1.5 font-semibold cursor-pointer transition-colors ${
                        payMethod === m
                          ? 'bg-blue-50 border-blue-600 text-blue-800'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {getMethodIcon(m)}
                      <span className="truncate">{m}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Referencia / N° comprobante (opcional)</label>
                <input
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="Ej: Transferencia #12345"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observación (opcional)</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Nota interna..."
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-300 flex items-center justify-between gap-2">
              {activePaying.record.isPaid ? (
                <button
                  type="button"
                  onClick={() => handleRevertPayment(activePaying.employee.id)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Marcar pendiente
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPayingEmpId(null)}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Guardar Pago</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 4: Enviar Aguinaldo por WhatsApp */}
      {activeWa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-300 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>Enviar Aguinaldo por WhatsApp</span>
              </h3>
              <button
                type="button"
                onClick={() => setWaEmpId(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-600" />
                  Idioma
                </span>
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => handleSetLanguage('es')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      receiptLanguage === 'es' ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    Español
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetLanguage('de')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      receiptLanguage === 'de' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    Deutsch
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  Número de WhatsApp
                </label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Ej: 0981123456"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg font-mono text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mensaje</label>
                <textarea
                  rows={8}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none font-sans"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-300 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCopyWaText}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {waCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{waCopied ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Abrir WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message}
        icon="alert"
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => confirmAction?.onConfirm()}
      />
    </div>
  );
};
