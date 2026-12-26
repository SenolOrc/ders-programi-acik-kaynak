'use strict';
const { ipcMain } = require('electron');
const { Worker } = require('node:worker_threads');
const os = require('node:os');
const path = require('node:path');

const active = new Map();

function dahaIyi(a, b) {
  if (!a) return false;
  if (!b) return a.gecerli;
  if (a.gecerli !== b.gecerli) return a.gecerli;
  if (!a.gecerli) return false;
  if (a.fazlaGun !== b.fazlaGun) return a.fazlaGun < b.fazlaGun;
  if (Math.abs(a.oran - b.oran) > 1e-9) return a.oran > b.oran;
  if (a.tam !== b.tam) return a.tam > b.tam;
  return a.bosluk < b.bosluk;
}

ipcMain.handle('hesap:durdur', ({ sender }) => {
  const cancel = active.get(sender);
  if (cancel) cancel();
  return !!cancel;
});

ipcMain.handle('hesap:baslat', ({ sender }, state, opt) => new Promise((resolve, reject) => {
  if (active.has(sender)) return reject(new Error('Başka bir hesaplama sürüyor.'));
  const o = opt || {};
  const toplamMs = Math.max(0, Number(o.toplamMs ?? 90000));
  const istenenTur = o.turSayisi == null ? 3 : Number(o.turSayisi);
  const turSayisi = (o.tekCozum || toplamMs < 10000)
    ? 1
    : Math.max(1, Math.min(5, Math.floor(Number.isFinite(istenenTur) ? istenenTur : 3)));
  const cpuSayisi = Math.max(1, (os.cpus()?.length || 2) - 1);
  const paralel = o.tekCozum || turSayisi <= 1 ? 1 : Math.min(turSayisi, Math.max(2, Math.min(4, cpuSayisi)));

  const workers = new Set();
  let done = false;

  function finish(r, err) {
    if (done) return;
    done = true;
    active.delete(sender);
    sender.removeListener('destroyed', cancel);
    for (const w of workers) w.terminate().catch(() => {});
    workers.clear();
    if (err) reject(err); else resolve(r);
  }
  function cancel() { finish({ iptal: true }); }
  active.set(sender, cancel);
  sender.once('destroyed', cancel);

  const workerPath = path.join(__dirname, 'hesap-worker.js');

  // Tek iş parçacığı kipi (tekCozum, kısa süre veya 1 tur)
  if (paralel <= 1) {
    const worker = new Worker(workerPath, { workerData: { state, opt: o } });
    workers.add(worker);
    worker.on('error', err => finish(null, err));
    worker.on('exit', () => finish(null, new Error('Hesaplama tamamlanamadı.')));
    worker.on('message', m => {
      if (m.error) return finish(null, new Error(m.error));
      if (m.progress) {
        if (!sender.isDestroyed() && !done) sender.send('hesap:durum', m.progress);
      } else finish(m.result);
    });
    return;
  }

  // Paralel çoklu başlangıç portföyü (2–4 eş zamanlı iş parçacığı)
  const dalgaSayisi = Math.ceil(turSayisi / paralel);
  const bitis = Date.now() + toplamMs;
  const adaylar = [];
  let kazanan = null, enIyi = null, enIyiOlcum = null, son = null;
  let siradakiTur = 1, biten = 0;

  function adayEkle(tur, sonuc, olcum) {
    if (!olcum || !olcum.gecerli) {
      adaylar.push({ tur, gecerli: false, hatalar: olcum?.hatalar?.length ? olcum.hatalar : ['Program doğrulanamadı.'] });
      return;
    }
    adaylar.push({ ...olcum, tur });
    if (!enIyi || dahaIyi(olcum, enIyiOlcum)) {
      enIyi = sonuc; enIyiOlcum = olcum; kazanan = tur;
    }
  }

  function turBaslat(tur) {
    if (done) return;
    const kalan = Math.max(1000, bitis - Date.now());
    const sure = Math.max(1000, Math.floor(kalan / Math.max(1, dalgaSayisi)));
    const turOpt = {
      ...o,
      tekTur: true,
      tur,
      mevcutKontrol: tur === 1 && !!state.program,
      toplamMs: sure,
      kurmaMs: Math.min(o.kurmaMs ?? 2500, Math.max(1, Math.floor(sure * 0.25))),
      iyilestirmeMs: Math.min(o.iyilestirmeMs ?? 1800, Math.max(0, Math.floor(sure * 0.25))),
      tercihCarpani: tur === 1 ? 1 : 1 + 2 * (tur - 1),
      sonTarih: Math.min(bitis, Date.now() + sure),
    };
    const w = new Worker(workerPath, { workerData: { state, opt: turOpt } });
    workers.add(w);
    let buBitti = false;

    const tamamla = (msg, err) => {
      if (buBitti || done) return;
      buBitti = true;
      workers.delete(w);
      w.terminate().catch(() => {});
      biten++;
      if (err) {
        adaylar.push({ tur, gecerli: false, hatalar: [String(err.message || err)] });
      } else if (msg) {
        if (msg.mevcutOlcum) adayEkle(0, { ok: true, program: state.program, mevcut: true }, msg.mevcutOlcum);
        son = msg.result;
        adayEkle(tur, msg.result, msg.olcum);
      }
      if (siradakiTur <= turSayisi && Date.now() < bitis - 1000) {
        turBaslat(siradakiTur++);
      } else if (workers.size === 0 || biten >= turSayisi) {
        adaylar.sort((a, b) => a.tur - b.tur);
        if (enIyi) finish({ ...enIyi, secim: { adaylar, kazanan } });
        else {
          const { program, ...hataSonucu } = son || {};
          finish({ ...hataSonucu, ok: false, secim: { adaylar, kazanan } });
        }
      }
    };

    w.on('error', err => tamamla(null, err));
    w.on('exit', () => tamamla(null, new Error('İş parçacığı beklenmedik biçimde sonlandı.')));
    w.on('message', m => {
      if (m.error) return tamamla(null, new Error(m.error));
      if (m.progress) {
        if (!sender.isDestroyed() && !done) {
          sender.send('hesap:durum', {
            ...m.progress,
            mesaj: m.progress.mesaj ? ('[Paralel ' + tur + '/' + turSayisi + '] ' + m.progress.mesaj) : undefined,
          });
        }
      } else {
        tamamla(m, null);
      }
    });
  }

  if (!sender.isDestroyed()) {
    sender.send('hesap:durum', { asama: 'kurma', mesaj: paralel + ' paralel iş parçacığı ile ' + turSayisi + ' çözüm turu başlatılıyor...' });
  }
  while (siradakiTur <= paralel && siradakiTur <= turSayisi) {
    turBaslat(siradakiTur++);
  }
}));
