const { app, BrowserWindow, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = __dirname;
const TYPES = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.webp':'image/webp','.wasm':'application/wasm','.ico':'image/x-icon'};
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
          res.writeHead(200, {'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream'}).end(body);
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
  throw new Error('No free local port for Open City');
}
app.setName('Open City');
app.whenReady().then(async () => {
  const { server, port } = await tryPorts();
  const win = new BrowserWindow({ width: 1280, height: 800, title: 'Open City', autoHideMenuBar: true, backgroundColor: '#090d13',
    webPreferences: { contextIsolation: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('http')) shell.openExternal(url); return { action: 'deny' }; });
  await win.loadURL(`http://127.0.0.1:${port}/index.html`);
  app.on('before-quit', () => server.close());
});
app.on('window-all-closed', () => app.quit());
