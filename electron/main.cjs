const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');

// ============================================================
// CONSTANTS & UPDATER STATE
// ============================================================
const GITHUB_OWNER = 'ronnygiesbrecht75';
const GITHUB_REPO = 'control-de-horas';
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const DAILY_BACKUP_REGEX = /^backup_\d{4}-\d{2}-\d{2}\.json$/;

let mainWindow = null;
let autoUpdaterConfigured = false;
let activeUpdaterMode = null; // 'differential' | 'direct' | null
let activeUpdaterCancellationToken = null;
let activeDirectAbortController = null;
let isDownloadingDifferential = false;
let downloadedViaAutoUpdater = false;
let downloadedInstallerPath = null;
let pendingUpdate = null;
let lastProgressEmitTs = 0;

function getAutoUpdater() {
  try {
    const pkg = require('electron-updater');
    return pkg && pkg.autoUpdater ? pkg.autoUpdater : null;
  } catch (err) {
    console.warn('electron-updater unavailable:', err && err.message ? err.message : err);
    return null;
  }
}

// ============================================================
// SECURITY & VERSION HELPERS
// ============================================================
function isNewerSemver(latest, current) {
  const clean = (v) => String(latestOrVal(v)).replace(/^v/i, '').trim();
  const a = clean(latest).split('.').map((n) => parseInt(n, 10) || 0);
  const b = clean(current).split('.').map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

function latestOrVal(v) {
  return v == null ? '' : v;
}

function isAllowedGitHubUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    return h === 'github.com' || h === 'api.github.com' || h.endsWith('.githubusercontent.com');
  } catch {
    return false;
  }
}

function sanitizeExeFileName(rawName, fallbackVersion) {
  const base = path.basename(String(rawName || '')).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (base && base.toLowerCase().endsWith('.exe')) {
    return base;
  }
  const cleanVer = String(fallbackVersion || 'latest').replace(/[^a-zA-Z0-9._-]/g, '');
  return `Gestion-de-Empleados-Setup-${cleanVer}.exe`;
}

function hasWindowsPeHeader(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(2);
    const bytesRead = fs.readSync(fd, buf, 0, 2, 0);
    return bytesRead === 2 && buf[0] === 0x4d && buf[1] === 0x5a; // 'MZ'
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

function formatReleaseNotesText(raw) {
  if (!raw) return '';
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : item && item.note ? item.note : ''))
      .filter(Boolean)
      .map((txt) => formatReleaseNotesText(txt))
      .join('\n');
  }
  return String(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    mainWindow.webContents.send('updater:status', payload);
  }
}

