'use strict';
const { app, BrowserWindow, protocol, net, session, shell, dialog, Menu } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path');
const { resolveLocal } = require('./local-route');

protocol.registerSchemesAsPrivileged([{ scheme: 'niniyar', privileges: {
  standard: true, secure: true, supportFetchAPI: true, stream: true
}}]);
const HOME = 'niniyar://app/index.html';
function isAppUrl(value) {
  try { const u = new URL(value); return u.protocol === 'niniyar:' && u.hostname === 'app' && !u.port && !u.username && !u.password; }
  catch (_) { return false; }
}
function external(url) {
  try { const u = new URL(url); if (u.protocol === 'https:' || u.protocol === 'mailto:') shell.openExternal(u.href); }
  catch (_) { /* Ignore invalid links. */ }
}

app.whenReady().then(() => {
  const webRoot = path.join(__dirname, 'web');
  protocol.handle('niniyar', request => {
    const file = resolveLocal(webRoot, request.url);
    return file ? net.fetch(pathToFileURL(file).toString()) : new Response('Not found', { status: 404 });
  });
  const ses = session.defaultSession;
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) =>
    !!webContents && isAppUrl(webContents.getURL()) && isAppUrl(requestingOrigin) && permission === 'media');
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (!webContents || !isAppUrl(webContents.getURL()) || !isAppUrl(details.requestingUrl || webContents.getURL()) || permission !== 'media') {
      callback(false); return;
    }
    const types = details.mediaTypes || [];
    const label = types.includes('video') && types.includes('audio') ? 'دوربین و میکروفون' : types.includes('audio') ? 'میکروفون' : 'دوربین';
    const choice = dialog.showMessageBoxSync(BrowserWindow.fromWebContents(webContents), {
      type: 'question', title: 'دسترسی نی‌نی‌یار', message: 'اجازه می‌دهید نی‌نی‌یار از ' + label + ' استفاده کند؟',
      detail: 'این دسترسی فقط برای قابلیتی که انتخاب کرده‌اید استفاده می‌شود.',
      buttons: ['اجازه می‌دهم', 'نه'], defaultId: 1, cancelId: 1, noLink: true
    });
    callback(choice === 0);
  });
  function createWindow() {
    const win = new BrowserWindow({
      width: 1024, height: 800, minWidth: 390, minHeight: 600, title: 'نی‌نی‌یار',
      backgroundColor: '#f4f6fb', autoHideMenuBar: true,
      icon: path.join(__dirname, 'icon.ico'),
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true }
    });
    win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', (event, url) => {
      if (!isAppUrl(url)) { event.preventDefault(); external(url); }
    });
    win.loadURL(HOME);
  }
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
