'use strict';

/**
 * WhatsApp Web üzerinden toplu gönderim.
 *
 * Yöntem: Uygulama içinde kalıcı oturumlu (persist:whatsapp) bir pencerede
 * web.whatsapp.com açılır. Kullanıcı bir kez QR okutur, oturum kalıcıdır.
 * Gönderim sırasında her öğretmenin sohbeti açılır, mesaj yazılır ve
 * PDF dosyası "yapıştırma" (paste) olayı ile eklenip gönderilir.
 *
 * Not: Klavye olayları gerçek girdi olayı olarak (sendInputEvent) gönderilir,
 * bu sayede WhatsApp'ın React tabanlı arayüzü girdiyi sahici kabul eder.
 */

const { BrowserWindow, session } = require('electron');
const fs = require('fs');
const path = require('path');

let waWin = null;
let busy = false;
let cancelRequested = false;

const PARTITION = 'persist:whatsapp-oturum';
const WA_URL = 'https://web.whatsapp.com';

function log(cb, type, text, extra) {
  if (typeof cb === 'function') cb(Object.assign({ type, text, time: Date.now() }, extra || {}));
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function isAlive() { return waWin && !waWin.isDestroyed(); }

async function openSession(statusCb) {
  if (isAlive()) {
    waWin.show();
    waWin.focus();
    return { ok: true, alreadyOpen: true };
  }
  waWin = new BrowserWindow({
    width: 1150,
    height: 800,
    title: 'WhatsApp Web - Ders Programı',
    autoHideMenuBar: true,
    webPreferences: {
      partition: PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // WhatsApp Web dışındaki adreslere yönlendirmeyi engelle
  waWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  waWin.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const u = new URL(targetUrl);
      if (u.origin !== WA_URL) event.preventDefault();
    } catch (_) {
      event.preventDefault();
    }
  });

  // WhatsApp Web bazı user-agent'larda "desteklenmiyor" diyebiliyor
  const ses = session.fromPartition(PARTITION);
  const ua = ses.getUserAgent().replace(/Electron\/[\d.]+\s*/i, '');
  ses.setUserAgent(ua);

  waWin.on('closed', () => { waWin = null; });
  await waWin.loadURL(WA_URL, { userAgent: ua });
  log(statusCb, 'info', 'WhatsApp Web açıldı. Giriş yapılmamışsa telefonunuzdan QR kodu okutun.');
  return { ok: true };
}

async function status() {
  if (!isAlive()) return { ok: true, open: false, loggedIn: false };
  try {
    const res = await waWin.webContents.executeJavaScript(`
      (function(){
        var qr = document.querySelector('canvas[aria-label], div[data-ref]');
        var chatList = document.querySelector('#pane-side');
        return { qr: !!qr, chats: !!chatList };
      })()
    `, true);
    return { ok: true, open: true, loggedIn: !!res.chats, qr: !!res.qr };
  } catch (err) {
    return { ok: false, open: true, loggedIn: false, error: String(err.message || err) };
  }
}

async function logout() {
  if (busy) return { ok: false, error: 'Gönderim sürerken oturum kapatılamaz.' };
  try {
    const ses = session.fromPartition(PARTITION);
    await ses.clearStorageData();
    if (isAlive()) waWin.close();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}

function shutdown() {
  if (isAlive()) { try { waWin.destroy(); } catch (_) {} }
  waWin = null;
}

function cancel() {
  cancelRequested = true;
  return { ok: true };
}

/** Türkiye numaralarını uluslararası biçime çevirir. */
const normalizePhone = require('./telefon');

/** İptal isteğine anında tepki veren bekleme. */
async function sleepCancelable(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end && !cancelRequested) {
    await sleep(Math.min(250, Math.max(0, end - Date.now())));
  }
}

/** Sayfada bir koşul sağlanana kadar bekler. */
async function waitFor(expr, timeoutMs, stepMs) {
  const t0 = Date.now();
  const step = stepMs || 400;
  while (Date.now() - t0 < (timeoutMs || 30000)) {
    if (cancelRequested) return false;
    if (!isAlive()) throw new Error('WhatsApp penceresi kapatıldı.');
    let val = false;
    try {
      val = await waWin.webContents.executeJavaScript('(function(){try{return !!(' + expr + ')}catch(e){return false}})()', true);
    } catch (_) { val = false; }
    if (val) return true;
    await sleep(step);
  }
  return false;
}

const SEL_COMPOSER = 'document.querySelector(\'#main footer div[contenteditable="true"][role="textbox"]\') || document.querySelector(\'#main div[contenteditable="true"][data-tab]\')';
const SEL_INVALID = 'Array.from(document.querySelectorAll("div")).some(function(d){var t=(d.innerText||"");return t.indexOf("Telefon numarası")>-1 && t.indexOf("geçersiz")>-1})';

async function pressEnter() {
  const wc = waWin.webContents;
  wc.focus();
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
  wc.sendInputEvent({ type: 'char', keyCode: '\r' });
  wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
}

async function focusComposer() {
  await waWin.webContents.executeJavaScript(`
    (function(){
      var el = ${SEL_COMPOSER};
      if (el) { el.focus();
        var r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        return true; }
      return false;
    })()
  `, true);
}

/** Metni panoya benzeterek composer'a yapıştırır (satır sonları korunur). */
async function pasteText(text) {
  const b64 = Buffer.from(String(text), 'utf8').toString('base64');
  return waWin.webContents.executeJavaScript(`
    (function(){
      try {
        var txt = decodeURIComponent(escape(atob(${JSON.stringify(b64)})));
        var el = ${SEL_COMPOSER};
        if (!el) return false;
        el.focus();
        var dt = new DataTransfer();
        dt.setData('text/plain', txt);
        var ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
        el.dispatchEvent(ev);
        return true;
      } catch(e) { return false; }
    })()
  `, true);
}

/** PDF dosyasını paste olayı ile sohbete ekler. */
async function pasteFile(filePath) {
  const buf = fs.readFileSync(filePath);
  const b64 = buf.toString('base64');
  const name = path.basename(filePath);
  return waWin.webContents.executeJavaScript(`
    (function(){
      try {
        var b64 = ${JSON.stringify(b64)};
        var bin = atob(b64);
        var len = bin.length;
        var bytes = new Uint8Array(len);
        for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
        var file = new File([bytes], ${JSON.stringify(name)}, { type: 'application/pdf' });
        var el = ${SEL_COMPOSER} || document.querySelector('#main');
        if (!el) return false;
        el.focus();
        var dt = new DataTransfer();
        dt.items.add(file);
        var ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
        el.dispatchEvent(ev);
        return true;
      } catch(e) { return false; }
    })()
  `, true);
}

/**
 * payload = {
 *   recipients: [{ key, name, phone, message, filePath }],
 *   delayMs: 6000,
 *   countryCode: '90',
 *   sendFile: true
 * }
 */
async function sendBatch(payload, progressCb) {
  if (busy) return { ok: false, error: 'Zaten bir gönderim sürüyor.' };
  const recipients = (payload && payload.recipients) || [];
  const delayMs = Math.max(2500, Number(payload && payload.delayMs) || 6000);
  const cc = (payload && payload.countryCode) || '90';
  const sendFile = payload ? payload.sendFile !== false : true;

  const phones = recipients.map(r => normalizePhone(r.phone, cc));
  if (!phones.length || phones.includes(null) || new Set(phones).size !== phones.length)
    return { ok: false, error: 'Numara geçersiz veya birden çok kişiye ait.' };
  if (!isAlive()) {
    return { ok: false, error: 'Önce WhatsApp Web oturumunu açın ve QR kodu okutun.' };
  }
  const st = await status();
  if (!st.loggedIn) {
    return { ok: false, error: 'WhatsApp Web oturumu açık değil. QR kodu okutup tekrar deneyin.' };
  }

  busy = true;
  cancelRequested = false;
  const results = [];

  try {
    for (let i = 0; i < recipients.length; i++) {
      if (cancelRequested) {
        log(progressCb, 'warn', 'Gönderim kullanıcı tarafından durduruldu.');
        break;
      }
      const r = recipients[i];
      const phone = normalizePhone(r.phone, cc);
      const base = { key: r.key, name: r.name, phone: r.phone, index: i + 1, total: recipients.length };

      if (!phone) {
        results.push(Object.assign({}, base, { ok: false, error: 'Telefon numarası geçersiz/boş' }));
        log(progressCb, 'error', r.name + ': telefon numarası geçersiz.', base);
        continue;
      }

      log(progressCb, 'info', '(' + (i + 1) + '/' + recipients.length + ') ' + r.name + ' sohbeti açılıyor...', base);

      try {
        const url = WA_URL + '/send?phone=' + phone + '&type=phone_number&app_absent=0';
        await waWin.loadURL(url);

        const ready = await waitFor(SEL_COMPOSER, 45000);
        if (cancelRequested) {
          log(progressCb, 'warn', 'Gönderim kullanıcı tarafından durduruldu.');
          break;
        }
        if (!ready) {
          const invalid = await waWin.webContents.executeJavaScript('(function(){try{return ' + SEL_INVALID + '}catch(e){return false}})()', true).catch(() => false);
          throw new Error(invalid ? 'Numara WhatsApp\'ta kayıtlı değil.' : 'Sohbet penceresi açılamadı (zaman aşımı).');
        }
        await sleep(900);

        // 1) Mesaj metni
        if (r.message && String(r.message).trim()) {
          await focusComposer();
          await sleep(200);
          const pasted = await pasteText(r.message);
          if (!pasted) throw new Error('Mesaj kutusuna yazılamadı.');
          await sleep(600);
          await pressEnter();
          await sleep(1200);
        }

        // 2) PDF eki
        if (sendFile && r.filePath && fs.existsSync(r.filePath)) {
          await focusComposer();
          await sleep(250);
          const ok = await pasteFile(r.filePath);
          if (!ok) throw new Error('Dosya sohbete eklenemedi.');
          // önizleme ekranının açılmasını bekle
          const prev = await waitFor(
            'document.querySelector(\'[data-testid="media-caption-input-container"]\') || ' +
            'document.querySelector(\'div[role="textbox"][data-tab="10"]\') || ' +
            'Array.from(document.querySelectorAll("span[data-icon]")).some(function(s){return s.getAttribute("data-icon")==="send"||s.getAttribute("data-icon")==="wds-ic-send-filled"})',
            25000);
          if (cancelRequested) {
            log(progressCb, 'warn', 'Gönderim kullanıcı tarafından durduruldu.');
            break;
          }
          if (!prev) throw new Error('Dosya önizlemesi açılmadı.');
          await sleep(900);
          await pressEnter();
          await sleep(1800);
        }

        results.push(Object.assign({}, base, { ok: true }));
        log(progressCb, 'ok', r.name + ' → gönderildi.', base);
      } catch (err) {
        const msg = String(err.message || err);
        results.push(Object.assign({}, base, { ok: false, error: msg }));
        log(progressCb, 'error', r.name + ' → HATA: ' + msg, base);
      }

      if (i < recipients.length - 1) await sleepCancelable(delayMs);
    }
  } finally {
    busy = false;
  }

  const ok = results.filter(x => x.ok).length;
  log(progressCb, 'done', 'Gönderim bitti. Başarılı: ' + ok + ' / ' + results.length);
  return { ok: true, results, sent: ok, failed: results.length - ok };
}

module.exports = { openSession, status, logout, sendBatch, cancel, shutdown, normalizePhone };