function getTempUpdatesDir() {
  const dir = path.join(app.getPath('temp'), 'gestion-de-empleados-updates');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function pickInstallerAsset(assets) {
  if (!Array.isArray(assets)) return null;
  const exeAssets = assets.filter(
    (a) => a && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.exe')
  );
  if (exeAssets.length === 0) return null;
  // Prefer NSIS Setup installer over portable
  return (
    exeAssets.find((a) => a.name.toLowerCase().includes('setup')) ||
    exeAssets.find((a) => !a.name.toLowerCase().includes('portable')) ||
    exeAssets[0]
  );
}

// ============================================================
// PATH A: ELECTRON-UPDATER (DIFFERENTIAL .BLOCKMAP)
// ============================================================
function configureAutoUpdater() {
  const autoUpdater = getAutoUpdater();
  if (autoUpdaterConfigured || !autoUpdater) return autoUpdater;

  autoUpdaterConfigured = true;
  autoUpdater.autoDownload = false; // Always ask the user first
  autoUpdater.autoInstallOnAppQuit = false; // Never surprise-install on close
  autoUpdater.autoRunAppAfterInstall = true; // Reopen after installing
  autoUpdater.disableDifferentialDownload = false; // Enable .blockmap delta updates
  autoUpdater.disableWebInstaller = true; // Use full NSIS installer

  autoUpdater.on('download-progress', (p) => {
    if (!isDownloadingDifferential || !pendingUpdate) return;
    const now = Date.now();
    if (now - lastProgressEmitTs < 200) return;
    lastProgressEmitTs = now;
    sendUpdateStatus({
      status: 'downloading',
      version: pendingUpdate.version,
      fileName: pendingUpdate.fileName,
      percent: Math.min(99, Math.max(0, Math.round(Number(p && p.percent) || 0))),
      transferred: Number(p && p.transferred) || 0,
      total: Number(p && p.total) || 0,
      bytesPerSecond: Math.round(Number(p && p.bytesPerSecond) || 0),
    });
  });

  return autoUpdater;
}

// ============================================================
// PATH B: DIRECT GITHUB RELEASES STREAMING (.EXE)
// ============================================================
async function checkForDirectGitHubRelease({ silent = false } = {}) {
  try {
    if (!isAllowedGitHubUrl(GITHUB_RELEASES_API)) {
      throw new Error('URL de actualización no permitida.');
    }
    const response = await fetch(GITHUB_RELEASES_API, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'Gestion-de-Empleados-Updater',
      },
    });
    if (!response.ok) {
      throw new Error(`No se pudo consultar GitHub Releases (HTTP ${response.status}).`);
    }
    const data = await response.json();
    const latestVersion = String(data.tag_name || '').replace(/^v/i, '').trim();
    const currentVersion = app.getVersion();

    if (!latestVersion || !isNewerSemver(latestVersion, currentVersion)) {
      if (!silent) {
        sendUpdateStatus({ status: 'up-to-date', version: currentVersion });
      }
      return { ok: true, version: latestVersion || currentVersion, updateAvailable: false };
    }

    const asset = pickInstallerAsset(data.assets);
    if (!asset || !asset.browser_download_url || !isAllowedGitHubUrl(asset.browser_download_url)) {
      throw new Error('No se encontró un instalador .exe válido en la última versión de GitHub.');
    }

    activeUpdaterMode = 'direct';
    downloadedViaAutoUpdater = false;
    pendingUpdate = {
      version: latestVersion,
      fileName: sanitizeExeFileName(asset.name, latestVersion),
      total: Number(asset.size) || 0,
      downloadUrl: asset.browser_download_url,
      htmlUrl: data.html_url || GITHUB_RELEASES_URL,
      releaseNotes: formatReleaseNotesText(data.body || ''),
    };

    sendUpdateStatus({ status: 'available', ...pendingUpdate });
    return { ok: true, version: latestVersion, updateAvailable: true };
  } catch (err) {
    const message = err && err.message ? err.message : 'Error al buscar actualizaciones.';
    if (!silent) {
      sendUpdateStatus({ status: 'error', error: message, htmlUrl: GITHUB_RELEASES_URL });
    }
    return { ok: false, error: message };
  }
}

async function downloadDirectExeUpdate(autoInstall = true) {
  if (!pendingUpdate || !pendingUpdate.downloadUrl || !isAllowedGitHubUrl(pendingUpdate.downloadUrl)) {
    const err = 'URL de descarga no válida o no permitida.';
    sendUpdateStatus({ status: 'error', error: err, htmlUrl: GITHUB_RELEASES_URL });
    return { ok: false, error: err };
  }

  const updatesDir = getTempUpdatesDir();
  const safeName = sanitizeExeFileName(pendingUpdate.fileName, pendingUpdate.version);
  const finalPath = path.join(updatesDir, safeName);
  const partPath = `${finalPath}.part`;

  // Clean previous partial file
  try {
    if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
  } catch {}

  const abortController = new AbortController();
  activeDirectAbortController = abortController;
  lastProgressEmitTs = 0;

  try {
    const response = await fetch(pendingUpdate.downloadUrl, {
      signal: abortController.signal,
      headers: {
        'User-Agent': 'Gestion-de-Empleados-Updater',
      },
    });

    if (!response.ok || !response.body) {
      throw new Error(`No se pudo descargar el instalador (HTTP ${response.status}).`);
    }

    // Validate redirected URL domain as well
    if (response.url && !isAllowedGitHubUrl(response.url)) {
      throw new Error('Redirección de descarga bloqueada por seguridad.');
    }

    const totalBytes = Number(response.headers.get('content-length')) || Number(pendingUpdate.total) || 0;
    let transferred = 0;
    const startedAt = Date.now();

    sendUpdateStatus({
      status: 'downloading',
      version: pendingUpdate.version,
      fileName: safeName,
      percent: 0,
      transferred: 0,
      total: totalBytes,
      bytesPerSecond: 0,
    });

    const fileStream = fs.createWriteStream(partPath);
    const readable = Readable.fromWeb(response.body);

    await new Promise((resolve, reject) => {
      readable.on('data', (chunk) => {
        transferred += chunk.length;
        const now = Date.now();
        if (now - lastProgressEmitTs >= 200) {
          lastProgressEmitTs = now;
          const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
          const percent = totalBytes > 0 ? Math.min(99, Math.round((transferred / totalBytes) * 100)) : 0;
          sendUpdateStatus({
            status: 'downloading',
            version: pendingUpdate.version,
            fileName: safeName,
            percent,
            transferred,
            total: totalBytes,
            bytesPerSecond: Math.round(transferred / elapsedSec),
          });
        }
      });

      const cleanupError = (err) => {
        try {
          fileStream.destroy();
        } catch {}
        reject(err);
      };

      readable.on('error', cleanupError);
      fileStream.on('error', cleanupError);
      fileStream.on('finish', resolve);
      readable.pipe(fileStream);
    });

    activeDirectAbortController = null;

    if (fs.existsSync(finalPath)) {
      try {
        fs.unlinkSync(finalPath);
      } catch {}
    }
    fs.renameSync(partPath, finalPath);

    if (!hasWindowsPeHeader(finalPath)) {
      try {
        fs.unlinkSync(finalPath);
      } catch {}
      throw new Error('El archivo descargado no es un ejecutable de Windows válido.');
    }

    downloadedInstallerPath = finalPath;
    downloadedViaAutoUpdater = false;

    sendUpdateStatus({
      status: 'downloaded',
      version: pendingUpdate.version,
      fileName: safeName,
      percent: 100,
      autoInstalling: autoInstall,
      releaseNotes: pendingUpdate.releaseNotes,
    });

    if (autoInstall) {
      setTimeout(() => {
        launchInstallerAndQuit();
      }, 700);
    }
    return { ok: true };
  } catch (err) {
    activeDirectAbortController = null;
    try {
      if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
    } catch {}

    if (abortController.signal.aborted || (err && err.name === 'AbortError')) {
      sendUpdateStatus({ status: 'available', ...pendingUpdate });
      return { ok: false, canceled: true };
    }

    const message = err && err.message ? err.message : 'Error durante la descarga del instalador.';
    sendUpdateStatus({
      status: 'error',
      error: message,
      htmlUrl: (pendingUpdate && pendingUpdate.htmlUrl) || GITHUB_RELEASES_URL,
    });
    return { ok: false, error: message };
  }
}

