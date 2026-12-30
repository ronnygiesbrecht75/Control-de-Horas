export interface PunchLocation {
  lat: number;
  lng: number;
  accuracy?: number; // precisión en metros
  address?: string;  // dirección aproximada resuelta
  capturedAt?: string; // ISO string
}

export interface IntermediateExit {
  id?: string;
  exitTime: string;   // Hora de salida (a qué hora salió el empleado)
  returnTime: string; // Hora de llegada (a qué hora regresó / llegó)
  label?: string;     // ej. "Salida intermedia", "Permiso"
  reason?: string;
  exitPhoto?: string;   // Foto de verificación facial de salida (Base64)
  returnPhoto?: string; // Foto de verificación facial de regreso (Base64)
  exitLocation?: PunchLocation;
  returnLocation?: PunchLocation;
}

export interface PunchAuditLog {
  id: string;
  type: 'entry1' | 'exit1' | 'intermediate_exit' | 'intermediate_return' | 'entry2' | 'exit2';
  time: string; // "HH:MM"
  timestamp: string; // ISO string
  photo: string; // Base64 image
  label: string; // Ej: "Entrada Mañana (T1)"
  location?: PunchLocation;
}

export interface TimeInterval {
  id?: string;
  entry: string; // "HH:MM" e.g. "07:00"
  exit: string;  // "HH:MM" e.g. "07:30"
  label?: string; // e.g. "Mañana 1", "Salida intermedia", "Turno tarde"
}

export interface DailyProductDeduction {
  id?: string;
  description: string; // ej. "Bolsa de azúcar", "Almuerzo", "Repuesto", "Retiro mercadería"
  amount: number;      // suma o monto de dinero a descontar del sueldo
  time?: string;       // opcional ej. "10:30"
}

export interface DailyTimeRecord {
  id: string; // unique record ID or composite `${employeeId}-${dateStr}`
  employeeId: string;
  dateStr: string; // YYYY-MM-DD
  // Turno 1 (Mañana)
  entry1: string; // "HH:MM" e.g. "08:00" or ""
  exit1: string;  // "HH:MM" e.g. "12:00" or ""
  entry1Photo?: string; // Foto facial de verificación de entrada turno 1
  exit1Photo?: string;  // Foto facial de verificación de salida turno 1
  entry1Location?: PunchLocation;
  exit1Location?: PunchLocation;
  // Turno 2 (Tarde)
  entry2: string; // "HH:MM" e.g. "14:00" or ""
  exit2: string;  // "HH:MM" e.g. "18:00" or ""
  entry2Photo?: string; // Foto facial de verificación de entrada turno 2
  exit2Photo?: string;  // Foto facial de verificación de salida turno 2
  entry2Location?: PunchLocation;
  exit2Location?: PunchLocation;
  // Historial de marcaciones con foto y ubicación
  punches?: PunchAuditLog[];
  // Salidas intermedias que se descuentan del total de horas del día
  intermediateExits?: IntermediateExit[];
  // Retiro de productos o compras del día que se descuentan del sueldo a cobrar
  productDeductions?: DailyProductDeduction[];
  // Flexible multiple intervals
  intervals?: TimeInterval[];
  // State
  isAbsent?: boolean;
  notes?: string;
  // Computed or cached total hours for that day (decimal e.g. 8.0)
  totalHours?: number;
}

export type PaymentFrequency = 'quincenal' | 'mensual';

export interface HourlyRateEntry {
  id?: string;
  effectiveDate: string; // YYYY-MM-DD (fecha desde la cual rige esta tarifa)
  rate: number;          // precio por hora e.g. 15000 o 18000
  notes?: string;        // ej. "Tarifa inicial", "Aumento salarial"
}

