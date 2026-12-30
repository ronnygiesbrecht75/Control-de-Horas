import React, { useState } from 'react';
import { Employee, CurrencyConfig, PaymentFrequency, HourlyRateEntry, VacationEntry } from '../types';
import { 
  Users, 
  UserPlus, 
  Edit3, 
  Trash2, 
  Check, 
  X, 
  Clock, 
  DollarSign, 
  Phone, 
  Calendar,
  Layers,
  Filter,
  UserX,
  CalendarDays,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  History,
  Plus,
  ArrowUpRight,
  Smartphone,
  KeyRound,
  QrCode,
  Umbrella,
  ScanFace,
  Search
} from 'lucide-react';
import { 
  formatCurrencyWithSymbol, 
  formatDateDisplay, 
  calculateTenure, 
  getTodayDateStr,
  getEmployeeRateForDate
} from '../utils/timeUtils';
import { EmployeeLicenseModal } from './EmployeeLicenseModal';
import { FaceEnrollModal } from './FaceEnrollModal';
import { KioskSetupModal } from './KioskSetupModal';
import { ConfirmDialog } from './ConfirmDialog';
import { generateLicenseKey } from '../data/mockData';

interface EmployeeManagementViewProps {
  employees: Employee[];
  currency: CurrencyConfig;
  vacations?: VacationEntry[];
  onUpdateVacations?: (vacations: VacationEntry[]) => void;
  onAddEmployee: (emp: Omit<Employee, 'id'>) => void;
  onUpdateEmployee: (emp: Employee) => void;
  onDeleteEmployee: (id: string) => void;
  onGoToExEmployees?: () => void;
  onOpenMobilePortal?: (licenseKey: string) => void;
  onOpenFaceKiosk?: () => void;
}

const COLORS = [
  'bg-blue-500',
  'bg-blue-600',
  'bg-blue-700',
  'bg-emerald-500',
  'bg-emerald-600',
  'bg-emerald-700',
  'bg-slate-600',
  'bg-slate-700',
  'bg-slate-800'
];