// ============================================================
// ORCHESTRATION: DIFFERENTIAL FIRST, FALLBACK TO DIRECT PLAN B
// ============================================================
async function checkForGitHubUpdate({ silent = false } = {}) {
  if (!silent) {
    sendUpdateStatus({ status: 'checking' });
  }

  if (app.isPackaged) {
    const autoUpdater = configureAutoUpdater();
    if (autoUpdater) {
      try {
        const result = await autoUpdater.checkForUpdates();
        const info = result && result.updateInfo;
        if (info && info.version) {
          const latest = String(info.version).replace(/^v/i, '').trim();
          const updateAvailable = Boolean(
            result.isUpdateAvailable && isNewerSemver(latest, app.getVersion())
          );
          if (!updateAvailable) {
            if (!silent) {
              sendUpdateStatus({ status: 'up-to-date', version: app.getVersion() });
            }
            return { ok: true, version: latest, updateAvailable: false };
          }

          activeUpdaterMode = 'differential';
          activeUpdaterCancellationToken = (result && result.cancellationToken) || null;
          downloadedViaAutoUpdater = false;

          const firstFile = Array.isArray(info.files) && info.files[0] ? info.files[0] : null;
          pendingUpdate = {
            version: latest,
            fileName: sanitizeExeFileName(
              (firstFile && firstFile.url) || info.path || `Gestion-de-Empleados-Setup-${latest}.exe`,
              latest
            ),
            total: Number(firstFile && firstFile.size) || 0,
            htmlUrl: `${GITHUB_RELEASES_URL}/tag/v${latest}`,
            releaseNotes: formatReleaseNotesText(info.releaseNotes || ''),
          };

          sendUpdateStatus({ status: 'available', ...pendingUpdate });
          return { ok: true, version: latest, updateAvailable: true };
        }
      } catch (err) {
        console.warn('Differential check failed, falling back to direct GitHub API:', err && err.message);
      }
    }
  }

  return checkForDirectGitHubRelease({ silent });
}