export interface Employee {
  id: string;
  code?: string; // Código corto de empleado para carga rápida (ej. "1", "2", "101")
  name: string;
  role: string;
  hourlyRate: number; // default price per hour (e.g., 18000)
  rateHistory?: HourlyRateEntry[]; // historial de tarifas vigentes por fecha
  monthlyBaseSalary?: number; // optional fixed base salary
  normalHoursPerDay?: number; // horas normales por día (si se superan, genera bono de hora extra)
  overtimeBonusRate?: number; // bono adicional por cada hora extra que pase las horas normales por día
  paymentFrequency?: PaymentFrequency; // 'quincenal' (cada 15 días) | 'mensual' (cada 30 días)
  defaultEntry1?: string; // e.g., "08:00"
  defaultExit1?: string;  // e.g., "12:00"
  defaultEntry2?: string; // e.g., "14:00"
  defaultExit2?: string;  // e.g., "18:00"
  phone?: string;
  ci?: string; // N° de Cédula de Identidad
  active: boolean;
  color?: string; // avatar color badge
  startDate?: string; // Fecha de comienzo / ingreso al trabajo (YYYY-MM-DD)
  endDate?: string;   // Fecha de salida / retiro de la empresa (YYYY-MM-DD)
  exitReason?: string; // Motivo de salida opcional
  annualVacationDays?: number; // Días de vacaciones anuales asignados (por defecto 12)
  // LICENCIA MÓVIL Y APP CELULAR
  licenseKey?: string;      // Clave de licencia única para activar el celular (ej. LIC-8429-JUAN)
  licenseActive?: boolean;  // Si la licencia está habilitada
  deviceLinked?: boolean;   // Si ya fue activada en un dispositivo móvil
  deviceLinkedAt?: string;  // Fecha y hora en que se vinculó el dispositivo
  // RECONOCIMIENTO FACIAL (KIOSCO FIJO DE EMPRESA)
  faceDescriptors?: number[][]; // Vectores faciales 128D para identificación automática
  facePhoto?: string;           // Foto de referencia del rostro registrado (Base64)
  faceRegisteredAt?: string;    // Fecha ISO de registro del rostro
}

export interface VacationEntry {
  id: string;
  employeeId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  daysCount: number;
  status: 'pendiente' | 'aprobada' | 'rechazada';
  notes?: string;
  createdAt?: string;
}

export type SettlementPeriodType = 'quincenal_1' | 'quincenal_2' | 'mensual' | 'custom';

export interface SettlementPeriodConfig {
  type: SettlementPeriodType;
  label: string;
  shortLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  periodKey: string; // unique identifier for adjustments (e.g., "2026-10-Q1")
  daysCount: number;
}

export interface MonthlySettlementAdjustment {
  id: string;
  employeeId: string;
  monthStr: string; // YYYY-MM or period key e.g. "2026-07-Q1"
  periodKey?: string; // e.g. "2026-07-Q1", "2026-07-Q2", "2026-07-M"
  startDate?: string;
  endDate?: string;
  advanceAmount: number; // Adelantos del periodo
  bonusAmount: number;   // Bonos o premios
  notes: string;
  isPaid: boolean;
  paidAt?: string; // ISO timestamp
}

export type PaymentMethod =
  | 'Efectivo'
  | 'Transferencia Bancaria'
  | 'Cheque'
  | 'Giros / Billetera'
  | 'Otro';

export interface PaymentReceipt {
  id: string;
  receiptNumber: string; // ej. "REC-0001"
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  employeeRole?: string;
  employeePhone?: string;
  employeeCi?: string;
  paymentDate: string; // YYYY-MM-DD
  createdAt: string;   // ISO timestamp
  periodKey: string;
  periodLabel: string;
  germanPeriodLabel?: string;
  startDate: string;
  endDate: string;
  daysWorked: number;
  totalHours: number;
  hourlyRate: number;
  rateDetail?: string;
  grossAmount: number;
  overtimeExtraHours?: number;
  overtimeBonusRate?: number;
  overtimeBonusAmount?: number;
  manualBonusAmount: number;
  advanceAmount: number;
  productDeductionsTotal: number;
  productDeductionsList?: { dateStr: string; description: string; amount: number }[];
  calculatedNetAmount: number;
  paidAmount: number;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  notes?: string;
  language?: 'es' | 'de';
}

export interface AguinaldoMonthOverride {
  manualBaseAmount?: number | null; // Si se carga un monto manual para ese mes, reemplaza el cálculo automático
  extraSalaryBonus?: number;        // Comisiones u otros conceptos salariales adicionales del mes
  notes?: string;
}

export interface AguinaldoYearRecord {
  id: string; // `${year}_${employeeId}`
  year: number;
  employeeId: string;
  months: Record<string, AguinaldoMonthOverride>; // key: "01" .. "12"
  isPaid: boolean;
  paidAt?: string; // YYYY-MM-DD
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  notes?: string;
}

export type ActiveTab = 'daily' | 'monthly' | 'settlement' | 'receipts' | 'aguinaldo' | 'map' | 'employees' | 'ex-employees' | 'mobile-portal' | 'face-kiosk';

export interface CurrencyConfig {
  symbol: string;
  code: string;
}

