import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import {
  Employee,
  DailyTimeRecord,
  IntermediateExit,
  DailyProductDeduction,
  CurrencyConfig,
  PunchLocation
} from '../types';
import {
  calculateDailyTotalHours,
  calculateIntermediateExitsHours,
  calculateDailyProductDeductionsTotal,
  formatCurrencyWithSymbol,
  formatHoursReadable,
  formatDateFriendlySpanish,
  formatDateDisplay,
  getTodayDateStr
} from '../utils/timeUtils';
import {
  Calendar as CalendarIcon,
  Trash2,
  AlertCircle,
  Save,
  CheckCircle2,
  Sparkles,
  Plus,
  Search,
  LogOut,
  Camera,
  MapPin,
  Edit3,
  X
} from 'lucide-react';
import { PunchPhotoModal } from './PunchPhotoModal';
import { PunchLocationModal } from './PunchLocationModal';
import { ConfirmDialog } from './ConfirmDialog';

interface DailyEntryViewProps {
  dateStr: string;
  setDateStr: (date: string) => void;
  employees: Employee[];
  records: DailyTimeRecord[];
  onUpdateRecord: (updatedRecord: DailyTimeRecord) => void;
  onFillAllDefault?: () => void;
  currency?: CurrencyConfig;
}

type EntryMode = 'horas' | 'productos';

interface StagedEntryRow {
  id: string;
  dateStr: string; // YYYY-MM-DD
  mode: EntryMode;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  // Horas fields
  entry1: string;
  exit1: string;
  entry2: string;
  exit2: string;
  intermediateExits: IntermediateExit[];
  isAbsent: boolean;
  notes: string;
  totalHours: number;
  // Productos fields
  productDescription: string;
  productAmount: number;
}

const STAGED_STORAGE_KEY = 'control_horas_daily_staged_rows';

const DATE_DIGIT_POSITIONS = [0, 1, 3, 4, 6, 7, 8, 9] as const;

