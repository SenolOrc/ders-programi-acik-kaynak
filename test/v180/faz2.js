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
  'src/js/formlar.js',
  'src/js/rapor.js',
  'src/js/views-nobet.js',
  'src/js/oneri.js',
]);
const { Store, Solver, Yayin, Secici, Formlar, Rapor, Nobet, Oneri } = ctx;

// 1) MEB sablonlari & MTAL Madde 22 grup sayisi
{
  const st = Store.bosProje();
  assert.ok(Store.mebSablonuYukle(st, 'mtal') >= 2);
  assert.equal(st.ayarlar.okulTuru, 'mtal');
  assert.equal(Store.mtalGrupSayisi(9, 21), 1);
  assert.equal(Store.mtalGrupSayisi(10, 22), 2);
  assert.equal(Store.mtalGrupSayisi(11, 16), 1);
  assert.equal(Store.mtalGrupSayisi(12, 25), 3);
  assert.equal(Store.mtalGrupSayisi(12, 33), 4);
}

// 2) MTAL 8h blok + coklu ogretmen (ekOgretmenIds) + ogleBlokKilidi + koordinatorluk puantaj
{
  const st = Store.bosProje();
  st.ayarlar.okulTuru = 'mtal';
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 8;
  st.ayarlar.maxGunlukSaat = 8;
  st.ayarlar.ogleArasiSonrasi = 4;
  st.ayarlar.ogleBlokKilidi = true;
  st.dersler = [
    { id: 'dAto', ad: 'Atölye' },
    { id: 'dLab', ad: 'Lab' },
    { id: 'dMat', ad: 'Mat' },
    { id: 'dEdb', ad: 'Edb' },
  ];
  st.derslikler = [{ id: 'r1', ad: 'Atölye 1', tur: 'atolye', kapasite: 32 }];
  st.siniflar = [{ id: 'c1', ad: '11-A', gunUzunluk: [8, 8] }];
  st.ogretmenler = [
    { id: 'o1', ad: 'Usta 1', brans: 'Atölye', koordinatorlukSaat: 8, kisitlar: {} },
    { id: 'o2', ad: 'Usta 2', brans: 'Atölye', koordinatorlukSaat: 8, kisitlar: {} },
    { id: 'o3', ad: 'Mat Öğrt', brans: 'Mat', koordinatorlukSaat: 0, kisitlar: {} },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'dAto', ogretmenId: 'o1', ekOgretmenIds: ['o2'], derslikId: 'r1', haftalikSaat: 8, bolunme: '8' },
    { id: 'a2', sinifId: 'c1', dersId: 'dLab', ogretmenId: 'o1', ekOgretmenIds: ['o2'], haftalikSaat: 4, bolunme: '4' },
    { id: 'a3', sinifId: 'c1', dersId: 'dMat', ogretmenId: 'o3', haftalikSaat: 2, bolunme: '2' },
    { id: 'a4', sinifId: 'c1', dersId: 'dEdb', ogretmenId: 'o3', haftalikSaat: 2, bolunme: '2' },
  ];
  Store.set(st);
  const res = Solver.coz(st, { kurmaMs: 1500, iyilestirmeMs: 500 });
  assert.equal(res.ok, true, 'MTAL 8h+4h+ekOgretmen çözülmeli: ' + JSON.stringify(res.hatalar));
  st.program = res.program;
  assert.equal(Yayin.denetle(st, null).length, 0);
  // 4 saatlik Lab ogle arasini bolmemeli (ya 0..3 ya 4..7)
  for (let d = 0; d < 2; d++) {
    const row = st.program.c1[d];
    if (row[3]?.dersId === 'dLab' && row[4]?.dersId === 'dLab') {
      assert.fail('4 saatlik blok öğle arasını bölmemeli');
    }
  }
  const pu = Store.puantaj(st);
  const o2Row = pu.satirlar.find(r => r.id === 'o2');
  assert.equal(o2Row.yuk, 12, 'Ek öğretmen yükü 12 saat olmalı');
  assert.equal(o2Row.koordinatorluk, 8, 'Koordinatörlük 8 saat eklenmeli');
}

