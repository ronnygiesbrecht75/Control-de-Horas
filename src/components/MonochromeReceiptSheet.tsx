import React from 'react';
import { CurrencyConfig, DailyTimeRecord, Employee, PaymentMethod, PaymentReceipt } from '../types';
import {
  calculateIntermediateExitsHours,
  formatCurrencyWithSymbol,
  formatDateDisplay,
  formatDateShortSpanish,
  getDaysInRange,
  getDayOfWeekSpanish,
  getEmployeeRateForDate,
  getRecordHoursSummary,
  isSunday,
} from '../utils/timeUtils';

export type ReceiptPrintLayout = 'single' | 'two-pages' | 'two-in-one-copy' | 'half-single';

export function formatReceiptSheetNumber(receiptNumber?: string): string {
  if (!receiptNumber) return 'N° 00001';
  const match = receiptNumber.match(/(\d+)$/);
  if (match) {
    return `N° ${match[1].padStart(5, '0')}`;
  }
  return receiptNumber;
}

export function formatReceiptPeriodRange(
  startDate?: string,
  endDate?: string,
  fallback?: string,
  language: 'es' | 'de' = 'es'
): string {
  if (!startDate || !endDate || !startDate.includes('-') || !endDate.includes('-')) {
    return fallback || '';
  }
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const monthsEs = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  const monthsDe = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
  ];
  const months = language === 'de' ? monthsDe : monthsEs;
  const sdStr = String(sd).padStart(2, '0');
  const edStr = String(ed).padStart(2, '0');

  if (sy === ey && sm === em) {
    return language === 'de'
      ? `${sdStr}. bis ${edStr}. ${months[sm - 1]} ${sy}`
      : `${sdStr} al ${edStr} de ${months[sm - 1]} de ${sy}`;
  }
  return language === 'de'
    ? `${sdStr}. ${months[sm - 1]} ${sy} bis ${edStr}. ${months[em - 1]} ${ey}`
    : `${sdStr} de ${months[sm - 1]} de ${sy} al ${edStr} de ${months[em - 1]} de ${ey}`;
}

function translatePaymentMethodDe(method: PaymentMethod): string {
  switch (method) {
    case 'Efectivo':
      return 'Bargeld (Efectivo)';
    case 'Transferencia Bancaria':
      return 'Banküberweisung';
    case 'Cheque':
      return 'Scheck';
    case 'Giros / Billetera':
      return 'Mobile Zahlung';
    default:
      return 'Sonstiges';
  }
}

interface DailySheetRow {
  dateStr: string;
  fechaLabel: string;
  turno1: string;
  turno2: string;
  salInt: string;
  horas: number;
  tarifa: number;
  subtotal: number;
  isMuted: boolean;
}

function buildDailySheetRows(
  receipt: PaymentReceipt,
  employee: Employee | undefined,
  records: DailyTimeRecord[],
  language: 'es' | 'de'
): DailySheetRow[] {
  const days = getDaysInRange(receipt.startDate, receipt.endDate);
  const recordMap = new Map<string, DailyTimeRecord>();
  records.forEach((rec) => {
    if (rec.employeeId === receipt.employeeId) {
      recordMap.set(rec.dateStr, rec);
    }
  });

  return days.map((dateStr) => {
    const [, mm, dd] = dateStr.split('-');
    const dow = getDayOfWeekSpanish(dateStr);
    const fechaLabel = `${dd}/${mm} ${dow}`;
    const rec = recordMap.get(dateStr);
    const sunday = isSunday(dateStr);
    const rate = employee ? getEmployeeRateForDate(employee, dateStr) : receipt.hourlyRate || 0;

    if (!rec) {
      return {
        dateStr,
        fechaLabel,
        turno1: sunday ? (language === 'de' ? 'Frei' : 'Libre') : '-',
        turno2: '-',
        salInt: '-',
        horas: 0,
        tarifa: rate,
        subtotal: 0,
        isMuted: sunday,
      };
    }

    if (rec.isAbsent) {
      return {
        dateStr,
        fechaLabel,
        turno1: language === 'de' ? 'Abwesend' : 'Ausente',
        turno2: '-',
        salInt: '-',
        horas: 0,
        tarifa: rate,
        subtotal: 0,
        isMuted: true,
      };
    }

    const turno1 = rec.entry1 || rec.exit1 ? `${rec.entry1 || '--:--'} - ${rec.exit1 || '--:--'}` : (sunday ? (language === 'de' ? 'Frei' : 'Libre') : '-');
    const turno2 = rec.entry2 || rec.exit2 ? `${rec.entry2 || '--:--'} - ${rec.exit2 || '--:--'}` : '-';
    const salIntParts = (rec.intermediateExits || [])
      .filter((x) => x.exitTime || x.returnTime)
      .map((x) => `${x.exitTime || '--:--'}-${x.returnTime || '--:--'}`);
    const salInt = salIntParts.length > 0 ? salIntParts.join(', ') : '-';
    const deducted = calculateIntermediateExitsHours(rec.intermediateExits);
    const summary = getRecordHoursSummary(rec);
    const horas = summary.netHours > 0 ? summary.netHours : (rec.totalHours && deducted === 0 ? Number(rec.totalHours) : 0);

    return {
      dateStr,
      fechaLabel,
      turno1,
      turno2,
      salInt,
      horas,
      tarifa: rate,
      subtotal: horas * rate,
      isMuted: sunday && horas === 0,
    };
  });
}