function parseDdMmYyyyToIso(input: string): string | null {
  const cleaned = input.trim().replace(/[-.]/g, '/');
  const match = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getNextIsoDate(isoDate: string): string {
  const d = new Date(isoDate + 'T00:00:00');
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const DailyEntryView: React.FC<DailyEntryViewProps> = ({
  dateStr,
  setDateStr,
  employees,
  records,
  onUpdateRecord,
  onFillAllDefault,
  currency = { symbol: '₲', code: 'PYG' }
}) => {
  const activeEmployees = useMemo(() => employees.filter((e) => e.active), [employees]);

  // Compute display code for every active employee ("1", "2", ... unless custom code set)
  const getEmpCode = useCallback(
    (emp: Employee) => {
      if (emp.code && emp.code.trim()) return emp.code.trim();
      const idx = activeEmployees.findIndex((e) => e.id === emp.id);
      return idx >= 0 ? String(idx + 1) : '';
    },
    [activeEmployees]
  );

  // Selected employee & code input
  const [selectedEmpId, setSelectedEmpId] = useState<string>(() => activeEmployees[0]?.id || '');
  const [codeInput, setCodeInput] = useState<string>(() => {
    const first = activeEmployees[0];
    return first ? first.code?.trim() || '1' : '';
  });

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: React.ReactNode;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    if (!selectedEmpId && activeEmployees.length > 0) {
      setSelectedEmpId(activeEmployees[0].id);
      setCodeInput(getEmpCode(activeEmployees[0]));
    } else if (
      selectedEmpId &&
      activeEmployees.length > 0 &&
      !activeEmployees.some((e) => e.id === selectedEmpId)
    ) {
      setSelectedEmpId(activeEmployees[0].id);
      setCodeInput(getEmpCode(activeEmployees[0]));
    }
  }, [activeEmployees, selectedEmpId, getEmpCode]);

  const selectedEmployee = useMemo(
    () => activeEmployees.find((e) => e.id === selectedEmpId) || activeEmployees[0] || null,
    [activeEmployees, selectedEmpId]
  );

  // Date display DD/MM/YYYY synced with dateStr (always keeps fixed "/" dividers)
  const [dateDisplayInput, setDateDisplayInput] = useState<string>(() => formatDateDisplay(dateStr));
  const pendingDateCaretRef = useRef<number | null>(null);

  useEffect(() => {
    setDateDisplayInput(formatDateDisplay(dateStr));
  }, [dateStr]);

  useLayoutEffect(() => {
    if (pendingDateCaretRef.current !== null && dateInputRef.current) {
      const pos = pendingDateCaretRef.current;
      pendingDateCaretRef.current = null;
      dateInputRef.current.setSelectionRange(pos, pos);
    }
  }, [dateDisplayInput]);

  // Mode toggle: Horas vs Productos
  const [entryMode, setEntryMode] = useState<EntryMode>('horas');

  // Draft input values for the current entry bar
  const [draftEntry1, setDraftEntry1] = useState<string>('');
  const [draftExit1, setDraftExit1] = useState<string>('');
  const [draftEntry2, setDraftEntry2] = useState<string>('');
  const [draftExit2, setDraftExit2] = useState<string>('');
  const [draftExits, setDraftExits] = useState<IntermediateExit[]>([]);
  const [showIntermediateEditor, setShowIntermediateEditor] = useState<boolean>(false);
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [draftProductDesc, setDraftProductDesc] = useState<string>('');
  const [draftProductAmt, setDraftProductAmt] = useState<string>('');
  const [editingStagedId, setEditingStagedId] = useState<string | null>(null);

  // Staging table rows ("Planilla de Horas en la tabla antes de guardar con F9")
  const [stagedRows, setStagedRows] = useState<StagedEntryRow[]>(() => {
    try {
      const saved = localStorage.getItem(STAGED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore invalid local storage
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STAGED_STORAGE_KEY, JSON.stringify(stagedRows));
    } catch {
      // Ignore quota errors
    }
  }, [stagedRows]);

  // Modals: F5 Search Employee, F7 Confirm Absent, Photo, Map
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchHighlightIdx, setSearchHighlightIdx] = useState<number>(0);

  const [absentConfirmEmp, setAbsentConfirmEmp] = useState<Employee | null>(null);
  const [showF9SaveConfirm, setShowF9SaveConfirm] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);

  const [photoModalData, setPhotoModalData] = useState<{
    photoUrl: string;
    employeeName: string;
    punchLabel: string;
    timeStr: string;
    dateStr: string;
  } | null>(null);

  const [locationModalData, setLocationModalData] = useState<{
    location: PunchLocation;
    employeeName: string;
    punchLabel: string;
    timeStr: string;
    dateStr: string;
    photoUrl?: string;
  } | null>(null);

  // Refs for keyboard focus flow
  const dateInputRef = useRef<HTMLInputElement>(null);
  const modeSelectRef = useRef<HTMLSelectElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const employeeSelectRef = useRef<HTMLSelectElement>(null);
  const entry1Ref = useRef<HTMLInputElement>(null);
  const exit1Ref = useRef<HTMLInputElement>(null);
  const entry2Ref = useRef<HTMLInputElement>(null);
  const exit2Ref = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLInputElement>(null);
  const prodDescRef = useRef<HTMLInputElement>(null);
  const prodAmtRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMsg({ text, type });
    window.setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  const focusField = useCallback((ref: React.RefObject<HTMLElement | null>) => {
    window.setTimeout(() => {
      const el = ref.current;
      if (el) {
        el.focus();
        if (el instanceof HTMLInputElement && el.type !== 'time' && el.type !== 'date') {
          el.select();
        }
      }
    }, 35);
  }, []);

  // Always auto-focus the first input (Fecha) whenever entering this tab
  useEffect(() => {
    focusField(dateInputRef);
  }, [focusField]);

  const selectEmployee = useCallback(
    (emp: Employee) => {
      setSelectedEmpId(emp.id);
      setCodeInput(getEmpCode(emp));
    },
    [getEmpCode]
  );

  // Date helpers
  const commitDateInput = useCallback(
    (raw: string) => {
      const parsed = parseDdMmYyyyToIso(raw);
      if (parsed) {
        setDateStr(parsed);
        setDateDisplayInput(formatDateDisplay(parsed));
        return parsed;
      }
      setDateDisplayInput(formatDateDisplay(dateStr));
      return dateStr;
    },
    [dateStr, setDateStr]
  );

  const resolveActiveDateStr = useCallback(() => {
    const parsed = parseDdMmYyyyToIso(dateDisplayInput);
    if (parsed) {
      if (parsed !== dateStr) setDateStr(parsed);
      return parsed;
    }
    return dateStr;
  }, [dateDisplayInput, dateStr, setDateStr]);

  // Masked fixed-slash DD/MM/AAAA key handler (user only edits numeric slots)
  const handleMaskedDateKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;

    if (e.key === 'Enter') {
      e.preventDefault();
      const parsed = parseDdMmYyyyToIso(dateDisplayInput);
      if (parsed) {
        setDateStr(parsed);
        setDateDisplayInput(formatDateDisplay(parsed));
        focusField(modeSelectRef);
      } else {
        showToast('Fecha inválida. Completa DD/MM/AAAA (ej: 30/11/2026).', 'error');
        focusField(dateInputRef);
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Tab', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(e.key)) {
      return;
    }

    // Ignore F-keys here so global listener handles F5-F9
    if (/^F\d+$/.test(e.key)) return;

    e.preventDefault();

    const chars = (dateDisplayInput.length === 10 ? dateDisplayInput : '__/__/____').split('');
    chars[2] = '/';
    chars[5] = '/';

    const applyDateMaskUpdate = (nextValue: string, nextCaret: number) => {
      if (nextValue === dateDisplayInput) {
        pendingDateCaretRef.current = null;
        el.setSelectionRange(nextCaret, nextCaret);
      } else {
        pendingDateCaretRef.current = nextCaret;
        setDateDisplayInput(nextValue);
      }
    };

    if (/^\d$/.test(e.key)) {
      const targetPos =
        end - start >= 10
          ? 0
          : DATE_DIGIT_POSITIONS.find((p) => p >= start);
      if (targetPos === undefined) return;
      chars[targetPos] = e.key;
      const nextValue = chars.join('');
      const idxInSlots = DATE_DIGIT_POSITIONS.indexOf(targetPos);
      const nextCaret =
        idxInSlots >= 0 && idxInSlots + 1 < DATE_DIGIT_POSITIONS.length
          ? DATE_DIGIT_POSITIONS[idxInSlots + 1]
          : 10;
      applyDateMaskUpdate(nextValue, nextCaret);

      // Sync dateStr live once a valid full date is formed
      const maybeValid = parseDdMmYyyyToIso(nextValue);
      if (maybeValid) {
        setDateStr(maybeValid);
      }
      return;
    }

    if (e.key === '/') {
      const nextCaret = start < 3 ? 3 : start < 6 ? 6 : start;
      el.setSelectionRange(nextCaret, nextCaret);
      return;
    }

    if (e.key === 'Backspace') {
      if (end - start >= 10) {
        applyDateMaskUpdate('__/__/____', 0);
        return;
      }
      const prevSlot = [...DATE_DIGIT_POSITIONS].reverse().find((p) => p < start);
      if (prevSlot === undefined) return;
      chars[prevSlot] = '_';
      applyDateMaskUpdate(chars.join(''), prevSlot);
      return;
    }

    if (e.key === 'Delete') {
      const currSlot = DATE_DIGIT_POSITIONS.find((p) => p >= start);
      if (currSlot === undefined) return;
      chars[currSlot] = '_';
      applyDateMaskUpdate(chars.join(''), currSlot);
    }
  };

  const handleMaskedDatePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 8);
    if (!digits) return;
    const padded = digits.padEnd(8, '_');
    const formatted = `${padded.slice(0, 2)}/${padded.slice(2, 4)}/${padded.slice(4, 8)}`;
    pendingDateCaretRef.current = Math.min(10, digits.length >= 4 ? digits.length + 2 : digits.length >= 2 ? digits.length + 1 : digits.length);
    setDateDisplayInput(formatted);
    const maybeValid = parseDdMmYyyyToIso(formatted);
    if (maybeValid) setDateStr(maybeValid);
  };

  // Clear current draft entry bar
  const resetDraftFields = useCallback((keepExitsClosed = true) => {
    setDraftEntry1('');
    setDraftExit1('');
    setDraftEntry2('');
    setDraftExit2('');
    setDraftExits([]);
    if (keepExitsClosed) setShowIntermediateEditor(false);
    setDraftNotes('');
    setDraftProductDesc('');
    setDraftProductAmt('');
    setEditingStagedId(null);
  }, []);

  // Resolve employee from typed code
  const findEmployeeByCode = useCallback(
    (rawCode: string): Employee | null => {
      const normalized = rawCode.trim().toLowerCase();
      if (!normalized) return null;
      const byExactCode = activeEmployees.find(
        (e) => getEmpCode(e).toLowerCase() === normalized
      );
      if (byExactCode) return byExactCode;
      // Fallback: try numeric index match (e.g. "01" -> "1")
      const num = parseInt(normalized, 10);
      if (!isNaN(num) && num >= 1 && num <= activeEmployees.length) {
        return activeEmployees[num - 1];
      }
      return null;
    },
    [activeEmployees, getEmpCode]
  );

  const handleCodeChange = (val: string) => {
    setCodeInput(val);
    const matched = findEmployeeByCode(val);
    if (matched) {
      setSelectedEmpId(matched.id);
    }
  };

  // Add current draft row into the staging Planilla de Horas table
  const handleAddDraftToTable = useCallback(() => {
    if (!selectedEmployee) {
      showToast('Selecciona un empleado antes de agregar a la tabla.', 'error');
      return;
    }

    const activeDate = resolveActiveDateStr();
    const empCode = getEmpCode(selectedEmployee);

    if (entryMode === 'productos') {
      const desc = draftProductDesc.trim();
      const amt = Number(draftProductAmt) || 0;
      if (!desc || amt <= 0) {
        showToast('Ingresa la descripción del producto y un monto mayor a 0.', 'error');
        focusField(!desc ? prodDescRef : prodAmtRef);
        return;
      }

      const row: StagedEntryRow = {
        id: editingStagedId || `staged-prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dateStr: activeDate,
        mode: 'productos',
        employeeId: selectedEmployee.id,
        employeeCode: empCode,
        employeeName: selectedEmployee.name,
        entry1: '',
        exit1: '',
        entry2: '',
        exit2: '',
        intermediateExits: [],
        isAbsent: false,
        notes: '',
        totalHours: 0,
        productDescription: desc,
        productAmount: amt
      };

      const wasEditing = Boolean(editingStagedId);
      setStagedRows((prev) =>
        editingStagedId ? prev.map((r) => (r.id === editingStagedId ? row : r)) : [...prev, row]
      );
      resetDraftFields();
      if (!wasEditing) {
        const nextDay = getNextIsoDate(activeDate);
        setDateStr(nextDay);
        showToast(`Producto agregado (${formatDateDisplay(activeDate)}). Siguiente fecha: ${formatDateDisplay(nextDay)}.`, 'info');
      } else {
        showToast(`Producto actualizado para ${selectedEmployee.name}. Presiona F9 para guardar.`, 'info');
      }
      focusField(prodDescRef);
      return;
    }

    // Mode === 'horas'
    const cleanExits = draftExits.filter((ex) => ex.exitTime || ex.returnTime);
    const hasAnyTime = Boolean(
      draftEntry1 || draftExit1 || draftEntry2 || draftExit2 || cleanExits.length > 0 || draftNotes.trim()
    );

    const netHours = calculateDailyTotalHours(
      draftEntry1,
      draftExit1,
      draftEntry2,
      draftExit2,
      cleanExits
    );

    const row: StagedEntryRow = {
      id: editingStagedId || `staged-hrs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateStr: activeDate,
      mode: 'horas',
      employeeId: selectedEmployee.id,
      employeeCode: empCode,
      employeeName: selectedEmployee.name,
      entry1: draftEntry1,
      exit1: draftExit1,
      entry2: draftEntry2,
      exit2: draftExit2,
      intermediateExits: cleanExits,
      isAbsent: false,
      notes: draftNotes.trim(),
      totalHours: netHours,
      productDescription: '',
      productAmount: 0
    };

    const wasEditing = Boolean(editingStagedId);
    setStagedRows((prev) => {
      if (editingStagedId) {
        return prev.map((r) => (r.id === editingStagedId ? row : r));
      }
      // Replace existing staged horas row for same employee & date if already in table
      const existingIdx = prev.findIndex(
        (r) => r.mode === 'horas' && r.employeeId === row.employeeId && r.dateStr === row.dateStr
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = row;
        return copy;
      }
      return [...prev, row];
    });

    resetDraftFields();
    if (!wasEditing) {
      const nextDay = getNextIsoDate(activeDate);
      setDateStr(nextDay);
      showToast(
        hasAnyTime
          ? `Día ${formatDateDisplay(activeDate)} agregado para ${selectedEmployee.name}. Listo para el ${formatDateDisplay(nextDay)} (F9 para guardar todo).`
          : `Día ${formatDateDisplay(activeDate)} agregado sin horas para ${selectedEmployee.name}. Listo para el ${formatDateDisplay(nextDay)}.`,
        'info'
      );
    } else {
      showToast(`Horario actualizado para ${selectedEmployee.name}. Presiona F9 para guardar.`, 'info');
    }
    focusField(entry1Ref);
  }, [
    selectedEmployee,
    resolveActiveDateStr,
    getEmpCode,
    entryMode,
    draftProductDesc,
    draftProductAmt,
    editingStagedId,
    draftExits,
    draftEntry1,
    draftExit1,
    draftEntry2,
    draftExit2,
    draftNotes,
    resetDraftFields,
    setDateStr,
    showToast,
    focusField
  ]);

  // F6: Salidas Intermedias
  const handleTriggerF6 = useCallback(() => {
    setEntryMode('horas');
    setShowIntermediateEditor(true);
    setDraftExits((prev) => {
      if (prev.length > 0) return prev;
      return [
        {
          id: `exit-${Date.now()}`,
          exitTime: '',
          returnTime: '',
          label: 'Salida intermedia 1',
          reason: ''
        }
      ];
    });
    window.setTimeout(() => {
      const el = document.getElementById('daily-exit-time-0');
      if (el instanceof HTMLInputElement) el.focus();
    }, 45);
  }, []);

  // F7: Ask to mark Ausente -> Accept with Enter
  const handleTriggerF7 = useCallback(() => {
    if (!selectedEmployee) {
      showToast('Selecciona un empleado primero.', 'error');
      return;
    }
    setAbsentConfirmEmp(selectedEmployee);
  }, [selectedEmployee, showToast]);

  const confirmMarkAbsent = useCallback(() => {
    if (!absentConfirmEmp) return;
    const emp = absentConfirmEmp;
    const activeDate = resolveActiveDateStr();
    const empCode = getEmpCode(emp);

    const row: StagedEntryRow = {
      id: `staged-abs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateStr: activeDate,
      mode: 'horas',
      employeeId: emp.id,
      employeeCode: empCode,
      employeeName: emp.name,
      entry1: '',
      exit1: '',
      entry2: '',
      exit2: '',
      intermediateExits: [],
      isAbsent: true,
      notes: draftNotes.trim() || 'Ausente',
      totalHours: 0,
      productDescription: '',
      productAmount: 0
    };

    setStagedRows((prev) => {
      const existingIdx = prev.findIndex(
        (r) => r.mode === 'horas' && r.employeeId === emp.id && r.dateStr === activeDate
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = row;
        return copy;
      }
      return [...prev, row];
    });

    setAbsentConfirmEmp(null);
    resetDraftFields();
    const nextDay = getNextIsoDate(activeDate);
    setDateStr(nextDay);
    showToast(`${emp.name} marcado Ausente el ${formatDateDisplay(activeDate)}. Siguiente día: ${formatDateDisplay(nextDay)}.`, 'info');
    focusField(entry1Ref);
  }, [absentConfirmEmp, resolveActiveDateStr, getEmpCode, draftNotes, resetDraftFields, setDateStr, showToast, focusField]);

  // F8: Load habitual hours and stage row into the table first (same staging flow as manual entry, then F9 saves)
  const handleTriggerF8 = useCallback(() => {
    if (!selectedEmployee) {
      showToast('Selecciona un empleado primero.', 'error');
      return;
    }
    const activeDate = resolveActiveDateStr();
    setEntryMode('horas');

    const hasConfiguredHabitual = Boolean(
      selectedEmployee.defaultEntry1 ||
        selectedEmployee.defaultExit1 ||
        selectedEmployee.defaultEntry2 ||
        selectedEmployee.defaultExit2
    );

    const e1 = hasConfiguredHabitual ? selectedEmployee.defaultEntry1 || '' : '07:00';
    const s1 = hasConfiguredHabitual ? selectedEmployee.defaultExit1 || '' : '11:30';
    const e2 = hasConfiguredHabitual ? selectedEmployee.defaultEntry2 || '' : '12:30';
    const s2 = hasConfiguredHabitual ? selectedEmployee.defaultExit2 || '' : '17:30';

    const cleanExits = draftExits.filter((ex) => ex.exitTime || ex.returnTime);
    const total = calculateDailyTotalHours(e1, s1, e2, s2, cleanExits);
    const empCode = getEmpCode(selectedEmployee);

    const row: StagedEntryRow = {
      id: editingStagedId || `staged-hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateStr: activeDate,
      mode: 'horas',
      employeeId: selectedEmployee.id,
      employeeCode: empCode,
      employeeName: selectedEmployee.name,
      entry1: e1,
      exit1: s1,
      entry2: e2,
      exit2: s2,
      intermediateExits: cleanExits,
      isAbsent: false,
      notes: draftNotes.trim(),
      totalHours: total,
      productDescription: '',
      productAmount: 0
    };

    const wasEditing = Boolean(editingStagedId);
    setStagedRows((prev) => {
      if (editingStagedId) {
        return prev.map((r) => (r.id === editingStagedId ? row : r));
      }
      const existingIdx = prev.findIndex(
        (r) => r.mode === 'horas' && r.employeeId === selectedEmployee.id && r.dateStr === activeDate
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = row;
        return copy;
      }
      return [...prev, row];
    });

    resetDraftFields();
    const resumenTurno = [e1 && s1 ? `${e1}-${s1}` : '', e2 && s2 ? `${e2}-${s2}` : '']
      .filter(Boolean)
      .join(' / ');
    if (!wasEditing) {
      const nextDay = getNextIsoDate(activeDate);
      setDateStr(nextDay);
      showToast(
        `Hora habitual agregada (${formatDateDisplay(activeDate)}${resumenTurno ? ` · ${resumenTurno}` : ''}). Siguiente día: ${formatDateDisplay(nextDay)}.`,
        'info'
      );
    } else {
      showToast(
        `Hora habitual actualizada para ${selectedEmployee.name}${resumenTurno ? ` (${resumenTurno})` : ''}. Presiona F9 para guardar.`,
        'info'
      );
    }
    focusField(entry1Ref);
  }, [
    selectedEmployee,
    resolveActiveDateStr,
    draftExits,
    getEmpCode,
    editingStagedId,
    draftNotes,
    resetDraftFields,
    setDateStr,
    showToast,
    focusField
  ]);

  // Build list of staged rows + any unsaved draft currently in the top bar
  const getRowsToCommitF9 = useCallback(() => {
    const activeDate = resolveActiveDateStr();
    const rowsToCommit = [...stagedRows];

    if (selectedEmployee) {
      if (entryMode === 'horas') {
        const cleanExits = draftExits.filter((ex) => ex.exitTime || ex.returnTime);
        const hasDraftHours = Boolean(
          draftEntry1 || draftExit1 || draftEntry2 || draftExit2 || cleanExits.length > 0
        );
        if (hasDraftHours) {
          const total = calculateDailyTotalHours(
            draftEntry1,
            draftExit1,
            draftEntry2,
            draftExit2,
            cleanExits
          );
          const draftRow: StagedEntryRow = {
            id: editingStagedId || `staged-auto-${Date.now()}`,
            dateStr: activeDate,
            mode: 'horas',
            employeeId: selectedEmployee.id,
            employeeCode: getEmpCode(selectedEmployee),
            employeeName: selectedEmployee.name,
            entry1: draftEntry1,
            exit1: draftExit1,
            entry2: draftEntry2,
            exit2: draftExit2,
            intermediateExits: cleanExits,
            isAbsent: false,
            notes: draftNotes.trim(),
            totalHours: total,
            productDescription: '',
            productAmount: 0
          };
          const idx = rowsToCommit.findIndex(
            (r) => r.mode === 'horas' && r.employeeId === draftRow.employeeId && r.dateStr === draftRow.dateStr
          );
          if (idx >= 0) {
            rowsToCommit[idx] = draftRow;
          } else {
            rowsToCommit.push(draftRow);
          }
        }
      } else if (entryMode === 'productos') {
        const desc = draftProductDesc.trim();
        const amt = Number(draftProductAmt) || 0;
        if (desc && amt > 0) {
          rowsToCommit.push({
            id: editingStagedId || `staged-prod-auto-${Date.now()}`,
            dateStr: activeDate,
            mode: 'productos',
            employeeId: selectedEmployee.id,
            employeeCode: getEmpCode(selectedEmployee),
            employeeName: selectedEmployee.name,
            entry1: '',
            exit1: '',
            entry2: '',
            exit2: '',
            intermediateExits: [],
            isAbsent: false,
            notes: '',
            totalHours: 0,
            productDescription: desc,
            productAmount: amt
          });
        }
      }
    }

    return rowsToCommit;
  }, [
    stagedRows,
    selectedEmployee,
    resolveActiveDateStr,
    entryMode,
    draftExits,
    draftEntry1,
    draftExit1,
    draftEntry2,
    draftExit2,
    draftNotes,
    draftProductDesc,
    draftProductAmt,
    editingStagedId,
    getEmpCode
  ]);

  // F9 step 1: Ask confirmation before saving
  const handleTriggerF9SaveAll = useCallback(() => {
    const rowsToCommit = getRowsToCommitF9();
    if (rowsToCommit.length === 0) {
      showToast('No hay filas cargadas en la tabla para guardar todavía.', 'error');
      return;
    }
    setShowF9SaveConfirm(true);
  }, [getRowsToCommitF9, showToast]);

  // F9 step 2: Confirmed -> Save ALL staged rows into Planilla Mensual
  const confirmSaveAllF9 = useCallback(() => {
    const rowsToCommit = getRowsToCommitF9();
    setShowF9SaveConfirm(false);

    if (rowsToCommit.length === 0) {
      showToast('No hay filas cargadas en la tabla para guardar todavía.', 'error');
      return;
    }

    // Group staged rows by employeeId + dateStr so Horas and Productos merge cleanly into one DailyTimeRecord
    const grouped = new Map<string, StagedEntryRow[]>();
    rowsToCommit.forEach((row) => {
      const key = `${row.employeeId}_${row.dateStr}`;
      const list = grouped.get(key) || [];
      list.push(row);
      grouped.set(key, list);
    });

    grouped.forEach((groupRows, key) => {
      const first = groupRows[0];
      const existing = records.find(
        (r) => r.id === key || (r.employeeId === first.employeeId && r.dateStr === first.dateStr)
      );

      let nextRecord: DailyTimeRecord = existing
        ? {
            ...existing,
            intermediateExits: existing.intermediateExits ? [...existing.intermediateExits] : [],
            productDeductions: existing.productDeductions ? [...existing.productDeductions] : []
          }
        : {
            id: key,
            employeeId: first.employeeId,
            dateStr: first.dateStr,
            entry1: '',
            exit1: '',
            entry2: '',
            exit2: '',
            intermediateExits: [],
            productDeductions: [],
            isAbsent: false,
            notes: '',
            totalHours: 0
          };

      groupRows.forEach((row) => {
        if (row.mode === 'horas') {
          if (row.isAbsent) {
            nextRecord = {
              ...nextRecord,
              isAbsent: true,
              entry1: '',
              exit1: '',
              entry2: '',
              exit2: '',
              intermediateExits: [],
              notes: row.notes || nextRecord.notes || 'Ausente',
              totalHours: 0
            };
          } else {
            const mergedExits = row.intermediateExits || [];
            const netHours = calculateDailyTotalHours(
              row.entry1,
              row.exit1,
              row.entry2,
              row.exit2,
              mergedExits
            );
            nextRecord = {
              ...nextRecord,
              isAbsent: false,
              entry1: row.entry1,
              exit1: row.exit1,
              entry2: row.entry2,
              exit2: row.exit2,
              intermediateExits: mergedExits,
              notes: row.notes || nextRecord.notes || '',
              totalHours: netHours
            };
          }
        } else if (row.mode === 'productos') {
          const newProd: DailyProductDeduction = {
            id: row.id,
            description: row.productDescription,
            amount: row.productAmount
          };
          nextRecord = {
            ...nextRecord,
            productDeductions: [...(nextRecord.productDeductions || []), newProd]
          };
        }
      });

      onUpdateRecord(nextRecord);
    });

    const savedCount = rowsToCommit.length;
    setStagedRows([]);
    resetDraftFields();
    showToast(`¡Listo! Se guardaron ${savedCount} registro(s) en la Planilla Mensual.`);
    focusField(dateInputRef);
  }, [
    getRowsToCommitF9,
    records,
    onUpdateRecord,
    resetDraftFields,
    showToast,
    focusField
  ]);

  // Filtered employees for F5 Search Modal
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeEmployees;
    return activeEmployees.filter((emp) => {
      const code = getEmpCode(emp).toLowerCase();
      return (
        code.includes(q) ||
        emp.name.toLowerCase().includes(q) ||
        (emp.role && emp.role.toLowerCase().includes(q))
      );
    });
  }, [activeEmployees, searchQuery, getEmpCode]);

  // Global Function Key Listener (F5, F6, F7, F8, F9) + Modal Enter/Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Handle F9 Save confirmation dialog first
      if (showF9SaveConfirm) {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          confirmSaveAllF9();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setShowF9SaveConfirm(false);
          return;
        }
        if (e.key === 'F9' || e.code === 'F9') {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }

      // Handle F7 Absent confirmation dialog
      if (absentConfirmEmp) {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          confirmMarkAbsent();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setAbsentConfirmEmp(null);
          return;
        }
      }

      // Handle F5 Search modal keys
      if (showSearchModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setShowSearchModal(false);
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSearchHighlightIdx((idx) =>
            searchResults.length > 0 ? Math.min(idx + 1, searchResults.length - 1) : 0
          );
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSearchHighlightIdx((idx) => Math.max(idx - 1, 0));
          return;
        }
        if (e.key === 'Enter' && searchResults.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          const picked = searchResults[searchHighlightIdx] || searchResults[0];
          if (picked) {
            selectEmployee(picked);
            setShowSearchModal(false);
            focusField(entryMode === 'horas' ? entry1Ref : prodDescRef);
          }
          return;
        }
      }

      // Function Keys F5 - F9
      if (e.key === 'F5' || e.code === 'F5') {
        e.preventDefault();
        e.stopPropagation();
        setSearchQuery('');
        setSearchHighlightIdx(0);
        setShowSearchModal(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (e.key === 'F6' || e.code === 'F6') {
        e.preventDefault();
        e.stopPropagation();
        handleTriggerF6();
      } else if (e.key === 'F7' || e.code === 'F7') {
        e.preventDefault();
        e.stopPropagation();
        handleTriggerF7();
      } else if (e.key === 'F8' || e.code === 'F8') {
        e.preventDefault();
        e.stopPropagation();
        handleTriggerF8();
      } else if (e.key === 'F9' || e.code === 'F9') {
        e.preventDefault();
        e.stopPropagation();
        handleTriggerF9SaveAll();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    showF9SaveConfirm,
    confirmSaveAllF9,
    absentConfirmEmp,
    confirmMarkAbsent,
    showSearchModal,
    searchResults,
    searchHighlightIdx,
    selectEmployee,
    entryMode,
    handleTriggerF6,
    handleTriggerF7,
    handleTriggerF8,
    handleTriggerF9SaveAll,
    focusField
  ]);

  // Edit a staged row back into the entry bar
  const handleEditStagedRow = (row: StagedEntryRow) => {
    const emp = activeEmployees.find((e) => e.id === row.employeeId);
    if (emp) selectEmployee(emp);
    setDateStr(row.dateStr);
    setEntryMode(row.mode);
    setEditingStagedId(row.id);

    if (row.mode === 'horas') {
      setDraftEntry1(row.entry1);
      setDraftExit1(row.exit1);
      setDraftEntry2(row.entry2);
      setDraftExit2(row.exit2);
      setDraftExits(row.intermediateExits || []);
      setShowIntermediateEditor((row.intermediateExits || []).length > 0);
      setDraftNotes(row.notes || '');
      focusField(entry1Ref);
    } else {
      setDraftProductDesc(row.productDescription);
      setDraftProductAmt(String(row.productAmount || ''));
      focusField(prodDescRef);
    }
  };

  // Saved records for the currently selected employee and dateStr (so other employees' saved hours do not appear here)
  const savedRecordsForDate = useMemo(() => {
    if (!selectedEmployee) return [];
    return records
      .filter((r) => {
        if (r.employeeId !== selectedEmployee.id) return false;
        if (r.dateStr !== dateStr) return false;
        const hasHours = (r.totalHours || 0) > 0 || Boolean(r.entry1 || r.exit1 || r.entry2 || r.exit2);
        const hasProds = (r.productDeductions?.length || 0) > 0;
        const hasExits = (r.intermediateExits?.length || 0) > 0;
        return r.isAbsent || hasHours || hasProds || hasExits;
      })
      .map((rec) => {
        const emp = activeEmployees.find((e) => e.id === rec.employeeId);
        return { rec, emp };
      })
      .filter((item) => Boolean(item.emp));
  }, [records, dateStr, activeEmployees, selectedEmployee]);

  const totalStagedHours = stagedRows.reduce((sum, r) => sum + (r.totalHours || 0), 0);
  const totalStagedProducts = stagedRows.reduce((sum, r) => sum + (r.productAmount || 0), 0);
  const totalSavedHoursToday = savedRecordsForDate.reduce(
    (sum, item) => sum + (item.rec.totalHours || 0),
    0
  );

  return (
    <div className="space-y-4 w-full lg:w-[85%] mx-auto">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-bold border animate-in fade-in slide-in-from-bottom-2 ${
            toastMsg.type === 'error'
              ? 'bg-slate-950 text-white border-slate-600'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toastMsg.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-slate-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* SINGLE UNIFIED PLANILLA / TABLE WORKSPACE */}
      <div className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs">
        {/* 1. Compact Header Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-300 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
              Planilla de Carga Diaria
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
              <span className="capitalize font-medium text-slate-700">
                {formatDateFriendlySpanish(dateStr)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {stagedRows.length} fila(s) en tabla para guardar
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Guardado hoy: {totalSavedHoursToday.toFixed(2)} h ({savedRecordsForDate.length} reg.)
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onFillAllDefault && (
              <button
                type="button"
                onClick={onFillAllDefault}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title="Cargar horario habitual directo a todos los empleados activos del día"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>Habitual a Todos</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. Fast Keyboard Entry Controls Strip */}
        <div className="p-4 sm:p-5 bg-slate-50/70 border-b border-slate-300 space-y-3.5">
          {/* Row A: Fecha (30/11/2026) · Tipo (Horas / Productos) · Código · Empleado */}
          <div className="flex flex-wrap items-end gap-3">
            {/* Fecha DD/MM/YYYY */}
            <div className="w-full sm:w-[155px]">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Fecha
                </label>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    setDateStr(getTodayDateStr());
                    focusField(dateInputRef);
                  }}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  Hoy
                </button>
              </div>
              <div className="relative">
                <input
                  ref={dateInputRef}
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={dateDisplayInput}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    // Mobile virtual keyboard fallback (physical keys are handled in onKeyDown)
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
                    if (digits.length === 8) {
                      const formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
                      setDateDisplayInput(formatted);
                      const valid = parseDdMmYyyyToIso(formatted);
                      if (valid) setDateStr(valid);
                    }
                  }}
                  onBlur={() => commitDateInput(dateDisplayInput)}
                  onKeyDown={handleMaskedDateKeyDown}
                  onPaste={handleMaskedDatePaste}
                  placeholder="DD/MM/AAAA"
                  className="w-full h-9 pl-2.5 pr-7 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => {
                    const el = datePickerRef.current;
                    if (el) {
                      if (typeof el.showPicker === 'function') {
                        el.showPicker();
                      } else {
                        el.click();
                      }
                    }
                  }}
                  className="absolute right-1.5 top-1.5 p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                  title="Elegir en calendario"
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={datePickerRef}
                  type="date"
                  value={dateStr}
                  onChange={(e) => {
                    if (e.target.value) setDateStr(e.target.value);
                  }}
                  className="sr-only"
                  tabIndex={-1}
                />
              </div>
            </div>

            {/* Tipo: Horas vs Productos (selector único) */}
            <div className="w-full sm:w-[140px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tipo de Registro
              </label>
              <select
                ref={modeSelectRef}
                value={entryMode}
                onChange={(e) => setEntryMode(e.target.value as EntryMode)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    focusField(codeInputRef);
                  }
                }}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                <option value="horas">Horas</option>
                <option value="productos">Productos</option>
              </select>
            </div>

            {/* Código */}
            <div className="w-24 sm:w-[82px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Código
              </label>
              <input
                ref={codeInputRef}
                type="text"
                value={codeInput}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const matched = findEmployeeByCode(codeInput);
                    if (matched) {
                      selectEmployee(matched);
                      focusField(entryMode === 'horas' ? entry1Ref : prodDescRef);
                    } else {
                      showToast(`Código "${codeInput}" no encontrado. Usa F5 para buscar.`, 'error');
                    }
                  }
                }}
                placeholder="1"
                className="w-full h-9 px-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-center text-blue-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* Empleado */}
            <div className="flex-1 sm:flex-none sm:w-[250px] min-w-[180px]">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Empleado
              </label>
              <select
                ref={employeeSelectRef}
                value={selectedEmployee?.id || ''}
                onChange={(e) => {
                  const emp = activeEmployees.find((x) => x.id === e.target.value);
                  if (emp) selectEmployee(emp);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    focusField(entryMode === 'horas' ? entry1Ref : prodDescRef);
                  }
                }}
                className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none cursor-pointer"
              >
                {activeEmployees.length === 0 ? (
                  <option value="">Sin empleados activos</option>
                ) : (
                  activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      Cód. {getEmpCode(emp)} — {emp.name} ({emp.role})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Atajos F5-F8 en texto pequeño en 4 filas alineados desde el frente */}
            <div className="w-full sm:w-auto sm:ml-auto flex flex-col items-start justify-center gap-0.5 text-[10px] leading-[13px] text-slate-500 text-left">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  setSearchQuery('');
                  setSearchHighlightIdx(0);
                  setShowSearchModal(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 40);
                }}
                className="hover:text-blue-600 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <span className="font-mono font-bold text-slate-700">F5</span> Buscar Empleado
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={handleTriggerF6}
                className="hover:text-blue-600 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <span className="font-mono font-bold text-slate-700">F6</span> Salidas Intermedias
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={handleTriggerF7}
                className="hover:text-blue-600 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <span className="font-mono font-bold text-slate-700">F7</span> Marcar Ausente
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={handleTriggerF8}
                className="hover:text-blue-600 transition-colors cursor-pointer text-left whitespace-nowrap"
              >
                <span className="font-mono font-bold text-blue-700">F8</span> Agregar Hora Habitual
              </button>
            </div>
          </div>

          {/* Row B: 4 Time Boxes (Horas) OR Producto + Monto (Productos) */}
          {entryMode === 'horas' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2.5 items-end">
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    1ra Entrada
                  </label>
                  <input
                    ref={entry1Ref}
                    type="time"
                    value={draftEntry1}
                    onChange={(e) => setDraftEntry1(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        focusField(exit1Ref);
                      }
                    }}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    1ra Salida
                  </label>
                  <input
                    ref={exit1Ref}
                    type="time"
                    value={draftExit1}
                    onChange={(e) => setDraftExit1(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        focusField(entry2Ref);
                      }
                    }}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    2da Entrada
                  </label>
                  <input
                    ref={entry2Ref}
                    type="time"
                    value={draftEntry2}
                    onChange={(e) => setDraftEntry2(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        focusField(exit2Ref);
                      }
                    }}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    2da Salida
                  </label>
                  <input
                    ref={exit2Ref}
                    type="time"
                    value={draftExit2}
                    onChange={(e) => setDraftExit2(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (showIntermediateEditor && draftExits.length > 0) {
                          const el = document.getElementById('daily-exit-time-0');
                          if (el instanceof HTMLInputElement) {
                            el.focus();
                            return;
                          }
                        }
                        focusField(notesRef);
                      }
                    }}
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="col-span-2 sm:col-span-2 lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Observación (opc.)
                  </label>
                  <input
                    ref={notesRef}
                    type="text"
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDraftToTable();
                      }
                    }}
                    placeholder="Nota opcional..."
                    className="w-full h-9 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="col-span-2 sm:col-span-2 lg:col-span-2">
                  <button
                    type="button"
                    onClick={handleAddDraftToTable}
                    className="w-full h-9 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingStagedId ? 'Actualizar Fila' : 'Agregar a Tabla'}</span>
                  </button>
                </div>
              </div>

              {/* Inline Salidas Intermedias Editor (opened via F6) */}
              {showIntermediateEditor && (
                <div className="p-3 bg-slate-100 border border-slate-300 rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <LogOut className="w-3.5 h-3.5 text-blue-600" />
                      <span>Salidas Intermedias (F6) — se descuentan del total del día</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftExits((prev) => [
                            ...prev,
                            {
                              id: `exit-${Date.now()}-${prev.length + 1}`,
                              exitTime: '',
                              returnTime: '',
                              label: `Salida intermedia ${prev.length + 1}`
                            }
                          ])
                        }
                        className="px-2 py-1 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded text-[11px] font-bold cursor-pointer"
                      >
                        + Otra Salida
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowIntermediateEditor(false)}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                        title="Ocultar salidas intermedias"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {draftExits.map((ex, idx) => (
                    <div key={ex.id || idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <span className="sm:col-span-2 text-xs font-semibold text-slate-800">
                        Salida #{idx + 1}:
                      </span>
                      <div className="sm:col-span-3">
                        <input
                          id={`daily-exit-time-${idx}`}
                          type="time"
                          value={ex.exitTime || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftExits((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, exitTime: val } : item))
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              document.getElementById(`daily-return-time-${idx}`)?.focus();
                            }
                          }}
                          className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs font-mono font-bold tabular-nums focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          id={`daily-return-time-${idx}`}
                          type="time"
                          value={ex.returnTime || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftExits((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, returnTime: val } : item))
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              document.getElementById(`daily-exit-reason-${idx}`)?.focus();
                            }
                          }}
                          className="w-full h-8 px-2 bg-white border border-emerald-300 rounded text-xs font-mono font-bold tabular-nums focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          id={`daily-exit-reason-${idx}`}
                          type="text"
                          value={ex.reason || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftExits((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, reason: val } : item))
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const nextExit = document.getElementById(`daily-exit-time-${idx + 1}`);
                              if (nextExit instanceof HTMLInputElement) {
                                nextExit.focus();
                              } else {
                                focusField(notesRef);
                              }
                            }
                          }}
                          placeholder="Motivo (opc.)"
                          className="w-full h-8 px-2 bg-white border border-slate-300 rounded text-xs"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const label = ex.exitTime || ex.returnTime
                              ? `${ex.exitTime || '--:--'} a ${ex.returnTime || '--:--'}`
                              : `#${idx + 1}`;
                            setConfirmAction({
                              title: '¿Eliminar salida intermedia?',
                              message: (
                                <>
                                  Se quitará la salida intermedia <strong>{label}</strong> de la carga actual.
                                </>
                              ),
                              onConfirm: () => {
                                setDraftExits((prev) => prev.filter((_, i) => i !== idx));
                                setConfirmAction(null);
                              }
                            });
                          }}
                          className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                          title="Eliminar salida intermedia"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* Modo Productos (Retiro de Mercadería a descontar del Salario) */
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Producto / Mercadería Retirada *
                </label>
                <input
                  ref={prodDescRef}
                  type="text"
                  value={draftProductDesc}
                  onChange={(e) => setDraftProductDesc(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      focusField(prodAmtRef);
                    }
                  }}
                  placeholder="Ej: Bolsa de azúcar, Almuerzo, Mercadería..."
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Monto a descontar ({currency.symbol}) *
                </label>
                <input
                  ref={prodAmtRef}
                  type="number"
                  min="0"
                  step="any"
                  value={draftProductAmt}
                  onChange={(e) => setDraftProductAmt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDraftToTable();
                    }
                  }}
                  placeholder="0"
                  className="w-full h-9 px-3 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  onClick={handleAddDraftToTable}
                  className="w-full h-9 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingStagedId ? 'Actualizar Producto' : 'Agregar Producto'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Row C: Save Shortcut (F9) */}
          <div className="pt-2 border-t border-slate-300 flex justify-end">
            <button
              type="button"
              onClick={handleTriggerF9SaveAll}
              className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <kbd className="px-1.5 py-0.5 bg-emerald-700 border border-emerald-500 rounded text-[10px] font-mono font-bold text-white">
                F9
              </kbd>
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Horas en Planilla Mensual</span>
            </button>
          </div>
        </div>

        {/* 3. SINGLE UNIFIED PLANILLA TABLE (Pendientes para F9 + Guardados del día) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-400 text-slate-700 font-bold leading-[18px]">
                <th className="py-0.5 px-2 whitespace-nowrap">Fecha</th>
                <th className="py-0.5 px-2 whitespace-nowrap">Tipo</th>
                <th className="py-0.5 px-2 whitespace-nowrap">Cód.</th>
                <th className="py-0.5 px-2 whitespace-nowrap">Empleado</th>
                <th className="py-0.5 px-2 whitespace-nowrap">1ra Ent.</th>
                <th className="py-0.5 px-2 whitespace-nowrap">1ra Sal.</th>
                <th className="py-0.5 px-2 whitespace-nowrap">2da Ent.</th>
                <th className="py-0.5 px-2 whitespace-nowrap">2da Sal.</th>
                <th className="py-0.5 px-2 whitespace-nowrap">Sal. Interm. / Producto</th>
                <th className="py-0.5 px-2 text-right whitespace-nowrap">Total / Desc.</th>
                <th className="py-0.5 px-2 whitespace-nowrap">Estado</th>
                <th className="py-0.5 px-2 text-center whitespace-nowrap">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {/* Pending Staging Rows (Awaiting F9) */}
              {stagedRows.map((row) => {
                const deductedHours = calculateIntermediateExitsHours(row.intermediateExits);
                return (
                  <tr key={row.id} className="bg-blue-50/40 hover:bg-blue-50/70 transition-colors leading-[18px]">
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatDateDisplay(row.dateStr)}
                    </td>
                    <td className="py-0.5 px-2 whitespace-nowrap font-bold">
                      {row.mode === 'productos' ? (
                        <span className="text-slate-800">Producto</span>
                      ) : row.isAbsent ? (
                        <span className="text-slate-700">Ausente</span>
                      ) : (
                        <span className="text-blue-700">Horas</span>
                      )}
                    </td>
                    <td className="py-0.5 px-2 font-mono font-bold tabular-nums text-slate-700 whitespace-nowrap">
                      {row.employeeCode}
                    </td>
                    <td className="py-0.5 px-2 font-bold text-slate-900 whitespace-nowrap">
                      {row.employeeName}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {row.mode === 'horas' && !row.isAbsent ? row.entry1 || '—' : '—'}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {row.mode === 'horas' && !row.isAbsent ? row.exit1 || '—' : '—'}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {row.mode === 'horas' && !row.isAbsent ? row.entry2 || '—' : '—'}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {row.mode === 'horas' && !row.isAbsent ? row.exit2 || '—' : '—'}
                    </td>
                    <td className="py-0.5 px-2 text-slate-700">
                      {row.mode === 'productos' ? (
                        <span className="font-semibold text-slate-800">{row.productDescription}</span>
                      ) : row.intermediateExits.length > 0 ? (
                        <span className="font-mono tabular-nums text-slate-700">
                          {row.intermediateExits.map((x) => `${x.exitTime}-${x.returnTime}`).join(', ')}
                          {deductedHours > 0 ? ` (-${deductedHours.toFixed(2)}h)` : ''}
                        </span>
                      ) : row.notes ? (
                        <span className="text-slate-500 italic">{row.notes}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-0.5 px-2 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                      {row.mode === 'productos' ? (
                        <span className="text-slate-800">
                          -{formatCurrencyWithSymbol(row.productAmount, currency.symbol, currency.code)}
                        </span>
                      ) : row.isAbsent ? (
                        <span className="text-slate-500">0.00 h</span>
                      ) : (
                        <span className="text-blue-700">
                          {row.totalHours.toFixed(2)} h ({formatHoursReadable(row.totalHours)})
                        </span>
                      )}
                    </td>
                    <td className="py-0.5 px-2 whitespace-nowrap text-blue-700 font-semibold">
                      Pendiente (F9)
                    </td>
                    <td className="py-0.5 px-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 align-middle">
                        <button
                          type="button"
                          onClick={() => handleEditStagedRow(row)}
                          className="p-0.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                          title="Editar esta fila"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: '¿Quitar esta fila de la tabla?',
                              message: (
                                <>
                                  Se eliminará el registro pendiente de <strong>{row.employeeName}</strong> ({formatDateDisplay(row.dateStr)}).
                                </>
                              ),
                              onConfirm: () => {
                                setStagedRows((prev) => prev.filter((r) => r.id !== row.id));
                                setConfirmAction(null);
                              }
                            })
                          }
                          className="p-0.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200 rounded cursor-pointer"
                          title="Quitar fila de la tabla"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Already Saved Records for Selected Date */}
              {savedRecordsForDate.map(({ rec, emp }) => {
                if (!emp) return null;
                const prodTotal = calculateDailyProductDeductionsTotal(rec.productDeductions);
                const empCode = getEmpCode(emp);
                return (
                  <tr key={rec.id} className="hover:bg-slate-50 transition-colors leading-[18px]">
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateDisplay(rec.dateStr)}
                    </td>
                    <td className="py-0.5 px-2 whitespace-nowrap font-semibold">
                      {rec.isAbsent ? (
                        <span className="text-slate-600">Ausente</span>
                      ) : prodTotal > 0 && !(rec.totalHours && rec.totalHours > 0) ? (
                        <span className="text-slate-800">Producto</span>
                      ) : (
                        <span className="text-emerald-700">Horas</span>
                      )}
                    </td>
                    <td className="py-0.5 px-2 font-mono font-bold tabular-nums text-slate-600 whitespace-nowrap">
                      {empCode}
                    </td>
                    <td className="py-0.5 px-2 font-semibold text-slate-900 whitespace-nowrap">
                      {emp.name}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <span>{rec.entry1 || '—'}</span>
                        {rec.entry1Photo && (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModalData({
                                photoUrl: rec.entry1Photo!,
                                employeeName: emp.name,
                                punchLabel: '1ra Entrada',
                                timeStr: rec.entry1,
                                dateStr: rec.dateStr
                              })
                            }
                            className="text-blue-600 hover:text-blue-800 cursor-pointer"
                            title="Ver foto facial"
                          >
                            <Camera className="w-3 h-3" />
                          </button>
                        )}
                        {rec.entry1Location && (
                          <button
                            type="button"
                            onClick={() =>
                              setLocationModalData({
                                location: rec.entry1Location!,
                                employeeName: emp.name,
                                punchLabel: '1ra Entrada',
                                timeStr: rec.entry1,
                                dateStr: rec.dateStr,
                                photoUrl: rec.entry1Photo
                              })
                            }
                            className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
                            title="Ver mapa GPS"
                          >
                            <MapPin className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {rec.exit1 || '—'}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {rec.entry2 || '—'}
                    </td>
                    <td className="py-0.5 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {rec.exit2 || '—'}
                    </td>
                    <td className="py-0.5 px-2 text-slate-600">
                      <div className="space-y-0.5">
                        {rec.intermediateExits && rec.intermediateExits.length > 0 && (
                          <div className="font-mono tabular-nums text-slate-700">
                            Sal.: {rec.intermediateExits.map((x) => `${x.exitTime}-${x.returnTime}`).join(', ')}
                          </div>
                        )}
                        {rec.productDeductions && rec.productDeductions.length > 0 && (
                          <div className="text-slate-700 font-medium">
                            {rec.productDeductions.map((p) => `${p.description} (-${formatCurrencyWithSymbol(p.amount, currency.symbol, currency.code)})`).join(' · ')}
                          </div>
                        )}
                        {!rec.intermediateExits?.length && !rec.productDeductions?.length && (
                          <span>{rec.notes || '—'}</span>
                        )}
                      </div>
                    </td>
                    <td className="py-0.5 px-2 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                      <div className="text-slate-900">
                        {(rec.totalHours || 0).toFixed(2)} h
                      </div>
                      {prodTotal > 0 && (
                        <div className="text-[11px] text-slate-700">
                          -{formatCurrencyWithSymbol(prodTotal, currency.symbol, currency.code)}
                        </div>
                      )}
                    </td>
                    <td className="py-0.5 px-2 whitespace-nowrap text-emerald-700 font-semibold">
                      Guardado
                    </td>
                    <td className="py-0.5 px-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 align-middle">
                        <button
                          type="button"
                          onClick={() => {
                            selectEmployee(emp);
                            setEntryMode('horas');
                            setDraftEntry1(rec.entry1 || '');
                            setDraftExit1(rec.exit1 || '');
                            setDraftEntry2(rec.entry2 || '');
                            setDraftExit2(rec.exit2 || '');
                            setDraftExits(rec.intermediateExits || []);
                            setShowIntermediateEditor((rec.intermediateExits || []).length > 0);
                            setDraftNotes(rec.notes || '');
                            setEditingStagedId(null);
                            focusField(entry1Ref);
                          }}
                          className="p-0.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                          title="Cargar en edición"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: '¿Eliminar registro guardado del día?',
                              message: (
                                <>
                                  Se limpiarán las horas y descuentos de <strong>{emp.name}</strong> del{' '}
                                  <strong>{formatDateDisplay(rec.dateStr)}</strong> ({(rec.totalHours || 0).toFixed(2)} h).
                                </>
                              ),
                              onConfirm: () => {
                                onUpdateRecord({
                                  ...rec,
                                  entry1: '',
                                  exit1: '',
                                  entry2: '',
                                  exit2: '',
                                  intermediateExits: [],
                                  productDeductions: [],
                                  isAbsent: false,
                                  notes: '',
                                  totalHours: 0
                                });
                                setConfirmAction(null);
                              }
                            })
                          }
                          className="p-0.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200 rounded cursor-pointer"
                          title="Limpiar registro guardado del día"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {stagedRows.length === 0 && savedRecordsForDate.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-10 px-4 text-center text-slate-500">
                    <p className="font-semibold text-slate-700">
                      La tabla está vacía para el {formatDateDisplay(dateStr)}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Ingresa un código de empleado y sus horarios (o usa <strong>F8 Hora Habitual</strong>, <strong>F7 Ausente</strong>, <strong>F5 Buscar</strong>) y luego presiona <strong>F9</strong> para guardar en la Planilla Mensual.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
            {(stagedRows.length > 0 || savedRecordsForDate.length > 0) && (
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-400 font-bold text-slate-700 leading-[18px]">
                  <td colSpan={9} className="py-1 px-2 text-right">
                    Resumen ({stagedRows.length} pendiente(s) · {savedRecordsForDate.length} guardado(s)):
                  </td>
                  <td className="py-1 px-2 text-right font-mono tabular-nums text-blue-700 whitespace-nowrap">
                    <div>
                      {(totalStagedHours + totalSavedHoursToday).toFixed(2)} h
                    </div>
                    {totalStagedProducts > 0 && (
                      <div className="text-[11px] text-slate-700">
                        -{formatCurrencyWithSymbol(totalStagedProducts, currency.symbol, currency.code)}
                      </div>
                    )}
                  </td>
                  <td colSpan={2} className="py-1 px-2.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* F5 MODAL: BUSCAR EMPLEADO */}
      {showSearchModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl border border-slate-300">
            <div className="px-4 py-3 border-b border-slate-300 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900">
                  Buscar Empleado (F5)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-300">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchHighlightIdx(0);
                }}
                placeholder="Escribe código, nombre o cargo... (↑↓ y Enter para elegir)"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-medium text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-300">
              {searchResults.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No se encontraron empleados con "{searchQuery}".
                </p>
              ) : (
                searchResults.map((emp, idx) => {
                  const isHighlighted = idx === searchHighlightIdx;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => {
                        selectEmployee(emp);
                        setShowSearchModal(false);
                        focusField(entryMode === 'horas' ? entry1Ref : prodDescRef);
                      }}
                      className={`w-full px-4 py-2.5 text-left flex items-center justify-between transition-colors cursor-pointer ${
                        isHighlighted ? 'bg-blue-50 text-blue-950' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 text-center font-mono font-bold tabular-nums text-xs bg-slate-100 border border-slate-300 rounded py-1 text-slate-700 shrink-0">
                          {getEmpCode(emp)}
                        </span>
                        <div className="min-w-0">
                          <span className="font-bold text-sm text-slate-900 block truncate">
                            {emp.name}
                          </span>
                          <span className="text-xs text-slate-500 block truncate">
                            {emp.role}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                        {isHighlighted ? 'Enter ↵' : 'Seleccionar'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* F7 MODAL: CONFIRMAR AUSENTE (Aceptar con Enter / Cancelar con Esc) */}
      {absentConfirmEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-300 overflow-hidden">
            <div className="p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-800 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ¿Marcar como Ausente? (F7)
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Se registrará ausencia (0.00 h) para{' '}
                  <strong>
                    Cód. {getEmpCode(absentConfirmEmp)} — {absentConfirmEmp.name}
                  </strong>{' '}
                  en la fecha <strong>{formatDateDisplay(dateStr)}</strong>.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-300 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbsentConfirmEmp(null)}
                className="min-h-[40px] px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-lg cursor-pointer"
              >
                Cancelar (Esc)
              </button>
              <button
                type="button"
                autoFocus
                onClick={confirmMarkAbsent}
                className="min-h-[40px] px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
              >
                Aceptar (Enter)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* F9 MODAL: CONFIRMAR GUARDAR HORAS EN PLANILLA MENSUAL */}
      {showF9SaveConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-300 overflow-hidden">
            <div className="p-5 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Save className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  ¿Está seguro que desea guardar? (F9)
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Se guardarán <strong>{getRowsToCommitF9().length} registro(s)</strong> de esta tabla en la{' '}
                  <strong>Planilla Mensual</strong>.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-300 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowF9SaveConfirm(false)}
                className="min-h-[40px] px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                autoFocus
                onClick={confirmSaveAllF9}
                className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar</span>
              </button>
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