// 3) Karma secmeli havuz (ayni ogretmen + ayni derslik iki sube paylasimi) + parite kontrolu
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 4;
  st.ayarlar.maxGunlukSaat = 4;
  st.dersler = [{ id: 'd1', ad: 'Seçmeli Almanca' }, { id: 'd2', ad: 'Mat' }, { id: 'd3', ad: 'Edb' }, { id: 'd4', ad: 'Tar' }];
  st.derslikler = [{ id: 'r1', ad: 'Dil Sınıfı' }];
  st.siniflar = [
    { id: 'c1', ad: '11-A', gunUzunluk: [4, 4] },
    { id: 'c2', ad: '11-B', gunUzunluk: [4, 4] },
  ];
  st.ogretmenler = [
    { id: 'o1', ad: 'Almancacı', kisitlar: {} },
    { id: 'o2', ad: 'Matçı 1', kisitlar: {} },
    { id: 'o3', ad: 'Matçı 2', kisitlar: {} },
    { id: 'o4', ad: 'Tarihçi', kisitlar: {} },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', derslikId: 'r1', haftalikSaat: 2, havuzId: 'ALM' },
    { id: 'a2', sinifId: 'c2', dersId: 'd1', ogretmenId: 'o1', derslikId: 'r1', haftalikSaat: 2, havuzId: 'ALM' },
    { id: 'a3', sinifId: 'c1', dersId: 'd2', ogretmenId: 'o2', haftalikSaat: 4 },
    { id: 'a4', sinifId: 'c2', dersId: 'd3', ogretmenId: 'o3', haftalikSaat: 4 },
    { id: 'a5', sinifId: 'c1', dersId: 'd4', ogretmenId: 'o4', haftalikSaat: 2 },
    { id: 'a6', sinifId: 'c2', dersId: 'd4', ogretmenId: 'o4', haftalikSaat: 2 },
  ];
  Store.set(st);
  const res = Solver.coz(st, { kurmaMs: 1000, iyilestirmeMs: 400 });
  assert.equal(res.ok, true, 'Karma seçmeli havuz çözülmeli: ' + JSON.stringify(res.hatalar));
  assert.equal(Yayin.denetle({ ...st, program: res.program }, null).length, 0);

  // Parite kontrolu: 2 gun x 3 saat (tek), ama tum bloklar 2 saat -> dogrula yakalamali
  const stParite = Store.bosProje();
  stParite.ayarlar.gunler = ['Pzt', 'Sal'];
  stParite.ayarlar.minGunlukSaat = 3;
  stParite.ayarlar.maxGunlukSaat = 3;
  stParite.dersler = [{ id: 'd1', ad: 'Mat' }, { id: 'd2', ad: 'Fiz' }, { id: 'd3', ad: 'Kim' }];
  stParite.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [3, 3] }];
  stParite.ogretmenler = [{ id: 'o1', ad: 'O1', kisitlar: {} }];
  stParite.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 2 },
    { id: 'a2', sinifId: 'c1', dersId: 'd2', ogretmenId: 'o1', haftalikSaat: 2 },
    { id: 'a3', sinifId: 'c1', dersId: 'd3', ogretmenId: 'o1', haftalikSaat: 2 },
  ];
  const pr = Solver.dogrula(stParite);
  assert.ok(pr.hatalar.some(h => h.includes('tek-saatlik blok')), 'Parite hatası yakalanmalı: ' + pr.hatalar);
}

// 4) Genis Google Form + Nobet rotasyon/yedek + Adalet + Excel XML + e-Okul CSV
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 2;
  st.ayarlar.maxGunlukSaat = 2;
  st.dersler = [{ id: 'd1', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [2, 2] }];
  st.ogretmenler = [
    { id: 'o1', ad: 'Ayşe Kaya', brans: 'Mat', kisitlar: {} },
    { id: 'o2', ad: 'Ali Demir', brans: 'Mat', kisitlar: {} },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o1', haftalikSaat: 2 },
    { id: 'a2', sinifId: 'c1', dersId: 'd1', ogretmenId: 'o2', haftalikSaat: 2 },
  ];
  st.nobet.yerler = [{ id: 'y1', ad: 'Bahçe' }, { id: 'y2', ad: '1. Kat' }];
  Store.set(st);
  const csv = [
    'Öğretmen kodu;Ad soyad;Boş gün tercihi;Saat tercihi;Günlük azami ders;Nöbet günü tercihi;Yasal mazeret (MEB Md. 12 / 657 SK)',
    'o1;Ayşe Kaya;Boş gün istemiyorum;Sabah ilk dersler dolu;6;Nöbet muafiyeti (MEB Md. 91);Süt izni',
    'o2;Ali Demir;Boş gün istemiyorum;İstek yok;Sınır yok;En çok dersli gün;Yok',
  ].join('\n');
  const rows = Formlar.oku(st, csv, 'genis');
  Store.guncelle(s => Formlar.uygula(s, rows));
  assert.equal(Store.get().ogretmenler[0].kisitlar.yasalKoruma, true);
  assert.equal(Store.get().ogretmenler[0].nobetTutmaz, true);
  assert.equal(Store.get().ogretmenler[0].nobetMuafiyet.neden, 'hamile');
  assert.equal(Store.get().ogretmenler[1].nobetGunSecimi, 'enCokDersGunu');

  const res = Solver.coz(Store.get(), { kurmaMs: 800, iyilestirmeMs: 200 });
  assert.equal(res.ok, true);
  Store.guncelle(s => { s.program = res.program; });
  Nobet.otomatikAta(true);
  assert.equal(Store.get().nobet.atama.o1, undefined);
  assert.ok(Store.get().nobet.atama.o2);
  const rot = Nobet.rotasyonUret(Store.get(), 4);
  assert.equal(rot.length, 4);
  const ad = Rapor.adaletVerisi(Store.get());
  assert.equal(ad.satirlar.length, 2);
  const xml = Rapor.excelXml(Store.get());
  assert.ok(xml.includes('<Workbook') && xml.includes('Adalet ve Kalite'));
  const eOkul = Rapor.eOkulCsv(Store.get());
  assert.ok(eOkul.split('\n').length >= 5);
}

