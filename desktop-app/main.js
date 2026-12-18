const { app, BrowserWindow, session, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const configPath = path.join(app.getPath('userData'), 'biovault-desktop-config.json');

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return { serverUrl: 'http://localhost:3000' };
  }
}

function createWindow() {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'media') {
      callback(true);
      return;
    }
    callback(false);
  });

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 680,
    title: 'BioVault Desktop',
    backgroundColor: '#F5F8FA',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const bundledIndex = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(bundledIndex)) {
    win.loadFile(bundledIndex);
  } else {
    const cfg = readConfig();
    win.loadURL(cfg.serverUrl || 'http://localhost:3000');
  }
}

ipcMain.handle('biovault:get-server-url', () => readConfig().serverUrl);
ipcMain.handle('biovault:set-server-url', (_event, url) => {
  fs.writeFileSync(configPath, JSON.stringify({ serverUrl: url }, null, 2), 'utf8');
  return true;
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
