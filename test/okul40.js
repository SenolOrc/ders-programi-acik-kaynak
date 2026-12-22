/* ==================================================================
 *  okul40.js  -  40 şubeli "Anadolu Lisesi" test verisi üreteci
 *  Renderer bağlamında eval edilir. Store / Solver globalleri mevcut.
 *  Kullanım:  okul40Kur()  ->  özet nesnesi
 *
 *  kapaliSaatler biçimi (views-ogretmen.js / solver.js):  [[gunIndex, saatIndex0], ...]
 *  Bu üreteçte kapaliSaatler boş bırakılır.
 * ================================================================== */

/* ---------------- Sabit veri tabloları ---------------- */

// [kod, ad, kisa, enErkenSaat, enGecSaat]
var OKUL40_DERS_TABLOSU = [
  ['tde', 'Türk Dili ve Edebiyatı', 'Edeb', null, null],
  ['mat', 'Matematik', 'Mat', null, null],
  ['fiz', 'Fizik', 'Fiz', null, null],
  ['kim', 'Kimya', 'Kim', null, null],
  ['biy', 'Biyoloji', 'Biy', null, null],
  ['tar', 'Tarih', 'Tar', null, null],
  ['ink', 'İnkılap Tarihi', 'İnk', null, null],   // branşı "Tarih"
  ['cog', 'Coğrafya', 'Coğ', null, null],
  ['fel', 'Felsefe', 'Fel', null, null],
  ['sos', 'Sosyoloji', 'Sos', null, null],
  ['psi', 'Psikoloji', 'Psi', null, null],
  ['dkab', 'Din Kültürü ve Ahlak Bilgisi', 'DKAB', null, null],
  ['ing', 'İngilizce', 'İng', null, null],
  ['alm', 'Almanca', 'Alm', null, null],
  ['trk', 'Türkçe', 'Türkçe', null, null],
  ['bed', 'Beden Eğitimi', 'Bed', 3, null],
  ['gsa', 'Görsel Sanatlar', 'GSA', null, null],
  ['muz', 'Müzik', 'Müz', null, null],
  ['reh', 'Rehberlik', 'Reh', null, 6],
  ['sag', 'Sağlık Bilgisi', 'Sağ', null, null],
  ['bil', 'Bilişim', 'Bil', null, null],
  ['sec', 'Seçmeli Ders', 'Seç', null, null],
  ['etk', 'Seçmeli Etkinlik', 'Etk', null, null],
];

var OKUL40_DERSLIKLER = [
  ['Spor Salonu 1', 'Beden Eğitimi - salon 1'],
  ['Spor Salonu 2', 'Beden Eğitimi - salon 2'],
  ['Spor Salonu 3', 'Beden Eğitimi - salon 3'],
  ['Fizik Lab', 'Fizik deney laboratuvarı'],
  ['Kimya Lab', 'Kimya deney laboratuvarı'],
  ['Biyoloji Lab', 'Biyoloji deney laboratuvarı'],
  ['Bilişim Sınıfı 1', 'Bilgisayar laboratuvarı 1'],
  ['Bilişim Sınıfı 2', 'Bilgisayar laboratuvarı 2'],
  ['Görsel Sanatlar Atölyesi', 'Resim / sanat atölyesi'],
];

