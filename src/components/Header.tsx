import React, { useState, useEffect } from 'react';
import { ActiveTab, CurrencyConfig, Employee } from '../types';
import { 
  Clock, 
  RotateCcw, 
  Download, 
  Upload, 
  Settings, 
  X,
  CheckCircle2,
  HelpCircle,
  MessageCircle,
  Send,
  Phone,
  LogOut,
  User,
  RefreshCw,
  Sparkles,
  ArrowUpCircle,
  Globe,
  Check,
  Smartphone,
  ExternalLink,
  FolderOpen,
  ShieldCheck,
  HardDrive,
  Cloud,
  Image as ImageIcon,
  Users,
  UserPlus,
  Edit3,
  Trash2,
  Eye,
  EyeOff
} from 'lucide-react';
import { formatMonthSpanish, createWhatsAppShareUrl } from '../utils/timeUtils';
import { loadEmployeesFromStorage } from '../data/mockData';
import { APP_VERSION, checkForAppUpdates, applyAppUpdate, CheckUpdateResult, GITHUB_RELEASES_URL } from '../utils/version';
import {
  BackupSettings,
  DailyBackupResult,
  loadBackupSettings,
  saveBackupSettings,
  canPickBackupDirectory,
  pickBackupDirectory,
  resetBackupDirectory,
  getDefaultBackupsPathLabel,
  isCloudInSync
} from '../utils/backupService';
import {
  useCompanyLogo,
  processCompanyLogoFile,
  setCompanyLogoUrl,
  resetCompanyLogoUrl,
  isCustomCompanyLogo
} from '../utils/companyLogo';
import {
  AppUserAccount,
  getAppUsersList,
  registerAppUser,
  updateAppUser,
  deleteAppUser
} from '../utils/appUsers';
import {
  CompanyInfo,
  getCompanyInfo,
  saveCompanyInfo,
  useCompanyInfo
} from '../utils/companyInfo';
import { ConfirmDialog } from './ConfirmDialog';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  currency: CurrencyConfig;
  setCurrency: (c: CurrencyConfig) => void;
  onClearAllData: () => void;
  onExportData: () => void | Promise<void>;
  onImportData: (jsonStr: string) => void;
  onBackupNow?: () => Promise<DailyBackupResult>;
  backupSettings?: BackupSettings;
  currentUser?: string;
  onLogout?: () => void;
  onChangeCurrentUser?: (username: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  currency,
  setCurrency,
  onClearAllData,
  onExportData,
  onImportData,
  onBackupNow,
  backupSettings: propBackupSettings,
  currentUser,
  onLogout,
  onChangeCurrentUser,
}) => {
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [importError, setImportError] = useState('');
  const [importSuccess, setImportSuccess] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [backupNowMsg, setBackupNowMsg] = useState('');
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: React.ReactNode;
    icon?: 'trash' | 'alert';
    onConfirm: () => void;
  } | null>(null);
  const [isBackingUpNow, setIsBackingUpNow] = useState(false);
  const [defaultDirLabel, setDefaultDirLabel] = useState('Carpeta por defecto');
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'available' | 'error'>('idle');
  const [updateInfo, setUpdateInfo] = useState<CheckUpdateResult | null>(null);
  const [newVersionFound, setNewVersionFound] = useState<string>('');
  const companyLogoUrl = useCompanyLogo();
  const [logoStatusMsg, setLogoStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const companyInfo = useCompanyInfo();
  const [companyDraft, setCompanyDraft] = useState<CompanyInfo>(() => getCompanyInfo());
  const [companySavedMsg, setCompanySavedMsg] = useState(false);
  const [appUsers, setAppUsers] = useState<AppUserAccount[]>(() => getAppUsersList());
  const [userFormMode, setUserFormMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingOriginalUsername, setEditingOriginalUsername] = useState<string>('');
  const [userFormName, setUserFormName] = useState<string>('');
  const [userFormPassword, setUserFormPassword] = useState<string>('');
  const [showUserFormPass, setShowUserFormPass] = useState<boolean>(false);
  const [userStatusMsg, setUserStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeBackupSettings = propBackupSettings || loadBackupSettings();
  const showDesktopDirPicker = canPickBackupDirectory();
  const cloudOk = isCloudInSync(activeBackupSettings);

  useEffect(() => {
    if (showSettingsModal) {
      setAppUsers(getAppUsersList());
      setCompanyDraft(getCompanyInfo());
      if (showDesktopDirPicker) {
        getDefaultBackupsPathLabel().then(setDefaultDirLabel).catch(() => {});
      }
    }
  }, [showSettingsModal, showDesktopDirPicker]);

  // WhatsApp modal state with Spanish & German support
  const [employeesList, setEmployeesList] = useState<Employee[]>([]);
  const [waEmpId, setWaEmpId] = useState<string>('');
  const [waMessage, setWaMessage] = useState<string>('');
  const [waLanguage, setWaLanguage] = useState<'es' | 'de'>(() => {
    try {
      return (localStorage.getItem('receipt_language_pref') as 'es' | 'de') || 'es';
    } catch {
      return 'es';
    }
  });

  const getGreetingMessage = (empName: string, lang: 'es' | 'de') => {
    if (lang === 'de') {
      return `Hallo ${empName}! Ich schreibe dir bezüglich der Arbeitszeiterfassung und Abrechnung für diesen Monat. Bei Fragen kannst du dich gerne melden!`;
    }
    return `¡Hola ${empName}! Te escribo para enviarte y arreglar el registro de tus horas de entrada y salida del mes. ¡Cualquier consulta me avisas!`;
  };

  useEffect(() => {
    if (showWhatsAppModal) {
      const emps = loadEmployeesFromStorage();
      setEmployeesList(emps);
      const firstEmp = emps[0];
      if (firstEmp && !waEmpId) {
        setWaEmpId(firstEmp.id);
        setWaMessage(getGreetingMessage(firstEmp.name, waLanguage));
      }
    }
  }, [showWhatsAppModal, waLanguage]);

  const handleEmpChange = (empId: string) => {
    setWaEmpId(empId);
    const sel = employeesList.find(e => e.id === empId);
    if (sel) {
      setWaMessage(getGreetingMessage(sel.name, waLanguage));
    }
  };

  const handleSetWaLanguage = (lang: 'es' | 'de') => {
    setWaLanguage(lang);
    try {
      localStorage.setItem('receipt_language_pref', lang);
    } catch {}
    const sel = employeesList.find(e => e.id === waEmpId);
    if (sel) {
      setWaMessage(getGreetingMessage(sel.name, lang));
    }
  };

  const handleSendWhatsApp = () => {
    const sel = employeesList.find(e => e.id === waEmpId);
    const url = createWhatsAppShareUrl(waMessage, sel?.phone);
    window.open(url, '_blank');
    setShowWhatsAppModal(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setImportError('');
    setImportSuccess('');
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.employees)) {
          setImportError('Archivo inválido');
          input.value = '';
          return;
        }
        setConfirmAction({
          title: '¿Restaurar copia de seguridad?',
          message: 'Esto reemplazará todos los datos actuales por los del archivo seleccionado.',
          icon: 'alert',
          onConfirm: () => {
            onImportData(content);
            setImportError('');
            setImportSuccess('Copia restaurada y marcada para sincronizar con la nube.');
            setConfirmAction(null);
          }
        });
      } catch (err) {
        setImportError('Archivo inválido');
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <>
      <header className="bg-slate-900 text-white shadow-md border-b border-slate-800 sticky top-0 z-40">
        <div className="w-full px-3 sm:px-6">
          <div className="flex items-center justify-between h-16">
            {/* Logo, title, and left-side WhatsApp button */}
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm">
                <Clock className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold text-slate-100 tracking-tight leading-none">
                    Gestion de Empleados
                  </h1>
                  <span className="text-[10px] font-black bg-slate-800 text-blue-400 border border-slate-700 px-1.5 py-0.5 rounded-md leading-none">
                    v{APP_VERSION}
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  2 Entradas y 2 Salidas · Cálculo Mensual Automático
                </p>
              </div>

              {/* WhatsApp button on the left side */}
              <button
                onClick={() => setShowWhatsAppModal(true)}
                title="Compartir Horas y Arreglos de Fin de Mes por WhatsApp"
                className="ml-2 sm:ml-4 flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-3 py-1.5 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 text-white fill-current" />
                <span className="text-xs sm:text-sm">WhatsApp</span>
              </button>

              {/* App Celular button */}
              <button
                onClick={() => setActiveTab('mobile-portal')}
                title="Abrir Marcador Móvil para Celular con Face ID / Foto"
                className="hidden sm:flex items-center space-x-1.5 bg-blue-600/90 hover:bg-blue-600 text-white font-semibold px-3 py-1.5 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-white" />
                <span className="text-xs">App Celular</span>
              </button>
            </div>

            {/* Actions: Help & Settings */}
            <div className="flex items-center space-x-2">
              {currentUser && (
                <div className="flex items-center bg-slate-800/80 border border-slate-700/80 rounded-xl px-2.5 py-1 text-xs text-slate-200">
                  <User className="w-3.5 h-3.5 text-blue-400 mr-1.5 shrink-0" />
                  <span className="font-bold mr-2 hidden sm:inline">{currentUser}</span>
                  {onLogout && (
                    <button
                      onClick={onLogout}
                      title="Cerrar sesión"
                      className="text-slate-400 hover:text-white transition-colors p-0.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <button
                onClick={() => setShowHelpModal(true)}
                title="Cómo funciona la aplicación"
                className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <HelpCircle className="w-5 h-5" />
              </button>

              <button
                onClick={() => setShowSettingsModal(true)}
                title="Ajustes y Respaldo de datos"
                className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Settings className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Settings / Data modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 border border-slate-300 relative animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => {
                setShowSettingsModal(false);
                setResetSuccess(false);
                setBackupNowMsg('');
                setImportError('');
                setImportSuccess('');
                setLogoStatusMsg(null);
                setUserFormMode('closed');
                setUserStatusMsg(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Settings className="w-5 h-5 text-blue-600" />
              <span>Ajustes y Respaldo de Datos</span>
            </h3>

            <div className="mt-4 space-y-2.5">
              {/* Protection Status Banner */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Estado de Copias de Seguridad</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-bold text-[11px] border ${
                      cloudOk
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200'
                    }`}
                  >
                    <Cloud className="w-3 h-3 inline mr-1 -mt-0.5" />
                    {cloudOk ? 'Nube al día' : 'Nube pendiente / sin confirmar'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 pt-1 border-t border-slate-300">
                  <div>
                    <span className="font-semibold text-slate-700 block">Última copia externa:</span>
                    <span>
                      {activeBackupSettings.lastExternalBackup > 0
                        ? new Date(activeBackupSettings.lastExternalBackup).toLocaleString('es-PY')
                        : 'Ninguna registrada todavía'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700 block">Última copia del día:</span>
                    <span>
                      {activeBackupSettings.lastDailyBackupDate
                        ? `${activeBackupSettings.lastDailyBackupDate}${activeBackupSettings.lastDailyBackupIsExternal ? ' (Externa)' : ' (Local)'}`
                        : 'Aún sin cambios hoy'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Automatic Daily Backup Toggle + Folder Picker + Backup Now */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-blue-600" />
                    <span>Copia automática diaria</span>
                  </h4>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={activeBackupSettings.autoBackup}
                    onClick={() => saveBackupSettings({ autoBackup: !activeBackupSettings.autoBackup })}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      activeBackupSettings.autoBackup ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        activeBackupSettings.autoBackup ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Desktop-only Folder Picker Row (hidden on Android / iPhone) */}
                {showDesktopDirPicker && (
                  <div className="pt-2.5 border-t border-slate-300 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Carpeta de las copias (PC / Google Drive)
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const picked = await pickBackupDirectory();
                            if (picked) {
                              setBackupNowMsg(`Carpeta configurada: ${picked}`);
                            }
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-bold rounded-lg cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-blue-600" />
                          <span>Elegir carpeta</span>
                        </button>
                        {activeBackupSettings.backupDir && (
                          <button
                            type="button"
                            onClick={async () => {
                              await resetBackupDirectory();
                              setBackupNowMsg('Restaurado a la carpeta por defecto.');
                            }}
                            className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-semibold rounded-lg cursor-pointer"
                          >
                            Por defecto
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-mono truncate bg-white px-2.5 py-1.5 rounded-lg border border-slate-300">
                      {activeBackupSettings.backupDir || defaultDirLabel}
                    </p>
                  </div>
                )}

                {onBackupNow && (
                  <div className="pt-2.5 border-t border-slate-300 flex items-center justify-end">
                    <button
                      type="button"
                      disabled={isBackingUpNow}
                      onClick={async () => {
                        setIsBackingUpNow(true);
                        try {
                          const res = await onBackupNow();
                          if (res.ok) {
                            setBackupNowMsg(
                              res.usedFallback
                                ? `No se pudo acceder a la carpeta elegida. Copia guardada en plan B: ${res.folderLabel}`
                                : `Copia "${res.fileName}" guardada en: ${res.folderLabel}`
                            );
                          }
                        } finally {
                          setIsBackingUpNow(false);
                        }
                      }}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      {isBackingUpNow ? 'Guardando...' : 'Hacer una copia ahora'}
                    </button>
                  </div>
                )}

                {backupNowMsg && (
                  <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
                    {backupNowMsg}
                  </p>
                )}
              </div>

              {/* Export backup */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-800">Exportar copia</h4>
                  <button
                    onClick={onExportData}
                    className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar copia</span>
                  </button>
                </div>
              </div>

              {/* Import backup */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-800">Restaurar copia (.json)</h4>
                  <label className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restaurar copia</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleFileImport}
                      className="hidden"
                    />
                  </label>
                </div>
                {importError && (
                  <p className="text-xs text-slate-800 bg-slate-100 border border-slate-300 px-2.5 py-1.5 rounded-lg mt-2 font-semibold">{importError}</p>
                )}
                {importSuccess && (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg mt-2 font-semibold">{importSuccess}</p>
                )}
              </div>

              {/* Company Logo (Receipts & PDFs) */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-10 rounded-xl border border-slate-300 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden shadow-2xs">
                      <img
                        src={companyLogoUrl}
                        alt="Logo de la Empresa"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5 min-w-0">
                      <ImageIcon className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>Logo de Empresa (Recibos y PDFs)</span>
                    </h4>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
                    <label className="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap">
                      <Upload className="w-3 h-3" />
                      <span>Cambiar logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={async (e) => {
                          const input = e.target;
                          const file = input.files?.[0];
                          if (!file) return;
                          setLogoStatusMsg(null);
                          try {
                            const processed = await processCompanyLogoFile(file);
                            setCompanyLogoUrl(processed);
                            setLogoStatusMsg({
                              type: 'success',
                              text: 'Logo actualizado. Ya se muestra en todos los recibos y PDFs.'
                            });
                          } catch (err) {
                            setLogoStatusMsg({
                              type: 'error',
                              text: err instanceof Error ? err.message : 'No se pudo cargar el logo.'
                            });
                          } finally {
                            input.value = '';
                          }
                        }}
                      />
                    </label>
                    {isCustomCompanyLogo() && (
                      <button
                        type="button"
                        onClick={() => {
                          resetCompanyLogoUrl();
                          setLogoStatusMsg({
                            type: 'success',
                            text: 'Logo original de la empresa restaurado.'
                          });
                        }}
                        className="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restaurar</span>
                      </button>
                    )}
                  </div>
                </div>
                {logoStatusMsg && (
                  <p
                    className={`text-xs px-2.5 py-1.5 rounded-lg mt-2.5 font-semibold border ${
                      logoStatusMsg.type === 'success'
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : 'text-slate-800 bg-slate-100 border-slate-300'
                    }`}
                  >
                    {logoStatusMsg.text}
                  </p>
                )}
              </div>

              {/* Company Info (Receipts & PDFs) */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-800">Datos de la Empresa (Recibos)</h4>
                  {companySavedMsg && (
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Guardado
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={companyDraft.name}
                    onChange={(e) => setCompanyDraft(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Nombre de la empresa"
                    className="h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={companyDraft.ruc}
                    onChange={(e) => setCompanyDraft(prev => ({ ...prev, ruc: e.target.value }))}
                    placeholder="RUC"
                    className="h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={companyDraft.address}
                    onChange={(e) => setCompanyDraft(prev => ({ ...prev, address: e.target.value }))}
                    placeholder="Dirección"
                    className="h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={companyDraft.phone}
                    onChange={(e) => setCompanyDraft(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="Teléfono"
                    className="h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      saveCompanyInfo(companyDraft);
                      setCompanySavedMsg(true);
                      setTimeout(() => setCompanySavedMsg(false), 2000);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Guardar datos</span>
                  </button>
                </div>
              </div>

              {/* App Icon Download */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/app-icon.png"
                      alt="Ícono Gestion de Empleados"
                      className="w-10 h-10 rounded-xl border border-slate-300 object-cover shrink-0 shadow-2xs"
                    />
                    <h4 className="text-sm font-semibold text-slate-800">Ícono de la Aplicación</h4>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
                    <a
                      href="/app-icon.png"
                      download="gestion_empleados_icono.png"
                      onClick={async (e) => {
                        e.preventDefault();
                        try {
                          const res = await fetch('/app-icon.png');
                          const blob = await res.blob();
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = 'gestion_empleados_icono.png';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          URL.revokeObjectURL(url);
                        } catch {
                          const link = document.createElement('a');
                          link.href = '/app-icon.png';
                          link.download = 'gestion_empleados_icono.png';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                        }
                      }}
                      className="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3" />
                      <span>PNG</span>
                    </a>
                    <a
                      href="/app-icon.ico"
                      download="gestion_empleados_icono.ico"
                      onClick={async (e) => {
                        e.preventDefault();
                        try {
                          const res = await fetch('/app-icon.ico');
                          const blob = await res.blob();
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = 'gestion_empleados_icono.ico';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                          URL.revokeObjectURL(url);
                        } catch {
                          const link = document.createElement('a');
                          link.href = '/app-icon.ico';
                          link.download = 'gestion_empleados_icono.ico';
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                        }
                      }}
                      className="flex items-center justify-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3" />
                      <span>ICO</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Users Management */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-300 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Usuarios de Acceso</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setUserStatusMsg(null);
                      if (userFormMode === 'add') {
                        setUserFormMode('closed');
                      } else {
                        setUserFormMode('add');
                        setEditingOriginalUsername('');
                        setUserFormName('');
                        setUserFormPassword('');
                        setShowUserFormPass(false);
                      }
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{userFormMode === 'add' ? 'Cerrar' : 'Agregar'}</span>
                  </button>
                </div>

                {/* Registered users list */}
                <div className="space-y-1.5">
                  {appUsers.map((u) => {
                    const isActiveUser =
                      currentUser && u.username.toLowerCase() === currentUser.toLowerCase();
                    return (
                      <div
                        key={u.username.toLowerCase()}
                        className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="font-bold text-slate-900 truncate">{u.username}</span>
                          {isActiveUser && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                              Actual
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setUserStatusMsg(null);
                              setUserFormMode('edit');
                              setEditingOriginalUsername(u.username);
                              setUserFormName(u.username);
                              setUserFormPassword(u.password);
                              setShowUserFormPass(false);
                            }}
                            title="Cambiar usuario o contraseña"
                            className="flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-md text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3 text-blue-600" />
                            <span>Cambiar</span>
                          </button>
                          {appUsers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmAction({
                                  title: `¿Eliminar el usuario "${u.username}"?`,
                                  message: (
                                    <>
                                      El usuario <strong>{u.username}</strong> ya no podrá iniciar sesión en la aplicación.
                                    </>
                                  ),
                                  onConfirm: () => {
                                    try {
                                      deleteAppUser(u.username);
                                      setAppUsers(getAppUsersList());
                                      setUserStatusMsg({
                                        type: 'success',
                                        text: `Usuario "${u.username}" eliminado.`
                                      });
                                    } catch (err) {
                                      setUserStatusMsg({
                                        type: 'error',
                                        text: err instanceof Error ? err.message : 'No se pudo eliminar.'
                                      });
                                    }
                                    setConfirmAction(null);
                                  }
                                });
                              }}
                              title="Eliminar usuario"
                              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-transparent hover:border-slate-300 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add / Edit inline user form */}
                {userFormMode !== 'closed' && (
                  <div className="pt-2.5 border-t border-slate-300 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={userFormName}
                        onChange={(e) => setUserFormName(e.target.value)}
                        placeholder="Nombre de usuario"
                        className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                      <div className="relative">
                        <input
                          type={showUserFormPass ? 'text' : 'password'}
                          value={userFormPassword}
                          onChange={(e) => setUserFormPassword(e.target.value)}
                          placeholder="Contraseña (mín. 4)"
                          className="w-full h-8 pl-2.5 pr-8 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowUserFormPass(!showUserFormPass)}
                          className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showUserFormPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUserFormMode('closed');
                          setUserStatusMsg(null);
                        }}
                        className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserStatusMsg(null);
                          try {
                            if (userFormMode === 'add') {
                              const created = registerAppUser(userFormName, userFormPassword);
                              setAppUsers(getAppUsersList());
                              setUserFormMode('closed');
                              setUserStatusMsg({
                                type: 'success',
                                text: `Usuario "${created.username}" agregado.`
                              });
                            } else {
                              const updated = updateAppUser(
                                editingOriginalUsername,
                                userFormName,
                                userFormPassword
                              );
                              if (
                                currentUser &&
                                editingOriginalUsername.toLowerCase() === currentUser.toLowerCase() &&
                                onChangeCurrentUser
                              ) {
                                onChangeCurrentUser(updated.username);
                              }
                              setAppUsers(getAppUsersList());
                              setUserFormMode('closed');
                              setUserStatusMsg({
                                type: 'success',
                                text: `Usuario "${updated.username}" actualizado.`
                              });
                            }
                          } catch (err) {
                            setUserStatusMsg({
                              type: 'error',
                              text: err instanceof Error ? err.message : 'No se pudo guardar.'
                            });
                          }
                        }}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                )}

                {userStatusMsg && (
                  <p
                    className={`text-xs px-2.5 py-1.5 rounded-lg font-semibold border ${
                      userStatusMsg.type === 'success'
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : 'text-slate-800 bg-slate-100 border-slate-300'
                    }`}
                  >
                    {userStatusMsg.text}
                  </p>
                )}
              </div>

              {/* Clear all data */}
              <div className="bg-slate-100 p-3.5 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-900">Limpiar Todo el Sistema</h4>
                  <button
                    onClick={() => {
                      setConfirmAction({
                        title: '¿Limpiar todo el sistema?',
                        message: 'Se borrarán todos los empleados, horas y registros. Esta acción dejará la aplicación en blanco.',
                        onConfirm: () => {
                          onClearAllData();
                          setResetSuccess(true);
                          setTimeout(() => setResetSuccess(false), 2500);
                          setConfirmAction(null);
                        }
                      });
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Limpiar Todo</span>
                  </button>
                </div>
                {resetSuccess && (
                  <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold mt-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>¡Sistema reiniciado en limpio con éxito!</span>
                  </div>
                )}
              </div>

              {/* Auto Updater / Version Card */}
              <div className="bg-slate-900 text-white p-3.5 rounded-xl border border-slate-800 shadow-inner">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-100">Actualizador del Sistema</h4>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      v{APP_VERSION}
                    </span>
                  </div>
                  <button
                    onClick={async () => {
                      if (window.electronUpdater) {
                        window.dispatchEvent(new Event('app-check-updates'));
                        return;
                      }
                      setUpdateStatus('checking');
                      try {
                        const res = await checkForAppUpdates();
                        setUpdateInfo(res);
                        setNewVersionFound(res.latestVersion || APP_VERSION);
                        if (res.hasUpdate) {
                          setUpdateStatus('available');
                        } else {
                          setUpdateStatus('latest');
                        }
                      } catch (err) {
                        setUpdateStatus('error');
                      }
                    }}
                    disabled={updateStatus === 'checking'}
                    className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
                    <span>{updateStatus === 'checking' ? 'Buscando...' : 'Buscar'}</span>
                  </button>
                </div>

                {/* Status: Checking in progress */}
                {updateStatus === 'checking' && (
                  <div className="mt-3 p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 flex items-center gap-2 text-xs text-slate-300">
                    <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
                    <span>Consultando el servidor en la nube y GitHub Releases por nuevas versiones...</span>
                  </div>
                )}

                {/* Status: Already on the latest version */}
                {updateStatus === 'latest' && (
                  <div className="mt-3 p-3.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl space-y-2 animate-in fade-in duration-200">
                    <div className="flex items-center gap-2 text-xs text-emerald-300 font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Tu sistema está al día con la última versión (v{APP_VERSION}).</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1.5 border-t border-emerald-900/40">
                      <span>Verificado {updateInfo?.checkedAt ? `hoy a las ${updateInfo.checkedAt}` : 'recientemente'}</span>
                      <a
                        href={GITHUB_RELEASES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:text-blue-300 underline flex items-center gap-1 font-semibold"
                      >
                        <span>Ver descargas de instaladores .EXE en GitHub</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Status: New version available */}
                {updateStatus === 'available' && (
                  <div className="mt-3 p-3.5 bg-slate-800 border border-blue-500/50 rounded-xl space-y-2.5 shadow-lg animate-in fade-in duration-200">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-blue-400" />
                        <span className="text-xs font-bold text-blue-200">
                          ¡Nueva versión disponible: v{newVersionFound}!
                        </span>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/30 text-blue-200 border border-blue-500/40 font-bold">
                        v{newVersionFound}
                      </span>
                    </div>

                    {updateInfo?.details && (
                      <p className="text-[11px] text-slate-300 leading-snug">
                        {updateInfo.details}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        onClick={() => applyAppUpdate()}
                        className="flex-1 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Actualizar Web Ahora</span>
                      </button>

                      <a
                        href={updateInfo?.downloadUrl || GITHUB_RELEASES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold rounded-lg border border-slate-600 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-blue-400" />
                        <span>Descargar .EXE para PC</span>
                      </a>
                    </div>
                  </div>
                )}

                {/* Status: Error connecting */}
                {updateStatus === 'error' && (
                  <div className="mt-3 p-3.5 bg-slate-800 border border-slate-700 rounded-xl space-y-2 text-xs text-slate-200 animate-in fade-in duration-200">
                    <p className="font-semibold">
                      No se pudo conectar directamente con el servidor de actualizaciones.
                    </p>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-700">
                      <span className="text-[11px] text-slate-400">Versión actual instalada: v{APP_VERSION}</span>
                      <a
                        href={GITHUB_RELEASES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:text-blue-300 underline flex items-center gap-1 font-semibold"
                      >
                        <span>Abrir lanzamientos en GitHub</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 border border-slate-300 relative animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => setShowHelpModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-blue-600" />
              <span>¿Cómo funciona Gestion de Empleados?</span>
            </h3>

            <div className="mt-4 space-y-4 text-sm text-slate-600">
              <div className="flex gap-3">
                <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">
                  1
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900">Dos Entradas y Dos Salidas diarias</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Diseñado especialmente para jornadas con turno de mañana y turno de tarde (ej. 08:00 a 12:00 y de 14:00 a 18:00). Puede anotar las horas con un solo clic usando botones rápidos o escribiendo la hora.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center shrink-0">
                  2
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900">Suma Automática sin errores</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    El sistema suma instantáneamente las horas y minutos de ambos bloques, restando el intervalo del almuerzo automáticamente y acumulando el total en el mes.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-800 font-bold flex items-center justify-center shrink-0">
                  3
                </div>
                <div>
                  <h4 className="font-semibold text-slate-900">Arreglo y Pago a Fin de Mes</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    En la pestaña <strong className="text-slate-800">Arreglo de Fin de Mes</strong> verá el total de horas trabajadas en el mes multiplicado por el precio/hora del empleado, permitiendo registrar adelantos, ver el total a pagar y generar un <strong className="text-slate-800">Recibo imprimible</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 bg-blue-50 p-3 rounded-xl border border-blue-100 text-xs text-blue-800 font-medium">
              💡 <strong>Consejo rápido:</strong> En la pestaña <strong>Carga Diaria</strong> puede usar el botón <em>"Turno Estándar (8h)"</em> para rellenar automáticamente la jornada típica del empleado en 1 segundo.
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowHelpModal(false)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Modal */}
      {showWhatsAppModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 shadow-xl border border-slate-300">
            <div className="flex items-center justify-between border-b border-slate-300 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-emerald-600 fill-emerald-100" />
                <span>Enviar Arreglo por WhatsApp</span>
              </h3>
              <button
                onClick={() => setShowWhatsAppModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* Language Selector: Español vs Alemán */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-300">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Idioma del Mensaje / Sprache:</span>
                  </label>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {waLanguage === 'es' ? '🇪🇸 Español' : '🇩🇪 Deutsch (Alemán)'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetWaLanguage('es')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      waLanguage === 'es'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>🇪🇸</span>
                    <span>Español</span>
                    {waLanguage === 'es' && <Check className="w-3.5 h-3.5 ml-1" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetWaLanguage('de')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                      waLanguage === 'de'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <span>🇩🇪</span>
                    <span>Alemán (Deutsch)</span>
                    {waLanguage === 'de' && <Check className="w-3.5 h-3.5 ml-1" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Seleccionar Empleado
                </label>
                <select
                  value={waEmpId}
                  onChange={(e) => handleEmpChange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 text-slate-800 rounded-xl px-3 py-2 text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  {employeesList.map(e => (
                    <option key={e.id} value={e.id}>
                      {e.name} — {e.role} {e.phone ? `(${e.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Mensaje de Arreglo o Resumen de Horas
                </label>
                <textarea
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  rows={4}
                  placeholder="Escribe aquí el mensaje para enviar por WhatsApp..."
                  className="w-full bg-slate-50 border border-slate-300 text-slate-800 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  💡 Puedes editar el texto antes de enviarlo. Al hacer clic abajo, se abrirá WhatsApp con el mensaje pre-cargado.
                </p>
              </div>

              <div className="bg-blue-50/80 p-3 rounded-xl border border-blue-200 flex items-center justify-between text-xs text-blue-800">
                <span className="font-semibold">Moneda configurada:</span>
                <span className="font-bold text-blue-900 bg-blue-100 px-2.5 py-1 rounded-lg">
                  {currency.symbol} ({currency.code})
                </span>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-300">
                <button
                  onClick={() => setShowWhatsAppModal(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSendWhatsApp}
                  className="flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>Abrir en WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message}
        icon={confirmAction?.icon}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => confirmAction?.onConfirm()}
      />
    </>
  );
};