export interface MonochromeReceiptSheetProps {
  receipt: PaymentReceipt;
  employee?: Employee;
  records: DailyTimeRecord[];
  currency: CurrencyConfig;
  companyLogoUrl: string;
  companyName: string;
  companySubtitle: string;
  copyLabel: 'ORIGINAL' | 'COPIA';
  language?: 'es' | 'de';
  compact?: boolean;
}

export const MonochromeReceiptSheet: React.FC<MonochromeReceiptSheetProps> = ({
  receipt,
  employee,
  records,
  currency,
  companyLogoUrl,
  companyName,
  companySubtitle,
  copyLabel,
  language = 'es',
  compact = false,
}) => {
  const isDe = language === 'de';
  const displayCompanyName = companyName.trim() || 'Nombre de la Empresa';
  const displayCi = (receipt.employeeCi || employee?.ci || '').trim() || '-';
  const periodText = isDe
    ? receipt.germanPeriodLabel || formatReceiptPeriodRange(receipt.startDate, receipt.endDate, receipt.periodLabel, 'de')
    : formatReceiptPeriodRange(receipt.startDate, receipt.endDate, receipt.periodLabel, 'es');
  const methodText = isDe ? translatePaymentMethodDe(receipt.paymentMethod) : receipt.paymentMethod;
  const sheetNumber = formatReceiptSheetNumber(receipt.receiptNumber);

  const dailyRows = buildDailySheetRows(receipt, employee, records, isDe ? 'de' : 'es');
  const hasAnyDailyRecord = dailyRows.some((r) => r.horas > 0);
  const hasDifference = Math.abs(receipt.paidAmount - receipt.calculatedNetAmount) > 0.5;
  const showAdvance = (receipt.advanceAmount || 0) >= 0;
  const showProductDeductions = (receipt.productDeductionsTotal || 0) >= 0;
  const showManualBonus = (receipt.manualBonusAmount || 0) >= 0;

  // Compact vertical padding if period has many rows (e.g. >31 days custom range)
  const isExtraTall = dailyRows.length > 31;
  const rowPadClass = compact
    ? isExtraTall
      ? 'py-[1px] px-1 print:py-[0.5px] print:leading-none'
      : 'py-[1.5px] px-1 print:py-[1px] print:leading-tight'
    : isExtraTall
      ? 'py-[2px] px-1.5 print:py-[1px] print:leading-tight'
      : 'py-0.5 px-1.5 print:py-[2px] print:leading-tight';

  return (
    <div className={`bg-white text-black ${compact ? 'space-y-1.5 print:space-y-1' : 'space-y-2.5 print:space-y-2'}`}>
      {/* 1. ENCABEZADO 3 COLUMNAS: Izq (Logo en color), Centro (Empresa), Der (Título/Fecha/N°) */}
      <div className={`${compact ? 'border-[1.5px]' : 'border-2'} border-black grid grid-cols-12 items-stretch`}>
        {/* Arriba a la izquierda: Logo EN COLOR */}
        <div
          className={`col-span-3 border-r border-black flex items-center justify-start ${
            compact ? 'p-1.5' : 'p-2.5 sm:p-3'
          }`}
        >
          <img
            src={companyLogoUrl}
            alt="Logo de la Empresa"
            className={`w-auto max-w-full object-contain ${compact ? 'h-8 sm:h-9' : 'h-12 sm:h-14'}`}
          />
        </div>

        {/* En el medio: Nombre de la empresa y datos */}
        <div
          className={`col-span-5 flex flex-col items-center justify-center text-center ${
            compact ? 'p-1.5' : 'p-2.5 sm:p-3'
          }`}
        >
          <div
            className={`font-black uppercase tracking-wide text-black leading-tight ${
              compact ? 'text-[10px]' : 'text-sm sm:text-base'
            }`}
          >
            {displayCompanyName}
          </div>
          {companySubtitle && (
            <div className={`text-black mt-0.5 leading-snug ${compact ? 'text-[7.5px]' : 'text-[10px]'}`}>
              {companySubtitle}
            </div>
          )}
        </div>

        {/* Arriba a la derecha: Título, Fecha y N° */}
        <div
          className={`col-span-4 border-l border-black flex flex-col items-end justify-center text-right ${
            compact ? 'p-1.5 space-y-0.5' : 'p-2.5 sm:p-3 space-y-1'
          }`}
        >
          <div
            className={`font-black uppercase tracking-tight leading-tight text-black ${
              compact ? 'text-[8.5px]' : 'text-xs sm:text-sm'
            }`}
          >
            {isDe ? 'Lohnabrechnung' : 'Liquidación de Salario'}
          </div>
          <div className={`text-black ${compact ? 'text-[8px]' : 'text-[11px]'}`}>
            <span className="font-semibold">{isDe ? 'Datum:' : 'Fecha:'}</span>{' '}
            {formatDateDisplay(receipt.paymentDate)}
          </div>
          <div className="flex items-center justify-end gap-1 pt-0.5 flex-wrap">
            <span
              className={`inline-block border border-black font-bold uppercase tracking-wider text-black ${
                compact ? 'px-1 py-[1px] text-[6.5px]' : 'px-1.5 py-0.5 text-[9px]'
              }`}
            >
              {isDe ? (copyLabel === 'ORIGINAL' ? 'ORIGINAL' : 'KOPIE') : copyLabel}
            </span>
            <span
              className={`inline-block border border-black font-mono font-black tracking-wider text-black ${
                compact ? 'px-1.5 py-[1px] text-[8.5px]' : 'px-2 py-0.5 text-xs'
              }`}
            >
              {sheetNumber}
            </span>
          </div>
        </div>
      </div>

      {/* 2. DATOS DEL EMPLEADO Y DEL PAGO */}
      <div className="border border-black">
        <div
          className={`bg-slate-200 border-b border-black font-black uppercase tracking-wider text-black ${
            compact ? 'px-1.5 py-0.5 text-[7.5px]' : 'px-2.5 py-1 text-[10px]'
          }`}
        >
          {isDe ? 'Mitarbeiter- und Zahlungsdaten' : 'Datos del Empleado y del Pago'}
        </div>
        <div className={`grid grid-cols-2 divide-x divide-black ${compact ? 'text-[8px]' : 'text-[11px]'}`}>
          <div className={compact ? 'px-1.5 py-1 space-y-0.5' : 'px-2.5 py-1.5 space-y-1'}>
            <div>
              <span className="font-bold">{isDe ? 'Mitarbeiter:' : 'Empleado:'}</span>{' '}
              <span className="text-black">{receipt.employeeName}</span>
            </div>
            <div>
              <span className="font-bold">{isDe ? 'Ausweis-Nr. (CI):' : 'N° CI:'}</span>{' '}
              <span className="font-mono">{displayCi}</span>
            </div>
          </div>
          <div className={compact ? 'px-1.5 py-1 space-y-0.5' : 'px-2.5 py-1.5 space-y-1'}>
            <div>
              <span className="font-bold">{isDe ? 'Zahlungszeitraum:' : 'Período de Pago:'}</span>{' '}
              <span>{periodText}</span>
            </div>
            <div>
              <span className="font-bold">{isDe ? 'Zahlungsart:' : 'Forma de Pago:'}</span>{' '}
              <span>
                {methodText}
                {receipt.paymentReference ? ` · ${receipt.paymentReference}` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. DETALLE DE HORAS REGISTRADAS */}
      <div className="border border-black">
        <div
          className={`bg-slate-200 border-b border-black font-black uppercase tracking-wider text-black ${
            compact ? 'px-1.5 py-0.5 text-[7.5px]' : 'px-2.5 py-1 text-[10px]'
          }`}
        >
          {isDe ? 'Aufstellung der Arbeitsstunden' : 'Detalle de Horas Registradas'}
        </div>
        <table className={`w-full border-collapse text-black ${compact ? 'text-[7px]' : 'text-[10px]'}`}>
          <thead>
            <tr
              className={`bg-slate-100 border-b border-black font-bold uppercase ${
                compact ? 'text-[6.5px]' : 'text-[9px]'
              }`}
            >
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-left border-r border-black`}>
                {isDe ? 'Datum' : 'Fecha'}
              </th>
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-center border-r border-black`}>
                {isDe ? 'Schicht 1' : 'Turno 1'}
              </th>
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-center border-r border-black`}>
                {isDe ? 'Schicht 2' : 'Turno 2'}
              </th>
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-center border-r border-black`}>
                {isDe ? 'Zw.Ausg.' : 'Sal. Int.'}
              </th>
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-right border-r border-black`}>
                {isDe ? 'Std.' : 'Horas'}
              </th>
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-right border-r border-black`}>
                {isDe ? 'Satz' : 'Tarifa'}
              </th>
              <th className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-right`}>
                {isDe ? 'Betrag' : 'Subtotal'}
              </th>
            </tr>
          </thead>
          <tbody>
            {dailyRows.map((row) => (
              <tr
                key={row.dateStr}
                className={`border-b border-slate-400 last:border-b-0 ${row.isMuted ? 'bg-slate-100/80' : 'bg-white'}`}
              >
                <td className={`${rowPadClass} font-semibold whitespace-nowrap border-r border-black`}>
                  {row.fechaLabel}
                </td>
                <td className={`${rowPadClass} text-center tabular-nums whitespace-nowrap border-r border-black`}>
                  {row.turno1}
                </td>
                <td className={`${rowPadClass} text-center tabular-nums whitespace-nowrap border-r border-black`}>
                  {row.turno2}
                </td>
                <td className={`${rowPadClass} text-center tabular-nums whitespace-nowrap border-r border-black`}>
                  {row.salInt}
                </td>
                <td className={`${rowPadClass} text-right font-mono tabular-nums whitespace-nowrap border-r border-black`}>
                  {row.horas > 0 ? `${row.horas.toFixed(2)} h` : '-'}
                </td>
                <td className={`${rowPadClass} text-right font-mono tabular-nums whitespace-nowrap border-r border-black`}>
                  {row.horas > 0 ? formatCurrencyWithSymbol(row.tarifa, currency.symbol, currency.code) : '-'}
                </td>
                <td className={`${rowPadClass} text-right font-mono font-semibold tabular-nums whitespace-nowrap`}>
                  {row.horas > 0 ? formatCurrencyWithSymbol(row.subtotal, currency.symbol, currency.code) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={`bg-slate-200 border-t border-black font-black ${compact ? 'text-[7.5px]' : 'text-[10px]'}`}>
              <td colSpan={4} className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} border-r border-black`}>
                {isDe ? `Gearbeitete Tage: ${receipt.daysWorked}` : `Total Días Trabajados: ${receipt.daysWorked}`}
              </td>
              <td className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-right font-mono tabular-nums border-r border-black`}>
                {receipt.totalHours.toFixed(2)} h
              </td>
              <td className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} border-r border-black`} />
              <td className={`${compact ? 'py-0.5 px-1' : 'py-1 px-1.5'} text-right font-mono tabular-nums`}>
                {formatCurrencyWithSymbol(receipt.grossAmount, currency.symbol, currency.code)}
              </td>
            </tr>
          </tfoot>
        </table>
        {!hasAnyDailyRecord && (
          <div className={`px-2 py-1 text-center text-slate-600 border-t border-slate-300 ${compact ? 'text-[6.5px]' : 'text-[9px]'}`}>
            {isDe
              ? 'Keine einzelnen Tageszeiten gespeichert — Summen entsprechen der gespeicherten Abrechnung.'
              : 'Sin marcaciones diarias individuales para este período — los totales corresponden al recibo guardado.'}
          </div>
        )}
      </div>

      {/* 4. RESUMEN FINAL CON DESCUENTOS */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
        <div className="flex-1 min-w-0">
          {receipt.productDeductionsList && receipt.productDeductionsList.length > 0 && (
            <div className={`border border-slate-500 p-1.5 text-black ${compact ? 'text-[6.5px]' : 'text-[9.5px]'}`}>
              <div className="font-bold uppercase mb-0.5">
                {isDe ? 'Details Warenbezug:' : 'Detalle retiro de productos:'}
              </div>
              <div className="space-y-0.5">
                {receipt.productDeductionsList.map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span className="truncate">
                      • {item.description} ({formatDateShortSpanish(item.dateStr)})
                    </span>
                    <span className="font-mono shrink-0">
                      -{formatCurrencyWithSymbol(item.amount, currency.symbol, currency.code)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {receipt.notes && receipt.notes.trim() && (
            <div className={`mt-1 text-black ${compact ? 'text-[7px]' : 'text-[10px]'}`}>
              <span className="font-bold">{isDe ? 'Bemerkung:' : 'Observaciones:'}</span>{' '}
              {receipt.notes.trim()}
            </div>
          )}
        </div>

        <div
          className={`border-black shrink-0 ${
            compact ? 'w-56 border-[1.5px] text-[8px]' : 'w-full sm:w-80 border-2 text-[11px]'
          }`}
        >
          <div className="divide-y divide-slate-400">
            <div className={`flex justify-between ${compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1'}`}>
              <span>
                {isDe
                  ? `Gesamtstunden (${receipt.totalHours.toFixed(2)} h)`
                  : `Total Horas Trabajadas (${receipt.totalHours.toFixed(2)} h)`}
              </span>
              <span className="font-mono font-bold tabular-nums">
                {formatCurrencyWithSymbol(receipt.grossAmount, currency.symbol, currency.code)}
              </span>
            </div>
            {showManualBonus && (
              <div className={`flex justify-between ${compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1'}`}>
                <span>{isDe ? '(+) Prämien / Boni' : '(+) Bonificaciones'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrencyWithSymbol(receipt.manualBonusAmount || 0, currency.symbol, currency.code)}
                </span>
              </div>
            )}
            {showAdvance && (
              <div className={`flex justify-between ${compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1'}`}>
                <span>{isDe ? '(-) Vorschüsse' : '(-) Adelantos'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {(receipt.advanceAmount || 0) > 0
                    ? `- ${formatCurrencyWithSymbol(receipt.advanceAmount, currency.symbol, currency.code)}`
                    : formatCurrencyWithSymbol(0, currency.symbol, currency.code)}
                </span>
              </div>
            )}
            {showProductDeductions && (
              <div className={`flex justify-between ${compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1'}`}>
                <span>{isDe ? '(-) Warenbezug' : '(-) Retiro de Productos'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {(receipt.productDeductionsTotal || 0) > 0
                    ? `- ${formatCurrencyWithSymbol(receipt.productDeductionsTotal, currency.symbol, currency.code)}`
                    : formatCurrencyWithSymbol(0, currency.symbol, currency.code)}
                </span>
              </div>
            )}
            {hasDifference && (
              <div className={`flex justify-between bg-slate-100 ${compact ? 'px-1.5 py-0.5' : 'px-2.5 py-1'}`}>
                <span className="font-semibold">{isDe ? 'Berechnetes Netto' : 'Neto Calculado'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrencyWithSymbol(receipt.calculatedNetAmount, currency.symbol, currency.code)}
                </span>
              </div>
            )}
          </div>
          <div
            className={`bg-black text-white flex justify-between items-center font-black uppercase ${
              compact ? 'px-1.5 py-1 text-[8.5px]' : 'px-2.5 py-1.5 text-xs'
            }`}
          >
            <span>{isDe ? 'Auszahlungsbetrag' : 'Total Neto a Pagar'}</span>
            <span className={`font-mono tabular-nums ${compact ? 'text-[10px]' : 'text-sm'}`}>
              {formatCurrencyWithSymbol(receipt.paidAmount, currency.symbol, currency.code)}
            </span>
          </div>
        </div>
      </div>

      {/* 5. FIRMAS */}
      <div
        className={`grid grid-cols-2 text-center font-semibold text-black ${
          compact ? 'pt-5 pb-1 gap-6 text-[7.5px]' : 'pt-8 pb-2 gap-10 text-[10px]'
        }`}
      >
        <div>
          <div className="border-t border-black pt-1">
            {isDe ? 'Unterschrift Arbeitgeber' : 'Firma del Empleador'}
          </div>
        </div>
        <div>
          <div className="border-t border-black pt-1">
            {isDe ? 'Erhalten · Unterschrift' : 'Recibí conforme · Firma y Aclaración'}
          </div>
        </div>
      </div>
    </div>
  );
};
