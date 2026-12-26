'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function yukle(dosyalar) {
  const ctx = {
    console, Math, Date, JSON, Set, Map, Array, Object, Number, String, Boolean, Error, RegExp,
    Int32Array, Int16Array, Int8Array, Uint8Array, Promise, setTimeout, clearTimeout,
    window: {}, Views: {},
    api: { project: { autosave: async () => ({ ok: true }) } },
    UI: {
      el: () => ({}), kart: () => ({}), tablo: () => ({}), alan: () => ({}),
      girdi: () => ({}), secim: () => ({}), onayKutu: () => ({}),
      bildir: () => {}, onay: () => {}, modal: () => {}, bosDurum: () => ({}),
      yenileyici: () => () => {},
    },
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  for (const f of dosyalar) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../', f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}

const ctx = yukle([
  'src/js/store.js',
  'src/js/solver.js',
  'src/js/yayin.js',
  'src/js/secici.js',
  'src/js/oneri.js',
]);
const { Store, Solver, Yayin, Secici, Oneri } = ctx;

// 1) Hall gun ve saat bazli arz-talep darbogaz kontrolu
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 2;
  st.ayarlar.maxGunlukSaat = 4;
  st.dersler = [{ id: 'd1', ad: 'Mat' }, { id: 'd2', ad: 'Fiz' }];
  st.siniflar = [
    { id: 'c1', ad: '9A', gunUzunluk: [2, 2] },
    { id: 'c2', ad: '9B', gunUzunluk: [2, 2] },
  ];
  st.ogretmenler = [
    { id: 'o1', ad: 'O1', kisitlar: { kapaliGunler: [], kapaliSaatler: [[0, 0]], bosGunIstegi: null, bosGunKesin: true } },
    { id: 'o2', ad: 'O2', kisitlar: { kapaliGunler: [], kapaliSaatler: [[0, 0]], bosGunIstegi: null, bosGunKesin: true } },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 2 },
    { id: 'a2', sinifId: 'c1', dersId: 'd2', ogretmenId: 'o2', haftalikSaat: 2 },
    { id: 'a3', sinifId: 'c2', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 2 },
    { id: 'a4', sinifId: 'c2', dersId: 'd2', ogretmenId: 'o2', haftalikSaat: 2 },
  ];
  const d = Solver.dogrula(st);
  assert.ok(d.hatalar.some(h => h.includes('Pzt 1. saatte')), 'Saat bazlı Hall kontrolü yakalamalı: ' + d.hatalar);
}

// 2) Katman 1 yasalKoruma: Oneri.adaylariUret dokunulmaz ogretmeni asla esnetmez
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum'];
  st.ayarlar.minGunlukSaat = 6;
  st.ayarlar.maxGunlukSaat = 8;
  st.dersler = [{ id: 'd1', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [8, 8, 8, 8, 8] }];
  st.ogretmenler = [
    {
      id: 'oYasal', ad: 'Süt İzinli Öğretmen', brans: 'Mat', oncelik: 1,
      kisitlar: {
        yasalKoruma: true, yasalGerekce: 'Süt izni',
        kapaliGunler: [0], kapaliSaatler: [[1, 0], [1, 1]],
        bosGunIstegi: 4, bosGunKesin: true, tercih: 'sabah', maxGunlukSaat: 5,
      },
    },
    {
      id: 'oNormal', ad: 'Normal Öğretmen', brans: 'Mat', oncelik: 3,
      kisitlar: {
        yasalKoruma: false, kapaliGunler: [], kapaliSaatler: [[0, 0]],
        bosGunIstegi: 4, bosGunKesin: true, tercih: 'sabah', maxGunlukSaat: 6,
      },
    },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'oYasal', haftalikSaat: 12 },
    { id: 'a2', sinifId: 'c1', dersId: 'd1', ogretmenId: 'oNormal', haftalikSaat: 12 },
  ];
  Store.set(st);
  const db = Oneri.darbogaz(st);
  const adaylar = Oneri.adaylariUret(st, db, { parcalar: [], kokNedenler: [] });
  assert.ok(!adaylar.some(a => a.ogretmenId === 'oYasal'), 'Yasal korumalı öğretmen gevşetme adayı olamaz');
  assert.ok(adaylar.some(a => a.ogretmenId === 'oNormal' && a.seviye === 1), 'Normal öğretmen Seviye 1 adayı olmalı');
  assert.ok(adaylar.some(a => a.ogretmenId === 'oNormal' && a.seviye === 2), 'Normal öğretmen Seviye 2 (+1 limit) adayı olmalı');
  assert.ok(adaylar.some(a => a.ogretmenId === 'oNormal' && a.seviye === 3), 'Normal öğretmen Seviye 3 (kesin->esnek boş gün) adayı olmalı');
}

