import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Employee,
  CurrencyConfig,
  DailyTimeRecord,
  PaymentReceipt,
  PaymentMethod
} from '../types';
import {
  formatCurrencyWithSymbol,
  formatDateDisplay,
  formatHoursReadable
} from '../utils/timeUtils';
import { useCompanyLogo } from '../utils/companyLogo';
import {
  CompanyInfo,
  formatCompanySubtitle,
  saveCompanyInfo,
  useCompanyInfo
} from '../utils/companyInfo';
import {
  formatPhoneNumberForWhatsApp,
  formatHoursReadableGerman
} from './MonthlySettlementView';
import {
  Receipt,
  Download,
  Search,
  Printer,
  MessageCircle,
  Trash2,
  FileText,
  X,
  Phone,
  Check,
  Copy,
  Globe,
  Banknote,
  Building2,
  CreditCard,
  Wallet,
  Copy as CopyIcon,
  Columns2,
  Scissors,
  Edit3
} from 'lucide-react';
import {
  MonochromeReceiptSheet,
  ReceiptPrintLayout,
  formatReceiptNumberOnly
} from './MonochromeReceiptSheet';

const PRINT_LAYOUT_OPTIONS: Array<{
  id: ReceiptPrintLayout;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'single',
    label: '1 hoja (Original)',
    description: '1 recibo tamaño completo en hoja vertical.',
    icon: FileText
  },
  {
    id: 'two-pages',
    label: '2 hojas (Original + Copia)',
    description: '2 hojas verticales separadas: una original y una copia.',
    icon: CopyIcon
  },
  {
    id: 'two-in-one-copy',
    label: '2 en 1 · Con copia',
    description: 'Original y copia en la misma hoja horizontal con línea de corte.',
    icon: Columns2
  },
  {
    id: 'half-single',
    label: 'Media hoja · Sin copia',
    description: 'Solo 1 recibo en la mitad de la hoja; la otra mitad queda en blanco.',
    icon: Scissors
  }
];

