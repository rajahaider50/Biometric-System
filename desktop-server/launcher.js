const { app, BrowserWindow } = require('electron');
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

let serverProc = null;

function getLanAddresses() {
  const urls = ['http://localhost:3000'];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const addr of list) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:3000`);
      }
    }
  }
  return urls;
}

function createServerControlWindow() {
  const win = new BrowserWindow({
    width: 720,
    height: 540,
    title: 'BioVault Local Server Control',
    backgroundColor: '#F5F8FA',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const rootDir = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const lanList = getLanAddresses()
    .map((u) => `<li style="font-family:monospace;color:#0E5A6E;margin:4px 0;">${u}</li>`)
    .join('');

  const html = `
    <!doctype html>
    <html>
      <body style="font-family:system-ui,sans-serif;background:#F5F8FA;color:#0B2E3A;padding:28px;">
        <div style="background:#fff;border:1px solid #E2E9ED;border-radius:16px;padding:24px;">
          <h2 style="margin-top:0;color:#0E5A6E;">BioVault Windows Local Server</h2>
          <p style="font-size:14px;color:#5B7280;">Use any link below inside your Android App or Chrome Browser Settings:</p>
          <ul>${lanList}</ul>
          <pre id="logs" style="background:#0B2E3A;color:#E6F6F8;padding:14px;border-radius:12px;height:240px;overflow:auto;font-size:12px;">Starting BioVault Core Server...\n</pre>
        </div>
      </body>
    </html>
  `;
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

  serverProc = spawn('node', [path.join(rootDir, 'server.ts')], {
    cwd: rootDir,
    env: { ...process.env, PORT: '3000' },
  });

  serverProc.stdout.on('data', (chunk) => {
    const safe = JSON.stringify(chunk.toString());
    win.webContents.executeJavaScript(`document.getElementById('logs').textContent += ${safe};`);
  });

  serverProc.stderr.on('data', (chunk) => {
    const safe = JSON.stringify('[ERR] ' + chunk.toString());
    win.webContents.executeJavaScript(`document.getElementById('logs').textContent += ${safe};`);
  });
}

app.whenReady().then(createServerControlWindow);
app.on('before-quit', () => {
  if (serverProc) serverProc.kill();
});
app.on('window-all-closed', () => {
  if (serverProc) serverProc.kill();
  app.quit();
});