// 5) Sinif rehber ogretmeni <-> haftalik 1 saat Rehberlik dersi otomatik esitleme + dogrula uyarisi
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 3;
  st.ayarlar.maxGunlukSaat = 3;
  st.dersler = [{ id: 'dMat', ad: 'Matematik' }, { id: 'dFiz', ad: 'Fizik' }, { id: 'dReh', ad: 'Rehberlik' }];
  st.siniflar = [{ id: 'c1', ad: '9-A', rehberOgretmenId: 'o1', gunUzunluk: [3, 3] }];
  st.ogretmenler = [
    { id: 'o1', ad: 'Rehber Hoca', brans: 'Matematik', kisitlar: {} },
    { id: 'o2', ad: 'Diğer Hoca', brans: 'Matematik', kisitlar: {} },
  ];
  st.dagitim = [
    { id: 'a1', sinifId: 'c1', dersId: 'dMat', ogretmenId: 'o2', haftalikSaat: 3, bolunme: '2,1' },
    { id: 'a3', sinifId: 'c1', dersId: 'dFiz', ogretmenId: 'o2', haftalikSaat: 2, bolunme: '2' },
    { id: 'a2', sinifId: 'c1', dersId: 'dReh', ogretmenId: 'o2', haftalikSaat: 1 }, // yanlis ogretmen!
  ];
  const d1 = Solver.dogrula(st);
  assert.ok(d1.uyarilar.some(u => u.includes('9-A sınıfının Rehberlik dersi')), 'Rehber uyuşmazlık uyarısı çıkmalı');
  assert.equal(Store.rehberOgretmenEsitle(st, null, true), 1);
  assert.equal(st.dagitim.find(a => a.dersId === 'dReh').ogretmenId, 'o1');
  const d2 = Solver.dogrula(st);
  assert.ok(!d2.uyarilar.some(u => u.includes('Rehberlik dersi')), 'Eşitleme sonrası uyarı kalkmalı');
  const res = Solver.coz(st, { kurmaMs: 1000, iyilestirmeMs: 300 });
  assert.equal(res.ok, true);
  assert.equal(Yayin.denetle({ ...st, program: res.program }, null).length, 0);
}

// 6) Derssiz kalan nobet gununun otomatik kaydirilmasi (Nobet.otomatikAta(false))
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal', 'Çar'];
  st.ayarlar.minGunlukSaat = 2;
  st.ayarlar.maxGunlukSaat = 2;
  st.dersler = [{ id: 'd1', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [2, 2, 2] }];
  st.ogretmenler = [
    { id: 'o1', ad: 'Hoca 1', nobetGunSecimi: 'otomatik', nobetGunu: 2, kisitlar: {} },
    { id: 'o2', ad: 'Hoca 2', nobetGunSecimi: 'otomatik', nobetGunu: 0, kisitlar: {} },
  ];
  st.nobet.yerler = [{ id: 'y1', ad: 'Bahçe' }];
  st.nobet.atama = { o1: { gun: 2, yerId: 'y1' }, o2: { gun: 0, yerId: 'y1' } };
  // o1 yalniz Pzt'de derse giriyor; Çar (gun=2) derssiz kalmis
  st.program = {
    c1: [
      [{ dersId: 'd1', ogretmenId: 'o1' }, { dersId: 'd1', ogretmenId: 'o1' }],
      [{ dersId: 'd1', ogretmenId: 'o2' }, { dersId: 'd1', ogretmenId: 'o2' }],
      [{ dersId: 'd1', ogretmenId: 'o2' }, { dersId: 'd1', ogretmenId: 'o2' }],
    ],
  };
  Store.set(st);
  Nobet.otomatikAta(false);
  assert.equal(Store.get().nobet.atama.o1.gun, 0, 'Derssiz kalan nöbet günü ders olan güne kaydırılmalı');
  assert.equal(Store.get().nobet.atama.o1.yerId, 'y1', 'Mevcut nöbet yeri korunmalı');
}

