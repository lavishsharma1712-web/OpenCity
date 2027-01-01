const { app, BrowserWindow, dialog, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.wasm': 'application/wasm', '.ico': 'image/x-icon' };

// If the window stays black on a PC whose GPU drivers crash Chromium's GPU
// process, relaunch with: OpenCity.exe --disable-gpu
if (process.argv.includes('--disable-gpu')) app.disableHardwareAcceleration();

function logLine(msg) {
  try {
    const exeDir = path.dirname(app.getPath('exe') || ROOT);
    fs.appendFileSync(path.join(exeDir, 'opencity-log.txt'), `[${new Date().toISOString()}] ${msg}\n`);
  } catch { /* logging must never crash startup */ }
}
process.on('uncaughtException', (e) => logLine(`uncaughtException: ${e && e.stack || e}`));
process.on('unhandledRejection', (e) => logLine(`unhandledRejection: ${e && e.stack || e}`));

function startServer(preferred) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(url.pathname).replace(/^\//, '') || 'index.html';
        const file = path.normalize(path.join(ROOT, rel));
        if (!file.startsWith(ROOT) || rel.includes('electron-main.cjs') || rel.includes('package.json')) { res.writeHead(404).end('Not found'); return; }
        fs.readFile(file, (err, body) => {
          if (err) { res.writeHead(404).end('Not found'); return; }
          res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
        });
      } catch { res.writeHead(404).end('Not found'); }
    });
    server.once('error', reject);
    server.listen(preferred, '127.0.0.1', () => resolve(server));
  });
}
async function tryPorts() {
  for (let p = 18273; p < 18293; p++) {
    try { return { server: await startServer(p), port: p }; } catch (e) { if (e.code !== 'EADDRINUSE') throw e; }
  }
  throw new Error('No free local port for Open City (18273-18292 all busy). Close other apps using these ports and retry.');
}

app.setName('Open City');
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(async () => {
    try {
      logLine(`starting (exe=${app.getPath('exe')}, root=${ROOT})`);
      const { server, port } = await tryPorts();
      logLine(`serving on http://127.0.0.1:${port}/`);
      const win = new BrowserWindow({
        width: 1280, height: 800, title: 'Open City', autoHideMenuBar: true,
        backgroundColor: '#090d13', show: false,
        webPreferences: { contextIsolation: true, nodeIntegration: false },
      });
      win.once('ready-to-show', () => { win.show(); logLine('window shown'); });
      win.webContents.on('did-fail-load', (_e, code, desc) => logLine(`did-fail-load ${code} ${desc}`));
      win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('http')) shell.openExternal(url); return { action: 'deny' }; });
      await win.loadURL(`http://127.0.0.1:${port}/index.html`);
      app.on('before-quit', () => server.close());
    } catch (e) {
      logLine(`startup failed: ${e && e.stack || e}`);
      dialog.showErrorBox('Open City could not start',
        `${e && e.message || e}\n\nA log has been written to opencity-log.txt next to the exe - please share it if you report this.`);
      app.quit();
    }
  });
}
app.on('window-all-closed', () => app.quit());
