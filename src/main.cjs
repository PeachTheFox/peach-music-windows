const { app, BrowserWindow, ipcMain, dialog, protocol, shell, Tray, Menu, nativeImage, session } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { Library, AUDIO, COVER } = require('./library.cjs');

const root = process.env.PEACH_DATA_DIR || (app.isPackaged ? path.dirname(app.getPath('exe')) : path.resolve(__dirname, '..'));
fsSync.mkdirSync(path.join(root, 'Data', 'runtime'), { recursive: true });
app.setPath('userData', path.join(root, 'Data', 'runtime'));
app.setPath('sessionData', path.join(root, 'Data', 'runtime'));
protocol.registerSchemesAsPrivileged([{ scheme: 'peach', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
let win, tray, library, quitting = false, chain = Promise.resolve(), watchTimer;
const send = (event, value) => { if (win && !win.isDestroyed()) win.webContents.send(event, value); };
const enqueue = fn => { const work = chain.then(fn); chain = work.catch(() => {}); return work; };
const progress = value => send('import-progress', value);
const publish = () => { const state = library.snapshot(); send('library-changed', state); return state; };
const show = () => { if (win) { win.show(); if (win.isMinimized()) win.restore(); win.focus(); } };

async function serve(request) {
  try {
    const url = new URL(request.url);
    let file, mime;
    if (url.hostname === 'app') {
      const names = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css', '/icons.js': 'icons.js', '/track-drag.js': 'track-drag.js', '/reorder-drag.js': 'reorder-drag.js', '/queue-state.mjs': 'queue-state.mjs' };
      if (!names[url.pathname]) return new Response('Not found', { status: 404 });
      file = path.join(__dirname, 'renderer', names[url.pathname]);
      mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' }[path.extname(file)];
    } else if (url.hostname === 'audio') {
      const id = url.pathname.slice(1);
      if (!/^[a-f0-9]{64}$/.test(id)) return new Response('Not found', { status: 404 });
      file = library.fileFor(id);
      if (!file) return new Response('Track unavailable', { status: 404 });
      mime = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg' }[path.extname(file).toLowerCase()];
    } else if (url.hostname === 'cover') {
      const name = url.pathname.slice(1);
      if (!COVER.test(name)) return new Response('Not found', { status: 404 });
      file = path.join(root, 'Data', 'artwork', name);
      mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(file)];
    } else return new Response('Not found', { status: 404 });
    const stat = await fs.stat(file);
    const headers = { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': url.hostname === 'cover' ? 'public, max-age=31536000, immutable' : 'no-cache' };
    let start = 0, end = stat.size - 1, status = 200;
    const range = request.headers.get('range');
    if (range && url.hostname === 'audio') {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
      if (match[1]) { start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), end) : end; }
      else start = Math.max(0, stat.size - Number(match[2]));
      if (start > end || start >= stat.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length'] = String(Math.max(0, end - start + 1));
    const body = request.method === 'HEAD' || stat.size === 0 ? null : Readable.toWeb(fsSync.createReadStream(file, { start, end }));
    return new Response(body, { status, headers });
  } catch { return new Response('File unavailable', { status: 404 }); }
}

function registerIPC() {
  const handle = (name, fn) => ipcMain.handle(name, (event, ...args) => {
    if (event.sender !== win?.webContents || !event.senderFrame?.url.startsWith('peach://app/')) throw new Error('Unknown sender.');
    return enqueue(() => fn(...args));
  });
  handle('get-library', () => library.snapshot());
  handle('app-version', () => app.getVersion());
  handle('preview-delete-track', id => library.previewDeleteTrack(id));
  handle('delete-track', async token => { try { return await library.deleteTrack(token); } finally { publish(); } });
  handle('mutate', async action => { await library.mutate(action); return publish(); });
  handle('scan', async () => { const report = await library.scan(progress); publish(); return report; });
  handle('import', async (kind, paths) => {
    let selected = paths;
    if (!selected) {
      const result = await dialog.showOpenDialog(win, { title: kind === 'folder' ? 'Import a music folder' : 'Import music', properties: kind === 'folder' ? ['openDirectory'] : ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: [...AUDIO].map(e => e.slice(1)) }] });
      if (result.canceled) return null;
      selected = result.filePaths;
    }
    if (!Array.isArray(selected) || selected.some(p => typeof p !== 'string')) throw new Error('Invalid import selection.');
    const report = await library.importFiles(selected, progress); publish(); return report;
  });
  handle('pick-cover', async () => {
    const result = await dialog.showOpenDialog(win, { title: 'Choose a cover image', properties: ['openFile'], defaultPath: path.join(root, 'Covers'), filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (result.canceled) return null;
    const file = result.filePaths[0];
    if ((await fs.stat(file)).size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.');
    const img = nativeImage.createFromPath(file);
    if (img.isEmpty()) throw new Error('This image could not be opened.');
    const size = img.getSize();
    const scaled = Math.max(size.width, size.height) > 4096 ? img.resize(size.width > size.height ? { width: 4096 } : { height: 4096 }) : img;
    return scaled.toDataURL();
  });
  handle('save-cover', async (entity, id, dataURL) => {
    if (!['track', 'playlist', 'folder'].includes(entity) || typeof dataURL !== 'string' || dataURL.length > 12 * 1024 * 1024 || !dataURL.startsWith('data:image/png;base64,')) throw new Error('Invalid cover image.');
    const img = nativeImage.createFromDataURL(dataURL);
    if (img.isEmpty()) throw new Error('Invalid cover image.');
    const name = await library.storeCover(img.resize({ width: 800, height: 800 }).toPNG(), 'png');
    await library.mutate({ type: 'cover.set', entity, id, cover: name }); return publish();
  });
  handle('export-backup', async () => {
    const result = await dialog.showSaveDialog(win, { title: 'Export library backup', defaultPath: path.join(root, 'Backups', `Peach-${new Date().toISOString().slice(0, 10)}.peachbackup`), filters: [{ name: 'Peach Music backup', extensions: ['peachbackup'] }] });
    return result.canceled ? null : library.exportBackup(result.filePath);
  });
  handle('preview-backup', async () => {
    const result = await dialog.showOpenDialog(win, { title: 'Restore library backup', properties: ['openFile'], filters: [{ name: 'Peach Music backup', extensions: ['peachbackup', 'zip'] }] });
    if (result.canceled) return null;
    const preview = await library.previewBackup(result.filePaths[0]); publish(); return preview;
  });
  handle('restore-backup', async (token, safety, ignoreMissing) => { const result = await library.restoreBackup(token, safety !== false, ignoreMissing === true); publish(); return result; });
  handle('open-folder', async folder => { if (!['Music', 'Covers', 'Backups', 'Data', ''].includes(folder)) throw new Error('Unknown folder.'); const err = await shell.openPath(path.join(root, folder)); if (err) throw new Error(err); });
  handle('window-action', action => { if (action === 'minimize') win.minimize(); else if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize(); else if (action === 'close') win.hide(); else if (action === 'quit') { quitting = true; app.quit(); } });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', show);
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(async () => {
    library = await new Library(root).init();
    protocol.handle('peach', serve);
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    win = new BrowserWindow({ width: 1280, height: 860, minWidth: 920, minHeight: 650, show: false, frame: false, backgroundColor: '#141315', title: 'Peach Music', icon: path.join(__dirname, '../assets/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.on('close', event => { if (!quitting) { event.preventDefault(); win.hide(); } });
    registerIPC();
    Menu.setApplicationMenu(null);
    tray = new Tray(path.join(__dirname, '../assets/icon.png'));
    tray.setToolTip('Peach Music');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Peach Music', click: show }, { label: 'Play / pause', click: () => send('player-command', 'toggle') }, { label: 'Next track', click: () => send('player-command', 'next') }, { type: 'separator' }, { label: 'Quit', click: () => { quitting = true; app.quit(); } }]));
    tray.on('double-click', show);
    await win.loadURL('peach://app/index.html');
    win.show();
    await enqueue(async () => { await library.scan(progress); publish(); });
    for (const folder of ['Music', 'Covers']) {
      fsSync.watch(path.join(root, folder), { recursive: true }, () => {
        clearTimeout(watchTimer);
        watchTimer = setTimeout(() => enqueue(async () => { await library.scan(progress); publish(); }).catch(err => send('app-error', err.message)), 1500);
      });
    }
  }).catch(error => { dialog.showErrorBox('Peach Music could not start', error.message); quitting = true; app.quit(); });
}
