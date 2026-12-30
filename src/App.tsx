/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Employee, 
  DailyTimeRecord, 
  MonthlySettlementAdjustment, 
  VacationEntry,
  PaymentReceipt,
  ActiveTab, 
  CurrencyConfig 
} from './types';
import { 
  loadEmployeesFromStorage, 
  saveEmployeesToStorage, 
  loadRecordsFromStorage, 
  saveRecordsToStorage, 
  loadAdjustmentsFromStorage, 
  saveAdjustmentsToStorage, 
  loadVacationsFromStorage,
  saveVacationsToStorage,
  loadPaymentReceiptsFromStorage,
  savePaymentReceiptsToStorage,
  loadCurrencyFromStorage,
  saveCurrencyToStorage,
  resetAllStorageToDefaults, 
  loadSampleDemoData
} from './data/mockData';
import { 
  getTodayDateStr, 
  getCurrentMonthStr, 
  calculateDailyTotalHours, 
  getAllDaysInMonth, 
  isSunday 
} from './utils/timeUtils';
import { Header } from './components/Header';
import { DailyEntryView } from './components/DailyEntryView';
import { MonthlyGridView } from './components/MonthlyGridView';
import { MonthlySettlementView } from './components/MonthlySettlementView';
import { PaymentReceiptsView } from './components/PaymentReceiptsView';
import { AguinaldoView } from './components/AguinaldoView';
import { EmployeeManagementView } from './components/EmployeeManagementView';
import { ExEmployeesView } from './components/ExEmployeesView';
import { LocationMapView } from './components/LocationMapView';
import { SidebarNav } from './components/SidebarNav';
import { LoginScreen } from './components/LoginScreen';
import { AutoUpdater } from './components/AutoUpdater';
import { BackupNag } from './components/BackupNag';
import { EmployeeMobilePortal } from './components/EmployeeMobilePortal';
import { FaceKioskApp } from './components/FaceKioskApp';
import { 
  syncEmployeesToCloud, 
  syncRecordsToCloud, 
  syncAdjustmentsToCloud,
  syncVacationsToCloud,
  syncPaymentReceiptsToCloud,
  syncCurrencyToCloud,
  fetchCloudState 
} from './utils/syncService';
import {
  BackupSettings,
  DailyBackupResult,
  loadBackupSettings,
  subscribeBackupSettings,
  markUserChange,
  snoozeBackupNag,
  recordCloudSyncResult,
  getBackupNagDays,
  runDailyBackup,
  exportManualBackup,
  importJson
} from './utils/backupService';

