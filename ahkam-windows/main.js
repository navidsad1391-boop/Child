'use strict';
const { app, BrowserWindow, WebContentsView, ipcMain, session, net, clipboard, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { checkLicense } = require('./license');
const WEBSITE = 'https://isfahanahkamtejarat.ir/';
const LICENSE_URL = 'https://raw.githubusercontent.com/navidsad1391-boop/ahkam-license/main/licenses.json';
const HEADER_HEIGHT = 204;
const smoke = process.argv.includes('--smoke');
function failSmoke(error) {
  try { fs.writeFileSync(path.join(process.cwd(), 'smoke-diagnostic.txt'), String(error && error.stack || error)); } catch (_) {}
  app.exit(1);
}
let mainWindow, site, active = false, running = false, runId = 0, timer = null;

function trustedSite(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'isfahanahkamtejarat.ir' || u.hostname === 'www.isfahanahkamtejarat.ir') && !u.username && !u.password && !u.port;
  } catch (_) { return false; }
}
function notify(message, extra = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('status', { message, running, ...extra });
}
function resize() {
  if (!site || !mainWindow || mainWindow.isDestroyed()) return;
  const [width, height] = mainWindow.getContentSize();
  site.setBounds(active ? { x: 0, y: HEADER_HEIGHT, width, height: Math.max(0, height - HEADER_HEIGHT) } : { x: 0, y: 0, width: 0, height: 0 });
}
function cancelTimer() { if (timer) clearTimeout(timer); timer = null; }
function schedule(callback, ms) { cancelTimer(); timer = setTimeout(callback, ms); }
async function runSite(script) {
  if (!site || site.webContents.isDestroyed() || !trustedSite(site.webContents.getURL())) throw new Error('Site not ready');
  return site.webContents.executeJavaScript(script, true);
}
const PLAY = `(async () => { const v=document.querySelector('video'); if (!v) return 'missing'; try { v.muted=false; await v.play(); return 'ok'; } catch (_) { return 'blocked'; } })()`;
const PAUSE = `(() => { const v=document.querySelector('video'); if(v) v.pause(); })()`;
const STATE = `(() => { const v=document.querySelector('video'); return v ? { current: Number.isFinite(v.currentTime) ? v.currentTime : 0, duration: Number.isFinite(v.duration) ? v.duration : 0, ended: !!v.ended, paused: !!v.paused } : null; })()`;
const NEXT = `(() => { for (const e of document.querySelectorAll('a, button')) { if ((e.innerText || '').includes('جلسه بعدی')) { e.click(); return true; } } return false; })()`;
const formatTime = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
function stop(message = 'ربات متوقف شد') {
  running = false; runId++; cancelTimer();
  runSite(PAUSE).catch(() => {});
  notify(message);
}
async function playAndPoll(mode, id) {
  if (!running || id !== runId) return;
  try {
    const result = await runSite(PLAY);
    if (!running || id !== runId) return;
    if (result === 'missing') notify('ویدیویی پیدا نشد؛ ابتدا صفحهٔ ویدیو را در سایت باز کنید.');
    else if (result === 'blocked') notify('پخش خودکار آغاز نشد؛ ویدیو را خودتان پخش کنید.');
    else notify('در حال پخش ویدیو');
  } catch (_) { if (running && id === runId) notify('صفحه هنوز آماده نیست؛ صفحهٔ ویدیو را باز کنید.'); }
  if (running && id === runId) schedule(() => poll(mode, id), 1000);
}
async function poll(mode, id) {
  if (!running || id !== runId) return;
  try {
    const v = await runSite(STATE);
    if (!running || id !== runId) return;
    if (!v) {
      notify('ویدیویی پیدا نشد؛ ابتدا صفحهٔ ویدیو را در سایت باز کنید.');
      schedule(() => playAndPoll(mode, id), 3000); return;
    }
    const time = `${formatTime(v.current)} / ${v.duration ? formatTime(v.duration) : 'نامشخص'}`;
    notify((mode === 'fast' ? 'حالت سریع — ' : 'حالت کامل — ') + time + (v.paused && !v.ended ? ' — پخش متوقف است' : ''));
    const done = mode === 'fast' ? v.current >= 240 || v.ended : v.ended || (v.duration > 0 && v.current >= v.duration - 2);
    if (!done) { schedule(() => poll(mode, id), 1000); return; }
    await runSite(PAUSE);
    if (!running || id !== runId) return;
    notify('در حال رفتن به جلسهٔ بعدی…');
    schedule(async () => {
      if (!running || id !== runId) return;
      try {
        const clicked = await runSite(NEXT);
        if (!running || id !== runId) return;
        if (!clicked) { stop('دکمهٔ جلسهٔ بعدی پیدا نشد؛ صفحه را بررسی کنید.'); return; }
        notify('جلسهٔ بعدی انتخاب شد؛ در حال بارگذاری…');
        schedule(() => playAndPoll(mode, id), 4000);
      } catch (_) { if (running && id === runId) stop('رفتن به جلسهٔ بعدی انجام نشد؛ دوباره تلاش کنید.'); }
    }, 2000);
  } catch (_) {
    if (running && id === runId) { notify('در انتظار باز شدن صفحهٔ ویدیو…'); schedule(() => playAndPoll(mode, id), 3000); }
  }
}
function onlyUi(event) { return mainWindow && !mainWindow.isDestroyed() && event.sender.id === mainWindow.webContents.id; }
async function activate(code) {
  if (typeof code !== 'string' || code.length > 128) return { ok: false, reason: 'invalid' };
  if (!code.trim()) return { ok: false, reason: 'empty' };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await net.fetch(LICENSE_URL, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) return { ok: false, reason: 'network' };
    const data = await response.json();
    return checkLicense(data, code);
  } catch (_) { return { ok: false, reason: 'network' }; }
  finally { clearTimeout(timeout); }
}
// The standard edit menu is shown only after a user right-clicks an editable field.
function addEditMenu(contents) {
  contents.on('context-menu', (_event, params) => {
    const items = [];
    if (params.isEditable) {
      items.push({ role: 'cut', label: 'بریدن' }, { role: 'copy', label: 'کپی' },
        { role: 'paste', label: 'چسباندن' }, { type: 'separator' }, { role: 'selectAll', label: 'انتخاب همه' });
    } else if (params.selectionText) items.push({ role: 'copy', label: 'کپی' });
    if (items.length && mainWindow && !mainWindow.isDestroyed()) Menu.buildFromTemplate(items).popup({ window: mainWindow });
  });
}
function createWindow() {
  mainWindow = new BrowserWindow({ width: 1080, height: 800, minWidth: 620, minHeight: 550, title: 'ربات احکام تجارت', backgroundColor: '#f4f7fb', autoHideMenuBar: true, show: !smoke,
    icon: path.join(__dirname, 'icon.ico'), webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true } });
  mainWindow.setMenuBarVisibility(false);
  site = new WebContentsView({ webPreferences: { partition: 'persist:ahkam-site', sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, autoplayPolicy: 'no-user-gesture-required' } });
  mainWindow.contentView.addChildView(site);
  const web = site.webContents;
  addEditMenu(mainWindow.webContents);
  addEditMenu(web);
  web.setWindowOpenHandler(() => ({ action: 'deny' }));
  web.on('will-navigate', (event, url) => { if (!trustedSite(url)) { event.preventDefault(); notify('این پیوند خارج از سایت اصلی است و داخل برنامه باز نمی‌شود.'); } });
  web.on('will-redirect', (event, url) => { if (!trustedSite(url)) { event.preventDefault(); notify('انتقال به خارج از سایت اصلی مسدود شد.'); } });
  web.on('did-fail-load', (_event, _code, _message, _url, isMainFrame) => { if (isMainFrame && active) notify('سایت باز نشد؛ اتصال اینترنت را بررسی و «تلاش دوباره» را بزنید.'); });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', e => e.preventDefault());
  mainWindow.on('resize', resize);
  mainWindow.on('closed', () => { stop(); if (site && !site.webContents.isDestroyed()) site.webContents.close(); site = null; mainWindow = null; active = false; });
  if (smoke) {
    const timeout = setTimeout(() => { failSmoke('Smoke test timed out'); }, 30000);
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        await clipboard.writeText('SMOKE-CODE-123');
        const systemClipboardWorked = (await clipboard.readText()) === 'SMOKE-CODE-123';
        const result = await mainWindow.webContents.executeJavaScript(`(async () => {
          document.querySelector('#pasteCode').click();
          await new Promise(resolve => setTimeout(resolve, 200));
          return ({
          pasted: document.querySelector('#code').value === 'SMOKE-CODE-123',
          bridgePaste: (await window.robot.paste()) === 'SMOKE-CODE-123',
          message: document.querySelector('#activationMessage').textContent,
          bridge: !!window.robot && typeof window.robot.activate === 'function',
          emptyCheck: (await window.robot.activate('')).reason === 'empty',
          activationForm: !!document.querySelector('#licenseForm'),
          remoteHidden: document.querySelector('#controls').hidden
        }); })()`);
        if (!result.pasted || !result.bridgePaste || !result.bridge || !result.emptyCheck || !result.activationForm || !result.remoteHidden) {
          throw new Error(JSON.stringify({ ...result, systemClipboardWorked }));
        }
        await clipboard.clear();
        // Exercise the actual robot loop against a local synthetic site, never the real service.
        active = true; resize();
        await site.webContents.loadURL(WEBSITE);
        const started = await mainWindow.webContents.executeJavaScript(`window.robot.start('fast')`);
        if (!started) throw new Error('Robot did not start');
        await new Promise(resolve => setTimeout(resolve, 3800));
        const clicked = await site.webContents.executeJavaScript('window.nextClicked === true');
        if (!clicked) throw new Error('Next-session button was not clicked');
        await mainWindow.webContents.executeJavaScript('window.robot.stop()');
        if (running) throw new Error('Robot did not stop');
        clearTimeout(timeout); console.log('Ahkam desktop smoke test passed'); app.exit(0);
      } catch (e) { clearTimeout(timeout); failSmoke(e); }
    });
  }
  mainWindow.loadFile(path.join(__dirname, 'index.html')).catch(e => { console.error('UI load failed:', e); if (smoke) failSmoke(e); });
  resize();
}
app.whenReady().then(() => {
  const siteSession = session.fromPartition('persist:ahkam-site');
  siteSession.setPermissionRequestHandler((_contents, _permission, cb) => cb(false));
  if (smoke) {
    // A simulated page verifies playback control without touching the user's real account.
    const fixture = `<!doctype html><video></video><button onclick="window.nextClicked=true">جلسه بعدی</button><script>
      const v=document.querySelector('video');
      Object.defineProperties(v,{currentTime:{value:240,configurable:true},duration:{value:500,configurable:true},paused:{value:false,configurable:true},ended:{value:false,configurable:true}});
      v.play=()=>Promise.resolve(); v.pause=()=>{};
    </script>`;
    siteSession.protocol.handle('https', () => new Response(fixture, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  }
  ipcMain.handle('paste-code', async event => onlyUi(event) ? (await clipboard.readText()).slice(0, 128) : '');
  ipcMain.handle('activate', async (event, code) => {
    if (!onlyUi(event)) return { ok: false, reason: 'invalid' };
    const result = await activate(code);
    if (result.ok && mainWindow && !mainWindow.isDestroyed()) {
      active = true; resize(); site.webContents.loadURL(WEBSITE).catch(() => notify('سایت باز نشد؛ اتصال اینترنت را بررسی کنید.'));
      notify('وارد سایت شوید و صفحهٔ ویدیو را باز کنید.');
    }
    return result;
  });
  ipcMain.handle('start', (event, mode) => {
    if (!onlyUi(event) || !active || !['fast', 'full'].includes(mode)) return false;
    if (running) return true;
    running = true; const id = ++runId; notify('در حال شروع ویدیو…'); playAndPoll(mode, id); return true;
  });
  ipcMain.handle('stop', event => { if (!onlyUi(event)) return false; stop(); return true; });
  ipcMain.handle('reload', event => {
    if (!onlyUi(event) || !active) return false;
    stop('در حال بارگذاری دوبارهٔ سایت…');
    if (trustedSite(site.webContents.getURL())) site.webContents.reload(); else site.webContents.loadURL(WEBSITE);
    return true;
  });
  createWindow();
});
app.on('window-all-closed', () => app.quit());