async function downloadExeUpdate(autoInstall = true) {
  if (app.isPackaged && activeUpdaterMode === 'differential') {
    const autoUpdater = configureAutoUpdater();
    if (autoUpdater) {
      isDownloadingDifferential = true;
      lastProgressEmitTs = 0;
      sendUpdateStatus({
        status: 'downloading',
        version: pendingUpdate && pendingUpdate.version,
        fileName: pendingUpdate && pendingUpdate.fileName,
        percent: 0,
        transferred: 0,
        total: (pendingUpdate && pendingUpdate.total) || 0,
        bytesPerSecond: 0,
      });

      try {
        await autoUpdater.downloadUpdate(activeUpdaterCancellationToken || undefined);
        isDownloadingDifferential = false;
        downloadedViaAutoUpdater = true;

        sendUpdateStatus({
          status: 'downloaded',
          version: pendingUpdate && pendingUpdate.version,
          fileName: pendingUpdate && pendingUpdate.fileName,
          percent: 100,
          autoInstalling: autoInstall,
          releaseNotes: pendingUpdate && pendingUpdate.releaseNotes,
        });

        if (autoInstall) {
          setTimeout(() => {
            launchInstallerAndQuit();
          }, 700);
        }
        return { ok: true };
      } catch (err) {
        isDownloadingDifferential = false;
        const msg = err && err.message ? err.message : '';
        if (err && (err.name === 'CancellationError' || msg.toLowerCase().includes('cancel'))) {
          sendUpdateStatus({ status: 'available', ...pendingUpdate });
          return { ok: false, canceled: true };
        }
        console.warn('Differential download failed, retrying with direct Plan B:', msg);
        // If we didn't have a direct downloadUrl from electron-updater, fetch release metadata first
        activeUpdaterMode = 'direct';
        if (!pendingUpdate || !pendingUpdate.downloadUrl) {
          const fallbackCheck = await checkForDirectGitHubRelease({ silent: true });
          if (!fallbackCheck.ok || !pendingUpdate || !pendingUpdate.downloadUrl) {
            const failMsg = fallbackCheck.error || msg || 'No se pudo descargar la actualización.';
            sendUpdateStatus({ status: 'error', error: failMsg, htmlUrl: GITHUB_RELEASES_URL });
            return { ok: false, error: failMsg };
          }
        }
        return downloadDirectExeUpdate(autoInstall);
      }
    }
  }

  return downloadDirectExeUpdate(autoInstall);
}

async function launchInstallerAndQuit() {
  // Route A: downloaded via electron-updater
  if (downloadedViaAutoUpdater) {
    const autoUpdater = getAutoUpdater();
    if (!autoUpdater) {
      return { ok: false, error: 'Actualizador no disponible.' };
    }
    sendUpdateStatus({
      status: 'installing',
      version: pendingUpdate && pendingUpdate.version,
      fileName: pendingUpdate && pendingUpdate.fileName,
    });
    setTimeout(() => {
      autoUpdater.quitAndInstall(true, true); // silent = true, forceRunAfter = true
    }, 350);
    return { ok: true };
  }

  // Route B: downloaded directly to %TEMP%
  if (!downloadedInstallerPath || !hasWindowsPeHeader(downloadedInstallerPath)) {
    const error = 'El archivo instalador no es válido o no se encontró.';
    sendUpdateStatus({ status: 'error', error, htmlUrl: GITHUB_RELEASES_URL });
    return { ok: false, error };
  }

  sendUpdateStatus({
    status: 'installing',
    version: pendingUpdate && pendingUpdate.version,
    fileName: pendingUpdate && pendingUpdate.fileName,
  });

  const openError = await shell.openPath(downloadedInstallerPath);
  if (openError) {
    sendUpdateStatus({ status: 'error', error: openError, htmlUrl: GITHUB_RELEASES_URL });
    return { ok: false, error: openError };
  }

  // Wait 600ms so Windows launches the NSIS installer before Electron quits
  setTimeout(() => {
    app.quit();
  }, 600);
  return { ok: true };
}

// ============================================================
// BACKUP HELPERS (EXISTING LOCAL PC BACKUPS)
// ============================================================
function getAppDataBaseDir() {
  return path.join(app.getPath('documents'), 'GestionDeEmpleados');
}

function getDefaultBackupsDir() {
  return path.join(getAppDataBaseDir(), 'backups');
}

function writeAndRotateBackup(targetDir, fileName, jsonContent, keep = 14) {
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  const targetFile = path.join(targetDir, fileName);
  fs.writeFileSync(targetFile, jsonContent, 'utf-8');

  const files = fs
    .readdirSync(targetDir)
    .filter((f) => DAILY_BACKUP_REGEX.test(f))
    .sort();
  while (files.length > keep) {
    const oldest = files.shift();
    if (oldest) {
      try {
        fs.unlinkSync(path.join(targetDir, oldest));
      } catch {}
    }
  }
  return { usedDir: targetDir, filePath: targetFile, keptCount: files.length };
}