// 3) 60 sube, 140 ogretmen buyuk lise stres testi (2400 ders saati)
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
  st.ayarlar.minGunlukSaat = 8;
  st.ayarlar.maxGunlukSaat = 8;
  st.ayarlar.ogleArasiSonrasi = 4;

  const branslar = [
    { ad: 'Matematik', saat: 6, ogr: 18 },
    { ad: 'Türk Dili', saat: 5, ogr: 16 },
    { ad: 'İngilizce', saat: 4, ogr: 14 },
    { ad: 'Fizik', saat: 4, ogr: 12 },
    { ad: 'Kimya', saat: 4, ogr: 12 },
    { ad: 'Biyoloji', saat: 4, ogr: 12 },
    { ad: 'Tarih', saat: 3, ogr: 10 },
    { ad: 'Coğrafya', saat: 3, ogr: 10 },
    { ad: 'Felsefe', saat: 2, ogr: 8 },
    { ad: 'Din Kültürü', saat: 2, ogr: 8 },
    { ad: 'Beden Eğitimi', saat: 2, ogr: 10, oda: 'rSpor' },
    { ad: 'Bilişim', saat: 1, ogr: 10, oda: 'rLab' },
  ]; // toplam 40 saat, 140 ogretmen

  st.derslikler = [
    { id: 'rSpor1', ad: 'Spor Salonu 1' }, { id: 'rSpor2', ad: 'Spor Salonu 2' }, { id: 'rSpor3', ad: 'Spor Salonu 3' }, { id: 'rSpor4', ad: 'Spor Salonu 4' },
    { id: 'rLab1', ad: 'Bilişim Lab 1' }, { id: 'rLab2', ad: 'Bilişim Lab 2' },
  ];

  const bransOgr = {};
  let ogrNo = 0;
  branslar.forEach((b, bi) => {
    st.dersler.push({ id: 'd' + bi, ad: b.ad, brans: b.ad });
    bransOgr[b.ad] = [];
    for (let k = 0; k < b.ogr; k++) {
      ogrNo++;
      const yasal = ogrNo % 25 === 0;
      const kisitlar = {
        kapaliGunler: [],
        kapaliSaatler: (ogrNo % 7 === 0) ? [[(ogrNo % 5), 0], [(ogrNo % 5), 1]] : [],
        tercih: (ogrNo % 5 === 0) ? 'sabah' : (ogrNo % 9 === 0 ? 'ogleden_sonra' : 'yok'),
        bosGunIstegi: (ogrNo % 4 === 0) ? (ogrNo % 5) : null,
        bosGunKesin: yasal || (ogrNo % 8 === 0),
        maxGunlukSaat: (ogrNo % 6 === 0) ? 6 : null,
        yasalKoruma: yasal,
        yasalGerekce: yasal ? 'Süt izni' : '',
      };
      const o = { id: 'o' + ogrNo, ad: b.ad + ' Öğrt ' + (k + 1), brans: b.ad, rol: 'ogretmen', oncelik: 1 + (ogrNo % 5), kisitlar };
      st.ogretmenler.push(o);
      bransOgr[b.ad].push(o.id);
    }
  });

  const bransYuk = {};
  let dagNo = 0;
  for (let c = 0; c < 60; c++) {
    const cid = 'c' + c;
    const seviye = 9 + (c % 4);
    st.siniflar.push({ id: cid, ad: seviye + '-' + String.fromCharCode(65 + Math.floor(c / 4)), gunUzunluk: [8, 8, 8, 8, 8] });
    branslar.forEach((b, bi) => {
      const havuz = bransOgr[b.ad];
      havuz.sort((x, y) => (bransYuk[x] || 0) - (bransYuk[y] || 0));
      const oid = havuz[0];
      bransYuk[oid] = (bransYuk[oid] || 0) + b.saat;
      let derslikId = null;
      if (b.oda === 'rSpor') derslikId = 'rSpor' + (1 + (c % 4));
      if (b.oda === 'rLab') derslikId = 'rLab' + (1 + (c % 2));
      st.dagitim.push({ id: 'a' + (++dagNo), sinifId: cid, dersId: 'd' + bi, ogretmenId: oid, derslikId, haftalikSaat: b.saat });
    });
  }

  assert.equal(st.siniflar.length, 60);
  assert.equal(st.ogretmenler.length, 140);
  const t0 = Date.now();
  const res = Solver.coz(st, { deneme: 4, kurmaMs: 8000, iyilestirmeMs: 2500, toplamMs: 25000 });
  const sure = Date.now() - t0;
  assert.equal(res.ok, true, '60 şube 140 öğretmen 0 açık ders ile yerleşmeli: ' + JSON.stringify(res.hatalar || res.rapor?.yerlesemeyen?.slice(0, 5)));
  const errs = Yayin.denetle({ ...st, program: res.program }, null);
  assert.equal(errs.length, 0, 'Yayin.denetle 0 hata vermeli: ' + errs.slice(0, 5).join(' | '));
  const ev = Secici.degerlendir(st, res.program);
  assert.equal(ev.gecerli, true);
  console.log('60 şube / 140 öğretmen / 2400 saat PASSED in ' + sure + 'ms (boşluk=' + ev.bosluk + ', uyum=%' + ev.oran.toFixed(1) + ')');
}

console.log('Faz P1 testleri geçti.');
