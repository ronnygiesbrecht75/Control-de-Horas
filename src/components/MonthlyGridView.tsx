import React, { useState, useMemo } from 'react';
import { Employee, DailyTimeRecord, CurrencyConfig, IntermediateExit, SettlementPeriodType, SettlementPeriodConfig, PunchLocation } from '../types';
import { 
  getAllDaysInMonth, 
  formatMonthSpanish, 
  formatDateShortSpanish, 
  formatDateFriendlySpanish,
  isSunday, 
  calculateDailyTotalHours, 
  calculateShiftHours,
  calculateIntermediateExitsHours,
  getRecordHoursSummary,
  getPrevMonthStr, 
  getNextMonthStr, 
  formatHoursReadable,
  formatCurrencyWithSymbol,
  getEmployeeRateForDate,
  getSettlementPeriods,
  getDaysInRange,
  calculateEndDateFor15Days,
  formatDateRangeSpanish,
  formatDateDisplay,
  calculateEmployeeOvertimeBonus
} from '../utils/timeUtils';
import { useCompanyLogo } from '../utils/companyLogo';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Trash2, 
  DollarSign, 
  Clock, 
  CheckCircle, 
  Edit3,
  X,
  Save,
  Sparkles,
  AlertCircle,
  Plus,
  ArrowRight,
  LogOut,
  LogIn,
  Download,
  Printer,
  FileText,
  Check,
  CalendarDays,
  Camera,
  MapPin
} from 'lucide-react';
import { PunchPhotoModal } from './PunchPhotoModal';
import { PunchLocationModal } from './PunchLocationModal';
import { ConfirmDialog } from './ConfirmDialog';

interface MonthlyGridViewProps {
  monthStr: string;
  setMonthStr: (month: string) => void;
  selectedEmployeeId: string;
  setSelectedEmployeeId: (id: string) => void;
  employees: Employee[];
  records: DailyTimeRecord[];
  currency: CurrencyConfig;
  onUpdateRecord: (record: DailyTimeRecord) => void;
  onGoToSettlement: () => void;
}

