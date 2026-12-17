const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const DAILY_BACKUP_REGEX = /^backup_\d{4}-\d{2}-\d{2}\.json$/;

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

let mainWindow;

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
      nodeIntegration: true,
      contextIsolation: false,
      webSecurity: false,
      sandbox: false,
      allowRunningInsecureContent: true
    }
  });

  mainWindow.setMenuBarVisibility(false);
  Menu.setApplicationMenu(null);

  // Load the built app index.html
  const indexPath = path.join(__dirname, '../dist/index.html');
  mainWindow.loadFile(indexPath);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('backup:get-default-dir', () => {
  return getDefaultBackupsDir();
});

ipcMain.handle('backup:pick-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow || undefined, {
    title: 'Elegir carpeta para copias de seguridad',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('backup:write-daily', async (_event, payload) => {
  const { name, json, keep = 14, dir = '', mainJson = '' } = payload || {};
  const defaultDir = getDefaultBackupsDir();

  // Layer 1: Main local truth file (gestion_empleados.json)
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
    filters: [{ name: 'Archivo JSON', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) {
    return { saved: false };
  }
  fs.writeFileSync(result.filePath, json, 'utf-8');
  return { saved: true, filePath: result.filePath };
});

app.whenReady().then(() => {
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