export const EmployeeManagementView: React.FC<EmployeeManagementViewProps> = ({
  employees,
  currency,
  vacations = [],
  onUpdateVacations,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onGoToExEmployees,
  onOpenMobilePortal,
  onOpenFaceKiosk
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string>('');
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  } | null>(null);

  // License & Face Kiosk modal state
  const [selectedLicenseEmp, setSelectedLicenseEmp] = useState<Employee | null>(null);
  const [enrollingFaceEmp, setEnrollingFaceEmp] = useState<Employee | null>(null);
  const [showKioskSetupModal, setShowKioskSetupModal] = useState(false);

  // Vacations management modal state
  const [showVacationsModal, setShowVacationsModal] = useState(false);
  const [vacEmpId, setVacEmpId] = useState<string>('');
  const [vacStartDate, setVacStartDate] = useState<string>(getTodayDateStr());
  const [vacEndDate, setVacEndDate] = useState<string>(getTodayDateStr());
  const [vacNotes, setVacNotes] = useState<string>('');

  // Deactivation confirmation modal state
  const [deactivatingEmp, setDeactivatingEmp] = useState<Employee | null>(null);
  const [deactivateEndDate, setDeactivateEndDate] = useState<string>('');
  const [deactivateReason, setDeactivateReason] = useState<string>('');

  // Form fields
  const [empCode, setEmpCode] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [hourlyRate, setHourlyRate] = useState<number>(18000);
  const [formRateHistory, setFormRateHistory] = useState<HourlyRateEntry[]>([]);
  const [rateEffectiveDate, setRateEffectiveDate] = useState<string>('');
  const [rateChangeReason, setRateChangeReason] = useState<string>('');
  const [rateDateManuallyEdited, setRateDateManuallyEdited] = useState<boolean>(false);
  const [monthlyBaseSalary, setMonthlyBaseSalary] = useState<number | undefined>(undefined);
  const [normalHoursPerDay, setNormalHoursPerDay] = useState<number | undefined>(undefined);
  const [overtimeBonusRate, setOvertimeBonusRate] = useState<number | undefined>(undefined);
  const [paymentFrequency, setPaymentFrequency] = useState<PaymentFrequency>('quincenal');
  const [defaultEntry1, setDefaultEntry1] = useState('07:00');
  const [defaultExit1, setDefaultExit1] = useState('11:30');
  const [defaultEntry2, setDefaultEntry2] = useState('12:30');
  const [defaultExit2, setDefaultExit2] = useState('17:30');
  const [phone, setPhone] = useState('');
  const [ci, setCi] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exitReason, setExitReason] = useState('');
  const [annualVacationDays, setAnnualVacationDays] = useState<number>(12);
  const [isActiveStatus, setIsActiveStatus] = useState(true);
  const [formLicenseKey, setFormLicenseKey] = useState('');

  // Standalone Rate History Modal State
  const [selectedRateEmp, setSelectedRateEmp] = useState<Employee | null>(null);
  const [modalNewRate, setModalNewRate] = useState<number>(18000);
  const [modalEffectiveDate, setModalEffectiveDate] = useState<string>(getTodayDateStr());
  const [modalRateNotes, setModalRateNotes] = useState<string>('Aumento salarial');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const openAddModal = () => {
    setEditingEmp(null);
    const activeCount = employees.filter(e => e.active).length;
    setEmpCode(String(activeCount + 1));
    setName('');
    setRole('Operario');
    const initRate = 18000;
    const initStart = getTodayDateStr();
    setHourlyRate(initRate);
    setRateEffectiveDate(initStart);
    setRateChangeReason('Tarifa inicial');
    setRateDateManuallyEdited(false);
    setFormRateHistory([]);
    setMonthlyBaseSalary(undefined);
    setNormalHoursPerDay(undefined);
    setOvertimeBonusRate(undefined);
    setPaymentFrequency('quincenal');
    setDefaultEntry1('07:00');
    setDefaultExit1('11:30');
    setDefaultEntry2('12:30');
    setDefaultExit2('17:30');
    setPhone('');
    setCi('');
    setColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
    setStartDate(initStart);
    setEndDate('');
    setExitReason('');
    setAnnualVacationDays(12);
    setIsActiveStatus(true);
    setFormLicenseKey(generateLicenseKey(''));
    setShowModal(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingEmp(emp);
    const activeIdx = employees.filter(e => e.active).findIndex(e => e.id === emp.id);
    setEmpCode(emp.code || (activeIdx >= 0 ? String(activeIdx + 1) : ''));
    setName(emp.name);
    setRole(emp.role);
    const history = emp.rateHistory && emp.rateHistory.length > 0 
      ? [...emp.rateHistory].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
      : [
          {
            effectiveDate: emp.startDate || getTodayDateStr(),
            rate: emp.hourlyRate || 0,
            notes: 'Tarifa inicial'
          }
        ];
    const currentRateToday = getEmployeeRateForDate(
      { ...emp, rateHistory: history },
      getTodayDateStr()
    );
    setHourlyRate(currentRateToday || emp.hourlyRate || 0);
    setFormRateHistory(history);
    setRateEffectiveDate(getTodayDateStr());
    setRateChangeReason('');
    setRateDateManuallyEdited(false);
    setMonthlyBaseSalary(emp.monthlyBaseSalary);
    setNormalHoursPerDay(emp.normalHoursPerDay);
    setOvertimeBonusRate(emp.overtimeBonusRate);
    setPaymentFrequency(emp.paymentFrequency || 'mensual');
    setDefaultEntry1(emp.defaultEntry1 || '07:00');
    setDefaultExit1(emp.defaultExit1 || '11:30');
    setDefaultEntry2(emp.defaultEntry2 || '12:30');
    setDefaultExit2(emp.defaultExit2 || '17:30');
    setPhone(emp.phone || '');
    setCi(emp.ci || '');
    setColor(emp.color || COLORS[0]);
    setStartDate(emp.startDate || '');
    setEndDate(emp.endDate || '');
    setExitReason(emp.exitReason || '');
    setAnnualVacationDays(emp.annualVacationDays ?? 12);
    setIsActiveStatus(emp.active);
    setFormLicenseKey(emp.licenseKey || generateLicenseKey(emp.name));
    setShowModal(true);
  };

  const openRateHistoryModal = (emp: Employee) => {
    setSelectedRateEmp(emp);
    setModalNewRate(emp.hourlyRate ? emp.hourlyRate + 1000 : 18000);
    setModalEffectiveDate(getTodayDateStr());
    setModalRateNotes('Aumento salarial');
  };

  const handleAddRateToHistory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRateEmp || modalNewRate <= 0 || !modalEffectiveDate) return;

    const currentHistory = selectedRateEmp.rateHistory && selectedRateEmp.rateHistory.length > 0
      ? [...selectedRateEmp.rateHistory]
      : [
          {
            effectiveDate: selectedRateEmp.startDate || '2024-01-01',
            rate: selectedRateEmp.hourlyRate || modalNewRate,
            notes: 'Tarifa inicial'
          }
        ];

    // Check if entry on this exact date already exists
    const idx = currentHistory.findIndex(h => h.effectiveDate === modalEffectiveDate);
    if (idx >= 0) {
      currentHistory[idx] = {
        ...currentHistory[idx],
        rate: modalNewRate,
        notes: modalRateNotes.trim() || currentHistory[idx].notes || 'Tarifa actualizada'
      };
    } else {
      currentHistory.push({
        effectiveDate: modalEffectiveDate,
        rate: modalNewRate,
        notes: modalRateNotes.trim() || 'Aumento salarial'
      });
    }

    currentHistory.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

    // Calculate current rate as of today
    const currentRateToday = getEmployeeRateForDate(
      { ...selectedRateEmp, rateHistory: currentHistory },
      getTodayDateStr()
    );

    const updatedEmployee: Employee = {
      ...selectedRateEmp,
      hourlyRate: currentRateToday,
      rateHistory: currentHistory
    };

    onUpdateEmployee(updatedEmployee);
    setSelectedRateEmp(updatedEmployee);
    showToast(`Aumento guardado: ₲ ${modalNewRate.toLocaleString('es-PY')}/h vigente desde el ${formatDateDisplay(modalEffectiveDate)}.`);
  };

  const handleDeleteRateFromHistory = (indexToDelete: number) => {
    if (!selectedRateEmp || !selectedRateEmp.rateHistory) return;
    if (selectedRateEmp.rateHistory.length <= 1) {
      alert('Debe existir al menos una tarifa registrada para el empleado.');
      return;
    }
    const updatedHistory = selectedRateEmp.rateHistory.filter((_, idx) => idx !== indexToDelete);
    updatedHistory.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

    const currentRateToday = getEmployeeRateForDate(
      { ...selectedRateEmp, rateHistory: updatedHistory },
      getTodayDateStr()
    );

    const updatedEmployee: Employee = {
      ...selectedRateEmp,
      hourlyRate: currentRateToday,
      rateHistory: updatedHistory
    };

    onUpdateEmployee(updatedEmployee);
    setSelectedRateEmp(updatedEmployee);
    showToast('Tarifa eliminada del historial.');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsedRate = Number(hourlyRate) || 0;
    const effectiveDateToUse = rateEffectiveDate || startDate || getTodayDateStr();
    let history = [...formRateHistory];

    if (!editingEmp) {
      // Nuevo empleado: guardar únicamente la tarifa inicial ingresada (sin duplicar 18.000)
      history = parsedRate > 0
        ? [
            {
              effectiveDate: effectiveDateToUse,
              rate: parsedRate,
              notes: rateChangeReason.trim() || 'Tarifa inicial'
            }
          ]
        : [];
    } else if (parsedRate > 0) {
      const rateAtEffectiveDate = getEmployeeRateForDate(
        { ...editingEmp, rateHistory: history },
        effectiveDateToUse
      );
      const matchIdx = history.findIndex(h => h.effectiveDate === effectiveDateToUse);
      const hasReason = rateChangeReason.trim().length > 0;

      if (history.length === 0) {
        history.push({
          effectiveDate: startDate || effectiveDateToUse,
          rate: parsedRate,
          notes: rateChangeReason.trim() || 'Tarifa inicial'
        });
      } else if (matchIdx >= 0) {
        if (history[matchIdx].rate !== parsedRate || hasReason) {
          history[matchIdx] = {
            ...history[matchIdx],
            rate: parsedRate,
            notes: rateChangeReason.trim() || history[matchIdx].notes || 'Tarifa actualizada'
          };
        }
      } else if (parsedRate !== rateAtEffectiveDate || hasReason) {
        history.push({
          effectiveDate: effectiveDateToUse,
          rate: parsedRate,
          notes: rateChangeReason.trim() || 'Tarifa / Aumento'
        });
      }
    }

    history.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

    // Calculate current rate as of today
    const currentRateToday = getEmployeeRateForDate(
      { hourlyRate: parsedRate, rateHistory: history } as Employee,
      getTodayDateStr()
    );

    const finalLicense = formLicenseKey.trim().toUpperCase() || generateLicenseKey(name.trim());

    if (editingEmp) {
      onUpdateEmployee({
        ...editingEmp,
        code: empCode.trim() || undefined,
        name: name.trim(),
        role: role.trim() || 'Empleado',
        hourlyRate: currentRateToday,
        rateHistory: history,
        monthlyBaseSalary: monthlyBaseSalary && monthlyBaseSalary > 0 ? Number(monthlyBaseSalary) : undefined,
        normalHoursPerDay: normalHoursPerDay && normalHoursPerDay > 0 ? Number(normalHoursPerDay) : undefined,
        overtimeBonusRate: overtimeBonusRate && overtimeBonusRate > 0 ? Number(overtimeBonusRate) : undefined,
        paymentFrequency,
        defaultEntry1,
        defaultExit1,
        defaultEntry2,
        defaultExit2,
        phone: phone.trim(),
        ci: ci.trim() || undefined,
        color,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        exitReason: exitReason.trim() || undefined,
        annualVacationDays: Math.max(0, Number(annualVacationDays) || 12),
        active: isActiveStatus,
        licenseKey: finalLicense,
        licenseActive: editingEmp.licenseActive !== false,
        deviceLinked: editingEmp.deviceLinked,
        deviceLinkedAt: editingEmp.deviceLinkedAt
      });
      showToast(`Empleado ${name.trim()} actualizado correctamente.`);
    } else {
      onAddEmployee({
        code: empCode.trim() || undefined,
        name: name.trim(),
        role: role.trim() || 'Empleado',
        hourlyRate: currentRateToday,
        rateHistory: history,
        monthlyBaseSalary: monthlyBaseSalary && monthlyBaseSalary > 0 ? Number(monthlyBaseSalary) : undefined,
        normalHoursPerDay: normalHoursPerDay && normalHoursPerDay > 0 ? Number(normalHoursPerDay) : undefined,
        overtimeBonusRate: overtimeBonusRate && overtimeBonusRate > 0 ? Number(overtimeBonusRate) : undefined,
        paymentFrequency,
        defaultEntry1,
        defaultExit1,
        defaultEntry2,
        defaultExit2,
        phone: phone.trim(),
        ci: ci.trim() || undefined,
        active: isActiveStatus,
        color,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        exitReason: exitReason.trim() || undefined,
        annualVacationDays: Math.max(0, Number(annualVacationDays) || 12),
        licenseKey: finalLicense,
        licenseActive: true,
        deviceLinked: false
      });
      showToast(`Empleado ${name.trim()} agregado con éxito.`);
    }
    setShowModal(false);
  };

  // Open modal to deactivate employee and move to Ex Empleados
  const openDeactivateModal = (emp: Employee) => {
    setDeactivatingEmp(emp);
    setDeactivateEndDate(emp.endDate || getTodayDateStr());
    setDeactivateReason(emp.exitReason || '');
  };

  const handleConfirmDeactivate = () => {
    if (!deactivatingEmp) return;
    onUpdateEmployee({
      ...deactivatingEmp,
      active: false,
      endDate: deactivateEndDate || getTodayDateStr(),
      exitReason: deactivateReason.trim() || undefined
    });
    showToast(`${deactivatingEmp.name} fue trasladado a la pestaña Ex Empleados.`);
    setDeactivatingEmp(null);
  };

  const toggleActive = (emp: Employee) => {
    if (emp.active) {
      openDeactivateModal(emp);
    } else {
      onUpdateEmployee({ ...emp, active: true });
      showToast(`${emp.name} fue reactivado en el equipo.`);
    }
  };

  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.tagName === 'INPUT') {
      const formEl = e.currentTarget;
      const allElements = Array.from(formEl.querySelectorAll('input, button[type="submit"]'));
      const inputs = allElements.filter((el): el is HTMLElement => 
        el instanceof HTMLElement && !el.hasAttribute('disabled')
      );
      const index = inputs.indexOf(e.target);
      if (index >= 0 && index < inputs.length - 1) {
        e.preventDefault();
        const next = inputs[index + 1];
        next.focus();
        if (next instanceof HTMLInputElement && next.type !== 'time') {
          next.select();
        }
      }
    }
  };

  const activeEmployees = employees.filter(e => e.active);
  const activeVacations = vacations.filter(v => activeEmployees.some(e => e.id === v.employeeId));
  const pendingVacationsCount = activeVacations.filter(v => v.status === 'pendiente').length;

  const handleOpenVacationsModal = () => {
    if (!vacEmpId && activeEmployees.length > 0) {
      setVacEmpId(activeEmployees[0].id);
    }
    setShowVacationsModal(true);
  };

  const handleAddManualVacation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateVacations || !vacEmpId || !vacStartDate || !vacEndDate) return;
    const s = new Date(vacStartDate + 'T00:00:00');
    const end = new Date(vacEndDate + 'T00:00:00');
    const diff = Math.round((end.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    const daysCount = Math.max(1, diff);
    const newEntry: VacationEntry = {
      id: `vac-${Date.now()}`,
      employeeId: vacEmpId,
      startDate: vacStartDate,
      endDate: vacEndDate,
      daysCount,
      status: 'aprobada',
      notes: vacNotes.trim() || 'Asignadas desde administración',
      createdAt: new Date().toISOString()
    };
    onUpdateVacations([newEntry, ...vacations]);
    setVacNotes('');
    showToast(`Vacaciones aprobadas registradas (${daysCount} días).`);
  };

  const handleChangeVacationStatus = (vacId: string, status: 'aprobada' | 'rechazada') => {
    if (!onUpdateVacations) return;
    onUpdateVacations(vacations.map(v => v.id === vacId ? { ...v, status } : v));
    showToast(status === 'aprobada' ? 'Solicitud de vacaciones aprobada.' : 'Solicitud de vacaciones rechazada.');
  };

  const handleDeleteVacation = (vacId: string) => {
    if (!onUpdateVacations) return;
    onUpdateVacations(vacations.filter(v => v.id !== vacId));
    showToast('Registro de vacaciones eliminado.');
  };

  const normalizeText = (val: string) =>
    val.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const normalizedQuery = normalizeText(searchQuery);
  const filteredEmployees = employees.filter(emp => {
    if (!emp.active) return false;
    if (!normalizedQuery) return true;
    const matchName = normalizeText(emp.name).includes(normalizedQuery);
    const matchCode = emp.code ? normalizeText(emp.code).includes(normalizedQuery) : false;
    return matchName || matchCode;
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 border border-slate-700 animate-in fade-in slide-in-from-bottom-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top action bar - Fixed sticky header */}
      <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md rounded-2xl shadow-sm border border-slate-300 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            <span>Gestión de Empleados ({activeEmployees.length} activos)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tarifas por hora, fechas de inicio y salida, horarios y modalidad de liquidación.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Buscador por nombre */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre..."
              aria-label="Buscar empleado por nombre"
              className="w-full h-9 pl-8 pr-7 bg-white border border-slate-300 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                title="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Botón de Vacaciones y Solicitudes Móviles */}
          <button
            type="button"
            onClick={handleOpenVacationsModal}
            className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-bold rounded-xl transition-colors shrink-0 cursor-pointer border border-blue-200 relative"
            title="Administrar días de vacaciones y solicitudes de empleados"
          >
            <Umbrella className="w-3.5 h-3.5 text-blue-600" />
            <span>Vacaciones</span>
            {pendingVacationsCount > 0 && (
              <span className="px-1.5 py-0.2 bg-blue-600 text-white rounded-full text-[10px] font-black">
                {pendingVacationsCount}
              </span>
            )}
          </button>

          {/* Botón Kiosco Facial Fijo (Celular de Empresa) */}
          <button
            type="button"
            onClick={() => setShowKioskSetupModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold rounded-xl transition-colors shrink-0 cursor-pointer border border-emerald-200"
            title="Configurar y abrir el Kiosco Facial para celular fijo de empresa"
          >
            <ScanFace className="w-3.5 h-3.5 text-emerald-600" />
            <span>Kiosco Facial</span>
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo Empleado</span>
          </button>
        </div>
      </div>

      {/* Employees grid */}
      {filteredEmployees.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-300 p-12 text-center">
          <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4 text-slate-400">
            <Users className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            {activeEmployees.length === 0 ? 'No hay empleados activos' : 'No se encontraron empleados'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1 mb-6">
            {activeEmployees.length === 0
              ? 'Agregue un nuevo empleado con su fecha de comienzo, cargo y tarifa por hora.'
              : `No hay coincidencias para "${searchQuery}".`}
          </p>
          {activeEmployees.length === 0 ? (
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Agregar Primer Empleado</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <span>Limpiar búsqueda</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {filteredEmployees.map((emp, idx) => {
            const isQuincenal = emp.paymentFrequency === 'quincenal';
            const tenure = calculateTenure(emp.startDate, emp.endDate);
            const avatarColor = emp.color && COLORS.includes(emp.color) ? emp.color : COLORS[idx % COLORS.length];
            const hasFace = Boolean(emp.faceDescriptors && emp.faceDescriptors.length > 0);
            const initials = emp.name.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || 'EM';

            return (
              <div
                key={emp.id}
                className="bg-white rounded-xl border border-slate-300 shadow-xs hover:border-slate-400 p-3 flex flex-col justify-between transition-colors"
              >
                <div>
                  {/* Encabezado compacto */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`w-8 h-8 rounded-lg ${avatarColor} text-white font-bold flex items-center justify-center text-xs shrink-0`}>
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 text-[13px] leading-tight truncate">
                          {emp.name}
                        </h3>
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                          {emp.role}
                          {emp.code ? ` · #${emp.code}` : ''}
                          {' · '}
                          {isQuincenal ? '15d' : '30d'}
                        </p>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold text-emerald-700 shrink-0 whitespace-nowrap pt-0.5">
                      Activo
                    </span>
                  </div>

                  {/* Datos principales en filas limpias y compactas */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200 space-y-1.5 text-[11px] leading-tight">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Tarifa</span>
                      <span className="font-bold text-blue-700 tabular-nums whitespace-nowrap">
                        {formatCurrencyWithSymbol(emp.hourlyRate, currency.symbol, currency.code)}/h
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 truncate">
                        Historial{emp.rateHistory && emp.rateHistory.length > 1 ? ` (${emp.rateHistory.length})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => openRateHistoryModal(emp)}
                        className="text-blue-600 hover:text-blue-800 font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0 text-[10px]"
                        title="Ver historial de salarios o registrar un nuevo aumento con fecha de vigencia"
                      >
                        <span>Ver / Aumentar</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>

                    {emp.monthlyBaseSalary && emp.monthlyBaseSalary > 0 && (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Sueldo base</span>
                        <span className="font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatCurrencyWithSymbol(emp.monthlyBaseSalary, currency.symbol, currency.code)}
                        </span>
                      </div>
                    )}

                    {emp.normalHoursPerDay && emp.normalHoursPerDay > 0 && emp.overtimeBonusRate && emp.overtimeBonusRate > 0 && (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Extra (&gt;{emp.normalHoursPerDay}h)</span>
                        <span className="font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                          +{formatCurrencyWithSymbol(emp.overtimeBonusRate, currency.symbol, currency.code)}/h
                        </span>
                      </div>
                    )}

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Turno</span>
                      <span className="font-medium text-slate-700 tabular-nums text-[10px] text-right">
                        {emp.defaultEntry1 || '07:00'}-{emp.defaultExit1 || '11:30'} · {emp.defaultEntry2 || '12:30'}-{emp.defaultExit2 || '17:30'}
                      </span>
                    </div>

                    {emp.startDate && (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Inicio</span>
                        <span className="font-medium text-slate-800 tabular-nums whitespace-nowrap">
                          {formatDateDisplay(emp.startDate)}
                        </span>
                      </div>
                    )}

                    {tenure && (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Antigüedad</span>
                        <span className="font-medium text-slate-700 text-[10px] text-right">
                          {tenure}
                        </span>
                      </div>
                    )}

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Vacaciones</span>
                      <span className="font-medium text-slate-800 tabular-nums whitespace-nowrap">
                        {emp.annualVacationDays ?? 12} días/año
                      </span>
                    </div>

                    {emp.phone && (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-500 shrink-0">Teléfono</span>
                        <span className="font-medium text-slate-800 tabular-nums whitespace-nowrap">
                          {emp.phone}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Accesos móviles y kiosco adaptados a 5 columnas */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-200 space-y-2 text-[11px]">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-500 shrink-0">App Celular</span>
                        <span className="font-mono font-bold text-[10px] text-slate-900 truncate">
                          {emp.licenseKey || 'Sin clave'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 mt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedLicenseEmp(emp)}
                          className="py-1 px-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-[10px] font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Ver Clave de Licencia, QR y enlace para el celular del empleado"
                        >
                          <KeyRound className="w-3 h-3 shrink-0" />
                          <span>Clave / QR</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenMobilePortal?.(emp.licenseKey || '')}
                          className="py-1 px-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md text-[10px] font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          title="Probar directamente el marcador móvil de este empleado en esta PC"
                        >
                          <Smartphone className="w-3 h-3 text-slate-600 shrink-0" />
                          <span>Probar</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {emp.facePhoto && (
                          <img
                            src={emp.facePhoto}
                            alt={emp.name}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-md object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-500 block leading-tight">Kiosco Facial</span>
                          <span className={`text-[10px] font-semibold truncate block ${hasFace ? 'text-emerald-700' : 'text-slate-600'}`}>
                            {hasFace ? `Listo (${emp.faceDescriptors!.length})` : 'Sin rostro'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEnrollingFaceEmp(emp)}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                          hasFace
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        <ScanFace className="w-3 h-3 shrink-0" />
                        <span>{hasFace ? 'Actualizar' : 'Registrar'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pie de tarjeta */}
                <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between">
                  <button
                    onClick={() => toggleActive(emp)}
                    className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                    title="Desactivar y mover a la pestaña de Ex Empleados"
                  >
                    Desactivar
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(emp)}
                      title="Editar empleado"
                      className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setConfirmAction({
                          title: `¿Eliminar a ${emp.name}?`,
                          message: (
                            <>
                              Se eliminará permanentemente al empleado <strong>{emp.name}</strong> ({emp.role || 'Operario'}).
                            </>
                          ),
                          onConfirm: () => {
                            onDeleteEmployee(emp.id);
                            showToast(`Empleado ${emp.name} eliminado.`);
                            setConfirmAction(null);
                          }
                        });
                      }}
                      title="Eliminar empleado"
                      className="p-1 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Agregar / Editar Empleado */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-300 relative animate-in fade-in zoom-in-95 duration-150">
            {/* Fixed Modal Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-300 flex items-center justify-between bg-white shrink-0">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-600" />
                <span>{editingEmp ? 'Editar Empleado' : 'Nuevo Empleado'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                title="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Código
                  </label>
                  <input
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="Ej. 1"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Carlos Gómez"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Puesto / Cargo
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Ej. Operario de Taller"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Precio por hora ({currency.symbol}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={hourlyRate || ''}
                    onChange={(e) => setHourlyRate(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Fecha de Vigencia de la Tarifa */}
              <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    <span>¿A partir de qué fecha rige este precio por hora?</span>
                  </span>
                  <span className="text-[10px] text-blue-800 font-semibold bg-blue-100 px-2 py-0.5 rounded-full">
                    Historial de tarifas
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Fecha de vigencia (desde qué día):
                    </label>
                    <input
                      type="date"
                      value={rateEffectiveDate}
                      onChange={(e) => {
                        setRateDateManuallyEdited(true);
                        setRateEffectiveDate(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-900 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Motivo o nota (opcional):
                    </label>
                    <input
                      type="text"
                      value={rateChangeReason}
                      onChange={(e) => setRateChangeReason(e.target.value)}
                      placeholder="Ej. Aumento de octubre, ajuste..."
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                {formRateHistory.length > 0 && (
                  <div className="pt-2 border-t border-blue-200/60 text-[11px] text-slate-600">
                    <span className="font-bold text-slate-700 block mb-1">Tarifas ya registradas anteriormente:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {formRateHistory.map((h, i) => (
                        <span key={`${h.effectiveDate}-${i}`} className="inline-flex items-center gap-1.5 bg-white border border-blue-300 px-2 py-0.5 rounded-md font-medium text-slate-800">
                          <span>
                            {formatDateDisplay(h.effectiveDate)}: <strong>{formatCurrencyWithSymbol(h.rate, currency.symbol, currency.code)}</strong> {h.notes ? `(${h.notes})` : ''}
                          </span>
                          {formRateHistory.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmAction({
                                  title: '¿Quitar esta tarifa del historial?',
                                  message: (
                                    <>
                                      Se quitará la tarifa de <strong>{formatCurrencyWithSymbol(h.rate, currency.symbol, currency.code)}</strong> vigente desde <strong>{formatDateDisplay(h.effectiveDate)}</strong>.
                                    </>
                                  ),
                                  onConfirm: () => {
                                    const updated = formRateHistory.filter((_, idx) => idx !== i);
                                    setFormRateHistory(updated);
                                    const nextRate = getEmployeeRateForDate(
                                      { ...(editingEmp || {}), hourlyRate, rateHistory: updated } as Employee,
                                      getTodayDateStr()
                                    );
                                    if (nextRate > 0) setHourlyRate(nextRate);
                                    setConfirmAction(null);
                                  }
                                });
                              }}
                              className="text-slate-400 hover:text-slate-900 cursor-pointer ml-0.5"
                              title="Quitar esta tarifa del historial"
                              aria-label="Quitar esta tarifa del historial"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Frecuencia de Pago Selector (Quincenal vs Mensual) */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                <label className="block text-xs font-bold text-slate-800 mb-2">
                  🗓️ Modalidad de Pago habitual:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentFrequency('quincenal')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      paymentFrequency === 'quincenal'
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>Quincenal (15 días)</span>
                    <span className={`text-[10px] font-normal ${paymentFrequency === 'quincenal' ? 'text-blue-100' : 'text-slate-500'}`}>
                      Se cobra cada 15 días
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentFrequency('mensual')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      paymentFrequency === 'mensual'
                        ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>Mensual (30 días)</span>
                    <span className={`text-[10px] font-normal ${paymentFrequency === 'mensual' ? 'text-blue-100' : 'text-slate-500'}`}>
                      Se cobra a fin de mes
                    </span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-2">
                  En la pestaña de liquidación podrás cambiar y liquidar tanto quincenas de 15 días como meses completos de 30 días para cualquier empleado.
                </p>
              </div>

              {/* Bono Automático de Horas Extra por Empleado */}
              <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-emerald-600" />
                    <span>Bono por Horas Extra (Opcional)</span>
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                    Cálculo automático diario
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Horas normales por día
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      max="24"
                      value={normalHoursPerDay ?? ''}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        setNormalHoursPerDay(isNaN(v) || v <= 0 ? undefined : v);
                      }}
                      placeholder="Ej. 8 o 9 horas"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Bono por cada hora extra ({currency.symbol})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={overtimeBonusRate ?? ''}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        setOvertimeBonusRate(isNaN(v) || v <= 0 ? undefined : v);
                      }}
                      placeholder="Ej. 5000 o 10000"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-emerald-800 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Optional Fixed Monthly Base Salary */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sueldo Mensual Base Fijo (Opcional)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={monthlyBaseSalary ?? ''}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setMonthlyBaseSalary(isNaN(v) ? undefined : v);
                  }}
                  placeholder="Opcional. Si se define, la quincena se calculará proporcional a las horas trabajadas"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Si se deja vacío, el pago se calcula directamente con la tarifa por hora ingresada.
                </span>
              </div>

              {/* Default shift times */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                <span className="block text-xs font-bold text-slate-800 mb-2">
                  ⏰ Turno Estándar Habitual (2 Entradas y 2 Salidas)
                </span>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">1ra Entrada (Mañana)</label>
                    <input
                      type="time"
                      value={defaultEntry1}
                      onChange={(e) => setDefaultEntry1(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">1ra Salida (Mañana)</label>
                    <input
                      type="time"
                      value={defaultExit1}
                      onChange={(e) => setDefaultExit1(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">2da Entrada (Tarde)</label>
                    <input
                      type="time"
                      value={defaultEntry2}
                      onChange={(e) => setDefaultEntry2(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">2da Salida (Tarde)</label>
                    <input
                      type="time"
                      value={defaultExit2}
                      onChange={(e) => setDefaultExit2(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Teléfono (Opcional)
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ej. +595 981 123 456"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    N° de CI (Opcional)
                  </label>
                  <input
                    type="text"
                    value={ci}
                    onChange={(e) => setCi(e.target.value)}
                    placeholder="Ej. 4.567.890"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Días de Vacaciones Anuales
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={annualVacationDays}
                    onChange={(e) => setAnnualVacationDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Fechas de Comienzo y Salida */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 space-y-3">
                <span className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-emerald-600" />
                  <span>Fechas de Empleo en la Empresa:</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Fecha de Comienzo / Ingreso *
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStartDate(val);
                        if (!editingEmp && !rateDateManuallyEdited && val) {
                          setRateEffectiveDate(val);
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Día en que inició a trabajar
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Fecha de Salida (Opcional)
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Si se retiró de la empresa
                    </span>
                  </div>
                </div>

                {endDate && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Motivo de Salida (Opcional)
                    </label>
                    <input
                      type="text"
                      value={exitReason}
                      onChange={(e) => setExitReason(e.target.value)}
                      placeholder="Ej. Renuncia, fin de contrato, mutuo acuerdo"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Color selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Color de etiqueta ({COLORS.length} colores disponibles)
                </label>
                <div className="flex flex-wrap gap-2 p-2.5 bg-slate-50 border border-slate-300 rounded-xl">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      title={`Seleccionar color ${c}`}
                      className={`w-7 h-7 rounded-full ${c} flex items-center justify-center transition-all cursor-pointer ${
                        color === c
                          ? 'ring-2 ring-offset-2 ring-slate-900 scale-110 shadow-sm'
                          : 'opacity-80 hover:opacity-100 hover:scale-105'
                      }`}
                    >
                      {color === c && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clave de Licencia Móvil */}
              <div className="bg-blue-50/70 p-3.5 rounded-xl border border-blue-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-blue-600" />
                    <span>Clave de Licencia (App Celular):</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormLicenseKey(generateLicenseKey(name))}
                    className="text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-white border border-blue-300 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                  >
                    🎲 Generar
                  </button>
                </div>
                <input
                  type="text"
                  value={formLicenseKey}
                  onChange={(e) => setFormLicenseKey(e.target.value.toUpperCase())}
                  placeholder="Ej. LIC-8492-JUAN"
                  className="w-full px-3 py-2 bg-white border border-blue-300 rounded-xl font-mono font-bold text-sm text-blue-900 uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <p className="text-[10px] text-slate-500 leading-tight">
                  El empleado usará esta clave para abrir la App en su celular por primera vez.
                </p>
              </div>

              </div>

              {/* Sticky Modal Footer */}
              <div className="px-5 sm:px-6 py-3.5 border-t border-slate-300 bg-slate-50 flex justify-end space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors cursor-pointer"
                >
                  {editingEmp ? 'Guardar Cambios' : 'Agregar Empleado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Desactivar Empleado y Mover a Ex Empleados */}
      {deactivatingEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-300">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-slate-200 text-slate-800 flex items-center justify-center">
                  <UserX className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">
                  Mover a Ex Empleados
                </h3>
              </div>
              <button
                onClick={() => setDeactivatingEmp(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <p className="text-slate-600">
                Al desactivar a <strong>{deactivatingEmp.name}</strong>, dejará de aparecer en la carga diaria y pasará a la pestaña de <strong>Ex Empleados</strong>.
              </p>
              <div className="p-3 bg-blue-50/70 border border-blue-200/60 rounded-xl text-blue-900 text-[11px]">
                ℹ️ <strong>Importante:</strong> Todas sus planillas mensuales, horas registradas y liquidaciones anteriores se guardan intactas y podrán consultarse en la pestaña <strong>Ex Empleados</strong> en cualquier momento.
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha de Salida de la Empresa *
                </label>
                <input
                  type="date"
                  value={deactivateEndDate}
                  onChange={(e) => setDeactivateEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Motivo de Salida (Opcional)
                </label>
                <input
                  type="text"
                  value={deactivateReason}
                  onChange={(e) => setDeactivateReason(e.target.value)}
                  placeholder="Ej. Renuncia voluntaria, fin de contrato, jubilación..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-300">
                <button
                  type="button"
                  onClick={() => setDeactivatingEmp(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeactivate}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Confirmar y Mover a Ex Empleados
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Historial de Tarifas y Aumentos Salariales */}
      {selectedRateEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-5 border-b border-slate-300 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white text-base shadow-sm"
                  style={{ backgroundColor: selectedRateEmp.color }}
                >
                  {selectedRateEmp.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-base">
                      {selectedRateEmp.name}
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      {selectedRateEmp.role}
                    </span>
                  </div>
                  <p className="text-xs text-blue-600 font-medium flex items-center gap-1 mt-0.5">
                    <History className="w-3.5 h-3.5" />
                    Historial de Tarifas con Fechas de Vigencia
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedRateEmp(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Explicación amigable */}
              <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3.5 text-xs text-emerald-950 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>Cálculo Histórico Retroactivo Protegido</span>
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-800">
                  Los aumentos o cambios de tarifa se aplican <strong>únicamente a partir del día fijado</strong>. Todos los días o meses anteriores (como septiembre en tu ejemplo) conservan su tarifa original y no se modifican ni se recalculan con el nuevo precio.
                </p>
              </div>

              {/* Lista de Tarifas Históricas */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Cronología de Tarifas Registradas
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Tarifa actual: <strong className="text-blue-700">{formatCurrencyWithSymbol(getEmployeeRateForDate(selectedRateEmp, getTodayDateStr()))}/h</strong>
                  </span>
                </div>

                <div className="border border-slate-300 rounded-xl divide-y divide-slate-300 overflow-hidden bg-slate-50/40">
                  {(() => {
                    const history = selectedRateEmp.rateHistory && selectedRateEmp.rateHistory.length > 0
                      ? [...selectedRateEmp.rateHistory].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))
                      : [{ effectiveDate: selectedRateEmp.startDate || '2024-01-01', rate: selectedRateEmp.hourlyRate || 0, notes: 'Tarifa inicial' }];
                    
                    const todayStr = getTodayDateStr();
                    // Find active entry index for today (last entry with effectiveDate <= today)
                    let activeIndex = -1;
                    for (let i = history.length - 1; i >= 0; i--) {
                      if (history[i].effectiveDate <= todayStr) {
                        activeIndex = i;
                        break;
                      }
                    }
                    if (activeIndex === -1 && history.length > 0) activeIndex = 0;

                    return history.map((entry, idx) => {
                      const isActiveToday = idx === activeIndex;
                      const isFuture = entry.effectiveDate > todayStr;

                      return (
                        <div
                          key={`${entry.effectiveDate}-${idx}`}
                          className={`p-3 flex items-center justify-between text-xs transition-colors ${
                            isActiveToday ? 'bg-blue-50/70 font-medium' : 'hover:bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold ${
                              isActiveToday 
                                ? 'bg-blue-600 text-white' 
                                : isFuture 
                                  ? 'bg-slate-200 text-slate-700' 
                                  : 'bg-slate-200 text-slate-600'
                            }`}>
                              {idx + 1}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">
                                  {formatCurrencyWithSymbol(entry.rate)} / hora
                                </span>
                                {isActiveToday && (
                                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-full">
                                    Vigente Hoy
                                  </span>
                                )}
                                {isFuture && (
                                  <span className="px-2 py-0.5 bg-slate-200 text-slate-800 text-[10px] font-bold rounded-full">
                                    Programado a futuro
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                                <span className="flex items-center gap-1 font-semibold text-slate-700">
                                  <Calendar className="w-3 h-3 text-slate-400" />
                                  Vigente desde: {formatDateDisplay(entry.effectiveDate)}
                                </span>
                                {entry.notes && (
                                  <span className="text-slate-500">
                                    • {entry.notes}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {history.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmAction({
                                    title: '¿Eliminar registro de tarifa?',
                                    message: (
                                      <>
                                        Se eliminará la tarifa de <strong>{formatCurrencyWithSymbol(entry.rate, currency.symbol, currency.code)}</strong> vigente desde <strong>{formatDateDisplay(entry.effectiveDate)}</strong>.
                                      </>
                                    ),
                                    onConfirm: () => {
                                      handleDeleteRateFromHistory(idx);
                                      setConfirmAction(null);
                                    }
                                  });
                                }}
                                title="Eliminar registro de tarifa"
                                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Formulario para registrar nuevo aumento */}
              <form onSubmit={handleAddRateToHistory} className="border border-blue-200 rounded-xl p-4 bg-slate-50 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-blue-900">
                    <ArrowUpRight className="w-4 h-4 text-blue-600" />
                    <span>Registrar Nuevo Aumento o Modificación de Tarifa</span>
                  </div>
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded-md">
                    Nuevo precio
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Fecha desde la cual sube *
                    </label>
                    <input
                      type="date"
                      required
                      value={modalEffectiveDate}
                      onChange={(e) => setModalEffectiveDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Antes de esta fecha se mantendrá el salario anterior
                    </p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nueva Tarifa por Hora (₲) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-xs font-bold text-slate-500">₲</span>
                      <input
                        type="number"
                        required
                        min="0"
                        step="any"
                        value={modalNewRate || ''}
                        onChange={(e) => setModalNewRate(e.target.value === '' ? 0 : Number(e.target.value))}
                        className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        placeholder="Ej. 25000"
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Tarifa horaria aplicable
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Motivo o Detalle (Opcional)
                  </label>
                  <input
                    type="text"
                    value={modalRateNotes}
                    onChange={(e) => setModalRateNotes(e.target.value)}
                    placeholder="Ej. Aumento de octubre, ajuste por desempeño, cambio de categoría..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                    Guardar y Aplicar desde Fecha
                  </button>
                </div>
              </form>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-300 bg-slate-50/50 flex justify-end rounded-b-2xl">
              <button
                type="button"
                onClick={() => setSelectedRateEmp(null)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CLAVE DE LICENCIA Y ACCESO CELULAR */}
      {selectedLicenseEmp && (
        <EmployeeLicenseModal
          employee={selectedLicenseEmp}
          onUpdateEmployee={(updated) => {
            onUpdateEmployee(updated);
            setSelectedLicenseEmp(updated);
          }}
          onClose={() => setSelectedLicenseEmp(null)}
          onOpenMobilePortal={(key) => {
            setSelectedLicenseEmp(null);
            if (onOpenMobilePortal) {
              onOpenMobilePortal(key);
            }
          }}
        />
      )}

      {/* MODAL DE REGISTRO FACIAL PARA KIOSCO */}
      {enrollingFaceEmp && (
        <FaceEnrollModal
          employee={enrollingFaceEmp}
          onSaveEmployee={(updated) => {
            onUpdateEmployee(updated);
            showToast(
              updated.faceDescriptors && updated.faceDescriptors.length > 0
                ? `Rostro facial de ${updated.name} guardado.`
                : `Registro facial de ${updated.name} borrado.`
            );
          }}
          onClose={() => setEnrollingFaceEmp(null)}
        />
      )}

      {/* MODAL CONFIGURAR Y ABRIR KIOSCO FACIAL FIJO */}
      {showKioskSetupModal && (
        <KioskSetupModal
          employees={employees}
          onClose={() => setShowKioskSetupModal(false)}
          onOpenKioskNow={() => {
            setShowKioskSetupModal(false);
            if (onOpenFaceKiosk) {
              onOpenFaceKiosk();
            }
          }}
        />
      )}

      {/* MODAL DE GESTIÓN DE VACACIONES */}
      {showVacationsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-300 animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Umbrella className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Gestión de Vacaciones y Solicitudes
                  </h3>
                  <p className="text-xs text-slate-500">
                    Apruebe solicitudes enviadas desde la App Celular o registre días otorgados
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVacationsModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
              {/* Formulario para asignar vacaciones manualmente */}
              <form onSubmit={handleAddManualVacation} className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-3">
                <p className="font-bold text-blue-950 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-blue-600" />
                  <span>Registrar Vacaciones Directamente</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Empleado:</label>
                    <select
                      value={vacEmpId}
                      onChange={(e) => setVacEmpId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                      required
                    >
                      {activeEmployees.map(e => (
                        <option key={e.id} value={e.id}>{e.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Desde:</label>
                    <input
                      type="date"
                      value={vacStartDate}
                      onChange={(e) => setVacStartDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Hasta:</label>
                    <input
                      type="date"
                      value={vacEndDate}
                      onChange={(e) => setVacEndDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                      required
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={vacNotes}
                    onChange={(e) => setVacNotes(e.target.value)}
                    placeholder="Observación o motivo (opcional)..."
                    className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg cursor-pointer shrink-0"
                  >
                    Guardar Vacaciones
                  </button>
                </div>
              </form>

              {/* Listado de solicitudes y registros */}
              <div className="space-y-2.5">
                <h4 className="font-bold uppercase tracking-wider text-slate-600 text-[11px]">
                  Historial y Solicitudes ({activeVacations.length})
                </h4>
                {activeVacations.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500">
                    No hay solicitudes ni vacaciones registradas todavía.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeVacations.map(vac => {
                      const emp = activeEmployees.find(e => e.id === vac.employeeId);
                      return (
                        <div
                          key={vac.id}
                          className="p-3 bg-white border border-slate-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs"
                        >
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900">{emp?.name || 'Empleado'}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                vac.status === 'aprobada'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : vac.status === 'rechazada'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-blue-100 text-blue-800'
                              }`}>
                                {vac.status}
                              </span>
                              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                                {vac.daysCount} {vac.daysCount === 1 ? 'día' : 'días'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-1">
                              📅 Del <strong>{formatDateDisplay(vac.startDate)}</strong> al <strong>{formatDateDisplay(vac.endDate)}</strong>
                              {vac.notes ? ` · "${vac.notes}"` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {vac.status !== 'aprobada' && (
                              <button
                                type="button"
                                onClick={() => handleChangeVacationStatus(vac.id, 'aprobada')}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                              >
                                Aprobar
                              </button>
                            )}
                            {vac.status !== 'rechazada' && (
                              <button
                                type="button"
                                onClick={() => handleChangeVacationStatus(vac.id, 'rechazada')}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg font-bold text-[11px] cursor-pointer"
                              >
                                Rechazar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  title: '¿Eliminar registro de vacaciones?',
                                  message: (
                                    <>
                                      Se eliminará el registro de vacaciones del <strong>{formatDateDisplay(vac.startDate)}</strong> al <strong>{formatDateDisplay(vac.endDate)}</strong>.
                                    </>
                                  ),
                                  onConfirm: () => {
                                    handleDeleteVacation(vac.id);
                                    setConfirmAction(null);
                                  }
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-300 bg-slate-50/50 flex justify-end rounded-b-2xl">
              <button
                type="button"
                onClick={() => setShowVacationsModal(false)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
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