interface PaymentReceiptsViewProps {
  receipts: PaymentReceipt[];
  employees: Employee[];
  records?: DailyTimeRecord[];
  currency: CurrencyConfig;
  onDeleteReceipt: (id: string) => void;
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

function translatePaymentMethodGerman(method: PaymentMethod): string {
  switch (method) {
    case 'Efectivo':
      return 'Bargeld (Efectivo)';
    case 'Transferencia Bancaria':
      return 'Banküberweisung (Transferencia)';
    case 'Cheque':
      return 'Scheck (Cheque)';
    case 'Giros / Billetera':
      return 'Mobile Zahlung / Überweisung';
    default:
      return 'Sonstiges';
  }
}

export function buildReceiptWhatsAppMessage(
  receipt: PaymentReceipt,
  currency: CurrencyConfig,
  language: 'es' | 'de' = 'es'
): string {
  const lines: string[] = [];

  if (language === 'de') {
    lines.push(`🧾 *ZAHLUNGSBELEG / QUITTUNG ${formatReceiptNumberOnly(receipt.receiptNumber)}*`);
    lines.push(`👤 *Mitarbeiter:* ${receipt.employeeName}`);
    lines.push(`📅 *Zahlungsdatum:* ${formatDateDisplay(receipt.paymentDate)}`);
    lines.push(`💳 *Zahlungsart:* ${translatePaymentMethodGerman(receipt.paymentMethod)}`);
    if (receipt.paymentReference && receipt.paymentReference.trim()) {
      lines.push(`🔖 *Referenz / Beleg-Nr.:* ${receipt.paymentReference.trim()}`);
    }
    lines.push(`🗓️ *Abrechnungszeitraum:* ${receipt.germanPeriodLabel || receipt.periodLabel}`);
    lines.push(`⏱️ *Gearbeitete Tage:* ${receipt.daysWorked} Tage`);
    lines.push(
      `⌛ *Gesamtstunden:* ${receipt.totalHours.toFixed(2)} Std. (${formatHoursReadableGerman(receipt.totalHours)})`
    );
    lines.push(`💰 *Zwischensumme Stunden:* ${formatCurrencyWithSymbol(receipt.grossAmount, currency.symbol, currency.code)}`);

    if ((receipt.overtimeBonusAmount || 0) > 0) {
      lines.push(
        `⚡ *Überstunden-Bonus (${(receipt.overtimeExtraHours || 0).toFixed(2)} Std.):* +${formatCurrencyWithSymbol(receipt.overtimeBonusAmount || 0, currency.symbol, currency.code)}`
      );
    }
    if ((receipt.manualBonusAmount || 0) > 0) {
      lines.push(
        `🎁 *Prämien / Boni:* +${formatCurrencyWithSymbol(receipt.manualBonusAmount, currency.symbol, currency.code)}`
      );
    }
    if ((receipt.advanceAmount || 0) > 0) {
      lines.push(
        `🔻 *Vorschüsse / Abzüge:* -${formatCurrencyWithSymbol(receipt.advanceAmount, currency.symbol, currency.code)}`
      );
    }
    if ((receipt.productDeductionsTotal || 0) > 0) {
      lines.push(
        `🛒 *Warenbezug / Abzüge:* -${formatCurrencyWithSymbol(receipt.productDeductionsTotal, currency.symbol, currency.code)}`
      );
    }

    lines.push(`────────────────────`);
    lines.push(
      `✅ *AUSBEZAHLTER BETRAG:* ${formatCurrencyWithSymbol(receipt.paidAmount, currency.symbol, currency.code)}`
    );
    lines.push(`────────────────────`);
    if (receipt.notes && receipt.notes.trim()) {
      lines.push(`📝 *Bemerkung:* ${receipt.notes.trim()}`);
    }
  } else {
    lines.push(`🧾 *RECIBO DE PAGO ${formatReceiptNumberOnly(receipt.receiptNumber)}*`);
    lines.push(`👤 *Empleado:* ${receipt.employeeName}`);
    lines.push(`📅 *Fecha de Pago:* ${formatDateDisplay(receipt.paymentDate)}`);
    lines.push(`💳 *Forma de Pago:* ${receipt.paymentMethod}`);
    if (receipt.paymentReference && receipt.paymentReference.trim()) {
      lines.push(`🔖 *Referencia / Comprobante:* ${receipt.paymentReference.trim()}`);
    }
    lines.push(`🗓️ *Período Liquidado:* ${receipt.periodLabel}`);
    lines.push(`⏱️ *Días trabajados:* ${receipt.daysWorked} días`);
    lines.push(
      `⌛ *Total horas:* ${receipt.totalHours.toFixed(2)} hs (${formatHoursReadable(receipt.totalHours)})`
    );
    lines.push(`💰 *Subtotal horas:* ${formatCurrencyWithSymbol(receipt.grossAmount, currency.symbol, currency.code)}`);

    if ((receipt.overtimeBonusAmount || 0) > 0) {
      lines.push(
        `⚡ *Bono Horas Extra (${(receipt.overtimeExtraHours || 0).toFixed(2)} hs):* +${formatCurrencyWithSymbol(receipt.overtimeBonusAmount || 0, currency.symbol, currency.code)}`
      );
    }
    if ((receipt.manualBonusAmount || 0) > 0) {
      lines.push(
        `🎁 *Bonificaciones:* +${formatCurrencyWithSymbol(receipt.manualBonusAmount, currency.symbol, currency.code)}`
      );
    }
    if ((receipt.advanceAmount || 0) > 0) {
      lines.push(
        `🔻 *Adelantos:* -${formatCurrencyWithSymbol(receipt.advanceAmount, currency.symbol, currency.code)}`
      );
    }
    if ((receipt.productDeductionsTotal || 0) > 0) {
      lines.push(
        `🛒 *Retiro de Productos:* -${formatCurrencyWithSymbol(receipt.productDeductionsTotal, currency.symbol, currency.code)}`
      );
    }

    lines.push(`────────────────────`);
    lines.push(
      `✅ *MONTO PAGADO:* ${formatCurrencyWithSymbol(receipt.paidAmount, currency.symbol, currency.code)}`
    );
    lines.push(`────────────────────`);
    if (receipt.notes && receipt.notes.trim()) {
      lines.push(`📝 *Observación:* ${receipt.notes.trim()}`);
    }
  }

  return lines.join('\n');
}

function getMethodIcon(method: PaymentMethod) {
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
      return <Receipt className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
  }
}