// Çizelge planı: ad -> { d: {kod: saat}, adet, sinifAdlari }
// Dolgu: 40'a tamamlanamayan kısım "Seçmeli Etkinlik" ile kapatılır.
var OKUL40_CIZELGELER = [
  { ad: 'Hazırlık Almanca', d: { alm: 18, trk: 8, mat: 8, bed: 2, gsa: 2, reh: 2 },
    siniflar: ['Hazırlık-A', 'Hazırlık-B'] },
  { ad: 'Hazırlık İngilizce', d: { ing: 20, trk: 7, mat: 7, bed: 2, gsa: 2, reh: 2 },
    siniflar: ['Hazırlık-C', 'Hazırlık-D', 'Hazırlık-E'] },
  { ad: '9. Sınıf Ortak', d: { tde: 5, mat: 6, fiz: 2, kim: 2, biy: 2, tar: 2, cog: 2, dkab: 2, ing: 5, bed: 2, gsa: 1, muz: 1, sag: 1, reh: 1, bil: 2 },
    siniflar: ['9-A', '9-B', '9-C', '9-D', '9-E', '9-F', '9-G', '9-H'] },
  { ad: '10. Sınıf Sayısal', d: { tde: 5, mat: 7, fiz: 3, kim: 3, biy: 3, tar: 2, cog: 2, dkab: 2, ing: 4, bed: 2, reh: 1, muz: 1, gsa: 1, bil: 1 },
    siniflar: ['10-A', '10-B', '10-C', '10-D', '10-E'] },
  { ad: '10. Sınıf Eşit Ağırlık', d: { tde: 5, mat: 6, fiz: 2, kim: 2, biy: 2, tar: 3, cog: 3, dkab: 2, ing: 4, bed: 2, fel: 2, reh: 1, muz: 1, gsa: 1, bil: 1 },
    siniflar: ['10-F', '10-G', '10-H', '10-I'] },
  { ad: '11. Sınıf Sayısal', d: { tde: 5, mat: 7, fiz: 3, kim: 3, biy: 3, tar: 2, cog: 2, dkab: 2, ing: 4, bed: 2, fel: 2, sec: 2, reh: 1 },
    siniflar: ['11-A', '11-B', '11-C', '11-D', '11-E'] },
  { ad: '11. Sınıf Eşit Ağırlık', d: { tde: 5, mat: 6, fiz: 2, kim: 2, biy: 2, tar: 3, cog: 3, dkab: 2, ing: 4, bed: 2, fel: 2, sec: 2, reh: 1 },
    siniflar: ['11-F', '11-G', '11-H', '11-I'] },
  { ad: '11. Sınıf Sözel', d: { tde: 6, mat: 3, tar: 4, cog: 4, fel: 3, sos: 2, psi: 2, dkab: 2, ing: 4, bed: 2, sec: 2, reh: 1, muz: 1, gsa: 1 },
    siniflar: ['11-J', '11-K', '11-L'] },
  { ad: '12. Sınıf Sayısal', d: { tde: 5, mat: 8, fiz: 4, kim: 4, biy: 3, ink: 2, dkab: 2, ing: 4, bed: 2, reh: 1 },
    siniflar: ['12-A', '12-B', '12-C', '12-D'] },
  { ad: '12. Sınıf Eşit Ağırlık', d: { tde: 7, mat: 5, tar: 4, cog: 4, ink: 2, dkab: 2, ing: 4, bed: 2, fel: 2, sos: 2, psi: 2, reh: 1 },
    siniflar: ['12-E', '12-F'] },
];

var OKUL40_HAVUZ = '11. Sınıf Seçmeli';
var OKUL40_RENKLER = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899',
  '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4', '#d946ef',
  '#0ea5e9', '#22c55e', '#eab308', '#a855f7', '#f43f5e', '#64748b'];

var OKUL40_ADLAR = ['Ahmet', 'Mehmet', 'Ayşe', 'Fatma', 'Mustafa', 'Zeynep', 'Emre', 'Elif', 'Hasan', 'Hülya',
  'İbrahim', 'Merve', 'Ali', 'Esra', 'Murat', 'Selin', 'Burak', 'Derya', 'Cem', 'Gül',
  'Kemal', 'Sevgi', 'Orhan', 'Nermin', 'Serkan', 'Pınar', 'Volkan', 'Aslı', 'Tolga', 'Buse',
  'Yusuf', 'Özlem', 'Recep', 'Neslihan', 'Onur', 'Gamze', 'Erhan', 'Tuba', 'Selçuk', 'Dilek',
  'Fatih', 'Seda', 'Barış', 'Şule', 'Kadir', 'Yasemin', 'Alper', 'Canan', 'Metin', 'Songül'];
var OKUL40_SOYADLAR = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir',
  'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek',
  'Polat', 'Korkmaz', 'Erdoğan', 'Güneş', 'Aksoy', 'Tekin', 'Avcı', 'Türk', 'Bulut', 'Güler',
  'Sönmez', 'Acar', 'Ateş', 'Bozkurt', 'Karaca', 'Uçar', 'Taş', 'Ergün', 'Duman', 'Bayram'];

/* ---------------- Yardımcılar (saf) ---------------- */

