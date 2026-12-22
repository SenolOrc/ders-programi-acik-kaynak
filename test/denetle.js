/* ==================================================================
 *  denetle.js - BAĞIMSIZ program denetleyicisi
 *  Solver / Store çağrılmaz; tüm kurallar burada sıfırdan uygulanır.
 *  Kullanım: denetle(st [, beklenenProgram])
 *    -> { kesin:[{kural,adet,ornekler}], yumusak:{...}, istatistik:{...} }
 *  kapaliSaatler biçimi: [[gunIndex, saatIndex0], ...]
 * ================================================================== */
function denetle(st, beklenen) {
  'use strict';
  var ORNEK = 8;
  var bulgu = {}, sira = [];
  function ekle(kural, detay) {
    if (!bulgu[kural]) { bulgu[kural] = { kural: kural, adet: 0, ornekler: [] }; sira.push(kural); }
    bulgu[kural].adet++;
    if (bulgu[kural].ornekler.length < ORNEK) bulgu[kural].ornekler.push(detay);
  }
  var K = {
    1: '1 Öğretmen çakışması', 2: '2 Derslik çakışması', 3: '3 Sınıf boşluğu',
    '3b': '3b Gün uzunluğu beklenenle uyuşmuyor', 4: '4 Saat uyuşmazlığı',
    5: '5 Öğretmen kapalı gün/saat', 6: '6 Ders saat sınırı', 7: '7 Seçmeli havuz',
    8: '8 Üst üste aynı ders', 9: '9 Günlük azami saat', 10: '10 Hazırlık dil ayrımı', 11: '11 Kilit'
  };

  var gunler = (st.ayarlar && st.ayarlar.gunler) || [];
  var G = gunler.length;
  var siniflar = st.siniflar || [], ogretmenler = st.ogretmenler || [], dersler = st.dersler || [];
  var dagitim = st.dagitim || [], prog = st.program;

  function bul(liste, id) { for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i]; return null; }
  function dersAd(id) { var d = bul(dersler, id); return d ? d.ad : '?' + id; }
  function ogrAd(id) { var o = bul(ogretmenler, id); return o ? o.ad : '?' + id; }
  function sinifAd(id) { var s = bul(siniflar, id); return s ? s.ad : '?' + id; }
  function gunAd(g) { return gunler[g] != null ? gunler[g] : 'G' + g; }
  function yer(sid, g, h) { return sinifAd(sid) + ' ' + gunAd(g) + ' ' + (h + 1) + '. saat'; }

  var yumusak = {
    ogretmenBosluk: 0, nobetliBosluk: 0, sabahSarkma: 0,
    bosGunTutan: 0, bosGunTutmayan: 0, bosGunKacirilan: [],
    kesinBosGunTutan: 0, kesinBosGunKacan: 0, tercihBosGunTutan: 0, tercihBosGunKacan: 0,
    tercihUyum: { sabahTercihiOglenSaat: 0, ogledenTercihiSabahSaat: 0 }
  };
  var ist = {};

  if (!prog) {
    ekle('0 Program yok', 'st.program boş');
    return { kesin: [bulgu['0 Program yok']], yumusak: yumusak, istatistik: ist };
  }

  // ---- Hücre listesi (tek geçiş) ----
  var hucreler = []; // {sid, g, h, c}
  siniflar.forEach(function (s) {
    var p = prog[s.id] || [];
    for (var g = 0; g < Math.max(G, p.length); g++) {
      var gun = p[g] || [];
      for (var h = 0; h < gun.length; h++) hucreler.push({ sid: s.id, g: g, h: h, c: gun[h] });
    }
  });

  // ---- 1, 2: çakışmalar ----
  var ogrSlot = {}, dlSlot = {};
  hucreler.forEach(function (x) {
    if (!x.c) return;
    var k;
    if (x.c.ogretmenId) {
      k = x.c.ogretmenId + '|' + x.g + '|' + x.h;
      (ogrSlot[k] = ogrSlot[k] || []).push(x.sid);
    }
    if (x.c.derslikId) {
      k = x.c.derslikId + '|' + x.g + '|' + x.h;
      (dlSlot[k] = dlSlot[k] || []).push(x.sid);
    }
  });
  Object.keys(ogrSlot).forEach(function (k) {
    if (ogrSlot[k].length < 2) return;
    var p = k.split('|');
    ekle(K[1], ogrAd(p[0]) + ' ' + gunAd(+p[1]) + ' ' + (+p[2] + 1) + '. saat: ' + ogrSlot[k].map(sinifAd).join(' + '));
  });
  Object.keys(dlSlot).forEach(function (k) {
    if (dlSlot[k].length < 2) return;
    var p = k.split('|'), dl = bul(st.derslikler || [], p[0]);
    ekle(K[2], (dl ? dl.ad : p[0]) + ' ' + gunAd(+p[1]) + ' ' + (+p[2] + 1) + '. saat: ' + dlSlot[k].map(sinifAd).join(' + '));
  });

  // ---- 3, 3b: sınıf boşluğu ve gün uzunluğu ----
  var minG = (st.ayarlar && st.ayarlar.minGunlukSaat) || 0;
  var maxG = (st.ayarlar && st.ayarlar.maxGunlukSaat) || 10;
  siniflar.forEach(function (s) {
    var T = 0;
    dagitim.forEach(function (a) { if (a.sinifId === s.id) T += Number(a.haftalikSaat) || 0; });
    // beklenen gün uzunlukları: sınıfta açıkça verilmişse o, yoksa dengeli dağılım
    var bek;
    if (Array.isArray(s.gunUzunluk) && s.gunUzunluk.length === G) bek = s.gunUzunluk.slice();
    else {
      bek = [];
      var taban = Math.floor(T / G), fazla = T - taban * G;
      if (taban + (fazla ? 1 : 0) <= maxG) {
        for (var i = 0; i < G; i++) bek.push(taban + (i < fazla ? 1 : 0));
      } else { // sığmıyor: azami doldur, kalanı eşit yay (zaten ayrı bir sorun)
        for (var j = 0; j < G; j++) bek.push(maxG);
        var kalan = T - maxG * G, q = 0;
        while (kalan > 0) { bek[q % G]++; kalan--; q++; }
      }
    }
    var p = prog[s.id] || [];
    var gercek = [], toplam = 0;
    for (var g = 0; g < G; g++) {
      var gun = p[g] || [];
      gercek.push(gun.length);
      var sonDolu = -1, i2;
      for (i2 = 0; i2 < gun.length; i2++) if (gun[i2]) { sonDolu = i2; toplam++; }
      for (i2 = 0; i2 < gun.length; i2++) {
        if (!gun[i2]) ekle(K[3], sinifAd(s.id) + ' ' + gunAd(g) + ' ' + (i2 + 1) + '. saat boş' + (i2 < sonDolu ? ' (arada boşluk)' : ' (günün sonu eksik)'));
      }
      if (T >= G * minG && gun.length < minG) ekle(K[3], sinifAd(s.id) + ' ' + gunAd(g) + ' günü ' + gun.length + ' saat (min ' + minG + ')');
      if (gun.length > maxG && T <= G * maxG) ekle(K[3], sinifAd(s.id) + ' ' + gunAd(g) + ' günü ' + gun.length + ' saat (max ' + maxG + ')');
    }
    if (toplam !== T) ekle(K['3b'], sinifAd(s.id) + ': programdaki dolu hücre ' + toplam + ', dağıtım toplamı ' + T);
    var a1 = gercek.slice().sort(function (x, y) { return x - y; }).join(',');
    var a2 = bek.slice().sort(function (x, y) { return x - y; }).join(',');
    if (a1 !== a2) ekle(K['3b'], sinifAd(s.id) + ': gerçek [' + gercek.join(',') + '] beklenen dengeli [' + bek.join(',') + ']');
  });

  // ---- 4: saat uyuşmazlığı ----
  var bekSaat = {}, gerSaat = {};
  dagitim.forEach(function (a) {
    var k = a.sinifId + '|' + a.dersId;
    bekSaat[k] = (bekSaat[k] || 0) + (Number(a.haftalikSaat) || 0);
  });
  hucreler.forEach(function (x) {
    if (!x.c) return;
    var k = x.sid + '|' + x.c.dersId;
    gerSaat[k] = (gerSaat[k] || 0) + 1;
  });
  var tumK = {};
  Object.keys(bekSaat).forEach(function (k) { tumK[k] = 1; });
  Object.keys(gerSaat).forEach(function (k) { tumK[k] = 1; });
  Object.keys(tumK).forEach(function (k) {
    var b = bekSaat[k] || 0, r = gerSaat[k] || 0;
    if (b === r) return;
    var p = k.split('|');
    ekle(K[4], sinifAd(p[0]) + ' / ' + dersAd(p[1]) + ': programda ' + r + ', dağıtımda ' + b + (r > b ? ' (FAZLA ' + (r - b) + ')' : ' (EKSİK ' + (b - r) + ')'));
  });

  // ---- 5, 6: kapalı gün/saat, ders saat sınırı ----
  hucreler.forEach(function (x) {
    var c = x.c; if (!c) return;
    var o = bul(ogretmenler, c.ogretmenId);
    if (o) {
      var k = o.kisitlar || {};
      if ((k.kapaliGunler || []).indexOf(x.g) >= 0) ekle(K[5], ogrAd(o.id) + ' kapalı günde (' + gunAd(x.g) + ') dersi var: ' + yer(x.sid, x.g, x.h));
      (k.kapaliSaatler || []).forEach(function (ks) {
        if (ks[0] === x.g && ks[1] === x.h) ekle(K[5], ogrAd(o.id) + ' kapalı saatte dersi var: ' + yer(x.sid, x.g, x.h));
      });
    }
    var d = bul(dersler, c.dersId);
    if (d) {
      if (d.enErkenSaat && x.h + 1 < Number(d.enErkenSaat)) ekle(K[6], dersAd(d.id) + ' en erken ' + d.enErkenSaat + '. saat, yerleşen: ' + yer(x.sid, x.g, x.h));
      if (d.enGecSaat && x.h + 1 > Number(d.enGecSaat)) ekle(K[6], dersAd(d.id) + ' en geç ' + d.enGecSaat + '. saat, yerleşen: ' + yer(x.sid, x.g, x.h));
    }
  });

  // ---- 7: seçmeli havuz ----
  var havuz = {};
  dagitim.forEach(function (a) {
    var h = String(a.havuzId || '').trim();
    if (h) (havuz[h] = havuz[h] || []).push(a);
  });
  var dagSlot = {}; // dagitimId -> ['g|h']
  hucreler.forEach(function (x) {
    if (!x.c || !x.c.dagitimId) return;
    (dagSlot[x.c.dagitimId] = dagSlot[x.c.dagitimId] || []).push(x.g + '|' + x.h);
  });
  Object.keys(havuz).forEach(function (hid) {
    var uyeler = havuz[hid], ref = null, refAd = '';
    uyeler.forEach(function (a) {
      var s = (dagSlot[a.id] || []).slice().sort().join(' ');
      if (ref === null) { ref = s; refAd = sinifAd(a.sinifId) + '/' + dersAd(a.dersId); }
      else if (s !== ref) ekle(K[7], 'Havuz ' + hid + ': ' + sinifAd(a.sinifId) + '/' + dersAd(a.dersId) + ' [' + s + '] ≠ ' + refAd + ' [' + ref + ']');
    });
    var slotOgr = {};
    hucreler.forEach(function (x) {
      if (!x.c || String(x.c.havuzId || '').trim() !== hid) return;
      var k = x.g + '|' + x.h + '|' + x.c.ogretmenId;
      slotOgr[k] = (slotOgr[k] || 0) + 1;
    });
    Object.keys(slotOgr).forEach(function (k) {
      if (slotOgr[k] < 2) return;
      var p = k.split('|');
      ekle(K[7], 'Havuz ' + hid + ': ' + ogrAd(p[2]) + ' aynı saatte ' + slotOgr[k] + ' kez (' + gunAd(+p[0]) + ' ' + (+p[1] + 1) + '. saat)');
    });
  });

  // ---- 8: üst üste aynı ders (>2 ardışık) ----
  siniflar.forEach(function (s) {
    var p = prog[s.id] || [];
    for (var g = 0; g < p.length; g++) {
      var gun = p[g] || [], i = 0;
      while (i < gun.length) {
        if (!gun[i]) { i++; continue; }
        var j = i;
        while (j + 1 < gun.length && gun[j + 1] && gun[j + 1].dersId === gun[i].dersId) j++;
        if (j - i + 1 > 2) ekle(K[8], sinifAd(s.id) + ' ' + gunAd(g) + ' ' + dersAd(gun[i].dersId) + ' ' + (j - i + 1) + ' ardışık saat (' + (i + 1) + '-' + (j + 1) + ')');
        i = j + 1;
      }
    }
  });

  // ---- Öğretmen bazlı yerleşim (9, yumuşak ölçümler, istatistik) ----
  // ogrGun[ogrId][g] = {h:true}  (dağınık saatler küme; havuz/çift sayımı önlenir)
  var ogrGun = {};
  hucreler.forEach(function (x) {
    if (!x.c || !x.c.ogretmenId) return;
    var o = ogrGun[x.c.ogretmenId] = ogrGun[x.c.ogretmenId] || {};
    var d = o[x.g] = o[x.g] || {};
    d[x.h] = true;
  });

  // ---- 9: günlük azami saat ----
  ogretmenler.forEach(function (o) {
    var m = o.kisitlar && o.kisitlar.maxGunlukSaat;
    if (!m) return;
    var og = ogrGun[o.id] || {};
    Object.keys(og).forEach(function (g) {
      var n = Object.keys(og[g]).length;
      if (n > m) ekle(K[9], o.ad + ' ' + gunAd(+g) + ': ' + n + ' saat (azami ' + m + ')');
    });
  });

  // ---- 10: hazırlık dil ayrımı ----
  var hazirlikDil = {};
  siniflar.forEach(function (s) {
    if (String(s.ad || '').indexOf('Hazırlık') !== 0) return;
    var say = { 'Almanca': 0, 'İngilizce': 0 };
    hucreler.forEach(function (x) {
      if (x.sid !== s.id || !x.c) return;
      var ad = dersAd(x.c.dersId);
      if (ad === 'Almanca' || ad === 'İngilizce') say[ad]++;
    });
    hazirlikDil[s.ad] = say;
    if (say['Almanca'] > 0 && say['İngilizce'] > 0) ekle(K[10], s.ad + ': Almanca ' + say['Almanca'] + ' saat + İngilizce ' + say['İngilizce'] + ' saat birlikte');
  });

  // ---- 11: kilitler ----
  if (beklenen) {
    (st.kilitler || []).forEach(function (key) {
      var p = String(key).split('|'), sid = p[0], g = +p[1], h = +p[2];
      var b = ((beklenen[sid] || [])[g] || [])[h] || null;
      var r = ((prog[sid] || [])[g] || [])[h] || null;
      var ayni = (!b && !r) || (b && r && b.dagitimId === r.dagitimId && b.dersId === r.dersId &&
        b.ogretmenId === r.ogretmenId && (b.derslikId || null) === (r.derslikId || null));
      if (!ayni) ekle(K[11], 'Kilitli hücre değişti: ' + yer(sid, g, h) + ' beklenen ' + (b ? dersAd(b.dersId) + '/' + ogrAd(b.ogretmenId) : 'boş') + ', bulunan ' + (r ? dersAd(r.dersId) + '/' + ogrAd(r.ogretmenId) : 'boş'));
    });
  }

  // ---- Yumuşak ölçümler ----
  var ogle = (st.ayarlar && st.ayarlar.ogleArasiSonrasi) || 0;
  var nobetAtama = (st.nobet && st.nobet.atama) || {};
  ogretmenler.forEach(function (o) {
    var og = ogrGun[o.id] || {};
    var nb = nobetAtama[o.id] && typeof nobetAtama[o.id].gun === 'number' ? nobetAtama[o.id].gun
      : (typeof o.nobetGunu === 'number' ? o.nobetGunu : null);
    var k = o.kisitlar || {};
    Object.keys(og).forEach(function (gs) {
      var g = +gs, saatler = Object.keys(og[gs]).map(Number).sort(function (a, b) { return a - b; });
      var bosluk = saatler[saatler.length - 1] - saatler[0] + 1 - saatler.length;
      if (nb === g) yumusak.nobetliBosluk += bosluk; else yumusak.ogretmenBosluk += bosluk;
      var sabah = 0, ogleden = 0;
      saatler.forEach(function (h) { if (ogle > 0 && h < ogle) sabah++; else ogleden++; });
      if (nb !== g && ogle > 0 && sabah > 0 && ogleden > 0 && saatler.length <= ogle) yumusak.sabahSarkma++;
      if (k.tercih === 'sabah') yumusak.tercihUyum.sabahTercihiOglenSaat += ogleden;
      if (k.tercih === 'ogleden' || k.tercih === 'ogleden_sonra') yumusak.tercihUyum.ogledenTercihiSabahSaat += sabah;
    });
    if (typeof k.bosGunIstegi === 'number') {
      var kesinMi = k.bosGunKesin !== false;
      if (og[k.bosGunIstegi] && Object.keys(og[k.bosGunIstegi]).length) {
        yumusak.bosGunTutmayan++;
        if (kesinMi) yumusak.kesinBosGunKacan++; else yumusak.tercihBosGunKacan++;
        yumusak.bosGunKacirilan.push(o.ad + (kesinMi ? ' [KESİN]' : ' [tercih]'));
      } else {
        yumusak.bosGunTutan++;
        if (kesinMi) yumusak.kesinBosGunTutan++; else yumusak.tercihBosGunTutan++;
      }
    }
  });

  // ---- İstatistik ----
  var toplamSaat = 0;
  dagitim.forEach(function (a) { toplamSaat += Number(a.haftalikSaat) || 0; });
  var dolu = 0;
  hucreler.forEach(function (x) { if (x.c) dolu++; });
  var yukler = [], gunOgr = [];
  for (var gi = 0; gi < G; gi++) gunOgr.push(0);
  ogretmenler.forEach(function (o) {
    var og = ogrGun[o.id] || {}, y = 0;
    Object.keys(og).forEach(function (g) { y += Object.keys(og[g]).length; if (+g < G) gunOgr[+g]++; });
    yukler.push(y);
  });
  var aktif = yukler.filter(function (y) { return y > 0; });
  ist.sinifSayisi = siniflar.length;
  ist.ogretmenSayisi = ogretmenler.length;
  ist.toplamSaat = toplamSaat;
  ist.doluHucre = dolu;
  ist.ogretmenYukMin = aktif.length ? Math.min.apply(null, aktif) : 0;
  ist.ogretmenYukMax = aktif.length ? Math.max.apply(null, aktif) : 0;
  ist.ogretmenYukOrt = aktif.length ? Math.round(aktif.reduce(function (a, b) { return a + b; }, 0) / aktif.length * 100) / 100 : 0;
  ist.gunBasinaOgretmenSayisi = gunOgr;
  ist.hazirlikDil = hazirlikDil;

  return { kesin: sira.map(function (k) { return bulgu[k]; }), yumusak: yumusak, istatistik: ist };
}