export const PaymentReceiptsView: React.FC<PaymentReceiptsViewProps> = ({
  receipts,
  employees,
  records = [],
  currency,
  onDeleteReceipt,
  onUpdateEmployee,
  initialEmployeeId,
  onConsumeInitialEmployee,
  employeeScope = 'active'
}) => {
  const companyLogoUrl = useCompanyLogo();
  const companyInfo = useCompanyInfo();
  const [filterEmployeeId, setFilterEmployeeId] = useState<string>('all');
  const [filterMethod, setFilterMethod] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    if (!initialEmployeeId) return;
    setFilterEmployeeId(initialEmployeeId);
    setFilterMethod('all');
    setSearchQuery('');
    onConsumeInitialEmployee?.();
  }, [initialEmployeeId, onConsumeInitialEmployee]);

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

  const [previewReceipt, setPreviewReceipt] = useState<PaymentReceipt | null>(null);
  const [whatsappReceipt, setWhatsappReceipt] = useState<PaymentReceipt | null>(null);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');
  const [savePhoneToProfile, setSavePhoneToProfile] = useState<boolean>(true);
  const [copiedSuccess, setCopiedSuccess] = useState<boolean>(false);
  const [receiptToDelete, setReceiptToDelete] = useState<PaymentReceipt | null>(null);
  const [isEditingCompany, setIsEditingCompany] = useState<boolean>(false);
  const [draftCompany, setDraftCompany] = useState<CompanyInfo>(companyInfo);
  const [savedCompanyNotice, setSavedCompanyNotice] = useState<boolean>(false);
  const [printLayout, setPrintLayout] = useState<ReceiptPrintLayout>(() => {
    try {
      const saved = localStorage.getItem('receipt_print_layout_pref') as ReceiptPrintLayout | null;
      if (saved === 'single' || saved === 'two-pages' || saved === 'two-in-one-copy' || saved === 'half-single') {
        return saved;
      }
      return 'single';
    } catch {
      return 'single';
    }
  });

  const handleSetPrintLayout = (layout: ReceiptPrintLayout) => {
    setPrintLayout(layout);
    try {
      localStorage.setItem('receipt_print_layout_pref', layout);
    } catch {
      // safe fallback
    }
  };

  const [showSignatures, setShowSignatures] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('receipt_show_signatures_pref');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const handleToggleSignatures = () => {
    setShowSignatures(prev => {
      const next = !prev;
      try {
        localStorage.setItem('receipt_show_signatures_pref', String(next));
      } catch {
        // safe fallback
      }
      return next;
    });
  };

  useEffect(() => {
    if (previewReceipt) {
      setDraftCompany(companyInfo);
    }
  }, [previewReceipt, companyInfo]);

  useEffect(() => {
    if (!previewReceipt) return;
    document.body.classList.add('receipt-modal-open');
    return () => {
      document.body.classList.remove('receipt-modal-open');
    };
  }, [previewReceipt]);

  const handleSaveCompanyInfo = (e: React.FormEvent) => {
    e.preventDefault();
    saveCompanyInfo(draftCompany);
    setIsEditingCompany(false);
    setSavedCompanyNotice(true);
    setTimeout(() => setSavedCompanyNotice(false), 2000);
  };

  const scopedEmployees = useMemo(() => {
    return employees.filter(e => (employeeScope === 'ex' ? !e.active : e.active));
  }, [employees, employeeScope]);

  const sortedReceipts = useMemo(() => {
    const empActiveMap = new Map<string, boolean>();
    employees.forEach(e => empActiveMap.set(e.id, e.active));
    return [...receipts]
      .filter(r => {
        const isActiveEmp = empActiveMap.get(r.employeeId);
        if (employeeScope === 'ex') {
          return isActiveEmp === false || isActiveEmp === undefined;
        }
        return isActiveEmp === true;
      })
      .sort((a, b) => {
        const dateCmp = (b.paymentDate || '').localeCompare(a.paymentDate || '');
        if (dateCmp !== 0) return dateCmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [receipts, employees, employeeScope]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedReceipts.filter(r => {
      if (filterEmployeeId !== 'all' && r.employeeId !== filterEmployeeId) return false;
      if (filterMethod !== 'all' && r.paymentMethod !== filterMethod) return false;
      if (q) {
        const haystack = [
          r.receiptNumber,
          r.employeeName,
          r.employeeCode || '',
          r.periodLabel,
          r.paymentMethod,
          r.paymentReference || '',
          r.notes || ''
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [sortedReceipts, filterEmployeeId, filterMethod, searchQuery]);

  const totalPaidFiltered = useMemo(() => {
    return filteredReceipts.reduce((acc, r) => acc + (Number(r.paidAmount) || 0), 0);
  }, [filteredReceipts]);

  const handleExportCSV = () => {
    if (filteredReceipts.length === 0) return;
    const headers = [
      'N° Recibo',
      'Fecha Pago',
      'Código',
      'Empleado',
      'Cargo',
      'Período',
      'Desde',
      'Hasta',
      'Días Trabajados',
      'Horas Totales',
      'Subtotal Horas',
      'Bono Horas Extra',
      'Bonos Manuales',
      'Adelantos',
      'Retiro Productos',
      'Neto Calculado',
      'Monto Pagado',
      'Forma de Pago',
      'Referencia / Comprobante',
      'Observación'
    ];

    const rows = filteredReceipts.map(r =>
      [
        `"${formatReceiptNumberOnly(r.receiptNumber)}"`,
        r.paymentDate,
        `"${r.employeeCode || ''}"`,
        `"${r.employeeName}"`,
        `"${r.employeeRole || ''}"`,
        `"${r.periodLabel}"`,
        r.startDate,
        r.endDate,
        r.daysWorked,
        r.totalHours.toFixed(2),
        r.grossAmount.toFixed(2),
        (r.overtimeBonusAmount || 0).toFixed(2),
        (r.manualBonusAmount || 0).toFixed(2),
        (r.advanceAmount || 0).toFixed(2),
        (r.productDeductionsTotal || 0).toFixed(2),
        r.calculatedNetAmount.toFixed(2),
        r.paidAmount.toFixed(2),
        `"${r.paymentMethod}"`,
        `"${(r.paymentReference || '').replace(/"/g, '""')}"`,
        `"${(r.notes || '').replace(/"/g, '""')}"`
      ].join(',')
    );

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `recibos_de_pagos_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenWhatsAppModal = (receipt: PaymentReceipt) => {
    const matchedEmp = employees.find(e => e.id === receipt.employeeId);
    setWhatsappReceipt(receipt);
    setWhatsappPhone(matchedEmp?.phone || receipt.employeePhone || '');
    setSavePhoneToProfile(true);
    setCopiedSuccess(false);
  };

  const handleSendWhatsApp = () => {
    if (!whatsappReceipt) return;
    const matchedEmp = employees.find(e => e.id === whatsappReceipt.employeeId);
    const trimmedPhone = whatsappPhone.trim();
    if (
      savePhoneToProfile &&
      onUpdateEmployee &&
      matchedEmp &&
      trimmedPhone &&
      trimmedPhone !== (matchedEmp.phone || '')
    ) {
      onUpdateEmployee({
        ...matchedEmp,
        phone: trimmedPhone
      });
    }

    const msg = buildReceiptWhatsAppMessage(whatsappReceipt, currency, receiptLanguage);
    const formattedPhone = formatPhoneNumberForWhatsApp(trimmedPhone);
    const encodedMsg = encodeURIComponent(msg);
    const url = formattedPhone
      ? `https://wa.me/${formattedPhone}?text=${encodedMsg}`
      : `https://api.whatsapp.com/send?text=${encodedMsg}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyWhatsAppMessage = () => {
    if (!whatsappReceipt) return;
    const msg = buildReceiptWhatsAppMessage(whatsappReceipt, currency, receiptLanguage);
    navigator.clipboard.writeText(msg);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  return (
    <div className="space-y-4">
      {/* SINGLE UNIFIED RECIBOS DE PAGOS CONTAINER */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs">
        {/* 1. Compact Header Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-300 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              {employeeScope === 'ex' ? 'Recibos de Pagos · Ex Empleados' : 'Recibos de Pagos'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Toggle */}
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
              disabled={filteredReceipts.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        {/* 2. Filter Strip */}
        <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-300">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Filtrar por Empleado
              </label>
              <select
                value={filterEmployeeId}
                onChange={(e) => setFilterEmployeeId(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="all">
                  {employeeScope === 'ex' ? 'Todos los ex empleados' : 'Todos los empleados'}
                </option>
                {scopedEmployees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.code ? `${emp.code} · ` : ''}{emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Forma de Pago
              </label>
              <select
                value={filterMethod}
                onChange={(e) => setFilterMethod(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="all">Todas las formas de pago</option>
                {PAYMENT_METHODS.map(method => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Buscar Recibo
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="N° recibo, empleado, período, referencia o nota..."
                  className="w-full h-9 pl-9 pr-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. Unified Receipts Table */}
        {filteredReceipts.length === 0 ? (
          <div className="p-10 text-center">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-slate-700">
              {receipts.length === 0
                ? 'Todavía no hay recibos de pagos guardados.'
                : 'No se encontraron recibos con los filtros seleccionados.'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {receipts.length === 0
                ? 'Ve a la pestaña "Liquidación" y presiona "Registrar Pago / Hacer Recibo" para guardar el pago y cómo se pagó al empleado.'
                : 'Prueba limpiando los filtros de búsqueda, empleado o forma de pago.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-400 text-slate-700 font-bold text-[11px]">
                  <th className="py-1.5 px-2.5 whitespace-nowrap">N° Recibo</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Fecha</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Empleado</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Período Liquidado</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Forma de Pago</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Monto Pagado</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredReceipts.map(receipt => {
                  const hasDifference = Math.abs(receipt.paidAmount - receipt.calculatedNetAmount) > 0.5;
                  return (
                    <tr key={receipt.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-1 px-2.5 font-mono font-bold tabular-nums text-slate-900 text-[11px] whitespace-nowrap">
                        {formatReceiptNumberOnly(receipt.receiptNumber)}
                      </td>
                      <td className="py-1 px-2.5 font-mono tabular-nums text-slate-700 text-[11px] whitespace-nowrap">
                        {formatDateDisplay(receipt.paymentDate)}
                      </td>
                      <td className="py-1 px-2.5 whitespace-nowrap">
                        <span className="font-bold text-slate-900 text-xs">
                          {receipt.employeeCode ? (
                            <span className="font-mono text-slate-500 font-semibold mr-1">#{receipt.employeeCode}</span>
                          ) : null}
                          {receipt.employeeName}
                        </span>
                        {receipt.employeeRole && (
                          <span className="text-[10.5px] text-slate-500 ml-1">· {receipt.employeeRole}</span>
                        )}
                      </td>
                      <td className="py-1 px-2.5 whitespace-nowrap">
                        <span className="font-medium text-slate-800 text-[11px]">{receipt.periodLabel}</span>
                        <span className="text-[10.5px] text-slate-500 tabular-nums ml-1.5">
                          ({receipt.daysWorked}d · {receipt.totalHours.toFixed(1)}h)
                        </span>
                      </td>
                      <td className="py-1 px-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 font-semibold text-slate-800 text-[11px]" title={receipt.notes || undefined}>
                          {getMethodIcon(receipt.paymentMethod)}
                          <span>{receipt.paymentMethod}</span>
                          {receipt.paymentReference && (
                            <span className="text-[10.5px] font-normal text-slate-500">· {receipt.paymentReference}</span>
                          )}
                        </div>
                      </td>
                      <td
                        className="py-1 px-2.5 text-right whitespace-nowrap font-mono font-bold tabular-nums text-emerald-700 text-xs"
                        title={hasDifference ? `Calc.: ${formatCurrencyWithSymbol(receipt.calculatedNetAmount, currency.symbol, currency.code)}` : undefined}
                      >
                        {formatCurrencyWithSymbol(receipt.paidAmount, currency.symbol, currency.code)}
                      </td>
                      <td className="py-1 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(receipt)}
                            title="Ver / Imprimir recibo"
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Ver</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenWhatsAppModal(receipt)}
                            title="Enviar recibo por WhatsApp"
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setReceiptToDelete(receipt)}
                            title="Eliminar recibo"
                            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-transparent hover:border-slate-400 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300">
                  <td colSpan={5} className="py-1.5 px-2.5 font-extrabold text-slate-800 uppercase text-[11px] tracking-wider">
                    Total Pagado ({filteredReceipts.length} {filteredReceipts.length === 1 ? 'recibo' : 'recibos'})
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono font-black text-sm tabular-nums text-emerald-800 whitespace-nowrap">
                    {formatCurrencyWithSymbol(totalPaidFiltered, currency.symbol, currency.code)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Printable Saved Receipt Modal (New Monochrome A4 Design) */}
      {previewReceipt && (() => {
        const matchedEmp = employees.find(e => e.id === previewReceipt.employeeId);
        const isLandscapeLayout = printLayout === 'two-in-one-copy' || printLayout === 'half-single';
        const activeLayoutOption = PRINT_LAYOUT_OPTIONS.find(opt => opt.id === printLayout);
        const displayCompanyName = (isEditingCompany ? draftCompany.name : companyInfo.name).trim() || 'Nombre de la Empresa';
        const displayCompanySubtitle = formatCompanySubtitle(isEditingCompany ? draftCompany : companyInfo);

        const sharedSheetProps = {
          receipt: previewReceipt,
          employee: matchedEmp,
          records,
          currency,
          companyLogoUrl,
          companyName: displayCompanyName,
          companySubtitle: displayCompanySubtitle,
          language: receiptLanguage,
          showSignatures
        };

        const printableA4Content = (
          <div className="bg-white overflow-x-auto print:overflow-visible">
            {printLayout === 'single' && (
              <div className="p-4 sm:p-6 print:p-0">
                <MonochromeReceiptSheet {...sharedSheetProps} copyLabel="ORIGINAL" />
              </div>
            )}

            {printLayout === 'two-pages' && (
              <div className="divide-y-4 divide-slate-200 print:divide-y-0">
                <div
                  className="p-4 sm:p-6 print:p-0 print:break-after-page"
                  style={{ breakAfter: 'page', pageBreakAfter: 'always' }}
                >
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 print:hidden">
                    Hoja 1 de 2 — Original
                  </div>
                  <MonochromeReceiptSheet {...sharedSheetProps} copyLabel="ORIGINAL" />
                </div>
                <div className="p-4 sm:p-6 print:p-0">
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 print:hidden">
                    Hoja 2 de 2 — Copia
                  </div>
                  <MonochromeReceiptSheet {...sharedSheetProps} copyLabel="COPIA" />
                </div>
              </div>
            )}

            {printLayout === 'two-in-one-copy' && (
              <div className="p-3 sm:p-4 print:p-0 min-w-[820px] print:min-w-0">
                <div className="grid grid-cols-2 items-stretch">
                  <div className="pr-3 border-r border-dashed border-slate-500 print:border-slate-400">
                    <MonochromeReceiptSheet {...sharedSheetProps} copyLabel="ORIGINAL" compact />
                  </div>
                  <div className="pl-3">
                    <MonochromeReceiptSheet {...sharedSheetProps} copyLabel="COPIA" compact />
                  </div>
                </div>
              </div>
            )}

            {printLayout === 'half-single' && (
              <div className="p-3 sm:p-4 print:p-0 min-w-[820px] print:min-w-0">
                <div className="grid grid-cols-2 items-stretch">
                  <div className="pr-3 border-r border-dashed border-slate-400 print:border-slate-300">
                    <MonochromeReceiptSheet {...sharedSheetProps} copyLabel="ORIGINAL" compact />
                  </div>
                  <div className="pl-3 flex items-center justify-center">
                    <div className="w-full h-full min-h-[260px] rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center p-6 text-center print:hidden">
                      <Scissors className="w-7 h-7 text-slate-400 mb-2" />
                      <div className="text-xs font-bold text-slate-600">
                        Mitad libre (se imprime en blanco)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 max-w-[220px]">
                        Corta por la línea punteada o gira la hoja para usar esta mitad la próxima vez.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        );

        const pageRule = isLandscapeLayout
          ? `@page { size: A4 landscape; margin: 6mm; }`
          : `@page { size: A4 portrait; margin: 8mm; }`;

        return (
          <>
            <style>{`
              @media print {
                ${pageRule}
                * {
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                html, body {
                  margin: 0 !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                }
                body.receipt-modal-open > *:not(#receipt-print-root) {
                  display: none !important;
                }
                body.receipt-modal-open > #receipt-print-root {
                  display: block !important;
                  width: 100% !important;
                  margin: 0 !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                  color: #000000 !important;
                }
                body.receipt-modal-open > #receipt-print-root * {
                  color: #000000 !important;
                }
              }
            `}</style>

            {/* On-screen Modal (hidden on print — portal prints cleanly alone) */}
            <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-start justify-center p-2 sm:p-4 overflow-y-auto print:hidden">
              <div
                className={`bg-white rounded-2xl shadow-2xl border border-slate-300 w-full my-2 overflow-hidden transition-all ${
                  isLandscapeLayout ? 'max-w-5xl' : 'max-w-3xl'
                }`}
              >
                {/* Top Toolbar */}
                <div className="px-4 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <h3 className="text-sm font-bold leading-tight flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-slate-300 shrink-0" />
                      <span>
                        {receiptLanguage === 'de'
                          ? `Lohnabrechnung ${formatReceiptNumberOnly(previewReceipt.receiptNumber)}`
                          : `Recibo ${formatReceiptNumberOnly(previewReceipt.receiptNumber)}`}
                      </span>
                    </h3>

                    <div className="flex items-center bg-slate-800 p-0.5 rounded-lg border border-slate-700">
                      <button
                        type="button"
                        onClick={() => handleSetReceiptLanguage('es')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                          receiptLanguage === 'es'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        🇪🇸 ES
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetReceiptLanguage('de')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                          receiptLanguage === 'de'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        🇩🇪 DE
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setDraftCompany(companyInfo);
                        setIsEditingCompany(prev => !prev);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isEditingCompany ? 'Cerrar edición' : 'Editar empresa'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsAppModal(previewReceipt)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{receiptLanguage === 'de' ? 'Drucken / PDF' : 'Imprimir'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditingCompany(false);
                        setPreviewReceipt(null);
                      }}
                      className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                      aria-label="Cerrar recibo"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Print Format Selector */}
                <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-300">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-slate-700">
                        Formato de impresión (A4)
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg px-2.5 py-1 cursor-pointer select-none hover:bg-slate-50 transition-colors">
                        <input
                          type="checkbox"
                          checked={showSignatures}
                          onChange={handleToggleSignatures}
                          className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                        />
                        <span>
                          {receiptLanguage === 'de' ? 'Unterschriftszeilen' : 'Líneas de firma'}
                        </span>
                      </label>
                    </div>
                    {activeLayoutOption && (
                      <span className="text-[11px] text-slate-600">
                        {activeLayoutOption.description}
                        {isLandscapeLayout ? ' (Hoja horizontal)' : ''}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    {PRINT_LAYOUT_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = printLayout === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSetPrintLayout(opt.id)}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs font-bold cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="leading-tight">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Inline Company Info Editor */}
                {isEditingCompany && (
                  <form
                    onSubmit={handleSaveCompanyInfo}
                    className="px-4 py-3 bg-slate-50 border-b border-slate-300 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                          Nombre de la Empresa
                        </label>
                        <input
                          type="text"
                          value={draftCompany.name}
                          onChange={(e) => setDraftCompany(prev => ({ ...prev, name: e.target.value }))}
                          placeholder="Ej: Panadería Walter"
                          className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                          RUC
                        </label>
                        <input
                          type="text"
                          value={draftCompany.ruc}
                          onChange={(e) => setDraftCompany(prev => ({ ...prev, ruc: e.target.value }))}
                          placeholder="Ej: 80012345-6"
                          className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                          Dirección
                        </label>
                        <input
                          type="text"
                          value={draftCompany.address}
                          onChange={(e) => setDraftCompany(prev => ({ ...prev, address: e.target.value }))}
                          placeholder="Ej: Av. Central 123, Loma Plata"
                          className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                          Teléfono
                        </label>
                        <input
                          type="text"
                          value={draftCompany.phone}
                          onChange={(e) => setDraftCompany(prev => ({ ...prev, phone: e.target.value }))}
                          placeholder="Ej: 0981 123 456"
                          className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftCompany(companyInfo);
                          setIsEditingCompany(false);
                        }}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="flex items-center gap-1 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Guardar datos</span>
                      </button>
                    </div>
                  </form>
                )}

                {savedCompanyNotice && !isEditingCompany && (
                  <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold">
                    Datos de la empresa guardados.
                  </div>
                )}

                {/* Screen Preview */}
                {printableA4Content}
              </div>
            </div>

            {/* Dedicated Print-Only Portal attached directly to document.body */}
            {createPortal(
              <div id="receipt-print-root" className="hidden print:block">
                {printableA4Content}
              </div>,
              document.body
            )}
          </>
        );
      })()}

      {/* WhatsApp Modal for Saved Receipt */}
      {whatsappReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-300 relative">
            <div className="flex items-center justify-between border-b border-slate-300 pb-3.5 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">
                    Enviar Recibo {formatReceiptNumberOnly(whatsappReceipt.receiptNumber)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {whatsappReceipt.employeeName} · {whatsappReceipt.paymentMethod}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappReceipt(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Language Switch */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-emerald-600" />
                    <span>Idioma del recibo</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetReceiptLanguage('es')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                      receiptLanguage === 'es'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    🇪🇸 Español
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetReceiptLanguage('de')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                      receiptLanguage === 'de'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    🇩🇪 Deutsch
                  </button>
                </div>
              </div>

              {/* Phone */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Número de Celular (WhatsApp)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder="Ej: 0981 123 456"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    id="savePhoneReceiptCheck"
                    type="checkbox"
                    checked={savePhoneToProfile}
                    onChange={(e) => setSavePhoneToProfile(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500 w-3.5 h-3.5 cursor-pointer"
                  />
                  <label htmlFor="savePhoneReceiptCheck" className="text-xs text-slate-600 cursor-pointer">
                    Guardar este número en la ficha del empleado
                  </label>
                </div>
              </div>

              {/* Message Preview */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    Vista Previa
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
                <div className="bg-slate-100 p-3 rounded-xl border border-slate-300 max-h-52 overflow-y-auto">
                  <div className="bg-white rounded-lg p-3 border border-slate-300 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed select-text">
                    {buildReceiptWhatsAppMessage(whatsappReceipt, currency, receiptLanguage)}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3.5 border-t border-slate-300 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setWhatsappReceipt(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir WhatsApp y Enviar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {receiptToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-300">
            <h3 className="text-base font-bold text-slate-900">
              Eliminar Recibo {formatReceiptNumberOnly(receiptToDelete.receiptNumber)}
            </h3>
            <p className="text-sm text-slate-600 mt-2">
              ¿Seguro que quieres eliminar el recibo de pago de{' '}
              <strong className="text-slate-900">{receiptToDelete.employeeName}</strong> por{' '}
              <strong className="font-mono text-slate-900">
                {formatCurrencyWithSymbol(receiptToDelete.paidAmount, currency.symbol, currency.code)}
              </strong>
              ?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReceiptToDelete(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteReceipt(receiptToDelete.id);
                  setReceiptToDelete(null);
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
