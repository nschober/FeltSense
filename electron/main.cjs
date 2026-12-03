const { app, BrowserWindow, Menu, desktopCapturer, dialog, ipcMain, screen, session } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.ico': 'image/x-icon',
};

let mainWindow = null;
let localServer = null;

function startStaticDistServer() {
  const distDir = path.join(__dirname, '..', 'dist');

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath === '/' ? 'index.html' : safePath);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': mime });
        res.end(content);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function showCreditsDialog() {
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'About FeltSense',
    message: 'FeltSense v1.0.0',
    detail:
      'Live Desktop Poker Coach with Built-in AI Card Vision\n\n' +
      'Designed by IFixBrokeStuff\n' +
      'Coded by Gemini 4 Hydrogen\n\n' +
      'Licensed under the MIT License.',
    buttons: ['OK'],
  });
}

function showSourcePicker(sources) {
  return new Promise((resolve) => {
    const picker = new BrowserWindow({
      parent: mainWindow,
      modal: true,
      width: 720,
      height: 520,
      backgroundColor: '#0B0F14',
      title: 'Choose Poker Table or Screen to Watch',
      autoHideMenuBar: true,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false,
      },
    });

    let settled = false;
    const finish = (id) => {
      if (settled) return;
      settled = true;
      ipcMain.removeAllListeners('feltsense:pick-source');
      if (!picker.isDestroyed()) picker.close();
      resolve(id);
    };

    ipcMain.once('feltsense:pick-source', (_event, id) => {
      finish(id);
    });

    picker.on('closed', () => finish(null));

    const cardsHtml = sources
      .map(
        (s) => `
      <button class="src" onclick="choose('${s.id.replace(/'/g, "\\'")}')">
        <img src="${s.thumbnail.toDataURL()}" alt="" />
        <div class="label">${s.name.replace(/</g, '&lt;')}</div>
      </button>`
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { margin: 0; font-family: system-ui, sans-serif; background: #0B0F14; color: #f1f5f9; padding: 18px; }
  h2 { margin: 0 0 14px; font-size: 15px; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .src { background: #121820; border: 1px solid #1e293b; border-radius: 8px; padding: 8px; cursor: pointer; color: #e2e8f0; text-align: left; }
  .src:hover { border-color: #10b981; background: #16202b; }
  .src img { width: 100%; height: 100px; object-fit: cover; border-radius: 4px; background: #070a0e; display: block; }
  .label { margin-top: 8px; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
</head>
<body>
  <h2>Select your poker window or monitor</h2>
  <div class="grid">${cardsHtml}</div>
  <script>
    const { ipcRenderer } = require('electron');
    function choose(id) { ipcRenderer.send('feltsense:pick-source', id); }
  </script>
</body>
</html>`;

    picker.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });
}

function applyWindowLayout(mode) {
  if (!mainWindow || mainWindow.isDestroyed()) return mode;
  const { workArea } = screen.getPrimaryDisplay();

  if (mode === 'fullscreen') {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setFullScreen(true);
    return 'fullscreen';
  }

  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  }
  // Keep poker game window above FeltSense whenever the user interacts with the table
  mainWindow.setAlwaysOnTop(false);

  if (mode === 'split-top') {
    const topPokerHeight = Math.round(workArea.height * 0.54);
    const appHeight = Math.max(320, workArea.height - topPokerHeight);
    mainWindow.setBounds({
      x: workArea.x,
      y: workArea.y + topPokerHeight,
      width: workArea.width,
      height: appHeight,
    });
    return 'split-top';
  }

  const targetW = Math.min(1440, workArea.width);
  const targetH = Math.min(920, workArea.height);
  const x = workArea.x + Math.round((workArea.width - targetW) / 2);
  const y = workArea.y + Math.round((workArea.height - targetH) / 2);
  mainWindow.setBounds({ x, y, width: targetW, height: targetH });
  return 'normal';
}

function buildAppMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { role: 'reload', label: 'Reload Table View' },
        { type: 'separator' },
        { role: 'quit', label: 'Exit FeltSense' },
      ],
    },
    {
      label: 'Layout',
      submenu: [
        {
          label: 'Normal Screen',
          click: () => {
            const applied = applyWindowLayout('normal');
            mainWindow?.webContents.send('feltsense:layout-changed', applied);
          },
        },
        {
          label: 'Full Screen',
          click: () => {
            const applied = applyWindowLayout('fullscreen');
            mainWindow?.webContents.send('feltsense:layout-changed', applied);
          },
        },
        {
          label: 'Split Screen (Poker Game on Top)',
          click: () => {
            const applied = applyWindowLayout('split-top');
            mainWindow?.webContents.send('feltsense:layout-changed', applied);
          },
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About FeltSense & Credits',
          click: () => showCreditsDialog(),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  const { server, port } = await startStaticDistServer();
  localServer = server;

  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window', 'screen'],
        thumbnailSize: { width: 320, height: 180 },
      });
      if (!sources.length) {
        callback({});
        return;
      }
      const chosenId = await showSourcePicker(sources);
      const chosen = sources.find((s) => s.id === chosenId);
      if (chosen) {
        callback({ video: chosen });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });

  ipcMain.handle('feltsense:set-layout-mode', (_event, mode) => {
    return applyWindowLayout(mode);
  });

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 340,
    backgroundColor: '#0B0F14',
    title: 'FeltSense — Live Poker Coach',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  buildAppMenu();
  await mainWindow.loadURL(`http://127.0.0.1:${port}`);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