export default function App() {
  const [currentUser, setCurrentUser] = useState<string | null>(() => {
    try {
      localStorage.removeItem('current_user');
    } catch {
      // ignore
    }
    return null;
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('daily');
  const [dateStr, setDateStr] = useState<string>(getTodayDateStr());
  const [monthStr, setMonthStr] = useState<string>(getCurrentMonthStr());
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);

  const [employees, setEmployees] = useState<Employee[]>(() => loadEmployeesFromStorage());
  const [records, setRecords] = useState<DailyTimeRecord[]>(() => loadRecordsFromStorage());
  const [adjustments, setAdjustments] = useState<MonthlySettlementAdjustment[]>(() => loadAdjustmentsFromStorage());
  const [vacations, setVacations] = useState<VacationEntry[]>(() => loadVacationsFromStorage());
  const [paymentReceipts, setPaymentReceipts] = useState<PaymentReceipt[]>(() => loadPaymentReceiptsFromStorage());
  const [currency, setCurrency] = useState<CurrencyConfig>(() => loadCurrencyFromStorage());
  const deletedEmployeeIdsRef = useRef<Set<string>>(new Set());
  const deletedReceiptIdsRef = useRef<Set<string>>(new Set());

  const [backupSettings, setBackupSettings] = useState<BackupSettings>(() => loadBackupSettings());
  const [nagTickNow, setNagTickNow] = useState<number>(() => Date.now());
  const dailyBackupTimerRef = useRef<number | null>(null);
  const latestBusinessDataRef = useRef({
    employees,
    records,
    adjustments,
    vacations,
    paymentReceipts,
    currency
  });
  latestBusinessDataRef.current = {
    employees,
    records,
    adjustments,
    vacations,
    paymentReceipts,
    currency
  };

  useEffect(() => {
    const unsub = subscribeBackupSettings(setBackupSettings);
    const tickInterval = window.setInterval(() => setNagTickNow(Date.now()), 60000);
    return () => {
      unsub();
      window.clearInterval(tickInterval);
      if (dailyBackupTimerRef.current) {
        window.clearTimeout(dailyBackupTimerRef.current);
      }
    };
  }, []);

  // Mark a real user edit (NOT called by incoming cloud updates / saveQuiet) and schedule daily backup
  const recordUserEdit = () => {
    const nextSettings = markUserChange();
    if (nextSettings.autoBackup) {
      if (dailyBackupTimerRef.current) {
        window.clearTimeout(dailyBackupTimerRef.current);
      }
      dailyBackupTimerRef.current = window.setTimeout(() => {
        runDailyBackup(latestBusinessDataRef.current).catch(err =>
          console.debug('Auto daily backup error:', err)
        );
      }, 600);
    }
  };

  const backupNagDays = getBackupNagDays(backupSettings, nagTickNow);

  // Listen to global Google Maps quota-exceeded event
  useEffect(() => {
    const handleQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('current_user');
    setCurrentUser(null);
  };

  // Set default selected employee (active only) when employees load or change
  useEffect(() => {
    const activeEmps = employees.filter(e => e.active);
    const isCurrentActive = activeEmps.some(e => e.id === selectedEmployeeId);
    if (!isCurrentActive) {
      setSelectedEmployeeId(activeEmps[0]?.id || '');
    }
  }, [employees, selectedEmployeeId]);

  // Persist and auto-sync whenever changes occur
  useEffect(() => {
    saveEmployeesToStorage(employees);
    if (employees.length > 0) {
      syncEmployeesToCloud(employees)
        .then(ok => recordCloudSyncResult(ok))
        .catch(() => recordCloudSyncResult(false));
    }
  }, [employees]);

  useEffect(() => {
    saveRecordsToStorage(records);
    if (records.length > 0) {
      syncRecordsToCloud(records)
        .then(ok => recordCloudSyncResult(ok))
        .catch(() => recordCloudSyncResult(false));
    }
  }, [records]);

  useEffect(() => {
    saveAdjustmentsToStorage(adjustments);
    if (adjustments.length > 0) {
      syncAdjustmentsToCloud(adjustments)
        .then(ok => recordCloudSyncResult(ok))
        .catch(() => recordCloudSyncResult(false));
    }
  }, [adjustments]);

  useEffect(() => {
    saveVacationsToStorage(vacations);
    if (vacations.length > 0) {
      syncVacationsToCloud(vacations)
        .then(ok => recordCloudSyncResult(ok))
        .catch(() => recordCloudSyncResult(false));
    }
  }, [vacations]);

  useEffect(() => {
    savePaymentReceiptsToStorage(paymentReceipts);
    if (paymentReceipts.length > 0) {
      syncPaymentReceiptsToCloud(paymentReceipts)
        .then(ok => recordCloudSyncResult(ok))
        .catch(() => recordCloudSyncResult(false));
    }
  }, [paymentReceipts]);

  useEffect(() => {
    saveCurrencyToStorage(currency);
    syncCurrencyToCloud(currency)
      .then(ok => recordCloudSyncResult(ok))
      .catch(() => recordCloudSyncResult(false));
  }, [currency]);

  // Pull latest updates from Cloud (employee device punches, adjustments, vacations, currency)
  useEffect(() => {
    const pullCloudUpdates = async () => {
      try {
        const cloudData = await fetchCloudState();
        if (cloudData) {
          // Merge employees if cloud has extra ones or newly linked devices
          if (cloudData.employees && cloudData.employees.length > 0) {
            setEmployees(prev => {
              const filteredCloud = cloudData.employees.filter(
                ce => !deletedEmployeeIdsRef.current.has(ce.id)
              );
              if (prev.length === 0) return filteredCloud;
              const map = new Map<string, Employee>(prev.map(e => [e.id, e]));
              let hasChanges = false;
              filteredCloud.forEach(ce => {
                if (!map.has(ce.id)) {
                  map.set(ce.id, ce);
                  hasChanges = true;
                } else {
                  const ex = map.get(ce.id);
                  if (ex) {
                    const needsDeviceLink = ce.deviceLinked && !ex.deviceLinked;
                    const cloudFaces = ce.faceDescriptors?.length || 0;
                    const localFaces = ex.faceDescriptors?.length || 0;
                    const needsFaceUpdate =
                      cloudFaces > localFaces ||
                      (ce.faceRegisteredAt && ce.faceRegisteredAt !== ex.faceRegisteredAt && cloudFaces > 0);
                    if (needsDeviceLink || needsFaceUpdate) {
                      map.set(ce.id, {
                        ...ex,
                        ...(needsDeviceLink ? { deviceLinked: true, deviceLinkedAt: ce.deviceLinkedAt } : {}),
                        ...(needsFaceUpdate
                          ? {
                              faceDescriptors: ce.faceDescriptors,
                              facePhoto: ce.facePhoto,
                              faceRegisteredAt: ce.faceRegisteredAt
                            }
                          : {})
                      });
                      hasChanges = true;
                    }
                  }
                }
              });
              return hasChanges ? Array.from(map.values()) : prev;
            });
          }

          // Merge records (especially punches captured on mobile devices)
          if (cloudData.records && cloudData.records.length > 0) {
            setRecords(prev => {
              if (prev.length === 0) return cloudData.records;
              const map = new Map<string, DailyTimeRecord>(prev.map(r => [`${r.employeeId}_${r.dateStr}`, r]));
              let hasChanges = false;
              cloudData.records.forEach(cr => {
                const key = `${cr.employeeId}_${cr.dateStr}`;
                const ex = map.get(key);
                if (!ex) {
                  map.set(key, cr);
                  hasChanges = true;
                } else {
                  const cloudPunchesCount = cr.punches?.length || 0;
                  const localPunchesCount = ex.punches?.length || 0;
                  if (cloudPunchesCount > localPunchesCount || (cr.totalHours && !ex.totalHours)) {
                    map.set(key, { ...ex, ...cr });
                    hasChanges = true;
                  }
                }
              });
              return hasChanges ? Array.from(map.values()) : prev;
            });
          }

          // Merge adjustments (settlements / payments shown in mobile payments history)
          if (cloudData.adjustments && cloudData.adjustments.length > 0) {
            setAdjustments(prev => {
              if (prev.length === 0) return cloudData.adjustments!;
              const map = new Map<string, MonthlySettlementAdjustment>(prev.map(a => [a.id, a]));
              let hasChanges = false;
              cloudData.adjustments!.forEach(ca => {
                const ex = map.get(ca.id);
                if (!ex || (ca.isPaid && !ex.isPaid) || ca.bonusAmount !== ex.bonusAmount || ca.advanceAmount !== ex.advanceAmount) {
                  map.set(ca.id, ca);
                  hasChanges = true;
                }
              });
              return hasChanges ? Array.from(map.values()) : prev;
            });
          }

          // Merge vacations (requests from mobile app & approvals from admin)
          if (cloudData.vacations && cloudData.vacations.length > 0) {
            setVacations(prev => {
              if (prev.length === 0) return cloudData.vacations!;
              const map = new Map<string, VacationEntry>(prev.map(v => [v.id, v]));
              let hasChanges = false;
              cloudData.vacations!.forEach(cv => {
                const ex = map.get(cv.id);
                if (!ex || ex.status !== cv.status) {
                  map.set(cv.id, cv);
                  hasChanges = true;
                }
              });
              return hasChanges ? Array.from(map.values()) : prev;
            });
          }

          // Merge payment receipts
          if (cloudData.paymentReceipts && cloudData.paymentReceipts.length > 0) {
            setPaymentReceipts(prev => {
              const filteredCloud = cloudData.paymentReceipts!.filter(
                cr => !deletedReceiptIdsRef.current.has(cr.id)
              );
              if (prev.length === 0) return filteredCloud;
              const map = new Map<string, PaymentReceipt>(prev.map(r => [r.id, r]));
              let hasChanges = false;
              filteredCloud.forEach(cr => {
                if (!map.has(cr.id)) {
                  map.set(cr.id, cr);
                  hasChanges = true;
                }
              });
              return hasChanges ? Array.from(map.values()) : prev;
            });
          }

          if (cloudData.currency && cloudData.currency.symbol) {
            setCurrency(prev =>
              prev.code === cloudData.currency!.code && prev.symbol === cloudData.currency!.symbol
                ? prev
                : cloudData.currency!
            );
          }

          if (loadBackupSettings().cloudPendingCount === 0) {
            recordCloudSyncResult(true);
          }
        }
      } catch (err) {
        console.debug('Background cloud pull error:', err);
      }
    };

    pullCloudUpdates();
    const interval = setInterval(pullCloudUpdates, 20000);
    return () => clearInterval(interval);
  }, []);

  // Update a single DailyTimeRecord
  const handleUpdateRecord = (updatedRecord: DailyTimeRecord) => {
    recordUserEdit();
    setRecords(prev => {
      const idx = prev.findIndex(r => r.id === updatedRecord.id || (r.employeeId === updatedRecord.employeeId && r.dateStr === updatedRecord.dateStr));
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedRecord;
        return copy;
      }
      return [...prev, updatedRecord];
    });
  };

  // Bulk fill standard workday hours for all active employees on the currently selected date
  const handleFillAllDefault = () => {
    recordUserEdit();
    const activeEmps = employees.filter(e => e.active);
    const newRecords = [...records];

    activeEmps.forEach(emp => {
      const id = `${emp.id}_${dateStr}`;
      const entry1 = emp.defaultEntry1 || '07:00';
      const exit1 = emp.defaultExit1 || '11:30';
      const entry2 = emp.defaultEntry2 || '12:30';
      const exit2 = emp.defaultExit2 || '17:30';
      const existing = newRecords.find(r => r.id === id || (r.employeeId === emp.id && r.dateStr === dateStr));
      const intermediateExits = existing?.intermediateExits || [];
      const totalHours = calculateDailyTotalHours(entry1, exit1, entry2, exit2, intermediateExits);

      const idx = newRecords.findIndex(r => r.id === id || (r.employeeId === emp.id && r.dateStr === dateStr));
      const updated: DailyTimeRecord = {
        id,
        employeeId: emp.id,
        dateStr,
        entry1,
        exit1,
        entry2,
        exit2,
        intermediateExits,
        isAbsent: false,
        totalHours
      };

      if (idx >= 0) {
        newRecords[idx] = updated;
      } else {
        newRecords.push(updated);
      }
    });

    setRecords(newRecords);
  };

  // Employee management handlers
  const handleAddEmployee = (newEmpData: Omit<Employee, 'id'>) => {
    recordUserEdit();
    const newId = `emp-${Date.now()}`;
    const newEmp: Employee = {
      ...newEmpData,
      id: newId
    };
    setEmployees(prev => [...prev, newEmp]);
    if (!selectedEmployeeId) {
      setSelectedEmployeeId(newId);
    }
  };

  const handleUpdateEmployee = (updatedEmp: Employee) => {
    recordUserEdit();
    setEmployees(prev => prev.map(e => e.id === updatedEmp.id ? updatedEmp : e));
  };

  const handleDeleteEmployee = (id: string) => {
    recordUserEdit();
    deletedEmployeeIdsRef.current.add(id);
    setEmployees(prev => {
      const next = prev.filter(e => e.id !== id);
      syncEmployeesToCloud(next)
        .then(ok => recordCloudSyncResult(ok))
        .catch(() => recordCloudSyncResult(false));
      return next;
    });
    if (selectedEmployeeId === id) {
      const remaining = employees.filter(e => e.id !== id);
      setSelectedEmployeeId(remaining.length > 0 ? remaining[0].id : '');
    }
  };

  const handleUpdateEmployeeRate = (employeeId: string, newRate: number, effectiveDate?: string) => {
    recordUserEdit();
    setEmployees(prev => prev.map(emp => {
      if (emp.id === employeeId) {
        const effDate = effectiveDate || getTodayDateStr();
        const existingHistory = emp.rateHistory && emp.rateHistory.length > 0 
          ? [...emp.rateHistory] 
          : [
              { 
                effectiveDate: emp.startDate || '2024-01-01', 
                rate: emp.hourlyRate || newRate, 
                notes: 'Tarifa inicial' 
              }
            ];
        const matchIdx = existingHistory.findIndex(h => h.effectiveDate === effDate);
        if (matchIdx >= 0) {
          existingHistory[matchIdx] = { ...existingHistory[matchIdx], rate: newRate };
        } else {
          existingHistory.push({
            effectiveDate: effDate,
            rate: newRate,
            notes: 'Ajuste / Aumento salarial'
          });
        }
        existingHistory.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

        return { 
          ...emp, 
          hourlyRate: newRate,
          rateHistory: existingHistory
        };
      }
      return emp;
    }));
  };

  // Settlement adjustments handler
  const handleUpdateAdjustment = (updatedAdj: MonthlySettlementAdjustment) => {
    recordUserEdit();
    setAdjustments(prev => {
      const targetPeriodKey = updatedAdj.periodKey || updatedAdj.monthStr;
      const idx = prev.findIndex(a => {
        if (a.id === updatedAdj.id) return true;
        const aPeriodKey = a.periodKey || a.monthStr;
        return a.employeeId === updatedAdj.employeeId && aPeriodKey === targetPeriodKey;
      });
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updatedAdj;
        return copy;
      }
      return [...prev, updatedAdj];
    });
  };

  const handleAddVacationRequest = (vac: VacationEntry) => {
    recordUserEdit();
    setVacations(prev => {
      const idx = prev.findIndex(v => v.id === vac.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = vac;
        return copy;
      }
      return [vac, ...prev];
    });
  };

  const handleUpdateVacationsList = (nextVacations: VacationEntry[]) => {
    recordUserEdit();
    setVacations(nextVacations);
  };

  const handleSetCurrency = (nextCurrency: CurrencyConfig) => {
    recordUserEdit();
    setCurrency(nextCurrency);
  };

  const handleSavePaymentReceipt = (receipt: PaymentReceipt) => {
    recordUserEdit();
    setPaymentReceipts(prev => {
      const idx = prev.findIndex(r => r.id === receipt.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = receipt;
        return copy;
      }
      return [receipt, ...prev];
    });
  };

  const handleDeletePaymentReceipt = (id: string) => {
    recordUserEdit();
    const deletedReceipt = paymentReceipts.find(r => r.id === id);
    const remainingReceipts = paymentReceipts.filter(r => r.id !== id);
    deletedReceiptIdsRef.current.add(id);
    setPaymentReceipts(remainingReceipts);
    syncPaymentReceiptsToCloud(remainingReceipts)
      .then(ok => recordCloudSyncResult(ok))
      .catch(() => recordCloudSyncResult(false));

    if (deletedReceipt) {
      const stillHasReceiptForPeriod = remainingReceipts.some(
        r => r.employeeId === deletedReceipt.employeeId && r.periodKey === deletedReceipt.periodKey
      );
      if (!stillHasReceiptForPeriod) {
        setAdjustments(prev =>
          prev.map(adj => {
            const adjKey = adj.periodKey || adj.monthStr;
            if (adj.employeeId === deletedReceipt.employeeId && adjKey === deletedReceipt.periodKey && adj.isPaid) {
              return { ...adj, isPaid: false, paidAt: undefined };
            }
            return adj;
          })
        );
      }
    }
  };

  // Clear all data (clean slate)
  const handleClearAllData = () => {
    recordUserEdit();
    resetAllStorageToDefaults();
    setEmployees([]);
    setRecords([]);
    setAdjustments([]);
    setVacations([]);
    setPaymentReceipts([]);
    setSelectedEmployeeId('');
    setDateStr(getTodayDateStr());
    setMonthStr(getCurrentMonthStr());
  };

  // Load sample demo data
  const handleLoadDemoData = () => {
    recordUserEdit();
    const demo = loadSampleDemoData();
    setEmployees(demo.employees);
    setRecords(demo.records);
    setAdjustments(demo.adjustments);
    if (demo.employees.length > 0) {
      setSelectedEmployeeId(demo.employees[0].id);
    }
  };

  // Export & Import backup JSON (business data only, leaves out settings/passwords/tokens)
  const handleExportData = async () => {
    await exportManualBackup(latestBusinessDataRef.current);
  };

  const handleBackupNow = async (): Promise<DailyBackupResult> => {
    return await runDailyBackup(latestBusinessDataRef.current, { isManualNow: true });
  };

  const handleImportData = (jsonStr: string) => {
    const imported = importJson(jsonStr);
    deletedEmployeeIdsRef.current.clear();
    deletedReceiptIdsRef.current.clear();

    setEmployees(imported.employees);
    setRecords(imported.records);
    setAdjustments(imported.adjustments);
    setVacations(imported.vacations);
    setPaymentReceipts(imported.paymentReceipts);
    setCurrency(imported.currency);

    const firstActive = imported.employees.find(e => e.active) || imported.employees[0];
    setSelectedEmployeeId(firstActive ? firstActive.id : '');

    // Mark restored data as pending upload so cloud stays identical
    recordUserEdit();
    Promise.all([
      syncEmployeesToCloud(imported.employees),
      syncRecordsToCloud(imported.records),
      syncAdjustmentsToCloud(imported.adjustments),
      syncVacationsToCloud(imported.vacations),
      syncPaymentReceiptsToCloud(imported.paymentReceipts),
      syncCurrencyToCloud(imported.currency)
    ])
      .then(results => recordCloudSyncResult(results.every(Boolean)))
      .catch(() => recordCloudSyncResult(false));
  };

  const [mobilePortalLicense, setMobilePortalLicense] = useState<string>('');

  // Decide if the app should open in Fixed Company Face Kiosk mode
  const [isFaceKioskActive, setIsFaceKioskActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const urlParams = new URLSearchParams(window.location.search);
    const isExplicitKiosk =
      urlParams.get('portal') === 'kiosco' ||
      window.location.hash.includes('kiosco');
    if (isExplicitKiosk) {
      localStorage.setItem('control_horas_kiosk_mode', 'true');
      return true;
    }
    const hasAdminSession = Boolean(localStorage.getItem('current_user'));
    if (!hasAdminSession && localStorage.getItem('control_horas_kiosk_mode') === 'true') {
      return true;
    }
    return false;
  });

  // Decide if the app should open in Employee Mobile Portal mode
  const [isEmployeePortalActive, setIsEmployeePortalActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('portal') === 'kiosco' || window.location.hash.includes('kiosco')) {
      return false;
    }
    const hasDeviceLicense = Boolean(localStorage.getItem('control_horas_device_license'));
    const isExplicitPortal = (
      urlParams.get('portal') === 'empleado' ||
      window.location.hash.includes('portal-empleado') ||
      Boolean(urlParams.get('licencia'))
    );
    const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth <= 768;

    // 1. If URL explicitly requests the employee portal
    if (isExplicitPortal) return true;
    // 2. On mobile devices (either with a saved license or by default without kiosk mode), open employee portal
    if (isMobileDevice && (hasDeviceLicense || localStorage.getItem('control_horas_kiosk_mode') !== 'true')) return true;
    return false;
  });

  // Handle URL activation parameters (e.g. employee scanning QR code or clicking WhatsApp link from phone)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    let hashQuery = window.location.hash;
    if (hashQuery.includes('?')) {
      hashQuery = hashQuery.split('?')[1];
    } else {
      hashQuery = hashQuery.replace(/^#/, '');
    }
    const hashParams = new URLSearchParams(hashQuery);

    const licencia = (urlParams.get('licencia') || hashParams.get('licencia') || '').trim().toUpperCase();
    const empName = urlParams.get('emp_name') || hashParams.get('emp_name') || '';
    const empId = urlParams.get('emp_id') || hashParams.get('emp_id') || '';
    const empRole = urlParams.get('emp_role') || hashParams.get('emp_role') || 'Operario';

    if (licencia && empName) {
      // Auto-register employee on this device if not present
      setEmployees(prev => {
        const existingIdx = prev.findIndex(
          e => (e.licenseKey && e.licenseKey.trim().toUpperCase() === licencia) || (empId && e.id === empId)
        );
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = {
            ...copy[existingIdx],
            licenseKey: licencia,
            active: true,
            licenseActive: true,
            deviceLinked: true
          };
          return copy;
        } else {
          const newEmp: Employee = {
            id: empId || `emp-${Date.now()}`,
            name: decodeURIComponent(empName),
            role: decodeURIComponent(empRole),
            licenseKey: licencia,
            licenseActive: true,
            deviceLinked: true,
            deviceLinkedAt: new Date().toISOString(),
            active: true,
            hourlyRate: 18000
          };
          return [...prev, newEmp];
        }
      });

      // Save device activation locally so the phone stays activated permanently
      localStorage.setItem('control_horas_device_license', licencia);
      setMobilePortalLicense(licencia);
      setIsEmployeePortalActive(true);
    }
  }, []);

  const getUrlLicenseParam = () => {
    if (typeof window === 'undefined') return '';
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('licencia')) return urlParams.get('licencia') || '';
    if (window.location.hash.includes('licencia=')) {
      const match = window.location.hash.match(/licencia=([^&]+)/);
      if (match) return decodeURIComponent(match[1]);
    }
    return '';
  };

  const quotaBanner = quotaExceeded ? (
    <div className="bg-slate-100 border-b border-slate-300 text-slate-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-blue-700 hover:text-blue-900"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Dedicated Fixed Company Facial Recognition Kiosk App
  if (isFaceKioskActive || activeTab === 'face-kiosk') {
    const isStandaloneKiosk =
      !currentUser ||
      localStorage.getItem('control_horas_kiosk_mode') === 'true' ||
      window.location.search.includes('portal=kiosco') ||
      window.location.hash.includes('kiosco');

    return (
      <>
        {quotaBanner}
        <FaceKioskApp
          employees={employees}
          records={records}
          onUpdateEmployee={handleUpdateEmployee}
          onUpdateRecord={handleUpdateRecord}
          isAdminLoggedIn={Boolean(currentUser)}
          onExitToAdmin={
            isStandaloneKiosk
              ? undefined
              : () => {
                  localStorage.removeItem('control_horas_kiosk_mode');
                  setIsFaceKioskActive(false);
                  setActiveTab('daily');
                  if (window.location.hash.includes('kiosco')) {
                    window.location.hash = '';
                  }
                }
          }
        />
      </>
    );
  }

  // Direct Mobile Portal Access for Employees (does not require admin user/password)
  if (isEmployeePortalActive || activeTab === 'mobile-portal') {
    return (
      <>
        {quotaBanner}
        <EmployeeMobilePortal
          employees={employees}
          records={records}
          adjustments={adjustments}
          vacations={vacations}
          currency={currency}
          onUpdateEmployee={handleUpdateEmployee}
          onUpdateRecord={handleUpdateRecord}
          onAddVacationRequest={handleAddVacationRequest}
          isAdminLoggedIn={Boolean(currentUser)}
          onExitToAdmin={() => {
            setIsEmployeePortalActive(false);
            setMobilePortalLicense('');
            setActiveTab('daily');
            if (window.location.hash.includes('portal-empleado')) {
              window.location.hash = '';
            }
          }}
          onSwitchToAdmin={() => {
            setIsEmployeePortalActive(false);
            setMobilePortalLicense('');
            setActiveTab('daily');
            if (window.location.hash.includes('portal-empleado')) {
              window.location.hash = '';
            }
          }}
          initialLicenseParam={mobilePortalLicense || getUrlLicenseParam()}
        />
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        {quotaBanner}
        <LoginScreen 
          onLoginSuccess={(user) => setCurrentUser(user)} 
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 flex flex-col font-sans">
      {quotaBanner}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currency={currency}
        setCurrency={handleSetCurrency}
        onClearAllData={handleClearAllData}
        onExportData={handleExportData}
        onImportData={handleImportData}
        onBackupNow={handleBackupNow}
        backupSettings={backupSettings}
        currentUser={currentUser}
        onLogout={handleLogout}
        onChangeCurrentUser={setCurrentUser}
      />

      <div className="flex-1 flex flex-col lg:flex-row w-full">
        {/* Left Column Navigation Options - Fixed/docked to the left side on desktop */}
        <aside className="w-full px-3 pt-4 sm:px-6 lg:px-0 lg:pt-0 lg:w-[275px] xl:w-[300px] shrink-0 lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto lg:bg-white lg:border-r lg:border-slate-300 lg:z-20 print:hidden">
          <SidebarNav
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            exEmployeesCount={employees.filter(e => !e.active).length}
            receiptsCount={paymentReceipts.length}
          />
        </aside>

        {/* Main Content + Footer Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <BackupNag
            daysWithoutBackup={backupNagDays}
            onSaveNow={handleExportData}
            onSnooze={() => snoozeBackupNag()}
          />
          <main className="flex-1 w-full max-w-[1640px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6">
            {activeTab === 'daily' && (
              <DailyEntryView
                dateStr={dateStr}
                setDateStr={setDateStr}
                employees={employees}
                records={records}
                currency={currency}
                onUpdateRecord={handleUpdateRecord}
              />
            )}

            {activeTab === 'monthly' && (
              <MonthlyGridView
                monthStr={monthStr}
                setMonthStr={setMonthStr}
                selectedEmployeeId={selectedEmployeeId}
                setSelectedEmployeeId={setSelectedEmployeeId}
                employees={employees}
                records={records}
                currency={currency}
                onUpdateRecord={handleUpdateRecord}
                onGoToSettlement={() => setActiveTab('settlement')}
              />
            )}

            {activeTab === 'settlement' && (
              <MonthlySettlementView
                monthStr={monthStr}
                setMonthStr={setMonthStr}
                selectedEmployeeId={selectedEmployeeId}
                setSelectedEmployeeId={setSelectedEmployeeId}
                employees={employees}
                records={records}
                adjustments={adjustments}
                currency={currency}
                paymentReceipts={paymentReceipts}
                onUpdateEmployeeRate={handleUpdateEmployeeRate}
                onUpdateAdjustment={handleUpdateAdjustment}
                onUpdateEmployee={handleUpdateEmployee}
                onSavePaymentReceipt={handleSavePaymentReceipt}
                onGoToReceipts={() => setActiveTab('receipts')}
              />
            )}

            {activeTab === 'receipts' && (
              <PaymentReceiptsView
                receipts={paymentReceipts}
                employees={employees}
                records={records}
                currency={currency}
                onDeleteReceipt={handleDeletePaymentReceipt}
                onUpdateEmployee={handleUpdateEmployee}
                employeeScope="active"
              />
            )}

            {activeTab === 'aguinaldo' && (
              <AguinaldoView
                employees={employees}
                records={records}
                adjustments={adjustments}
                receipts={paymentReceipts}
                currency={currency}
                onUpdateEmployee={handleUpdateEmployee}
                employeeScope="active"
              />
            )}

            {activeTab === 'map' && (
              <LocationMapView
                dateStr={dateStr}
                setDateStr={setDateStr}
                monthStr={monthStr}
                setMonthStr={setMonthStr}
                employees={employees}
                records={records}
              />
            )}

            {activeTab === 'employees' && (
              <EmployeeManagementView
                employees={employees}
                currency={currency}
                vacations={vacations}
                onUpdateVacations={handleUpdateVacationsList}
                onAddEmployee={handleAddEmployee}
                onUpdateEmployee={handleUpdateEmployee}
                onDeleteEmployee={handleDeleteEmployee}
                onGoToExEmployees={() => setActiveTab('ex-employees')}
                onOpenMobilePortal={(key) => {
                  setMobilePortalLicense(key);
                  setIsEmployeePortalActive(true);
                  setActiveTab('mobile-portal');
                }}
                onOpenFaceKiosk={() => {
                  setIsFaceKioskActive(true);
                  setActiveTab('face-kiosk');
                }}
              />
            )}

            {activeTab === 'ex-employees' && (
              <ExEmployeesView
                employees={employees}
                records={records}
                adjustments={adjustments}
                receipts={paymentReceipts}
                currency={currency}
                onUpdateEmployee={handleUpdateEmployee}
                onDeleteEmployee={handleDeleteEmployee}
                onUpdateRecord={handleUpdateRecord}
                onDeleteReceipt={handleDeletePaymentReceipt}
                onGoToActiveEmployees={() => setActiveTab('employees')}
              />
            )}
          </main>

          {/* Footer */}
          <footer className="bg-white border-t border-slate-300 py-4 text-center text-xs text-slate-500 print:hidden">
            <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
              <p>
                ⏱️ <strong>Gestion de Empleados</strong> · Sistema con 2 Entradas y 2 Salidas Diarias
              </p>
              <p className="text-slate-400">
                Los datos se guardan de manera segura en tu navegador
              </p>
            </div>
          </footer>
        </div>
      </div>

      {/* Auto Updater Floating Banner */}
      <AutoUpdater />
    </div>
  );
}
