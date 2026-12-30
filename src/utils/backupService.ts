import {
  Employee,
  DailyTimeRecord,
  MonthlySettlementAdjustment,
  VacationEntry,
  PaymentReceipt,
  CurrencyConfig
} from '../types';
import { getTodayDateStr } from './timeUtils';
import { getApiBaseUrls } from './syncService';

export interface AppBusinessData {
  employees: Employee[];
  records: DailyTimeRecord[];
  adjustments: MonthlySettlementAdjustment[];
  vacations: VacationEntry[];
  paymentReceipts: PaymentReceipt[];
  currency: CurrencyConfig;
}

export interface BackupSettings {
  autoBackup: boolean;
  backupDir: string;
  lastExternalBackup: number;
  unsavedSince: number;
  nagSnoozeUntil: number;
  lastDailyBackupDate: string;
  lastDailyBackupFolder: string;
  lastDailyBackupIsExternal: boolean;
  lastCloudSyncAt: number;
  cloudPendingCount: number;
}

export interface DailyBackupResult {
  ok: boolean;
  fileName: string;
  folderLabel: string;
  usedFallback: boolean;
  isExternal: boolean;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const NAG_AFTER_MS = 2 * DAY_MS; // 2 days without external backup
export const DAILY_BACKUP_KEEP = 14;
export const DAILY_BACKUP_REGEX = /^backup_\d{4}-\d{2}-\d{2}\.json$/;

const SETTINGS_STORAGE_KEY = 'control_horas_backup_settings_v1';
const WEB_DAILY_BACKUPS_KEY = 'control_horas_daily_backups_v1';
const IDB_NAME = 'control_horas_backup_handles_db';
const IDB_STORE = 'handles';
const IDB_DIR_KEY = 'custom_backup_dir';

const DEFAULT_SETTINGS: BackupSettings = {
  autoBackup: true,
  backupDir: '',
  lastExternalBackup: 0,
  unsavedSince: 0,
  nagSnoozeUntil: 0,
  lastDailyBackupDate: '',
  lastDailyBackupFolder: '',
  lastDailyBackupIsExternal: false,
  lastCloudSyncAt: 0,
  cloudPendingCount: 0
};

type SettingsListener = (settings: BackupSettings) => void;
const listeners = new Set<SettingsListener>();

function emitSettings(settings: BackupSettings) {
  listeners.forEach((fn) => {
    try {
      fn(settings);
    } catch {}
  });
}

export function subscribeBackupSettings(fn: SettingsListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function loadBackupSettings(): BackupSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      autoBackup: typeof parsed.autoBackup === 'boolean' ? parsed.autoBackup : true,
      backupDir: typeof parsed.backupDir === 'string' ? parsed.backupDir : '',
      lastExternalBackup: typeof parsed.lastExternalBackup === 'number' ? parsed.lastExternalBackup : 0,
      unsavedSince: typeof parsed.unsavedSince === 'number' ? parsed.unsavedSince : 0,
      nagSnoozeUntil: typeof parsed.nagSnoozeUntil === 'number' ? parsed.nagSnoozeUntil : 0,
      lastDailyBackupDate: typeof parsed.lastDailyBackupDate === 'string' ? parsed.lastDailyBackupDate : '',
      lastDailyBackupFolder: typeof parsed.lastDailyBackupFolder === 'string' ? parsed.lastDailyBackupFolder : '',
      lastDailyBackupIsExternal: Boolean(parsed.lastDailyBackupIsExternal),
      lastCloudSyncAt: typeof parsed.lastCloudSyncAt === 'number' ? parsed.lastCloudSyncAt : 0,
      cloudPendingCount: typeof parsed.cloudPendingCount === 'number' ? parsed.cloudPendingCount : 0
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveBackupSettings(patch: Partial<BackupSettings>): BackupSettings {
  const next: BackupSettings = {
    ...loadBackupSettings(),
    ...patch
  };
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  emitSettings(next);
  return next;
}

export function isElectronEnvironment(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (window.electronBackup) return true;
    const req = (window as any).require;
    if (typeof req === 'function') {
      const electron = req('electron');
      return Boolean(electron && electron.ipcRenderer);
    }
  } catch {}
  return false;
}

function getElectronIpc(): { invoke: (channel: string, payload?: any) => Promise<any> } | null {
  try {
    if (typeof window === 'undefined') return null;
    if (window.electronBackup) {
      const bridge = window.electronBackup;
      return {
        invoke: (channel: string, payload?: any) => {
          switch (channel) {
            case 'backup:get-default-dir':
              return bridge.getDefaultDir();
            case 'backup:pick-directory':
              return bridge.pickDirectory();
            case 'backup:write-daily':
              return bridge.writeDaily(payload);
            case 'backup:save-file':
              return bridge.saveFile(payload);
            default:
              return Promise.reject(new Error(`Unknown backup channel: ${channel}`));
          }
        }
      };
    }
    const req = (window as any).require;
    if (typeof req === 'function') {
      const electron = req('electron');
      if (electron?.ipcRenderer) return electron.ipcRenderer;
    }
  } catch {}
  return null;
}

export function isMobileDevicePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

export function canPickBackupDirectory(): boolean {
  if (isElectronEnvironment()) return true;
  if (isMobileDevicePlatform()) return false;
  if (typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function') {
    return true;
  }
  return false;
}

export async function getDefaultBackupsPathLabel(): Promise<string> {
  const ipc = getElectronIpc();
  if (ipc) {
    try {
      const p = await ipc.invoke('backup:get-default-dir');
      if (typeof p === 'string' && p.trim()) return p;
    } catch {}
  }
  return 'Carpeta del servidor y navegador (por defecto)';
}

// IndexedDB helpers to persist FileSystemDirectoryHandle across sessions in Desktop Chromium
function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveWebDirHandle(handle: any): Promise<void> {
  const db = await openHandlesDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(handle, IDB_DIR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadWebDirHandle(): Promise<any | null> {
  try {
    const db = await openHandlesDb();
    return await new Promise<any>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_DIR_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function clearWebDirHandle(): Promise<void> {
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {}
}

/**
 * Pick custom backup directory (e.g. a Google Drive synced folder on PC).
 * Returns selected folder path/name or null if cancelled.
 */
export async function pickBackupDirectory(): Promise<string | null> {
  const ipc = getElectronIpc();
  if (ipc) {
    try {
      const selected: string | null = await ipc.invoke('backup:pick-directory');
      if (selected && selected.trim()) {
        saveBackupSettings({ backupDir: selected.trim() });
        return selected.trim();
      }
      return null;
    } catch {
      return null;
    }
  }

  if (typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function') {
    try {
      const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      if (handle) {
        await saveWebDirHandle(handle);
        const label = `${handle.name} (Carpeta elegida en PC)`;
        saveBackupSettings({ backupDir: label });
        return label;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function resetBackupDirectory(): Promise<void> {
  await clearWebDirHandle();
  saveBackupSettings({ backupDir: '' });
}

/**
 * Serialize ONLY business data (never passwords, local session, or tokens).
 */
export function exportJson(data: AppBusinessData): string {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    employees: data.employees,
    records: data.records,
    adjustments: data.adjustments,
    vacations: data.vacations,
    paymentReceipts: data.paymentReceipts,
    currency: data.currency
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parse and validate a backup JSON file without mutating state on invalid files.
 * Throws 'Archivo inválido' if malformed.
 */
export function importJson(jsonStr: string): AppBusinessData {
  let parsed: any;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('Archivo inválido');
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.employees)) {
    throw new Error('Archivo inválido');
  }
  if (parsed.records !== undefined && !Array.isArray(parsed.records)) {
    throw new Error('Archivo inválido');
  }
  if (parsed.adjustments !== undefined && !Array.isArray(parsed.adjustments)) {
    throw new Error('Archivo inválido');
  }
  if (parsed.vacations !== undefined && !Array.isArray(parsed.vacations)) {
    throw new Error('Archivo inválido');
  }
  if (parsed.paymentReceipts !== undefined && !Array.isArray(parsed.paymentReceipts)) {
    throw new Error('Archivo inválido');
  }

  return {
    employees: parsed.employees,
    records: Array.isArray(parsed.records) ? parsed.records : [],
    adjustments: Array.isArray(parsed.adjustments) ? parsed.adjustments : [],
    vacations: Array.isArray(parsed.vacations) ? parsed.vacations : [],
    paymentReceipts: Array.isArray(parsed.paymentReceipts) ? parsed.paymentReceipts : [],
    currency:
      parsed.currency && parsed.currency.symbol && parsed.currency.code
        ? parsed.currency
        : { symbol: '₲', code: 'PYG' }
  };
}

/**
 * Call whenever the USER modifies local data.
 * Starts the unsaved timer if not already running.
 * Do NOT call for incoming cloud sync updates (saveQuiet).
 */
export function markUserChange(): BackupSettings {
  const s = loadBackupSettings();
  if (s.unsavedSince === 0) {
    return saveBackupSettings({ unsavedSince: Date.now() });
  }
  return s;
}

/**
 * Record external backup completed (manual export or daily backup written to custom external folder).
 */
export function markExternalBackup(): BackupSettings {
  return saveBackupSettings({
    unsavedSince: 0,
    lastExternalBackup: Date.now(),
    nagSnoozeUntil: 0
  });
}

/**
 * Snooze the backup warning banner for 1 day ("Más tarde").
 */
export function snoozeBackupNag(now: number = Date.now()): BackupSettings {
  return saveBackupSettings({
    nagSnoozeUntil: now + DAY_MS
  });
}

/**
 * Track whether cloud sync is healthy and up to date.
 */
export function recordCloudSyncResult(success: boolean, now: number = Date.now()): void {
  const s = loadBackupSettings();
  if (success) {
    saveBackupSettings({
      lastCloudSyncAt: now,
      cloudPendingCount: 0
    });
  } else {
    saveBackupSettings({
      cloudPendingCount: s.cloudPendingCount + 1
    });
  }
}

export function isCloudInSync(settings: BackupSettings = loadBackupSettings(), now: number = Date.now()): boolean {
  if (!settings.lastCloudSyncAt || settings.cloudPendingCount > 0) return false;
  return now - settings.lastCloudSyncAt < NAG_AFTER_MS;
}

/**
 * Returns number of days since oldest unsaved change when backup nag should show, or null otherwise.
 */
export function getBackupNagDays(
  settings: BackupSettings = loadBackupSettings(),
  now: number = Date.now()
): number | null {
  if (settings.unsavedSince === 0 || isCloudInSync(settings, now)) {
    return null;
  }
  if (now < settings.nagSnoozeUntil) {
    return null;
  }
  const ageMs = now - settings.unsavedSince;
  return ageMs >= NAG_AFTER_MS ? Math.floor(ageMs / DAY_MS) : null;
}

/**
 * Save daily backup snapshot in localStorage as Plan B fallback when offline & no FS directory available.
 * Keeps up to 14 entries matching backup_YYYY-MM-DD.json.
 */
function saveWebLocalDailySnapshot(fileName: string, jsonContent: string, keep = DAILY_BACKUP_KEEP): void {
  try {
    const raw = localStorage.getItem(WEB_DAILY_BACKUPS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[fileName] = jsonContent;
    const keys = Object.keys(map)
      .filter((k) => DAILY_BACKUP_REGEX.test(k))
      .sort();
    while (keys.length > keep) {
      const oldest = keys.shift();
      if (oldest) delete map[oldest];
    }
    localStorage.setItem(WEB_DAILY_BACKUPS_KEY, JSON.stringify(map));
  } catch (err) {
    console.debug('Fallback localStorage daily backup skipped (quota):', err);
  }
}

/**
 * Write daily backup into chosen Web FileSystemDirectoryHandle and rotate safely (only backup_YYYY-MM-DD.json).
 */
async function writeToWebDirectoryHandle(
  handle: any,
  fileName: string,
  jsonContent: string,
  requestPermissionIfNeeded: boolean,
  keep = DAILY_BACKUP_KEEP
): Promise<boolean> {
  if (!handle) return false;

  let perm = await handle.queryPermission?.({ mode: 'readwrite' });
  if (perm !== 'granted' && requestPermissionIfNeeded && handle.requestPermission) {
    perm = await handle.requestPermission({ mode: 'readwrite' });
  }
  if (perm !== 'granted') return false;

  const fileHandle = await handle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(jsonContent);
  await writable.close();

  // Safe rotation: ONLY consider and remove files matching backup_YYYY-MM-DD.json
  const matchingNames: string[] = [];
  for await (const [entryName, entryHandle] of handle.entries()) {
    if (entryHandle.kind === 'file' && DAILY_BACKUP_REGEX.test(entryName)) {
      matchingNames.push(entryName);
    }
  }
  matchingNames.sort();
  while (matchingNames.length > keep) {
    const oldest = matchingNames.shift();
    if (oldest) {
      try {
        await handle.removeEntry(oldest);
      } catch {}
    }
  }
  return true;
}

/**
 * Write today's daily backup (`backup_AAAA-MM-DD.json`).
 * Keeps up to 14 files, replaces today's file on each save, uses chosen folder first with Plan B fallback.
 * Only marks external backup if written to the user's chosen external folder!
 */
export async function runDailyBackup(
  data: AppBusinessData,
  options: { isManualNow?: boolean } = {}
): Promise<DailyBackupResult> {
  const settings = loadBackupSettings();
  const today = getTodayDateStr();
  const fileName = `backup_${today}.json`;
  const json = exportJson(data);

  // 1. Desktop Electron path
  const ipc = getElectronIpc();
  if (ipc) {
    try {
      const res = await ipc.invoke('backup:write-daily', {
        name: fileName,
        json,
        keep: DAILY_BACKUP_KEEP,
        dir: settings.backupDir,
        mainJson: json
      });
      if (res?.ok) {
        const isExternal = Boolean(settings.backupDir.trim() && res.isCustomDirUsed);
        const usedFallback = Boolean(settings.backupDir.trim() && !res.isCustomDirUsed);
        saveBackupSettings({
          lastDailyBackupDate: today,
          lastDailyBackupFolder: res.usedDir || 'Carpeta por defecto',
          lastDailyBackupIsExternal: isExternal
        });
        if (isExternal) {
          markExternalBackup();
        }
        return {
          ok: true,
          fileName,
          folderLabel: res.usedDir || 'Carpeta por defecto',
          usedFallback,
          isExternal
        };
      }
    } catch (err) {
      console.warn('Electron daily backup failed:', err);
    }
  }

  // 2. Desktop Web custom folder handle (e.g. Google Drive folder picked with showDirectoryPicker)
  let usedFallback = false;
  if (settings.backupDir.trim()) {
    try {
      const handle = await loadWebDirHandle();
      if (handle) {
        const wroteCustom = await writeToWebDirectoryHandle(
          handle,
          fileName,
          json,
          Boolean(options.isManualNow),
          DAILY_BACKUP_KEEP
        );
        if (wroteCustom) {
          const folderLabel = settings.backupDir;
          saveBackupSettings({
            lastDailyBackupDate: today,
            lastDailyBackupFolder: folderLabel,
            lastDailyBackupIsExternal: true
          });
          markExternalBackup();
          return {
            ok: true,
            fileName,
            folderLabel,
            usedFallback: false,
            isExternal: true
          };
        }
      }
    } catch (err) {
      console.warn('Custom web backup folder failed, falling back to Plan B:', err);
    }
    usedFallback = true;
  }

  // 3. Plan B / Default folder: Express server `/backups/` + localStorage fallback
  let serverSaved = false;
  let serverDirLabel = 'Servidor y navegador (por defecto)';
  const baseUrls = getApiBaseUrls();
  for (const base of baseUrls) {
    try {
      const resp = await fetch(`${base}/api/backup/daily`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: fileName, content: json, keep: DAILY_BACKUP_KEEP })
      });
      if (resp.ok) {
        const body = await resp.json().catch(() => null);
        serverSaved = true;
        if (body?.defaultDir) {
          serverDirLabel = `Carpeta por defecto (${body.defaultDir})`;
        }
        break;
      }
    } catch {}
  }

  saveWebLocalDailySnapshot(fileName, json, DAILY_BACKUP_KEEP);
  const folderLabel = serverSaved
    ? serverDirLabel
    : 'Almacenamiento local del navegador (por defecto)';

  saveBackupSettings({
    lastDailyBackupDate: today,
    lastDailyBackupFolder: folderLabel,
    lastDailyBackupIsExternal: false
  });

  // Note: Default folder does NOT count as external backup (PDF rule)!
  return {
    ok: true,
    fileName,
    folderLabel,
    usedFallback,
    isExternal: false
  };
}

/**
 * Manual export of `gestion_empleados_copia_AAAA-MM-DD.json`.
 * Lets the user save anywhere (including Google Drive on mobile/PC).
 * Marks external backup on success so the nag banner turns off.
 */
export async function exportManualBackup(data: AppBusinessData): Promise<{ saved: boolean; fileName: string; detail?: string }> {
  const today = getTodayDateStr();
  const fileName = `gestion_empleados_copia_${today}.json`;
  const json = exportJson(data);

  // 1. Electron desktop save dialog
  const ipc = getElectronIpc();
  if (ipc) {
    try {
      const res = await ipc.invoke('backup:save-file', { defaultName: fileName, json });
      if (res?.saved) {
        markExternalBackup();
        return { saved: true, fileName, detail: res.filePath };
      }
      return { saved: false, fileName };
    } catch {}
  }

  // 2. Web File System Access Save Picker (if supported on desktop browser)
  if (!isMobileDevicePlatform() && typeof window !== 'undefined' && typeof (window as any).showSaveFilePicker === 'function') {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'Archivo de copia JSON',
            accept: { 'application/json': ['.json'] }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      markExternalBackup();
      return { saved: true, fileName, detail: handle.name || fileName };
    } catch (err: any) {
      // If user clicked Cancel, do NOT mark external backup!
      if (err?.name === 'AbortError') {
        return { saved: false, fileName };
      }
    }
  }

  // 3. Standard browser / mobile download (triggers system save / Google Drive on mobile)
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  markExternalBackup();
  return { saved: true, fileName };
}
