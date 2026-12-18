const { app, BrowserWindow, session, ipcMain } = require('electron');
const { spawn } = require('child_process');
const net = require('net');
const path = require('path');
const fs = require('fs');

const configPath = path.join(app.getPath('userData'), 'biovault-desktop-config.json');
let embeddedServer = null;

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return { serverUrl: 'http://localhost:3000' };
  }
}

function isPortOpen(port) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ port, host: '127.0.0.1' });
    sock.once('connect', () => {
      sock.destroy();
      resolve(true);
    });
    sock.once('error', () => {
      resolve(false);
    });
  });
}

async function ensureEmbeddedServerRunning() {
  const alreadyRunning = await isPortOpen(3000);
  if (alreadyRunning) {
    return;
  }

  const resourcesDir = app.isPackaged ? process.resourcesPath : __dirname;
  const bundlePath = path.join(resourcesDir, 'server-bundle.cjs');
  const webDistDir = path.join(resourcesDir, 'web-dist');
  const vaultFile = path.join(app.getPath('userData'), 'biometric-vault.json');

  if (!fs.existsSync(bundlePath)) {
    return;
  }

  embeddedServer = spawn(process.execPath, [bundlePath], {
    cwd: resourcesDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: '3000',
      BIOVAULT_DIST_DIR: webDistDir,
      VAULT_FILE_PATH: vaultFile,
    },
    stdio: 'ignore',
  });
}

async function createWindow() {
  await ensureEmbeddedServerRunning();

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
    title: 'BioVault Biometric System',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#F2F6F8',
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
app.on('before-quit', () => {
  if (embeddedServer) {
    embeddedServer.kill();
    embeddedServer = null;
  }
});
app.on('window-all-closed', () => {
  if (embeddedServer) {
    embeddedServer.kill();
    embeddedServer = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