/** Ders adından öğretmen branşı (İnkılap Tarihi dersini Tarih öğretmeni verir) */
function okul40Brans(dersAd) { return dersAd === 'İnkılap Tarihi' ? 'Tarih' : dersAd; }

/** Çizelge / şube / ders / derslik verisini üretir (öğretmen ve dağıtım hariç). */
function okul40Veri() {
  var dersler = OKUL40_DERS_TABLOSU.map(function (r, i) {
    return { id: 'ders_ok40_' + r[0], ad: r[1], kisa: r[2], renk: OKUL40_RENKLER[i % OKUL40_RENKLER.length],
      enErkenSaat: r[3], enGecSaat: r[4] };
  });
  var dersId = {}; OKUL40_DERS_TABLOSU.forEach(function (r) { dersId[r[0]] = 'ders_ok40_' + r[0]; });

  var derslikler = OKUL40_DERSLIKLER.map(function (r, i) {
    return { id: 'dsl_ok40_' + (i + 1), ad: r[0], aciklama: r[1] };
  });

  var cizelgeler = [], siniflar = [], dolgu = {}, asiri = [], cizelgeToplamlari = {};
  OKUL40_CIZELGELER.forEach(function (p, ci) {
    var rows = [], top = 0;
    Object.keys(p.d).forEach(function (kod) {
      rows.push({ dersId: dersId[kod], saat: p.d[kod], bolunme: null, derslikId: null });
      top += p.d[kod];
    });
    if (top < 40) {
      rows.push({ dersId: dersId.etk, saat: 40 - top, bolunme: null, derslikId: null });
      dolgu[p.ad] = 40 - top; top = 40;
    } else if (top > 40) { asiri.push(p.ad); }
    var cid = 'cz_ok40_' + (ci + 1);
    cizelgeler.push({ id: cid, ad: p.ad, dersler: rows });
    cizelgeToplamlari[p.ad] = top;
    p.siniflar.forEach(function (sa, si) {
      siniflar.push({ id: 'sn_ok40_' + sa, ad: sa, rehberOgretmenId: null, grup: 'sabah', gunUzunluk: null, cizelgeId: cid });
    });
  });
  return { dersler: dersler, derslikler: derslikler, cizelgeler: cizelgeler, siniflar: siniflar,
    cizelgeToplamlari: cizelgeToplamlari, dolgu: dolgu, asiri: asiri };
}

/** Dağıtım satırlarına derslik (spor salonu, lab, bilişim, atölye) ve havuz yazar.
 *  Her derslik en çok 40 saat alır; aşan atama bırakılır. */
function okul40Derslik(dag, v) {
  var dersAd = {}; v.dersler.forEach(function (d) { dersAd[d.id] = d.ad; });
  var sinifCz = {}; v.siniflar.forEach(function (s) { sinifCz[s.id] = s.cizelgeId; });
  var czAd = {}; v.cizelgeler.forEach(function (c) { czAd[c.id] = c.ad; });
  var dlId = {}, yuk = {};
  v.derslikler.forEach(function (d) { dlId[d.ad] = d.id; yuk[d.ad] = 0; });
  var atlanan = {}, havuzSayisi = 0, LIMIT = 40;

  function dene(a, adaylar, pencereGenislik) {
    // pencereGenislik verilirse derslik kapasitesi 5 gun x genislik ile sinirlidir
    var sinir = LIMIT;
    var sirali = adaylar.slice().sort(function (x, y) { return yuk[x] - yuk[y]; });
    for (var i = 0; i < sirali.length; i++) {
      if (yuk[sirali[i]] + a.haftalikSaat <= sinir) {
        a.derslikId = dlId[sirali[i]]; yuk[sirali[i]] += a.haftalikSaat; return true;
      }
    }
    atlanan[dersAd[a.dersId]] = (atlanan[dersAd[a.dersId]] || 0) + 1;
    return false;
  }
  dag.forEach(function (a) {
    var ad = dersAd[a.dersId];
    var czA = czAd[sinifCz[a.sinifId]] || '';
    // Lab'ı yalnızca üst sınıf sayısal şubeler kullansın; 10. sınıf normal derslikte işler
    var sayisal = czA.indexOf('Sayısal') >= 0 && (czA.indexOf('11.') === 0 || czA.indexOf('12.') === 0);
    if (ad === 'Beden Eğitimi') dene(a, ['Spor Salonu 1', 'Spor Salonu 2', 'Spor Salonu 3']);
    else if (ad === 'Fizik' && sayisal) dene(a, ['Fizik Lab']);
    else if (ad === 'Kimya' && sayisal) dene(a, ['Kimya Lab']);
    else if (ad === 'Biyoloji' && sayisal) dene(a, ['Biyoloji Lab']);
    else if (ad === 'Bilişim') dene(a, ['Bilişim Sınıfı 1', 'Bilişim Sınıfı 2']);
    else if (ad === 'Görsel Sanatlar') dene(a, ['Görsel Sanatlar Atölyesi']);
    else if (ad === 'Seçmeli Ders') { a.havuzId = OKUL40_HAVUZ; havuzSayisi++; }
  });
  return { yuk: yuk, atlanan: atlanan, havuzSayisi: havuzSayisi };
}

