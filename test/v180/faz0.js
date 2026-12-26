'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function yukle(dosyalar, extra = {}) {
  const ctx = Object.assign({
    console, Math, Date, JSON, Set, Map, Array, Object, Number, String, Boolean, Error, RegExp,
    Int32Array, Int16Array, Int8Array, Uint8Array, Promise, setTimeout, clearTimeout,
    window: {},
    Views: {},
    api: { project: { autosave: async () => ({ ok: true }) } },
    UI: {
      el: () => ({}), kart: () => ({}), tablo: () => ({}), alan: () => ({}),
      girdi: () => ({}), secim: () => ({}), onayKutu: () => ({}),
      bildir: () => {}, onay: () => {}, modal: () => {}, bosDurum: () => ({}),
      yenileyici: () => () => {},
    },
  }, extra);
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
  'src/js/views-nobet.js',
]);
const { Store, Solver, Secici, Oneri, Nobet } = ctx;

// 1) dogrula: kapaliSaatler dusuldugunde yetersiz ogretmen kapasitesini yakalar
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 2;
  st.ayarlar.maxGunlukSaat = 4;
  st.dersler = [{ id: 'd1', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [4, 4] }];
  st.ogretmenler = [{
    id: 'o1', ad: 'Ali', brans: 'Mat', rol: 'ogretmen', oncelik: 3,
    kisitlar: {
      kapaliGunler: [],
      kapaliSaatler: [[0, 0], [0, 1], [1, 0]], // 8 saatten 3 saat kapali -> en fazla 5 saat
      tercih: 'yok', bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null,
    },
  }];
  st.dagitim = [{ id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 8 }];
  Store.set(st);
  const d = Solver.dogrula(st);
  assert.ok(d.hatalar.some(h => h.includes('Ali') && h.includes('en fazla 5')), 'Kapalı saat kapasite hatası yakalanmalı: ' + d.hatalar);
  const db = Oneri.darbogaz(st);
  assert.equal(db.ogretmenler[0].kapasite, 5, 'Oneri.ogrKapasite kapalı saatleri düşmeli');
}

// 2) dogrula: ikili ogretimde cakisan derslik kapasitesi
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt'];
  st.ayarlar.ogretimSekli = 'ikili';
  st.ayarlar.minGunlukSaat = 1;
  st.ayarlar.maxGunlukSaat = 4;
  st.ayarlar.dersSuresi = 40;
  st.ayarlar.teneffus = 10;
  st.ayarlar.ikili = { sabahDers: 3, sabahBaslangic: '08:00', ogleDers: 3, ogleBaslangic: '08:00' }; // tamamen cakisan!
  // Not: sabahBaslangic < ogleBaslangic olmali; 10 dk farkla tamamen cakisan yapalim:
  st.ayarlar.ikili.ogleBaslangic = '08:10';
  st.dersler = [{ id: 'd1', ad: 'Lab' }];
  st.derslikler = [{ id: 'r1', ad: 'Fizik Lab' }];
  st.siniflar = [
    { id: 'c1', ad: '9A', grup: 'sabah', gunUzunluk: [2] },
    { id: 'c2', ad: '9B', grup: 'ogle', gunUzunluk: [2] },
  ];
  st.ogretmenler = [
    { id: 'o1', ad: 'O1', brans: 'Lab', kisitlar: {} },
    { id: 'o2', ad: 'O2', brans: 'Lab', kisitlar: {} },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', derslikId: 'r1', haftalikSaat: 2 },
    { id: 'a2', sinifId: 'c2', dersId: 'd1', ogretmenId: 'o2', derslikId: 'r1', haftalikSaat: 2 },
  ];
  const d = Solver.dogrula(st);
  assert.ok(d.hatalar.some(h => h.includes('Fizik Lab')), 'İkili çakışan derslik kapasitesi yakalanmalı: ' + d.hatalar);
}

// 3) tasimaKontrol: 2 saatlik blogu bolen takasi tek basina yakalar
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 2;
  st.ayarlar.maxGunlukSaat = 2;
  st.dersler = [{ id: 'd1', ad: 'Mat' }, { id: 'd2', ad: 'Fiz' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [2, 2] }];
  st.ogretmenler = [
    { id: 'o1', ad: 'O1', kisitlar: {} },
    { id: 'o2', ad: 'O2', kisitlar: {} },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 2 },
    { id: 'a2', sinifId: 'c1', dersId: 'd2', ogretmenId: 'o2', haftalikSaat: 2 },
  ];
  const prog = {
    c1: [
      [{ dagitimId: 'a1', dersId: 'd1', ogretmenId: 'o1' }, { dagitimId: 'a1', dersId: 'd1', ogretmenId: 'o1' }],
      [{ dagitimId: 'a2', dersId: 'd2', ogretmenId: 'o2' }, { dagitimId: 'a2', dersId: 'd2', ogretmenId: 'o2' }],
    ],
  };
  const err = Solver.tasimaKontrol(st, prog, { sinifId: 'c1', gun: 0, saat: 0 }, { sinifId: 'c1', gun: 1, saat: 0 });
  assert.ok(err.some(e => e.includes('blok bütünlüğü')), 'tasimaKontrol blok bölünmesini yakalamalı: ' + err);
}