export const MonthlyGridView: React.FC<MonthlyGridViewProps> = ({
  monthStr,
  setMonthStr,
  selectedEmployeeId,
  setSelectedEmployeeId,
  employees,
  records,
  currency,
  onUpdateRecord,
  onGoToSettlement
}) => {
  const companyLogoUrl = useCompanyLogo();
  const activeEmployees = employees.filter(e => e.active);
  const employee = activeEmployees.find(e => e.id === selectedEmployeeId) || activeEmployees[0];

  // State for photo preview modal
  const [photoModalData, setPhotoModalData] = useState<{
    photoUrl: string;
    employeeName: string;
    punchLabel: string;
    timeStr: string;
    dateStr: string;
  } | null>(null);

  // State for GPS location modal
  const [locationModalData, setLocationModalData] = useState<{
    location: PunchLocation;
    employeeName: string;
    punchLabel: string;
    timeStr: string;
    dateStr: string;
    photoUrl?: string;
  } | null>(null);

  // State for delete/clear confirmation dialog
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  } | null>(null);

  // State for the editing popup / modal
  const [editingDateStr, setEditingDateStr] = useState<string | null>(null);
  const [editEntry1, setEditEntry1] = useState<string>('');
  const [editExit1, setEditExit1] = useState<string>('');
  const [editEntry2, setEditEntry2] = useState<string>('');
  const [editExit2, setEditExit2] = useState<string>('');
  const [editIntermediateExits, setEditIntermediateExits] = useState<IntermediateExit[]>([]);
  const [editForm, setEditForm] = useState<{
    isAbsent: boolean;
    notes: string;
  }>({
    isAbsent: false,
    notes: ''
  });

  // Period mode selection: 'quincenal_1' | 'quincenal_2' | 'mensual' | 'custom'
  const [selectedPeriodType, setSelectedPeriodType] = useState<SettlementPeriodType>('quincenal_1');

  // Custom date range state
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

  // All dates within the active period to display in the grid
  const displayedDays = useMemo(() => {
    return getDaysInRange(currentPeriodConfig.startDate, currentPeriodConfig.endDate);
  }, [currentPeriodConfig]);

  // Quick 15-day calculation for custom range
  const handleSetCustom15Days = (newStartDate: string) => {
    setCustomStart(newStartDate);
    const newEnd = calculateEndDateFor15Days(newStartDate);
    setCustomEnd(newEnd);
  };

  const getRecordForDate = (dateStr: string): DailyTimeRecord => {
    if (!employee) {
      return {
        id: `unknown_${dateStr}`,
        employeeId: '',
        dateStr,
        entry1: '',
        exit1: '',
        entry2: '',
        exit2: '',
        intermediateExits: [],
        isAbsent: false,
        notes: '',
        totalHours: 0
      };
    }
    const id = `${employee.id}_${dateStr}`;
    const found = records.find(r => r.id === id || (r.employeeId === employee.id && r.dateStr === dateStr));
    if (found) return found;
    return {
      id,
      employeeId: employee.id,
      dateStr,
      entry1: '',
      exit1: '',
      entry2: '',
      exit2: '',
      intermediateExits: [],
      isAbsent: false,
      notes: '',
      totalHours: 0
    };
  };

  const openEditModal = (dateStr: string) => {
    const rec = getRecordForDate(dateStr);
    setEditEntry1(rec.entry1 || '');
    setEditExit1(rec.exit1 || '');
    setEditEntry2(rec.entry2 || '');
    setEditExit2(rec.exit2 || '');
    setEditIntermediateExits(
      rec.intermediateExits ? rec.intermediateExits.map(x => ({ ...x })) : []
    );
    setEditForm({
      isAbsent: !!rec.isAbsent,
      notes: rec.notes || ''
    });
    setEditingDateStr(dateStr);
  };

  const handleAddIntermediateExit = () => {
    setEditIntermediateExits(prev => [
      ...prev,
      {
        id: `exit-${Date.now()}-${prev.length + 1}`,
        exitTime: '',
        returnTime: '',
        label: `Salida intermedia ${prev.length + 1}`,
        reason: ''
      }
    ]);
  };

  const handleIntermediateExitChange = (
    index: number,
    field: 'exitTime' | 'returnTime' | 'label' | 'reason',
    value: string
  ) => {
    setEditIntermediateExits(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleRemoveIntermediateExit = (index: number) => {
    const exit = editIntermediateExits[index];
    const label = exit?.exitTime || exit?.returnTime
      ? `${exit.exitTime || '--:--'} a ${exit.returnTime || '--:--'}`
      : `#${index + 1}`;
    setConfirmAction({
      title: '¿Eliminar salida intermedia?',
      message: (
        <>
          Se quitará la salida intermedia <strong>{label}</strong> de este día.
        </>
      ),
      onConfirm: () => {
        setEditIntermediateExits(prev => prev.filter((_, i) => i !== index));
        setConfirmAction(null);
      }
    });
  };

  // Calculations inside modal
  const shift1Hours = calculateShiftHours(editEntry1, editExit1);
  const shift2Hours = calculateShiftHours(editEntry2, editExit2);
  const grossHoursModal = Number((shift1Hours + shift2Hours).toFixed(2));
  const deductedHoursModal = calculateIntermediateExitsHours(editIntermediateExits);
  const netHoursModal = editForm.isAbsent 
    ? 0 
    : Number(Math.max(0, grossHoursModal - deductedHoursModal).toFixed(2));

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee || !editingDateStr) return;

    // Filter out completely blank intermediate exits
    const validExits = editIntermediateExits.filter(x => x.exitTime || x.returnTime);

    const updatedRecord: DailyTimeRecord = {
      id: `${employee.id}_${editingDateStr}`,
      employeeId: employee.id,
      dateStr: editingDateStr,
      entry1: editForm.isAbsent ? '' : editEntry1,
      exit1: editForm.isAbsent ? '' : editExit1,
      entry2: editForm.isAbsent ? '' : editEntry2,
      exit2: editForm.isAbsent ? '' : editExit2,
      intermediateExits: editForm.isAbsent ? [] : validExits,
      isAbsent: editForm.isAbsent,
      notes: editForm.notes,
      totalHours: editForm.isAbsent ? 0 : netHoursModal
    };

    onUpdateRecord(updatedRecord);
    setEditingDateStr(null);
  };

  const handleLoadDefaultSchedule = () => {
    if (!employee) return;
    setEditEntry1(employee.defaultEntry1 || '07:00');
    setEditExit1(employee.defaultExit1 || '11:30');
    setEditEntry2(employee.defaultEntry2 || '12:30');
    setEditExit2(employee.defaultExit2 || '17:30');
    setEditForm(prev => ({ ...prev, isAbsent: false }));
  };

  const executeClearDay = (dateStr: string) => {
    if (!employee) return;
    const rec = getRecordForDate(dateStr);
    onUpdateRecord({
      ...rec,
      entry1: '',
      exit1: '',
      entry2: '',
      exit2: '',
      intermediateExits: [],
      intervals: [],
      isAbsent: false,
      totalHours: 0
    });
    if (editingDateStr === dateStr) {
      setEditingDateStr(null);
    }
  };

  const handleClearDay = (dateStr: string) => {
    if (!employee) return;
    const rec = getRecordForDate(dateStr);
    const hours = Number(rec.totalHours || 0).toFixed(2);
    setConfirmAction({
      title: '¿Eliminar las horas de este día?',
      message: (
        <>
          Se limpiarán los registros de <strong>{employee.name}</strong> del{' '}
          <strong>{formatDateFriendlySpanish(dateStr)}</strong> ({hours} h).
        </>
      ),
      onConfirm: () => {
        executeClearDay(dateStr);
        setConfirmAction(null);
      }
    });
  };

  // Summary stats for active employee in selected period
  let totalPeriodHours = 0;
  let totalGrossHours = 0;
  let totalDeductedExitsHours = 0;
  let totalIntermediateExitsCount = 0;
  let totalProductDeductionsPeriod = 0;
  const periodProductDeductions: { dateStr: string; description: string; amount: number }[] = [];
  let workedDaysCount = 0;
  let absentDaysCount = 0;
  let estimatedGrossPay = 0;
  const periodDailyItems: { dateStr: string; hours: number }[] = [];
  const ratesBreakdown: Record<number, { rate: number; hours: number; subtotal: number }> = {};

  displayedDays.forEach(dateStr => {
    const rec = getRecordForDate(dateStr);
    if (rec.productDeductions && rec.productDeductions.length > 0) {
      rec.productDeductions.forEach(p => {
        const amt = Number(p.amount) || 0;
        totalProductDeductionsPeriod += amt;
        periodProductDeductions.push({
          dateStr,
          description: p.description || 'Producto',
          amount: amt
        });
      });
    }

    if (rec.isAbsent) {
      absentDaysCount++;
    } else {
      const summary = getRecordHoursSummary(rec);
      totalGrossHours += summary.grossHours;
      totalDeductedExitsHours += summary.deductedHours;
      if (rec.intermediateExits && rec.intermediateExits.length > 0) {
        totalIntermediateExitsCount += rec.intermediateExits.length;
      }
      if (rec.totalHours && rec.totalHours > 0) {
        totalPeriodHours += rec.totalHours;
        workedDaysCount++;
        periodDailyItems.push({ dateStr, hours: rec.totalHours });

        const dayRate = getEmployeeRateForDate(employee, dateStr);
        const daySubtotal = rec.totalHours * dayRate;
        estimatedGrossPay += daySubtotal;

        if (!ratesBreakdown[dayRate]) {
          ratesBreakdown[dayRate] = { rate: dayRate, hours: 0, subtotal: 0 };
        }
        ratesBreakdown[dayRate].hours += rec.totalHours;
        ratesBreakdown[dayRate].subtotal += daySubtotal;
      }
    }
  });

  const overtimeSummary = calculateEmployeeOvertimeBonus(employee, periodDailyItems);
  const estimatedPay = Math.max(0, estimatedGrossPay + overtimeSummary.bonusAmount - totalProductDeductionsPeriod);

  const rateBreakdownList = Object.values(ratesBreakdown).sort((a, b) => a.rate - b.rate);
  const hasMultipleRatesInMonth = rateBreakdownList.length > 1;
  const totalMonthHours = totalPeriodHours; // alias for backwards compatibility
  const hasMultipleRatesInPeriod = hasMultipleRatesInMonth;

  // State to control PDF / Print modal
  const [showPDFModal, setShowPDFModal] = useState<boolean>(false);

  // Generate and download Excel (.csv formatted for MS Excel)
  const handleExportExcel = () => {
    if (!employee) return;
    const lines: string[] = [];

    lines.push(`PLANILLA DETALLADA DE CONTROL DE HORAS`);
    lines.push(`Empleado:;"${employee.name.replace(/"/g, '""')}"`);
    lines.push(`Cargo:;"${(employee.role || '').replace(/"/g, '""')}"`);
    lines.push(`Período Seleccionado:;"${currentPeriodConfig.label}"`);
    lines.push(`Rango de Fechas:;"${formatDateDisplay(currentPeriodConfig.startDate)} al ${formatDateDisplay(currentPeriodConfig.endDate)} (${displayedDays.length} días)"`);
    lines.push(`Tarifa actual hoy:;"${formatCurrencyWithSymbol(employee.hourlyRate, currency.symbol, currency.code)}/h"`);
    if (hasMultipleRatesInPeriod) {
      lines.push(`Aviso de Tarifas:;"Este período registra más de una tarifa horaria por aumento/ajuste en fecha específica"`);
    }
    lines.push(``);

    lines.push(`Fecha;Día;Turno 1 Entrada;Turno 1 Salida;Turno 2 Entrada;Turno 2 Salida;Salidas Intermedias;Total Horas Netas;Horas Extra;Bono H. Extra;Tarifa Aplicada;Subtotal Día;Estado;Observaciones`);

    displayedDays.forEach((dateStr) => {
      const rec = getRecordForDate(dateStr);
      const sunday = isSunday(dateStr);
      const dayName = formatDateFriendlySpanish(dateStr).split(',')[0] || '';
      const formattedDate = formatDateShortSpanish(dateStr);
      const dayRate = getEmployeeRateForDate(employee, dateStr);
      const dayHours = rec.totalHours || 0;
      const dayExtraHours =
        !rec.isAbsent &&
        employee.normalHoursPerDay &&
        employee.overtimeBonusRate &&
        dayHours > employee.normalHoursPerDay
          ? Number((dayHours - employee.normalHoursPerDay).toFixed(2))
          : 0;
      const dayOvertimeBonus = dayExtraHours > 0 ? Number((dayExtraHours * (employee.overtimeBonusRate || 0)).toFixed(2)) : 0;
      const daySubtotal = dayHours * dayRate;

      const exitsStr = (rec.intermediateExits || [])
        .filter(x => x.exitTime && x.returnTime)
        .map(x => `${x.exitTime}-${x.returnTime}${x.reason ? ` (${x.reason})` : ''}`)
        .join(' | ');

      let estado = 'Normal';
      if (rec.isAbsent) estado = 'Ausente / Falta';
      else if (sunday) estado = 'Domingo';
      else if (dayHours === 0) estado = 'Sin registro';

      const totalH = dayHours.toFixed(2).replace('.', ',');
      const extraH = dayExtraHours.toFixed(2).replace('.', ',');
      const bonusStr = dayOvertimeBonus > 0 ? formatCurrencyWithSymbol(dayOvertimeBonus, currency.symbol, currency.code) : '0';
      const rateStr = formatCurrencyWithSymbol(dayRate, currency.symbol, currency.code) + '/h';
      const subtotalStr = dayHours > 0 ? formatCurrencyWithSymbol(daySubtotal, currency.symbol, currency.code) : '0';

      lines.push(
        `"${formattedDate}";"${dayName}";"${rec.entry1 || ''}";"${rec.exit1 || ''}";"${rec.entry2 || ''}";"${rec.exit2 || ''}";"${exitsStr}";"${totalH}";"${extraH}";"${bonusStr}";"${rateStr}";"${subtotalStr}";"${estado}";"${(rec.notes || '').replace(/"/g, '""')}"`
      );
    });

    lines.push(``);
    lines.push(`RESUMEN GENERAL DEL PERÍODO`);
    lines.push(`Rango de Fechas:;"${formatDateDisplay(currentPeriodConfig.startDate)} al ${formatDateDisplay(currentPeriodConfig.endDate)}"`);
    lines.push(`Total Días Trabajados:;"${workedDaysCount} días"`);
    lines.push(`Total Ausencias:;"${absentDaysCount} ausencias"`);
    lines.push(`Total Salidas Intermedias:;"-${totalDeductedExitsHours.toFixed(2).replace('.', ',')} h (${totalIntermediateExitsCount} salidas)"`);
    lines.push(`Total Horas Netas:;"${totalPeriodHours.toFixed(2).replace('.', ',')} h (${formatHoursReadable(totalPeriodHours)})"`);
    if (overtimeSummary.bonusAmount > 0) {
      lines.push(`Total Horas Extra (>${overtimeSummary.normalHoursPerDay}h/día):;"+${overtimeSummary.extraHours.toFixed(2).replace('.', ',')} h"`);
      lines.push(`Bono Horas Extra:;"+${formatCurrencyWithSymbol(overtimeSummary.bonusAmount, currency.symbol, currency.code)}"`);
    }
    if (hasMultipleRatesInPeriod) {
      const breakdownText = rateBreakdownList
        .map(r => `${r.hours.toFixed(2)}h a ${formatCurrencyWithSymbol(r.rate, currency.symbol, currency.code)} = ${formatCurrencyWithSymbol(r.subtotal, currency.symbol, currency.code)}`)
        .join(' + ');
      lines.push(`Desglose por Aumento:;"${breakdownText}"`);
    }
    if (totalProductDeductionsPeriod > 0) {
      lines.push(`Total Retiro de Productos:;"-${formatCurrencyWithSymbol(totalProductDeductionsPeriod, currency.symbol, currency.code)}"`);
      periodProductDeductions.forEach(p => {
        lines.push(`  Retiro Producto:;"${formatDateShortSpanish(p.dateStr)} - ${p.description}: -${formatCurrencyWithSymbol(p.amount, currency.symbol, currency.code)}"`);
      });
    }
    lines.push(`Total Estimado a Cobrar / Liquidar:;"${formatCurrencyWithSymbol(estimatedPay, currency.symbol, currency.code)}"`);

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Planilla_${employee.name.replace(/\s+/g, '_')}_${currentPeriodConfig.periodKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* CONTENEDOR ÚNICO SOLDADO: Controles + Período + Resumen KPI + Planilla Detallada */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs">
        {/* 1. Barra Superior Soldada: Empleado, Período en un solo cuadro y Navegador de Mes */}
        <div className="p-2.5 sm:p-3 bg-slate-50/70 border-b border-slate-300 space-y-2">
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-2.5">
            {/* Selector de Empleado + Tarifa + Período en un solo cuadro */}
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                  Empleado
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={employee?.id || ''}
                    onChange={(e) => setSelectedEmployeeId(e.target.value)}
                    className="h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
                  >
                    {activeEmployees.length === 0 ? (
                      <option value="">Sin empleados activos</option>
                    ) : (
                      activeEmployees.map(emp => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.role})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {/* Período de Planilla en un solo cuadro */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-0.5">
                  Período de Planilla
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedPeriodType}
                    onChange={(e) => setSelectedPeriodType(e.target.value as SettlementPeriodType)}
                    className="h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="quincenal_1">
                      1ª Quincena (1 al 15 de {formatMonthSpanish(monthStr).split(' ')[0]})
                    </option>
                    <option value="quincenal_2">
                      2ª Quincena (16 al {defaultPresets[1].endDate.slice(8)} de {formatMonthSpanish(monthStr).split(' ')[0]})
                    </option>
                    <option value="mensual">
                      Mes Completo ({defaultPresets[2].daysCount} días)
                    </option>
                    <option value="custom">
                      Personalizado (Rango en calendario)
                    </option>
                  </select>

                  {employee && (
                    <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500 border-l border-slate-300 pl-2.5 h-5 whitespace-nowrap">
                      <span>Tarifa:</span>
                      <strong className="text-slate-900 font-bold tabular-nums">
                        {formatCurrencyWithSymbol(employee.hourlyRate, currency.symbol, currency.code)}/h
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Navegador de Mes */}
            <div className="flex items-center justify-between sm:justify-end gap-1">
              <button
                type="button"
                onClick={() => setMonthStr(getPrevMonthStr(monthStr))}
                className="h-8 w-8 flex items-center justify-center bg-white hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer border border-slate-300"
                title="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="h-8 flex items-center gap-1.5 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 capitalize">
                <CalendarIcon className="w-3.5 h-3.5 text-blue-600" />
                <span>{formatMonthSpanish(monthStr)}</span>
              </div>

              <button
                type="button"
                onClick={() => setMonthStr(getNextMonthStr(monthStr))}
                className="h-8 w-8 flex items-center justify-center bg-white hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer border border-slate-300"
                title="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Selector de rango de fechas personalizado (cuando se elige Personalizado en el cuadro) */}
          {selectedPeriodType === 'custom' && (
            <div className="pt-2 border-t border-slate-300 flex flex-wrap items-center gap-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-bold text-slate-800">Desde:</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => handleSetCustom15Days(e.target.value)}
                  className="h-7 px-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-800">Hasta:</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-7 px-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSetCustom15Days(customStart)}
                className="h-7 text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 px-2.5 rounded-lg transition-colors cursor-pointer"
              >
                Auto 15 Días
              </button>
            </div>
          )}
        </div>

        {/* 2. Resumen KPI Soldado (4 celdas compactas) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-300 border-b border-slate-300">
          <div className="px-3 py-2 bg-white">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold">Total Horas Netas</span>
              <Clock className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <p className="text-base sm:text-lg font-black text-slate-900 tracking-tight tabular-nums leading-tight mt-0.5">
              {totalPeriodHours.toFixed(2)} h
            </p>
          </div>

          <div className="px-3 py-2 bg-white">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold">Días Trabajados</span>
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <p className="text-base sm:text-lg font-black text-slate-900 tracking-tight tabular-nums leading-tight mt-0.5">
              {workedDaysCount} días
            </p>
          </div>

          <div className="px-3 py-2 bg-white">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold">Salidas Intermedias</span>
              <LogOut className="w-3.5 h-3.5 text-slate-600" />
            </div>
            <p className="text-base sm:text-lg font-black text-slate-900 tracking-tight tabular-nums leading-tight mt-0.5">
              -{totalDeductedExitsHours.toFixed(2)} h
            </p>
          </div>

          <div className="px-3 py-2 bg-blue-600 text-white">
            <div className="flex items-center justify-between text-blue-100">
              <span className="text-[11px] font-semibold">Total Estimado</span>
              <DollarSign className="w-3.5 h-3.5 text-white" />
            </div>
            <p className="text-base sm:text-lg font-black tracking-tight tabular-nums leading-tight mt-0.5">
              {formatCurrencyWithSymbol(estimatedPay, currency.symbol, currency.code)}
            </p>
          </div>
        </div>

        {/* 3. Barra de Acciones de la Planilla */}
        <div className="px-3 py-1.5 border-b border-slate-300 flex flex-wrap items-center justify-end gap-1.5 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Generar Excel */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-xs cursor-pointer"
              title="Descargar Planilla en formato Excel (.csv)"
            >
              <Download className="w-3 h-3" />
              <span>Generar Excel</span>
            </button>

            {/* Generar PDF */}
            <button
              type="button"
              onClick={() => setShowPDFModal(true)}
              className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[11px] font-bold transition-all shadow-xs cursor-pointer"
              title="Imprimir o guardar como PDF en Hoja A4"
            >
              <Printer className="w-3 h-3" />
              <span>Generar PDF (A4)</span>
            </button>

            {/* Generar Liquidación */}
            <button
              type="button"
              onClick={onGoToSettlement}
              className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold transition-all shadow-xs cursor-pointer"
            >
              <span>Generar Liquidación</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* 4. Tabla Detallada de Días Soldada (compacta para ver 30 días fácilmente) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead className="bg-slate-100 border-b border-slate-400">
              <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-400 uppercase tracking-wider text-[10px]">
                <th className="bg-slate-100 py-1.5 px-2 sm:px-2.5 border-b border-slate-400">Fecha / Día</th>
                <th className="bg-slate-100 py-1.5 px-2 sm:px-2.5 border-b border-slate-400">Turno 1 (Mañana)</th>
                <th className="bg-slate-100 py-1.5 px-2 sm:px-2.5 border-b border-slate-400">Salida Intermedia</th>
                <th className="bg-slate-100 py-1.5 px-2 sm:px-2.5 border-b border-slate-400">Turno 2 (Tarde)</th>
                <th className="bg-slate-100 py-1.5 px-2 sm:px-2.5 text-center border-b border-slate-400">Total Horas</th>
                <th className="bg-slate-100 py-1.5 px-2 sm:px-2.5 text-right border-b border-slate-400">Tarifa / Subtotal</th>
                <th className="bg-slate-100 py-1.5 px-1 w-10 sm:w-12 text-center border-b border-slate-400" aria-label="Editar"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {displayedDays.map((dateStr) => {
                const rec = getRecordForDate(dateStr);
                const sunday = isSunday(dateStr);
                const hasHours = (rec.totalHours || 0) > 0;
                const hoursSummary = getRecordHoursSummary(rec);
                const exits = rec.intermediateExits || [];
                const hasExits = exits.length > 0 && exits.some(x => x.exitTime && x.returnTime);
                const dayRate = getEmployeeRateForDate(employee, dateStr);
                const daySubtotal = (rec.totalHours || 0) * dayRate;
                const dayExtraHours =
                  !rec.isAbsent &&
                  employee?.normalHoursPerDay &&
                  employee?.overtimeBonusRate &&
                  (rec.totalHours || 0) > employee.normalHoursPerDay
                    ? Number(((rec.totalHours || 0) - employee.normalHoursPerDay).toFixed(2))
                    : 0;
                const dayOvertimeBonus =
                  dayExtraHours > 0
                    ? Number((dayExtraHours * (employee?.overtimeBonusRate || 0)).toFixed(2))
                    : 0;

                return (
                  <tr
                    key={dateStr}
                    className={`transition-colors hover:bg-blue-50/40 ${
                      sunday ? 'bg-slate-50/80' : rec.isAbsent ? 'bg-slate-100/80' : ''
                    }`}
                  >
                    {/* Fecha / Día */}
                    <td className="py-0.5 px-2 sm:px-2.5 whitespace-nowrap leading-[17px]">
                      <div className="flex items-center gap-1 leading-tight">
                        <span className={`font-bold text-[11px] ${sunday ? 'text-slate-600' : 'text-slate-800'}`}>
                          {formatDateShortSpanish(dateStr)}
                        </span>
                        {sunday && (
                          <span className="text-[8px] font-bold uppercase bg-slate-200 text-slate-700 px-1 py-0 rounded leading-none">
                            Dom
                          </span>
                        )}
                        {rec.isAbsent && (
                          <span className="text-[8px] font-bold uppercase bg-slate-800 text-white px-1 py-0 rounded leading-none">
                            Falta
                          </span>
                        )}
                      </div>
                      {rec.notes && (
                        <p className="text-[9px] text-slate-500 truncate max-w-[160px] leading-tight" title={rec.notes}>
                          📝 {rec.notes}
                        </p>
                      )}
                    </td>

                    {/* Turno 1 (Mañana) */}
                    <td className="py-0.5 px-2 sm:px-2.5 whitespace-nowrap text-slate-700 leading-[17px]">
                      {rec.isAbsent ? (
                        <span className="text-slate-400 italic text-[11px] leading-none">Ausente</span>
                      ) : rec.entry1 || rec.exit1 ? (
                        <div className="flex items-center gap-1 font-medium text-[11px] leading-tight">
                          <span className="text-slate-800 font-semibold tabular-nums">{rec.entry1 || '--:--'}</span>
                          <span className="text-slate-400 text-[9px]">a</span>
                          <span className="text-slate-800 font-semibold tabular-nums">{rec.exit1 || '--:--'}</span>
                          {calculateShiftHours(rec.entry1, rec.exit1) > 0 && (
                            <span className="text-[9px] text-slate-500 bg-slate-100 px-1 py-0 rounded leading-none font-bold tabular-nums">
                              {calculateShiftHours(rec.entry1, rec.exit1).toFixed(2)}h
                            </span>
                          )}
                          {(rec.entry1Photo || rec.exit1Photo) && (
                            <button
                              type="button"
                              onClick={() => setPhotoModalData({
                                photoUrl: (rec.entry1Photo || rec.exit1Photo)!,
                                employeeName: employee?.name || 'Empleado',
                                punchLabel: rec.entry1Photo ? 'Entrada Turno 1 (Mañana)' : 'Salida Turno 1 (Mañana)',
                                timeStr: rec.entry1Photo ? rec.entry1 : rec.exit1,
                                dateStr: dateStr
                              })}
                              className="text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer"
                              title="Ver foto facial de verificación"
                            >
                              <Camera className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {(rec.entry1Location || rec.exit1Location) && (
                            <button
                              type="button"
                              onClick={() => setLocationModalData({
                                location: (rec.entry1Location || rec.exit1Location)!,
                                employeeName: employee?.name || 'Empleado',
                                punchLabel: rec.entry1Location ? 'Entrada Turno 1 (Mañana)' : 'Salida Turno 1 (Mañana)',
                                timeStr: rec.entry1Location ? rec.entry1 : rec.exit1,
                                dateStr: dateStr,
                                photoUrl: rec.entry1Location ? rec.entry1Photo : rec.exit1Photo
                              })}
                              className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded cursor-pointer"
                              title="Ver ubicación GPS de la marcación"
                            >
                              <MapPin className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300 text-[11px] leading-none">-</span>
                      )}
                    </td>

                    {/* Salida Intermedia (Descuentos) */}
                    <td className="py-0.5 px-2 sm:px-2.5 leading-[17px]">
                      {hasExits ? (
                        <div className="space-y-0.5">
                          {exits.map((item, idx) => {
                            const exitH = calculateShiftHours(item.exitTime, item.returnTime);
                            return (
                              <div
                                key={item.id || idx}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-800 bg-slate-100 border border-slate-300 px-1 py-0 rounded leading-tight"
                              >
                                <span>{item.exitTime || '--:--'}</span>
                                <span className="text-slate-400 text-[9px]">➔</span>
                                <span>{item.returnTime || '--:--'}</span>
                                <span className="text-slate-900 font-bold ml-0.5">
                                  (-{exitH.toFixed(2)}h)
                                </span>
                                {(item.exitPhoto || item.returnPhoto) && (
                                  <button
                                    type="button"
                                    onClick={() => setPhotoModalData({
                                      photoUrl: (item.exitPhoto || item.returnPhoto)!,
                                      employeeName: employee?.name || 'Empleado',
                                      punchLabel: item.exitPhoto ? 'Salida Intermedia' : 'Regreso Intermedio',
                                      timeStr: item.exitPhoto ? item.exitTime : item.returnTime,
                                      dateStr: dateStr
                                    })}
                                    className="text-blue-600 hover:text-blue-800 cursor-pointer ml-0.5"
                                    title="Ver foto facial de verificación"
                                  >
                                    <Camera className="w-2.5 h-2.5" />
                                  </button>
                                )}
                                {(item.exitLocation || item.returnLocation) && (
                                  <button
                                    type="button"
                                    onClick={() => setLocationModalData({
                                      location: (item.exitLocation || item.returnLocation)!,
                                      employeeName: employee?.name || 'Empleado',
                                      punchLabel: item.exitLocation ? 'Salida Intermedia' : 'Regreso Intermedio',
                                      timeStr: item.exitLocation ? item.exitTime : item.returnTime,
                                      dateStr: dateStr,
                                      photoUrl: item.exitLocation ? item.exitPhoto : item.returnPhoto
                                    })}
                                    className="text-emerald-700 hover:text-emerald-900 cursor-pointer ml-0.5"
                                    title="Ver ubicación GPS"
                                  >
                                    <MapPin className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-slate-300 text-[11px] leading-none">-</span>
                      )}
                    </td>

                    {/* Turno 2 (Tarde) */}
                    <td className="py-0.5 px-2 sm:px-2.5 whitespace-nowrap text-slate-700 leading-[17px]">
                      {rec.isAbsent ? (
                        <span className="text-slate-400 italic text-[11px] leading-none">Ausente</span>
                      ) : rec.entry2 || rec.exit2 ? (
                        <div className="flex items-center gap-1 font-medium text-[11px] leading-tight">
                          <span className="text-slate-800 font-semibold tabular-nums">{rec.entry2 || '--:--'}</span>
                          <span className="text-slate-400 text-[9px]">a</span>
                          <span className="text-slate-800 font-semibold tabular-nums">{rec.exit2 || '--:--'}</span>
                          {calculateShiftHours(rec.entry2, rec.exit2) > 0 && (
                            <span className="text-[9px] text-slate-500 bg-slate-100 px-1 py-0 rounded leading-none font-bold tabular-nums">
                              {calculateShiftHours(rec.entry2, rec.exit2).toFixed(2)}h
                            </span>
                          )}
                          {(rec.entry2Photo || rec.exit2Photo) && (
                            <button
                              type="button"
                              onClick={() => setPhotoModalData({
                                photoUrl: (rec.entry2Photo || rec.exit2Photo)!,
                                employeeName: employee?.name || 'Empleado',
                                punchLabel: rec.entry2Photo ? 'Entrada Turno 2 (Tarde)' : 'Salida Turno 2 (Tarde)',
                                timeStr: rec.entry2Photo ? rec.entry2 : rec.exit2,
                                dateStr: dateStr
                              })}
                              className="text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer"
                              title="Ver foto facial de verificación"
                            >
                              <Camera className="w-2.5 h-2.5" />
                            </button>
                          )}
                          {(rec.entry2Location || rec.exit2Location) && (
                            <button
                              type="button"
                              onClick={() => setLocationModalData({
                                location: (rec.entry2Location || rec.exit2Location)!,
                                employeeName: employee?.name || 'Empleado',
                                punchLabel: rec.entry2Location ? 'Entrada Turno 2 (Tarde)' : 'Salida Turno 2 (Tarde)',
                                timeStr: rec.entry2Location ? rec.entry2 : rec.exit2,
                                dateStr: dateStr,
                                photoUrl: rec.entry2Location ? rec.entry2Photo : rec.exit2Photo
                              })}
                              className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded cursor-pointer"
                              title="Ver ubicación GPS de la marcación"
                            >
                              <MapPin className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300 text-[11px] leading-none">-</span>
                      )}
                    </td>

                    {/* Total Horas Netas */}
                    <td className="py-0.5 px-2 sm:px-2.5 text-center whitespace-nowrap leading-[17px]">
                      {rec.isAbsent ? (
                        <span className="text-slate-500 font-bold text-[11px] leading-none tabular-nums">0.00 h</span>
                      ) : hasHours ? (
                        <div className="leading-tight">
                          <span className="font-extrabold text-blue-700 text-[11px] tabular-nums">
                            {(rec.totalHours || 0).toFixed(2)} h
                          </span>
                          {hoursSummary.deductedHours > 0 && (
                            <p className="text-[9px] text-slate-600 font-semibold leading-none">
                              ({hoursSummary.grossHours.toFixed(2)}h - {hoursSummary.deductedHours.toFixed(2)}h)
                            </p>
                          )}
                          {dayExtraHours > 0 && (
                            <p className="text-[9px] text-blue-700 font-bold leading-none">
                              ⚡ +{dayExtraHours.toFixed(2)}h extra
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300 font-medium text-[11px] leading-none tabular-nums">0.00 h</span>
                      )}
                    </td>

                    {/* Tarifa / Subtotal del Día */}
                    <td className="py-0.5 px-2 sm:px-2.5 text-right whitespace-nowrap leading-[17px]">
                      {hasHours ? (
                        <div className="leading-tight">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="text-[10px] text-slate-500 font-semibold tabular-nums">
                              {formatCurrencyWithSymbol(dayRate, currency.symbol, currency.code)}/h
                            </span>
                            <span className="font-extrabold text-slate-900 text-[11px] tabular-nums">
                              {formatCurrencyWithSymbol(daySubtotal, currency.symbol, currency.code)}
                            </span>
                          </div>
                          {dayOvertimeBonus > 0 && (
                            <div className="text-[9px] font-bold text-blue-700">
                              +Bono H.E.: {formatCurrencyWithSymbol(dayOvertimeBonus, currency.symbol, currency.code)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300 text-[11px] leading-none">-</span>
                      )}
                    </td>

                    {/* Acciones: Solo ícono de bolígrafo en columna angosta */}
                    <td className="py-0.5 px-1 w-10 sm:w-12 text-center whitespace-nowrap leading-[17px]">
                      <div className="inline-flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(dateStr)}
                          className="p-0.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                          title="Editar horas de este día"
                          aria-label="Editar horas de este día"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {hasHours && (
                          <button
                            type="button"
                            onClick={() => handleClearDay(dateStr)}
                            title="Limpiar horas de este día"
                            aria-label="Limpiar horas de este día"
                            className="p-0.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              {periodProductDeductions.length > 0 && (
                <tr className="bg-slate-100/90 border-t-2 border-slate-400">
                  <td colSpan={2} className="py-1.5 px-2.5 align-middle">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 text-[11px]">
                      <span>🛒 Retiro de Productos:</span>
                      <span className="text-[10px] text-slate-600 font-medium">
                        ({periodProductDeductions.length} {periodProductDeductions.length === 1 ? 'retiro' : 'retiros'})
                      </span>
                    </div>
                  </td>
                  <td colSpan={3} className="py-1.5 px-2.5 align-middle">
                    <div className="flex flex-wrap gap-1">
                      {periodProductDeductions.map((prod, pIdx) => (
                        <span
                          key={pIdx}
                          className="inline-flex items-center gap-1 bg-white border border-slate-300 text-slate-800 text-[10px] px-1.5 py-0.5 rounded shadow-2xs font-semibold"
                        >
                          <span className="text-slate-500 font-bold text-[9px]">{formatDateShortSpanish(prod.dateStr)}:</span>
                          <span>{prod.description}</span>
                          <span className="text-slate-900 font-bold">(-{formatCurrencyWithSymbol(prod.amount, currency.symbol, currency.code)})</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-1.5 px-2.5 text-right whitespace-nowrap align-middle">
                    <div className="text-[9px] text-slate-600 font-semibold leading-none">Total Retiros</div>
                    <div className="font-black text-slate-900 text-[11px] mt-0.5 tabular-nums">
                      -{formatCurrencyWithSymbol(totalProductDeductionsPeriod, currency.symbol, currency.code)}
                    </div>
                  </td>
                  <td></td>
                </tr>
              )}
              {overtimeSummary.bonusAmount > 0 && (
                <tr className="bg-blue-50/80 border-t border-blue-200">
                  <td colSpan={4} className="py-1.5 px-2.5 align-middle">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900 text-[11px]">
                      <span>⚡ Bono Horas Extra (&gt;{overtimeSummary.normalHoursPerDay} h/día):</span>
                      <span className="text-[10px] text-blue-700 font-semibold">
                        ({overtimeSummary.overtimeDaysCount} {overtimeSummary.overtimeDaysCount === 1 ? 'día' : 'días'} · {formatCurrencyWithSymbol(overtimeSummary.overtimeBonusRate, currency.symbol, currency.code)}/h extra)
                      </span>
                    </div>
                  </td>
                  <td className="py-1.5 px-2.5 text-center font-black text-blue-800 text-[11px] whitespace-nowrap tabular-nums">
                    +{overtimeSummary.extraHours.toFixed(2)} h
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-black text-blue-800 text-[11px] whitespace-nowrap tabular-nums">
                    +{formatCurrencyWithSymbol(overtimeSummary.bonusAmount, currency.symbol, currency.code)}
                  </td>
                  <td></td>
                </tr>
              )}
              <tr className="bg-slate-100 border-t border-slate-400 font-extrabold text-slate-800 text-[11px]">
                <td colSpan={2} className="py-1.5 px-2.5 uppercase tracking-wider text-[10px]">
                  Totales del Período ({workedDaysCount} días):
                </td>
                <td className="py-1.5 px-2.5 text-slate-700 font-bold text-[10px]">
                  {totalDeductedExitsHours > 0 ? `-${totalDeductedExitsHours.toFixed(2)} h salidas` : '-'}
                </td>
                <td className="py-1.5 px-2.5"></td>
                <td className="py-1.5 px-2.5 text-center text-blue-800 font-black text-[11px] tabular-nums">
                  {totalPeriodHours.toFixed(2)} h
                </td>
                <td className="py-1.5 px-2.5 text-right font-black text-emerald-800 text-[11px] whitespace-nowrap tabular-nums">
                  {formatCurrencyWithSymbol(estimatedPay, currency.symbol, currency.code)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Footer info banner */}
        <div className="p-2 bg-slate-50 border-t border-slate-300 text-center text-[11px] text-slate-500">
          💡 <strong>Salida Intermedia:</strong> Para cargar una salida dentro del horario normal, presione el ícono del bolígrafo en el día deseado y use <strong>"+ Agregar Salida Intermedia"</strong>.
        </div>
      </div>

      {/* POPUP / MODAL: Tabla chica para editar las horas y salidas intermedias de este día */}
      {editingDateStr && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-300 w-full max-w-xl overflow-hidden my-6">
            {/* Modal Header */}
            <div className="bg-slate-900 px-5 py-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-500/20 text-blue-400 rounded-xl">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Editar Horas y Salidas del Día
                  </h3>
                  <p className="text-xs text-slate-300">
                    {formatDateFriendlySpanish(editingDateStr)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingDateStr(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveModal} className="p-5 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Employee info row */}
              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-300">
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-lg ${employee?.color || 'bg-blue-600'} text-white font-bold flex items-center justify-center text-xs`}>
                    {employee?.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-slate-800">{employee?.name}</span>
                    <span className="text-[11px] text-slate-500">{employee?.role}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLoadDefaultSchedule}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-lg border border-blue-200 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>Horario Habitual</span>
                </button>
              </div>

              {/* Absent toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-300 bg-slate-50/70">
                <label htmlFor="isAbsentToggle" className="text-xs font-bold text-slate-700 cursor-pointer flex items-center gap-2">
                  <span>¿Falta o Ausente este día?</span>
                </label>
                <input
                  id="isAbsentToggle"
                  type="checkbox"
                  checked={editForm.isAbsent}
                  onChange={(e) => setEditForm(prev => ({ ...prev, isAbsent: e.target.checked }))}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                />
              </div>

              {!editForm.isAbsent && (
                <div className="space-y-4">
                  {/* SECCIÓN 1: HORARIOS NORMALES DE TURNOS */}
                  <div className="space-y-3">
                    <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-blue-600" />
                      <span>Horario Normal de Trabajo</span>
                    </span>

                    {/* Turno 1 (Mañana) */}
                    <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-300 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">
                          Turno 1 (Mañana)
                        </span>
                        <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {shift1Hours.toFixed(2)} h
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Hora Entrada:
                          </label>
                          <input
                            type="time"
                            value={editEntry1}
                            onChange={(e) => setEditEntry1(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Hora Salida:
                          </label>
                          <input
                            type="time"
                            value={editExit1}
                            onChange={(e) => setEditExit1(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Turno 2 (Tarde) */}
                    <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-300 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800">
                          Turno 2 (Tarde)
                        </span>
                        <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {shift2Hours.toFixed(2)} h
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Hora Entrada:
                          </label>
                          <input
                            type="time"
                            value={editEntry2}
                            onChange={(e) => setEditEntry2(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Hora Salida:
                          </label>
                          <input
                            type="time"
                            value={editExit2}
                            onChange={(e) => setEditExit2(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* SECCIÓN 2: SALIDAS INTERMEDIAS (DESCUENTO DE HORAS) */}
                  <div className="space-y-3 pt-2 border-t border-slate-300">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <LogOut className="w-4 h-4 text-blue-600" />
                        <span>Salida Intermedia (Descontar del Día)</span>
                      </span>
                      {editIntermediateExits.length > 0 && (
                        <span className="text-[11px] font-bold text-slate-800 bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-full">
                          -{deductedHoursModal.toFixed(2)} h descontadas
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-300">
                      💡 <strong>Salida Intermedia:</strong> Ingrese primero la <strong>Hora de Salida</strong> y luego la <strong>Hora de Llegada</strong>. El tiempo transcurrido entre ambas se restará automáticamente del total trabajado en este día.
                    </p>

                    {/* Lista de Salidas Intermedias */}
                    {editIntermediateExits.length === 0 ? (
                      <div className="text-center py-3 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-xs text-slate-500">
                        No hay salidas intermedias registradas para este día.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {editIntermediateExits.map((item, idx) => {
                          const durationH = calculateShiftHours(item.exitTime, item.returnTime);
                          return (
                            <div 
                              key={item.id || idx}
                              className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 space-y-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center">
                                    {idx + 1}
                                  </span>
                                  <span>Salida Intermedia #{idx + 1}</span>
                                </span>

                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-black text-slate-900 bg-slate-200/80 px-2 py-0.5 rounded border border-slate-300">
                                    {durationH > 0 ? `-${durationH.toFixed(2)} h (-${formatHoursReadable(durationH)})` : '-0.00 h'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveIntermediateExit(idx)}
                                    title="Eliminar salida intermedia"
                                    className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {/* Orden al revés según pedido: 1° Hora de Salida, 2° Hora de Llegada */}
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-800 mb-1 flex items-center gap-1">
                                    <LogOut className="w-3.5 h-3.5 text-blue-600" />
                                    <span>1. Hora de Salida:</span>
                                  </label>
                                  <input
                                    type="time"
                                    value={item.exitTime || ''}
                                    onChange={(e) => handleIntermediateExitChange(idx, 'exitTime', e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                    placeholder="07:30"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[11px] font-bold text-emerald-900 mb-1 flex items-center gap-1">
                                    <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>2. Hora de Llegada:</span>
                                  </label>
                                  <input
                                    type="time"
                                    value={item.returnTime || ''}
                                    onChange={(e) => handleIntermediateExitChange(idx, 'returnTime', e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                    placeholder="09:30"
                                  />
                                </div>
                              </div>

                              {/* Motivo opcional */}
                              <div>
                                <input
                                  type="text"
                                  value={item.reason || ''}
                                  onChange={(e) => handleIntermediateExitChange(idx, 'reason', e.target.value)}
                                  placeholder="Motivo (ej: Permiso particular, Trámite médico, etc.)"
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] text-slate-700 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Botón para agregar Salida Intermedia */}
                    <div>
                      <button
                        type="button"
                        onClick={handleAddIntermediateExit}
                        className="w-full flex items-center justify-center gap-2 py-2.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-dashed border-blue-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                      >
                        <Plus className="w-4 h-4 text-blue-700" />
                        <span>+ Agregar Salida Intermedia</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* RESUMEN DETALLADO DEL CÁLCULO */}
              <div className="p-3.5 bg-slate-100 rounded-xl border border-slate-300 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Horas de Turnos Normales:</span>
                  <span className="font-bold text-slate-800">{grossHoursModal.toFixed(2)} h</span>
                </div>
                {deductedHoursModal > 0 && (
                  <div className="flex items-center justify-between text-xs text-slate-800 font-semibold">
                    <span>Descuento por Salidas Intermedias:</span>
                    <span className="font-bold">-{deductedHoursModal.toFixed(2)} h</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-300 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                    Total Horas Netas del Día:
                  </span>
                  <span className="text-xl font-black text-blue-700">
                    {netHoursModal.toFixed(2)} h ({formatHoursReadable(netHoursModal)})
                  </span>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nota / Observación:
                </label>
                <input
                  type="text"
                  value={editForm.notes}
                  onChange={(e) => setEditForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Ej: Salió a las 07:30 y volvió a las 09:30 por trámite"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Footer action buttons */}
              <div className="pt-3 border-t border-slate-300 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleClearDay(editingDateStr)}
                  className="px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Limpiar Día
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDateStr(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer active:scale-95"
                  >
                    <Save className="w-4 h-4" />
                    <span>Guardar Horas</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Impresión / Generar PDF de Planilla en Hoja A4 */}
      {showPDFModal && employee && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 z-50 overflow-y-auto">
          {/* Dedicated print stylesheet for single-page A4 output */}
          <style>{`
            @page {
              size: A4 portrait;
              margin: 5mm 6mm;
            }
            @media print {
              html, body {
                width: 210mm !important;
                height: 297mm !important;
                max-height: 297mm !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: hidden !important;
                background: white !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              body * {
                visibility: hidden !important;
              }
              #printable-a4-monthly-grid, #printable-a4-monthly-grid * {
                visibility: visible !important;
              }
              #printable-a4-monthly-grid {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 5mm 6mm !important;
                background: white !important;
                box-sizing: border-box !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
              }
              .no-print, .print\\:hidden {
                display: none !important;
              }
              .page-break-avoid {
                page-break-inside: avoid !important;
                break-inside: avoid !important;
              }
            }
          `}</style>

          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full border border-slate-300 overflow-hidden my-auto max-h-[96vh] flex flex-col">
            {/* Modal Header (se oculta al imprimir) */}
            <div className="p-3.5 sm:p-4 border-b border-slate-300 flex items-center justify-between bg-slate-900 text-white print:hidden">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-blue-600/30 rounded-xl text-blue-400">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                    <span>Generar PDF / Imprimir Planilla</span>
                    <span className="text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                      Formato A4 (1 Sola Hoja)
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    {employee.name} · {currentPeriodConfig.label} ({displayedDays.length} días)
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer active:scale-95"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / Guardar como PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPDFModal(false)}
                  className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Document Body - Fits perfectly in 1 single A4 sheet */}
            <div
              id="printable-a4-monthly-grid"
              className="p-4 sm:p-6 overflow-y-auto space-y-3 bg-white text-slate-800 font-sans text-xs"
            >
              {/* Document Header */}
              <div className="border-b-2 border-slate-900 pb-2 flex items-center justify-between gap-3 page-break-avoid">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={companyLogoUrl}
                    alt="Logo de la Empresa"
                    className="h-11 sm:h-12 w-auto object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-[9px] font-black uppercase tracking-widest text-blue-700 block">
                      CONTROL DE ASISTENCIA Y LIQUIDACIÓN HORARIA
                    </span>
                    <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight leading-tight">
                      Planilla de Horas Trabajadas
                    </h1>
                    <p className="text-[10px] text-slate-600 font-medium">
                      Registro de jornadas, turnos, salidas intermedias y subtotales por tarifa
                    </p>
                  </div>
                </div>

                <div className="text-right text-[10px] text-slate-600 shrink-0">
                  <p className="font-extrabold text-slate-900 text-xs">
                    {currentPeriodConfig.label}
                  </p>
                  <p className="font-semibold text-blue-700 mt-0.5">
                    Rango: {formatDateDisplay(currentPeriodConfig.startDate)} al {formatDateDisplay(currentPeriodConfig.endDate)}
                  </p>
                  <p className="text-[9px] text-slate-400">
                    Emisión: {new Date().toLocaleDateString('es-PY')}
                  </p>
                </div>
              </div>

              {/* KPI Summary Block: 5 metric items requested by user */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-300 text-[10px] page-break-avoid">
                {/* 1. Empleado y Fechas */}
                <div className="border-r border-slate-300 pr-2">
                  <span className="text-[8.5px] uppercase font-bold text-slate-500 block">Empleado</span>
                  <p className="font-extrabold text-slate-900 text-xs truncate">{employee.name}</p>
                  <p className="text-[9px] text-slate-600 truncate">{employee.role}</p>
                  <p className="text-[8.5px] text-blue-700 font-bold mt-0.5">
                    {currentPeriodConfig.shortLabel || `${displayedDays.length} días`}
                  </p>
                </div>

                {/* 2. Días Trabajados */}
                <div className="border-r border-slate-300 pr-2">
                  <span className="text-[8.5px] uppercase font-bold text-slate-500 block">Días Trabajados</span>
                  <p className="font-black text-slate-900 text-base leading-tight mt-0.5">
                    {workedDaysCount} <span className="text-[10px] font-semibold text-slate-600">días</span>
                  </p>
                  <p className="text-[8.5px] text-slate-500">
                    {absentDaysCount > 0 ? `${absentDaysCount} ausencias` : 'Sin ausencias registradas'}
                  </p>
                </div>

                {/* 3. Salidas Intermedias */}
                <div className="border-r border-slate-300 pr-2">
                  <span className="text-[8.5px] uppercase font-bold text-slate-500 block">Salidas Intermedias</span>
                  <p className="font-black text-slate-800 text-base leading-tight mt-0.5">
                    -{totalDeductedExitsHours.toFixed(2)} <span className="text-[10px] font-semibold">h</span>
                  </p>
                  <p className="text-[8.5px] text-slate-500">
                    {totalIntermediateExitsCount} {totalIntermediateExitsCount === 1 ? 'salida' : 'salidas'} ({formatHoursReadable(totalDeductedExitsHours)})
                  </p>
                </div>

                {/* 4. Total Horas Netas */}
                <div className="border-r border-slate-300 pr-2 bg-blue-50/60 p-1 rounded-lg">
                  <span className="text-[8.5px] uppercase font-bold text-blue-700 block">Total Horas Netas</span>
                  <p className="font-black text-blue-800 text-base leading-tight mt-0.5">
                    {totalPeriodHours.toFixed(2)} <span className="text-[10px] font-semibold">h</span>
                  </p>
                  <p className="text-[8.5px] text-blue-600 font-medium">
                    {formatHoursReadable(totalPeriodHours)}
                  </p>
                </div>

                {/* 5. Total Monto */}
                <div className="bg-emerald-50/70 p-1 rounded-lg">
                  <span className="text-[8.5px] uppercase font-bold text-emerald-800 block">Total a Liquidar</span>
                  <p className="font-black text-emerald-900 text-base leading-tight mt-0.5">
                    {formatCurrencyWithSymbol(estimatedPay, currency.symbol, currency.code)}
                  </p>
                  <p className="text-[8.5px] text-emerald-700 font-semibold truncate">
                    {overtimeSummary.bonusAmount > 0
                      ? `+Bono H.E.: ${formatCurrencyWithSymbol(overtimeSummary.bonusAmount, currency.symbol, currency.code)}`
                      : totalProductDeductionsPeriod > 0
                      ? `-Desc. Prod: ${formatCurrencyWithSymbol(totalProductDeductionsPeriod, currency.symbol, currency.code)}`
                      : hasMultipleRatesInPeriod
                      ? 'Tarifa escalonada'
                      : `${formatCurrencyWithSymbol(employee.hourlyRate, currency.symbol, currency.code)}/h`}
                  </p>
                </div>
              </div>

              {/* Notice if multiple rates were applied */}
              {hasMultipleRatesInPeriod && (
                <div className="p-1.5 bg-blue-50 rounded-lg border border-blue-200 text-[9px] text-blue-900 flex items-center justify-between page-break-avoid">
                  <span className="font-bold">⚡ Desglose de Tarifas Aplicadas en el Período:</span>
                  <span className="font-semibold">
                    {rateBreakdownList.map(r => `${r.hours.toFixed(1)}h a ${formatCurrencyWithSymbol(r.rate, currency.symbol, currency.code)}/h (${formatCurrencyWithSymbol(r.subtotal, currency.symbol, currency.code)})`).join(' · ')}
                  </span>
                </div>
              )}

              {/* Detailed Days Table (clean, comfortable rows, perfectly fitting 1 page) */}
              <div className="border border-slate-300 rounded-lg overflow-hidden page-break-avoid">
                <table className="w-full text-left border-collapse leading-tight">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 uppercase text-[9px]">
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300`}>Fecha y Día</th>
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300`}>1er Turno (Mañana)</th>
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300`}>Salidas Intermedias</th>
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300`}>2do Turno (Tarde)</th>
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right border-r border-slate-300`}>Total Horas</th>
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right border-r border-slate-300`}>Tarifa / Subtotal</th>
                      <th className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'}`}>Estado / Observaciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {displayedDays.map((dateStr) => {
                      const rec = getRecordForDate(dateStr);
                      const sunday = isSunday(dateStr);
                      const exits = (rec.intermediateExits || []).filter(x => x.exitTime && x.returnTime);
                      const dayRate = getEmployeeRateForDate(employee, dateStr);
                      const dayHours = rec.totalHours || 0;
                      const dayExtraHours =
                        !rec.isAbsent &&
                        employee.normalHoursPerDay &&
                        employee.overtimeBonusRate &&
                        dayHours > employee.normalHoursPerDay
                          ? Number((dayHours - employee.normalHoursPerDay).toFixed(2))
                          : 0;
                      const dayOvertimeBonus = dayExtraHours > 0 ? Number((dayExtraHours * (employee.overtimeBonusRate || 0)).toFixed(2)) : 0;
                      const daySubtotal = dayHours * dayRate;
                      const isLongMonth = displayedDays.length > 20;
                      const rowPadClass = isLongMonth ? 'py-1 px-1.5 text-[9px]' : 'py-2 px-2 text-[10px]';

                      return (
                        <tr
                          key={dateStr}
                          className={sunday ? 'bg-slate-50/70' : rec.isAbsent ? 'bg-slate-100/80' : 'hover:bg-slate-50'}
                        >
                          <td className={`${rowPadClass} font-bold whitespace-nowrap border-r border-slate-300`}>
                            {formatDateShortSpanish(dateStr)} {sunday && <span className="text-slate-600 text-[8px] font-bold">(Dom)</span>}
                          </td>
                          <td className={`${rowPadClass} whitespace-nowrap border-r border-slate-300 text-slate-700`}>
                            {rec.isAbsent ? (
                              <span className="text-slate-700 font-semibold italic">Ausente</span>
                            ) : rec.entry1 && rec.exit1 ? (
                              `${rec.entry1} - ${rec.exit1}`
                            ) : (
                              '--'
                            )}
                          </td>
                          <td className={`${rowPadClass} border-r border-slate-300 text-slate-700`}>
                            {exits.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {exits.map((x, idx) => (
                                  <span key={idx} className="text-slate-800 font-semibold bg-slate-100 px-1 rounded text-[8px] border border-slate-300">
                                    {x.exitTime}-{x.returnTime}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              '--'
                            )}
                          </td>
                          <td className={`${rowPadClass} whitespace-nowrap border-r border-slate-300 text-slate-700`}>
                            {rec.isAbsent ? (
                              '--'
                            ) : rec.entry2 && rec.exit2 ? (
                              `${rec.entry2} - ${rec.exit2}`
                            ) : (
                              '--'
                            )}
                          </td>
                          <td className={`${rowPadClass} text-right font-black border-r border-slate-300 whitespace-nowrap`}>
                            <span className={dayHours > 0 ? 'text-slate-900' : 'text-slate-400'}>
                              {dayHours > 0 ? `${dayHours.toFixed(2)} h` : '0.00 h'}
                            </span>
                            {dayExtraHours > 0 && (
                              <span className="text-[7.5px] font-bold text-blue-700 ml-1">
                                (+{dayExtraHours.toFixed(2)}h ext)
                              </span>
                            )}
                          </td>
                          <td className={`${rowPadClass} text-right whitespace-nowrap border-r border-slate-300`}>
                            {dayHours > 0 ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <span className="text-[8px] text-slate-500 font-medium">
                                  {formatCurrencyWithSymbol(dayRate, currency.symbol, currency.code)}/h
                                </span>
                                <span className="font-extrabold text-slate-900">
                                  {formatCurrencyWithSymbol(daySubtotal, currency.symbol, currency.code)}
                                </span>
                                {dayOvertimeBonus > 0 && (
                                  <span className="text-[7.5px] font-bold text-blue-700">
                                    (+{formatCurrencyWithSymbol(dayOvertimeBonus, currency.symbol, currency.code)})
                                  </span>
                                )}
                              </div>
                            ) : (
                              '--'
                            )}
                          </td>
                          <td className={`${rowPadClass} text-slate-500 italic truncate max-w-[170px]`}>
                            {rec.isAbsent ? (
                              <span className="text-slate-800 font-semibold not-italic">Falta injustificada</span>
                            ) : rec.notes ? (
                              rec.notes
                            ) : (
                              '--'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    {overtimeSummary.bonusAmount > 0 && (
                      <tr className="bg-blue-50 text-blue-900 border-t border-blue-200 text-[9px] font-bold">
                        <td colSpan={4} className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-blue-200 text-blue-900 font-black`}>
                          ⚡ BONO HORAS EXTRA (&gt;{overtimeSummary.normalHoursPerDay} h/día · {formatCurrencyWithSymbol(overtimeSummary.overtimeBonusRate, currency.symbol, currency.code)}/h):
                        </td>
                        <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right font-black text-blue-800 border-r border-blue-200 whitespace-nowrap`}>
                          +{overtimeSummary.extraHours.toFixed(2)} h
                        </td>
                        <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right font-black text-blue-800 border-r border-blue-200 whitespace-nowrap`}>
                          +{formatCurrencyWithSymbol(overtimeSummary.bonusAmount, currency.symbol, currency.code)}
                        </td>
                        <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-[8px] text-blue-700 italic`}>
                          Sumado al total
                        </td>
                      </tr>
                    )}
                    {periodProductDeductions.length > 0 && (
                      <tr className="bg-slate-100 text-slate-900 border-t border-slate-300 text-[9px] font-bold">
                        <td colSpan={2} className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300 text-slate-900 font-black`}>
                          🛒 RETIRO DE PRODUCTOS:
                        </td>
                        <td colSpan={3} className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300 text-slate-700`}>
                          <div className="flex flex-wrap gap-1">
                            {periodProductDeductions.map((prod, pIdx) => (
                              <span key={pIdx} className="bg-white px-1 py-0.5 rounded border border-slate-300">
                                {formatDateShortSpanish(prod.dateStr)}: {prod.description} (-{formatCurrencyWithSymbol(prod.amount, currency.symbol, currency.code)})
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right font-black text-slate-900 border-r border-slate-300 whitespace-nowrap`}>
                          -{formatCurrencyWithSymbol(totalProductDeductionsPeriod, currency.symbol, currency.code)}
                        </td>
                        <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-[8px] text-slate-600 italic`}>
                          Descontado del total
                        </td>
                      </tr>
                    )}
                    <tr className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-400 text-[10px]">
                      <td colSpan={2} className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} uppercase font-black text-slate-800 border-r border-slate-300`}>
                        TOTALES ({displayedDays.length} DÍAS):
                      </td>
                      <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-slate-700 font-bold border-r border-slate-300`}>
                        {totalDeductedExitsHours > 0 ? `-${totalDeductedExitsHours.toFixed(2)} h salidas` : '--'}
                      </td>
                      <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} border-r border-slate-300`}></td>
                      <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right font-black text-blue-800 text-[11px] border-r border-slate-300`}>
                        {totalPeriodHours.toFixed(2)} h
                      </td>
                      <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-right font-black text-emerald-900 text-[11px] border-r border-slate-300`}>
                        {formatCurrencyWithSymbol(estimatedPay, currency.symbol, currency.code)}
                      </td>
                      <td className={`${displayedDays.length > 20 ? 'py-1 px-1.5' : 'py-1.5 px-2'} text-[9px] text-slate-700 font-bold`}>
                        {workedDaysCount} días con asistencia
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA VER FOTO DE VERIFICACIÓN FACIAL */}
      {photoModalData && (
        <PunchPhotoModal
          photoUrl={photoModalData.photoUrl}
          employeeName={photoModalData.employeeName}
          punchLabel={photoModalData.punchLabel}
          timeStr={photoModalData.timeStr}
          dateStr={photoModalData.dateStr}
          onClose={() => setPhotoModalData(null)}
        />
      )}

      {/* MODAL PARA VER UBICACIÓN GPS EN GOOGLE MAPS */}
      {locationModalData && (
        <PunchLocationModal
          location={locationModalData.location}
          employeeName={locationModalData.employeeName}
          punchLabel={locationModalData.punchLabel}
          timeStr={locationModalData.timeStr}
          dateStr={locationModalData.dateStr}
          photoUrl={locationModalData.photoUrl}
          onClose={() => setLocationModalData(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => confirmAction?.onConfirm()}
      />
    </div>
  );
};