/** Branş saatlerinden kadro üretir ve isteklerini dağıtır.
 *  bransSaat: { branş: toplamSaat }   minSayi: { branş: en az öğretmen } */
function okul40Kadro(bransSaat, minSayi) {
  var seed = 40;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

  var ogr = [], sayi = {}, adSet = {};
  Object.keys(bransSaat).forEach(function (b, bi) {
    var n = Math.ceil(bransSaat[b] / 24);
    if (minSayi && minSayi[b]) n = Math.max(n, minSayi[b]);
    sayi[b] = n;
    for (var k = 0; k < n; k++) {
      var i = ogr.length, f = i % OKUL40_ADLAR.length, l = (i * 3 + Math.floor(i / OKUL40_ADLAR.length)) % OKUL40_SOYADLAR.length;
      var ad = OKUL40_ADLAR[f] + ' ' + OKUL40_SOYADLAR[l];
      while (adSet[ad]) { l = (l + 1) % OKUL40_SOYADLAR.length; ad = OKUL40_ADLAR[f] + ' ' + OKUL40_SOYADLAR[l]; }
      adSet[ad] = 1;
      var onc;
      if (b === 'Seçmeli Ders') onc = [3, 2, 1][k % 3];
      else if (k === 0) onc = (bi % 2 === 0) ? 5 : 4;            // branşın kıdemlisi / idareci
      else onc = [3, 3, 2, 2, 1][(k - 1) % 5];
      ogr.push({
        id: 'ogr_ok40_' + (i + 1), ad: ad, brans: b,
        telefon: '0532111' + String(i).padStart(4, '0'), maasKarsiligi: 15,
        nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null, nobetYeriId: null, oncelik: onc,
        kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok', bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null },
      });
    }
  });

  // Deterministik karıştırma
  var sira = ogr.map(function (_, i) { return i; });
  for (var i = sira.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = sira[i]; sira[i] = sira[j]; sira[j] = t; }
  var kullanildi = {}, nKullanilan = 0;
  function al(n, filtre) {
    var r = [];
    for (var q = 0; q < sira.length && r.length < n; q++) {
      var o = ogr[sira[q]];
      if (kullanildi[o.id]) continue;
      if (filtre && !filtre(o)) continue;
      kullanildi[o.id] = 1; nKullanilan++; r.push(o);
    }
    return r;
  }
  var cok = function (o) { return sayi[o.brans] >= 2; };
  var yabanci = function (o) { return o.brans === 'İngilizce' || o.brans === 'Almanca'; };
  var hafif = function (o) { return cok(o) && !yabanci(o); };

  // 1) başka okulda görevli (kapalı gün) - Cuma yığılmalı ama hepsi değil
  var KAPALI = [[4], [4], [3, 4], [0], [2], [1, 2]];
  al(6, hafif).forEach(function (o, k) { o.kisitlar.kapaliGunler = KAPALI[k].slice(); });
  // 2) kesin boş gün: 4 Cuma, 3 Pazartesi, 3 dağınık
  var KESIN = [4, 4, 4, 4, 0, 0, 0, 1, 2, 3];
  al(10, cok).forEach(function (o, k) { o.kisitlar.bosGunIstegi = KESIN[k]; o.kisitlar.bosGunKesin = true; });
  // 3) tercihli boş gün
  var TERCIHLI = [4, 1, 2, 3, 3, 0, 2, 1];
  al(8).forEach(function (o, k) { o.kisitlar.bosGunIstegi = TERCIHLI[k]; o.kisitlar.bosGunKesin = false; });
  // 4) sabah / öğleden sonra tercihi
  al(7).forEach(function (o) { o.kisitlar.tercih = 'sabah'; });
  al(4).forEach(function (o) { o.kisitlar.tercih = 'ogleden_sonra'; });
  // 5) günlük azami saat 4..6 (ilki düşük yüklü seçmeli öğretmeni)
  var maxDeg = [4, 5, 5, 6, 6];
  var m0 = al(1, function (o) { return o.brans === 'Seçmeli Ders'; });
  m0.forEach(function (o) { o.kisitlar.maxGunlukSaat = maxDeg[0]; });
  al(4, hafif).forEach(function (o, k) { o.kisitlar.maxGunlukSaat = maxDeg[k + 1]; });
  // 6) nöbet tutmaz
  al(3).forEach(function (o) { o.nobetTutmaz = true; });
  // 7) %55 eşiğini rahat aşmak için hafif ek istekler (tercihli boş gün / sabah / öğleden)
  var hedef = Math.min(ogr.length, Math.ceil(ogr.length * 0.6));
  var ekDongu = ['gun', 'sabah', 'ogleden_sonra'], ek = 0;
  while (nKullanilan < hedef) {
    var x = al(1)[0]; if (!x) break;
    var tip = ekDongu[ek % 3];
    if (tip === 'gun') { x.kisitlar.bosGunIstegi = ek % 5; x.kisitlar.bosGunKesin = false; }
    else x.kisitlar.tercih = tip;
    ek++;
  }

  var d = { kapaliGun: 0, kesinBosGun: 0, tercihliBosGun: 0, sabah: 0, ogleden: 0, maxGunluk: 0, nobetTutmaz: 0, istekli: 0 };
  ogr.forEach(function (o) {
    var k = o.kisitlar, var_ = false;
    if (k.kapaliGunler.length) { d.kapaliGun++; var_ = true; }
    if (typeof k.bosGunIstegi === 'number') { if (k.bosGunKesin) d.kesinBosGun++; else d.tercihliBosGun++; var_ = true; }
    if (k.tercih === 'sabah') { d.sabah++; var_ = true; }
    if (k.tercih === 'ogleden_sonra') { d.ogleden++; var_ = true; }
    if (k.maxGunlukSaat) { d.maxGunluk++; var_ = true; }
    if (o.nobetTutmaz) { d.nobetTutmaz++; var_ = true; }
    if (var_) d.istekli++;
  });
  return { ogretmenler: ogr, sayi: sayi, istekDagilimi: d };
}

