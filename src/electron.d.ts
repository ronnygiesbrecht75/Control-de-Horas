export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface UpdaterStatusPayload {
  status: UpdaterStatus;
  version?: string;
  fileName?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
  releaseNotes?: string;
  htmlUrl?: string;
  downloadUrl?: string;
  autoInstalling?: boolean;
  error?: string;
}

export interface ElectronUpdaterAPI {
  isElectron: true;
  getVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{
    ok: boolean;
    version?: string;
    updateAvailable?: boolean;
    error?: string;
  }>;
  downloadUpdate: (autoInstall?: boolean) => Promise<{
    ok: boolean;
    canceled?: boolean;
    error?: string;
  }>;
  cancelDownload: () => Promise<{ ok: boolean }>;
  installUpdate: () => Promise<{ ok: boolean; error?: string }>;
  openReleases: () => Promise<{ ok: boolean }>;
  onStatus: (callback: (payload: UpdaterStatusPayload) => void) => () => void;
}

export interface ElectronBackupAPI {
  getDefaultDir: () => Promise<string>;
  pickDirectory: () => Promise<string | null>;
  writeDaily: (payload: {
    name: string;
    json: string;
    keep?: number;
    dir?: string;
    mainJson?: string;
  }) => Promise<{
    ok: boolean;
    usedDir?: string;
    filePath?: string;
    isCustomDirUsed?: boolean;
    error?: string;
  }>;
  saveFile: (payload: {
    defaultName?: string;
    json: string;
  }) => Promise<{
    saved: boolean;
    filePath?: string;
  }>;
}

declare global {
  var __APP_VERSION__: string;
  interface Window {
    electronUpdater?: ElectronUpdaterAPI;
    electronBackup?: ElectronBackupAPI;
  }
}