// 7) Cocuk birakma / sut izni (ilk 2 saat kapali): nobet gunu secim onceligi + PDF'de kapali saate NOBET yazilmamasi
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal', 'Çar'];
  st.ayarlar.minGunlukSaat = 4;
  st.ayarlar.maxGunlukSaat = 4;
  st.dersler = [{ id: 'd1', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9A', gunUzunluk: [4, 4, 4] }];
  st.ogretmenler = [
    // Pzt-Sal ilk 2 saat kapali, Çar (gun=2) acik -> nobet gunu Çar secilmeli
    { id: 'o1', ad: 'Anne 1', nobetGunSecimi: 'otomatik', kisitlar: { kapaliSaatler: [[0,0],[0,1],[1,0],[1,1]] } },
    // Tum hafta ilk 2 saat kapali -> nobet gununde bile ilk 2 saate NOBET degil Kapalı / İzinli yazilmali
    { id: 'o2', ad: 'Anne 2', nobetGunSecimi: 'otomatik', kisitlar: { kapaliSaatler: [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1]] } },
  ];
  st.nobet.yerler = [{ id: 'y1', ad: 'Bahçe' }];
  st.program = {
    c1: [
      [{ dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o2' }],
      [{ dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o2' }, { dersId:'d1', ogretmenId:'o2' }],
      [{ dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o2' }, { dersId:'d1', ogretmenId:'o2' }],
    ],
  };
  Store.set(st);
  Nobet.otomatikAta(true);
  assert.equal(Store.get().nobet.atama.o1.gun, 2, 'Sabah ilk 2 saati açık olan Çarşamba nöbet günü seçilmeli');
  const html = Rapor.ogretmenSayfa(Store.get(), 'o2');
  assert.ok(html.includes('Kapalı / İzinli'), 'Kapalı mazeret saatlerine NÖBET yerine Kapalı / İzinli yazılmalı');
}

// 8) Ogretmen programi PDF blok birlestirme (rowspan) ve ozet metrikleri
{
  const st = Store.bosProje();
  st.ayarlar.gunler = ['Pzt', 'Sal'];
  st.ayarlar.minGunlukSaat = 4;
  st.ayarlar.maxGunlukSaat = 4;
  st.dersler = [{ id: 'd1', ad: 'Fizik' }, { id: 'd2', ad: 'Mat' }];
  st.siniflar = [{ id: 'c1', ad: '9/D', gunUzunluk: [4, 4] }];
  st.ogretmenler = [{ id: 'o1', ad: 'Şenol Oruç', brans: 'Fizik', nobetGunSecimi: 'enCokDersGunu', kisitlar: {} }];
  st.program = {
    c1: [
      [{ dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o1' }, { dersId:'d2', ogretmenId:'o1' }, { dersId:'d2', ogretmenId:'o1' }],
      [{ dersId:'d1', ogretmenId:'o1' }, { dersId:'d1', ogretmenId:'o1' }, { dersId:'d2', ogretmenId:'o1' }, { dersId:'d2', ogretmenId:'o1' }],
    ],
  };
  Store.set(st);
  const html = Rapor.ogretmenSayfa(Store.get(), 'o1');
  assert.ok(html.includes('rowspan="2"'), '2 saatlik bitişik dersler rowspan ile birleştirilmeli');
  assert.ok(html.includes('Müdür Yardımcısı') && html.includes('Okul Müdürü'), 'Alt imzada idareci ve okul müdürü yer almalı');

  // 9) En kotu programlar siralamasi ve PDF ciktisi
  const ek = Rapor.enKotuProgramlar(Store.get(), 5);
  assert.equal(ek.satirlar.length, 1);
  assert.equal(ek.ozet.normalBosluklu, 0);
  const ekPdf = Rapor.enKotuPdf(5);
  assert.ok(ekPdf.includes('EN KÖTÜ PROGRAMLAR'), 'En kötü programlar özet sayfası üretilmeli');

  // 10) Akilli onarim onerileri (Oneri.enKotuOnarimOnerileri + canli veriyi bozmadan deneme)
  const on = Oneri.enKotuOnarimOnerileri(Store.get());
  assert.ok(on.length >= 1, 'En az bir akıllı onarım önerisi üretilmeli');
}

console.log('Faz P2 testleri geçti.');