/** Havuz satırlarında aynı öğretmen kalmışsa, kullanılmayan bir seçmeli öğretmenine çevirir. */
function okul40HavuzDuzelt(dag, ogretmenler) {
  var havuz = dag.filter(function (a) { return a.havuzId === OKUL40_HAVUZ; });
  var kullanilan = {}, degisen = 0;
  havuz.forEach(function (a) { if (a.ogretmenId && !kullanilan[a.ogretmenId]) kullanilan[a.ogretmenId] = 1; else a.ogretmenId = ''; });
  var adaylar = ogretmenler.filter(function (o) { return o.brans === 'Seçmeli Ders'; });
  havuz.forEach(function (a) {
    if (a.ogretmenId) return;
    var s = adaylar.filter(function (o) { return !kullanilan[o.id]; })[0];
    if (s) { a.ogretmenId = s.id; kullanilan[s.id] = 1; degisen++; }
  });
  return degisen;
}

/* ---------------- Ana giriş ---------------- */

function okul40Kur() {
  var v = okul40Veri();
  var s = Store.bosProje();
  s.meta.okulAdi = 'Anadolu Lisesi';
  s.ayarlar.gunler = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
  s.ayarlar.ogleArasiSonrasi = 6;
  s.ayarlar.minGunlukSaat = 6;
  s.ayarlar.maxGunlukSaat = 8;
  s.dersler = v.dersler;
  s.derslikler = v.derslikler;
  s.cizelgeler = v.cizelgeler;
  s.siniflar = v.siniflar;
  s.ogretmenler = [];
  s.dagitim = [];
  Store.set(s);

  var sonuc = {};
  Store.guncelle(function (st) {
    // 1) çizelgeleri şubelere uygula -> dagitim satırları
    st.siniflar.forEach(function (sn) { Store.cizelgeUygula(st, sn.id, sn.cizelgeId); });
    // 2) derslik / havuz
    var dl = okul40Derslik(st.dagitim, v);
    // 3) branş toplamları -> kadro
    var dersAd = {}; st.dersler.forEach(function (d) { dersAd[d.id] = d.ad; });
    var bransSaat = {};
    st.dagitim.forEach(function (a) {
      var b = okul40Brans(dersAd[a.dersId]);
      bransSaat[b] = (bransSaat[b] || 0) + (Number(a.haftalikSaat) || 0);
    });
    var kadro = okul40Kadro(bransSaat, { 'Seçmeli Ders': dl.havuzSayisi });
    st.ogretmenler = kadro.ogretmenler;
    // 4) otomatik atama + havuz düzeltme
    st.dersler.forEach(d => { d.brans = okul40Brans(d.ad); });
    var ata = Store.ogretmenleriOtomatikAta(st, true);
    var duzelen = okul40HavuzDuzelt(st.dagitim, st.ogretmenler);
    sonuc = { dl: dl, kadro: kadro, ata: ata, duzelen: duzelen, bransSaat: bransSaat };
  });

  var st = Store.get();
  var dlAd = {}; st.derslikler.forEach(function (d) { dlAd[d.id] = d.ad; });
  var derslikYuku = {};
  st.derslikler.forEach(function (d) { derslikYuku[d.ad] = 0; });
  var dersSaati = 0;
  st.dagitim.forEach(function (a) {
    dersSaati += Number(a.haftalikSaat) || 0;
    if (a.derslikId && dlAd[a.derslikId]) derslikYuku[dlAd[a.derslikId]] += Number(a.haftalikSaat) || 0;
  });
  var uyumsuz = st.siniflar.filter(function (sn) { return Store.sinifYuku(sn.id) !== 40; }).map(function (sn) { return sn.ad; });
  var cizelgeToplamlari = {};
  st.cizelgeler.forEach(function (c) { cizelgeToplamlari[c.ad] = Store.cizelgeToplam(c); });
  var atanmamis = st.dagitim.filter(function (a) { return !a.ogretmenId; }).length;

  var ozet = {
    sinif: st.siniflar.length,
    hazirlikAlmanca: st.siniflar.filter(function (x) { return /^Hazırlık-[AB]$/.test(x.ad); }).length,
    hazirlikIngilizce: st.siniflar.filter(function (x) { return /^Hazırlık-[CDE]$/.test(x.ad); }).length,
    ogretmen: st.ogretmenler.length,
    dersSaati: dersSaati,
    cizelgeSayisi: st.cizelgeler.length,
    cizelgeToplamlari: cizelgeToplamlari,
    istekliOgretmen: sonuc.kadro.istekDagilimi.istekli,
    derslikYuku: derslikYuku,
    uyumsuzSinif: uyumsuz,
    // ek bilgi
    istekDagilimi: sonuc.kadro.istekDagilimi,
    bransOgretmenSayisi: sonuc.kadro.sayi,
    labAtlanan: sonuc.dl.atlanan,
    atanmamisDagitim: atanmamis,
    atamaUyari: sonuc.ata,
    havuzDuzeltilen: sonuc.duzelen,
    dolgu: v.dolgu,
  };
  var cikis = Object.assign({}, ozet); cikis.ozet = ozet;
  return cikis;
}

(function () {
  var g = (typeof window !== 'undefined') ? window : globalThis;
  g.okul40Kur = okul40Kur; g.okul40Veri = okul40Veri; g.okul40Derslik = okul40Derslik;
  g.okul40Kadro = okul40Kadro; g.okul40Brans = okul40Brans; g.okul40HavuzDuzelt = okul40HavuzDuzelt;
})();