// ============================================================
// SINGLE INSTANCE LOCK & WINDOW
// ============================================================
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 960,
    minHeight: 640,
    title: 'Gestion de Empleados',
    icon: fs.existsSync(path.join(__dirname, '../dist/app-icon.ico'))
      ? path.join(__dirname, '../dist/app-icon.ico')
      : path.join(__dirname, '../public/app-icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.setMenuBarVisibility(false);
  Menu.setApplicationMenu(null);

  const indexPath = path.join(__dirname, '../dist/index.html');
  mainWindow.loadFile(indexPath);

  // Silent update check 3 seconds after load when running packaged
  mainWindow.webContents.on('did-finish-load', () => {
    if (app.isPackaged) {
      setTimeout(() => {
        checkForGitHubUpdate({ silent: true }).catch(() => {
          // Silent on startup: never disturb user if offline
        });
      }, 3000);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ============================================================
// IPC HANDLERS: UPDATER (6 CHANNELS)
// ============================================================
ipcMain.handle('updater:get-version', () => app.getVersion());

ipcMain.handle('updater:check', async () => {
  return checkForGitHubUpdate({ silent: false });
});

ipcMain.handle('updater:download', async (_event, autoInstall = true) => {
  return downloadExeUpdate(Boolean(autoInstall));
});

ipcMain.handle('updater:cancel', async () => {
  if (isDownloadingDifferential && activeUpdaterCancellationToken) {
    try {
      activeUpdaterCancellationToken.cancel();
    } catch {}
    isDownloadingDifferential = false;
  }
  if (activeDirectAbortController) {
    try {
      activeDirectAbortController.abort();
    } catch {}
    activeDirectAbortController = null;
  }
  return { ok: true };
});

ipcMain.handle('updater:install', async () => {
  return launchInstallerAndQuit();
});

ipcMain.handle('updater:open-releases', async () => {
  const target = (pendingUpdate && pendingUpdate.htmlUrl) || GITHUB_RELEASES_URL;
  if (isAllowedGitHubUrl(target)) {
    await shell.openExternal(target);
  } else {
    await shell.openExternal(GITHUB_RELEASES_URL);
  }
  return { ok: true };
});

// ============================================================
// IPC HANDLERS: BACKUPS (PRESERVED)
// ============================================================
ipcMain.handle('backup:get-default-dir', () => {
  return getDefaultBackupsDir();
});

ipcMain.handle('backup:pick-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Elegir carpeta para copias de seguridad',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('backup:write-daily', async (_event, payload) => {
  const { name, json, keep = 14, dir = '', mainJson = '' } = payload || {};
  const defaultDir = getDefaultBackupsDir();

  if (typeof mainJson === 'string' && mainJson.length > 0) {
    try {
      const baseDir = getAppDataBaseDir();
      if (!fs.existsSync(baseDir)) {
        fs.mkdirSync(baseDir, { recursive: true });
      }
      fs.writeFileSync(path.join(baseDir, 'gestion_empleados.json'), mainJson, 'utf-8');
    } catch (err) {
      console.error('Failed to write main local file:', err);
    }
  }

  if (typeof name !== 'string' || !DAILY_BACKUP_REGEX.test(name) || typeof json !== 'string') {
    return { ok: false, error: 'Invalid backup payload', usedDir: defaultDir, isCustomDirUsed: false };
  }

  const trimmedDir = typeof dir === 'string' ? dir.trim() : '';
  if (trimmedDir) {
    try {
      const res = writeAndRotateBackup(trimmedDir, name, json, keep);
      return { ok: true, usedDir: res.usedDir, filePath: res.filePath, isCustomDirUsed: true };
    } catch (err) {
      console.warn('Custom backup directory failed, falling back to Plan B:', err);
    }
  }

  try {
    const res = writeAndRotateBackup(defaultDir, name, json, keep);
    return { ok: true, usedDir: res.usedDir, filePath: res.filePath, isCustomDirUsed: false };
  } catch (err) {
    return { ok: false, error: String(err), usedDir: defaultDir, isCustomDirUsed: false };
  }
});

ipcMain.handle('backup:save-file', async (_event, payload) => {
  const { defaultName, json } = payload || {};
  const result = await dialog.showSaveDialog(mainWindow || undefined, {
    title: 'Exportar copia de seguridad',
    defaultPath: path.join(app.getPath('documents'), defaultName || 'gestion_empleados_copia.json'),
    filters: [{ name: 'Archivo JSON', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) {
    return { saved: false };
  }
  fs.writeFileSync(result.filePath, json, 'utf-8');
  return { saved: true, filePath: result.filePath };
});

app.whenReady().then(() => {
  if (!gotTheLock) return;
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
