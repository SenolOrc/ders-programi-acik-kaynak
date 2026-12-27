'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const whatsapp = require('./whatsapp');

let mainWindow = null;

const USER_DIR = () => app.getPath('userData');
const AUTOSAVE_FILE = () => path.join(USER_DIR(), 'proje-otomatik.json');
const BACKUP_DIR = () => path.join(USER_DIR(), 'yedekler');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: 'Ders Programı',
    backgroundColor: '#f5f6f8',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  let closing = false, allowed = false;
  mainWindow.on('close', async event => {
    if (allowed || mainWindow.webContents.isCrashed()) return;
    event.preventDefault();
    if (closing) return;
    closing = true;
    try {
      const result = await mainWindow.webContents.executeJavaScript(
        'window.App ? window.App.kapatmadanKaydet() : ({ok:true})');
      if (!result.ok) throw new Error(result.error || 'Otomatik kayıt başarısız.');
      allowed = true;
      mainWindow.close();
    } catch(err) {
      closing = false;
      dialog.showErrorBox('Proje kapatılmadı', String(err.message || err) + ' Farklı kaydedin ve tekrar deneyin.');
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  buildMenu();
}

function buildMenu() {
  const template = [
    {
      label: 'Dosya',
      submenu: [
        { label: 'Yeni Proje', accelerator: 'CmdOrCtrl+N', click: () => send('menu:new') },
        { label: 'Proje Aç...', accelerator: 'CmdOrCtrl+O', click: () => send('menu:open') },
        { label: 'Projeyi Kaydet', accelerator: 'CmdOrCtrl+S', click: () => send('menu:save') },
        { type: 'separator' },
        { label: 'Yedekten Geri Yükle…', click: () => send('menu:restore') },
        { label: 'Yedek Klasörünü Aç', click: () => { ensureDir(BACKUP_DIR()); shell.openPath(BACKUP_DIR()); } },
        { type: 'separator' },
        { role: 'quit', label: 'Çıkış' },
      ],
    },
    {
      label: 'Düzen',
      submenu: [
        { role: 'undo', label: 'Geri Al' },
        { role: 'redo', label: 'Yinele' },
        { type: 'separator' },
        { role: 'cut', label: 'Kes' },
        { role: 'copy', label: 'Kopyala' },
        { role: 'paste', label: 'Yapıştır' },
        { role: 'selectAll', label: 'Tümünü Seç' },
      ],
    },
    {
      label: 'Görünüm',
      submenu: [
        { label: 'Yenile', accelerator: 'CmdOrCtrl+R', click: () => send('menu:reload') },
        { role: 'toggleDevTools', label: 'Geliştirici Araçları' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Yakınlaştırmayı Sıfırla' },
        { role: 'zoomIn', label: 'Yakınlaştır' },
        { role: 'zoomOut', label: 'Uzaklaştır' },
        { role: 'togglefullscreen', label: 'Tam Ekran' },
      ],
    },
    {
      label: 'Yardım',
      submenu: [
        { label: 'Kullanım Kılavuzu', click: () => send('menu:help') },
        { label: 'Hakkında', click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Hakkında',
              message: 'Ders Programı Hazırlama Uygulaması',
              detail: 'Sürüm ' + app.getVersion() + '\nOkul ders programı oluşturma, nöbet çizelgesi ve WhatsApp toplu gönderim.',
              buttons: ['Tamam'],
            });
          } },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

function ensureDir(p) {
  try { fs.mkdirSync(p, { recursive: true }); } catch (_) {}
}

app.whenReady().then(() => {
  ensureDir(BACKUP_DIR());
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  whatsapp.shutdown();
  if (process.platform !== 'darwin') app.quit();
});

/* ---------------------------------------------------------------- *
 *  Proje kaydetme / açma
 * ---------------------------------------------------------------- */

const { randomUUID } = require('crypto');
function atomicSave(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  const value = JSON.stringify(data);
  try {
    fs.writeFileSync(tmp, value, {flag:'wx', flush:true});
    if (fs.readFileSync(tmp, 'utf8') !== value) throw new Error('Yazılan dosya doğrulanamadı.');
    fs.renameSync(tmp, file);
  } finally { try { fs.unlinkSync(tmp); } catch (_) {} }
}
ipcMain.handle('project:autosave', async (_e, data) => {
  try {
    atomicSave(AUTOSAVE_FILE(), data);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('project:loadAutosave', async () => {
  try {
    if (!fs.existsSync(AUTOSAVE_FILE())) return { ok: true, data: null };
    const raw = fs.readFileSync(AUTOSAVE_FILE(), 'utf8');
    return { ok: true, data: JSON.parse(raw) };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('project:saveAs', async (_e, { data, suggestedName }) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Projeyi Kaydet',
    defaultPath: path.join(app.getPath('documents'), (suggestedName || 'ders-programi') + '.dpj'),
    filters: [{ name: 'Ders Programı Projesi', extensions: ['dpj'] }, { name: 'JSON', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try {
    atomicSave(res.filePath, data);
    allowShellPath(res.filePath);
    return { ok: true, path: res.filePath };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('project:open', async (_e, restore) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: restore ? 'Yedekten Geri Yükle' : 'Proje Aç',
    ...(restore ? {defaultPath: BACKUP_DIR()} : {}),
    properties: ['openFile'],
    filters: [{ name: 'Ders Programı Projesi', extensions: ['dpj', 'json'] }],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
  try {
    const raw = fs.readFileSync(res.filePaths[0], 'utf8');
    return { ok: true, data: JSON.parse(raw), path: res.filePaths[0] };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('project:backup', async (_e, data, not) => {
  try {
    ensureDir(BACKUP_DIR());
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(BACKUP_DIR(), 'yedek-' + stamp + '-' + randomUUID() + '.dpj');
    const payload = (not && data && typeof data === 'object') ? Object.assign({}, data, { _yedekNot: String(not).trim().slice(0, 120) }) : data;
    atomicSave(file, payload);
    const files = fs.readdirSync(BACKUP_DIR())
      .filter(f => /^yedek-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d(?:-\d{3}Z-[a-f0-9-]{36})?\.dpj$/.test(f))
      .map(f => path.join(BACKUP_DIR(), f)).filter(f => f !== file)
      .sort((a,b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs);
    while (files.length >= 40) fs.unlinkSync(files.shift());
    return { ok: true, path: file, name: path.basename(file) };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('project:listBackups', async () => {
  try {
    ensureDir(BACKUP_DIR());
    const dir = BACKUP_DIR();
    const list = fs.readdirSync(dir)
      .filter(f => f.endsWith('.dpj'))
      .map(name => {
        const full = path.join(dir, name);
        const st = fs.statSync(full);
        let label = '';
        try {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
          label = parsed._yedekNot || ((parsed.meta && parsed.meta.okulAdi) ? (parsed.meta.okulAdi + ' · ' + (parsed.meta.donem || '')) : '');
        } catch (_) {}
        return { name, date: st.mtimeMs, size: st.size, label };
      })
      .sort((a, b) => b.date - a.date);
    return { ok: true, list };
  } catch (err) {
    return { ok: false, list: [], error: String(err.message || err) };
  }
});

ipcMain.handle('project:loadBackup', async (_e, name) => {
  try {
    if (typeof name !== 'string' || path.basename(name) !== name || !name.endsWith('.dpj')) {
      return { ok: false, error: 'Geçersiz yedek adı.' };
    }
    const full = path.join(BACKUP_DIR(), name);
    if (!fs.existsSync(full)) return { ok: false, error: 'Yedek dosyası bulunamadı.' };
    return { ok: true, data: JSON.parse(fs.readFileSync(full, 'utf8')), path: full };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('project:deleteBackup', async (_e, name) => {
  try {
    if (typeof name !== 'string' || path.basename(name) !== name || !name.endsWith('.dpj')) {
      return { ok: false, error: 'Geçersiz yedek adı.' };
    }
    const full = path.join(BACKUP_DIR(), name);
    if (fs.existsSync(full)) fs.unlinkSync(full);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

/* ---------------------------------------------------------------- *
 *  Dosya okuma (CSV içe aktarma)
 * ---------------------------------------------------------------- */

ipcMain.handle('file:openText', async (_e, { title, extensions }) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: title || 'Dosya Seç',
    properties: ['openFile'],
    filters: [{ name: 'Veri Dosyası', extensions: extensions || ['csv', 'txt'] }],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
  try {
    let buf = fs.readFileSync(res.filePaths[0]);
    // BOM temizle
    let text = buf.toString('utf8');
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    // UTF-8 bozuksa windows-1254 dene
    if (text.includes('�')) {
      try {
        const dec = new TextDecoder('windows-1254');
        text = dec.decode(buf);
      } catch (_) {}
    }
    return { ok: true, text, path: res.filePaths[0], name: path.basename(res.filePaths[0]) };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('file:saveText', async (_e, { text, defaultName, ext }) => {
  const uzanti = (ext || 'csv').replace(/^\./, '');
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Dosyayı Kaydet',
    defaultPath: safeFileName(defaultName || 'dosya') + '.' + uzanti,
    filters: [{ name: uzanti.toUpperCase() + ' Dosyası', extensions: [uzanti] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try {
    // Excel'in Türkçe karakterleri doğru açması için BOM eklenir
    const bom = uzanti === 'csv' ? '﻿' : '';
    fs.writeFileSync(res.filePath, bom + String(text == null ? '' : text), 'utf8');
    allowShellPath(res.filePath);
    return { ok: true, path: res.filePath };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

/* ---------------------------------------------------------------- *
 *  PDF üretimi
 * ---------------------------------------------------------------- */

const allowedShellPaths = new Set();
function allowShellPath(p) {
  if (typeof p === 'string' && p.trim()) allowedShellPaths.add(path.resolve(p));
}
function isAllowedShellPath(p) {
  if (typeof p !== 'string' || !p.trim()) return false;
  const resolved = path.resolve(p);
  if (resolved === path.resolve(BACKUP_DIR())) return true;
  return allowedShellPaths.has(resolved);
}

function createPdfWindow() {
  if (typeof BrowserWindow !== 'function') return null;
  return new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true, contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false },
  });
}

async function htmlToPdfBuffer(html, options = {}, sharedWin = null) {
  const win = sharedWin || createPdfWindow();
  const tmp = path.join(os.tmpdir(), 'dp-print-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.html');
  try {
    fs.writeFileSync(tmp, html, 'utf8');
    await win.loadFile(tmp);
    await new Promise(r => setTimeout(r, 120));
    const buf = await win.webContents.printToPDF({
      landscape: options.landscape !== false,
      printBackground: true,
      pageSize: 'A4',
      margins: { marginType: 'custom', top: 0.3, bottom: 0.3, left: 0.3, right: 0.3 },
      preferCSSPageSize: true,
    });
    return buf;
  } finally {
    try { fs.unlinkSync(tmp); } catch (_) {}
    if (!sharedWin && !win.isDestroyed()) win.destroy();
  }
}

/** Tek PDF dosyası oluştur ve kaydetme yeri sor */
ipcMain.handle('pdf:saveSingle', async (_e, { html, defaultName, landscape }) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'PDF Kaydet',
    defaultPath: path.join(app.getPath('documents'), safeFileName(defaultName || 'cikti') + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try {
    const buf = await htmlToPdfBuffer(html, { landscape });
    fs.writeFileSync(res.filePath, buf);
    allowShellPath(res.filePath);
    return { ok: true, path: res.filePath };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

/** Klasöre birden çok PDF yaz (öğretmen başına ayrı dosya) */
ipcMain.handle('pdf:saveMany', async (_e, { items, folderName, landscape }) => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'PDF dosyalarının kaydedileceği klasörü seçin',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
  const safeFolder = safeFileName(folderName || ('DersProgrami-' + new Date().toISOString().slice(0, 10)));
  const target = path.join(res.filePaths[0], safeFolder);
  ensureDir(target);
  const written = [];
  const win = createPdfWindow();
  try {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const buf = await htmlToPdfBuffer(it.html, { landscape }, win);
      const file = path.join(target, pdfName(it, i));
      fs.writeFileSync(file, buf);
      written.push(file);
      send('pdf:progress', { current: i + 1, total: items.length, name: it.name });
    }
    allowShellPath(target);
    return { ok: true, folder: target, files: written };
  } catch (err) {
    return { ok: false, error: String(err.message || err), folder: target, files: written };
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
  }
});

/** WhatsApp gönderimi için geçici klasöre PDF üret (kullanıcıya sormadan) */
ipcMain.handle('pdf:toTemp', async (_e, { items, landscape }) => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'ders-programi-wa-'));
  const out = [];
  const win = createPdfWindow();
  try {
    if (!items.length || items.some(it => !it.key) || new Set(items.map(it => it.key)).size !== items.length)
      throw new Error('Geçersiz veya yinelenen öğretmen kodu.');
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const buf = await htmlToPdfBuffer(it.html, { landscape }, win);
      const file = path.join(target, pdfName(it, i));
      fs.writeFileSync(file, buf);
      out.push({ key: it.key, name: it.name, path: file });
      send('pdf:progress', { current: i + 1, total: items.length, name: it.name });
    }
    out.forEach(f => prepared.set(f.path, f.key));
    return { ok: true, folder: target, files: out };
  } catch (err) {
    for (const f of out) { try { fs.unlinkSync(f.path); } catch (_) {} }
    try { fs.rmdirSync(target); } catch (_) {}
    return { ok: false, error: String(err.message || err) };
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
  }
});

ipcMain.handle('shell:openPath', async (_e, p) => {
  if (!isAllowedShellPath(p)) return { ok: false, error: 'İzin verilmeyen dosya yolu.' };
  await shell.openPath(path.resolve(p));
  return { ok: true };
});

ipcMain.handle('shell:showItem', async (_e, p) => {
  if (!isAllowedShellPath(p)) return { ok: false, error: 'İzin verilmeyen dosya yolu.' };
  shell.showItemInFolder(path.resolve(p));
  return { ok: true };
});

/** Yazdırma önizlemesi: HTML'i gizli pencerede açıp yazıcıya gönder */
ipcMain.handle('print:html', async (_e, { html, landscape }) => {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, javascript: false },
  });
  const tmp = path.join(os.tmpdir(), 'dp-yazdir-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.html');
  try {
    fs.writeFileSync(tmp, html, 'utf8');
    await win.loadFile(tmp);
    await new Promise(r => setTimeout(r, 250));
    const ok = await new Promise(resolve => {
      win.webContents.print({ silent: false, printBackground: true, landscape: landscape !== false },
        (success) => resolve(success));
    });
    return { ok };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  } finally {
    try { fs.unlinkSync(tmp); } catch (_) {}
    if (!win.isDestroyed()) win.destroy();
  }
});

/* ---------------------------------------------------------------- *
 *  WhatsApp
 * ---------------------------------------------------------------- */

ipcMain.handle('wa:open', async () => whatsapp.openSession(msg => send('wa:status', msg)));
ipcMain.handle('wa:status', async () => whatsapp.status());
ipcMain.handle('wa:logout', async () => whatsapp.logout());
const prepared = new Map();
function discard(paths) {
  for (const file of paths) if (prepared.has(file)) {
    try { fs.unlinkSync(file); } catch (_) { continue; }
    prepared.delete(file);
    try { fs.rmdirSync(path.dirname(file)); } catch (_) {}
  }
}
ipcMain.handle('pdf:discard', (_e, paths) => discard(paths));
app.on('will-quit', () => discard([...prepared.keys()]));
function pdfName(it, i) {
  return safeFileName(it.name) + '-' + safeFileName(it.key || i+1).slice(-32) + '-' + (i+1) + '.pdf';
}
ipcMain.handle('wa:phones', (_e, numbers, code) => numbers.map(n => whatsapp.normalizePhone(n, code)));
ipcMain.handle('wa:send', async (_e, payload) => {
  const rows = payload.recipients;
  if (payload.sendFile !== false && (new Set(rows.map(r => r.key)).size !== rows.length ||
      rows.some(r => !r.key || prepared.get(r.filePath) !== r.key || !fs.existsSync(r.filePath))))
    return {ok:false,error:'Alıcı ve PDF eşleşmesi doğrulanamadı.'};
  try { return await whatsapp.sendBatch(payload, msg => send('wa:progress', msg)); }
  finally {
    discard(rows.map(r => r.filePath));
  }
});
ipcMain.handle('wa:cancel', async () => whatsapp.cancel());

function safeFileName(s) {
  return String(s || 'dosya')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}
require('./hesap');