// 4) Secici.degerlendir: eksik hucrede TypeError atmadan gecerli:false doner
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt'];
  st.ayarlar.minGunlukSaat = 1;
  st.ayarlar.maxGunlukSaat = 2;
  st.dersler = [{ id: 'd1', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [2] }];
  st.ogretmenler = [{ id: 'o1', ad: 'O1', kisitlar: {} }];
  st.dagitim = [{ id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 2 }];
  const res = Secici.degerlendir(st, { c1: [[null, { dagitimId: 'a1', dersId: 'd1', ogretmenId: 'o1' }]] });
  assert.equal(res.gecerli, false);
}

// 5) Nobet.otomatikAta: hem 'enAz' hem 'enCok' otomatikKural + ogretmen bazli secim
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 2;
  st.ayarlar.maxGunlukSaat = 4;
  st.dersler = [{ id: 'd1', ad: 'Mat' }, { id: 'd2', ad: 'Fiz' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [3, 3] }];
  st.ogretmenler = [{
    id: 'o1', ad: 'O1', rol: 'ogretmen', nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null,
    kisitlar: { kapaliGunler: [], kapaliSaatler: [], bosGunIstegi: null, bosGunKesin: true },
  }];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 4 },
    { id: 'a2', sinifId: 'c1', dersId: 'd2', ogretmenId: 'o1', haftalikSaat: 2 },
  ];
  // Pzt: 1 ders (o1), Sal: 3 ders (o1)
  st.program = {
    c1: [
      [{ dagitimId: 'a1', dersId: 'd1', ogretmenId: 'o1' }, null, null],
      [{ dagitimId: 'a1', dersId: 'd1', ogretmenId: 'o1' }, { dagitimId: 'a1', dersId: 'd1', ogretmenId: 'o1' }, { dagitimId: 'a2', dersId: 'd2', ogretmenId: 'o1' }],
    ],
  };
  Store.set(st);
  Store.guncelle(s => { s.nobet.otomatikKural = 'enAz'; });
  Nobet.otomatikAta(true);
  assert.equal(Store.get().nobet.atama.o1.gun, 0, 'enAz kuralı en az dersli günü (Pzt) seçmeli');

  Store.guncelle(s => { s.nobet.otomatikKural = 'enCok'; });
  Nobet.otomatikAta(true);
  assert.equal(Store.get().nobet.atama.o1.gun, 1, 'enCok kuralı en çok dersli günü (Sal) seçmeli');
}

// 6) Store.guncelle: ogretmen, ders ve derslik silinince yetim kayitlarin temizlenmesi
{
  const st = Store.bosProje();
  st.dersler = [{ id: 'd1', ad: 'Mat' }, { id: 'd2', ad: 'Fiz' }];
  st.derslikler = [{ id: 'r1', ad: 'Lab' }];
  st.cizelgeler = [{ id: 'cz1', ad: '9. Sınıf', dersler: [{ dersId: 'd1', saat: 4, derslikId: 'r1' }, { dersId: 'd2', saat: 2, derslikId: 'r1' }] }];
  st.siniflar = [{ id: 'c1', ad: '9A', rehberOgretmenId: 'o1' }];
  st.ogretmenler = [{ id: 'o1', ad: 'O1', kisitlar: {} }];
  st.dagitim = [{ id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', derslikId: 'r1', haftalikSaat: 4 }];
  Store.set(st);

  Store.guncelle(s => { s.ogretmenler = []; });
  assert.equal(Store.get().dagitim.length, 0, 'Silinen öğretmenin dağıtımı temizlenmeli');
  assert.equal(Store.get().siniflar[0].rehberOgretmenId, null, 'Silinen rehber öğretmen temizlenmeli');

  Store.guncelle(s => { s.derslikler = []; });
  assert.equal(Store.get().cizelgeler[0].dersler[0].derslikId, null, 'Silinen derslik çizelgeden temizlenmeli');

  Store.guncelle(s => { s.dersler = s.dersler.filter(d => d.id !== 'd2'); });
  assert.equal(Store.get().cizelgeler[0].dersler.length, 1, 'Silinen ders çizelgeden temizlenmeli');
}

console.log('Faz P0 testleri geçti.');
