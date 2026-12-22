'use strict';
/* ==================================================================
 *  DANIŞMAN — darboğaz analizi ve "şunu yaparsan düzelir" önerileri
 *
 *  İki bölüm:
 *   1) darbogaz(state)  → hesap gerektirmeyen, anında çıkan tıkanıklıklar
 *   2) analiz(state)    → her aday değişikliği ayrı ayrı çözdürüp ölçer,
 *                         en çok işe yarayanı bulur, sonra onu uygulayıp
 *                         ikinci adımı arar (zincir).
 * ================================================================== */

(function (global) {

  /* ---------------- Yardımcılar ---------------- */

  function norm(x) {
    return String(x || '').toLocaleLowerCase('tr').replace(/[^a-zçğıöşü ]/g, '').trim();
  }
  function bransUyar(dersAd, brans) {
    const d = norm(dersAd), b = norm(brans);
    if (!d || !b) return false;
    return d === b || d.indexOf(b) >= 0 || b.indexOf(d) >= 0;
  }
  function kopya(state) {
    const s = JSON.parse(JSON.stringify(Object.assign({}, state, { program: null, kilitler: [] })));
    return s;
  }
  function ogrKapasite(st, o) {
    const G = (st.ayarlar.gunler || []).length || 5;
    const k = o.kisitlar || {};
    const kapaliGun = (k.kapaliGunler || []).length +
      ((typeof k.bosGunIstegi === 'number' && k.bosGunKesin !== false) ? 1 : 0);
    const gunlukTavan = k.maxGunlukSaat || (st.ayarlar.maxGunlukSaat || 10);
    return Math.max(0, G - kapaliGun) * gunlukTavan;
  }
  function sinifGunler(st, c) { return Solver.sinifGunUzunluklari(st, c); }

  /* ================================================================
   *  1) DARBOĞAZ — anında, hesap yapmadan
   * ================================================================ */

  function darbogaz(state) {
    const G = (state.ayarlar.gunler || []).length || 5;
    const gunAd = state.ayarlar.gunler || [];
    const out = { gunler: [], branslar: [], derslikler: [], ogretmenler: [], notlar: [] };

    /* --- Gün bazlı: o gün kaç saat ders var, kaç öğretmen var --- */
    for (let d = 0; d < G; d++) {
      const gerekli = state.siniflar.reduce((t, c) => t + (sinifGunler(state, c)[d] || 0), 0);
      let mevcut = 0, yokSayisi = 0;
      const yokOlanlar = [];
      state.ogretmenler.forEach(o => {
        const k = o.kisitlar || {};
        const kapaliGun = (k.kapaliGunler || []).indexOf(d) >= 0;
        const bosGun = k.bosGunIstegi === d && k.bosGunKesin !== false;
        if (kapaliGun || bosGun) {
          yokSayisi++;
          if (yokOlanlar.length < 8) yokOlanlar.push(o.ad + (kapaliGun ? ' (okulda değil)' : ' (boş gün isteği)'));
          return;
        }
        const gunlukTavan = k.maxGunlukSaat || (state.ayarlar.maxGunlukSaat || 10);
        const gunUzun = Math.max.apply(null, state.siniflar.map(c => sinifGunler(state, c)[d] || 0).concat([0]));
        mevcut += Math.min(gunlukTavan, gunUzun);
      });
      const doluluk = mevcut ? gerekli / mevcut : 1;
      out.gunler.push({ gun: gunAd[d] || ('Gün ' + (d + 1)), gerekli, mevcut, doluluk, yokSayisi, yokOlanlar });
    }

    /* --- Branş bazlı: ders yükü / öğretmen kapasitesi --- */
    const branslar = {};
    state.ogretmenler.forEach(o => {
      const b = (o.brans || '').trim();
      if (!b) return;
      (branslar[b] = branslar[b] || { ad: b, ogretmenler: [], kapasite: 0, yuk: 0 });
      branslar[b].ogretmenler.push(o);
      branslar[b].kapasite += ogrKapasite(state, o);
    });
    state.dagitim.forEach(a => {
      const dAd = Store.dersAdi(a.dersId);
      const saat = Number(a.haftalikSaat) || 0;
      Object.keys(branslar).forEach(b => { if (bransUyar(dAd, b)) branslar[b].yuk += saat; });
    });
    Object.keys(branslar).forEach(b => {
      const x = branslar[b];
      if (!x.yuk) return;
      x.doluluk = x.kapasite ? x.yuk / x.kapasite : 99;
      out.branslar.push(x);
    });
    out.branslar.sort((a, b) => b.doluluk - a.doluluk);

    /* --- Derslik doluluğu --- */
    const gunlukTavan = state.ayarlar.maxGunlukSaat || 10;
    (state.derslikler || []).forEach(d => {
      const yuk = state.dagitim.filter(a => a.derslikId === d.id)
        .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      if (!yuk) return;
      const kapasite = G * gunlukTavan;
      out.derslikler.push({ ad: d.ad, id: d.id, yuk, kapasite, doluluk: yuk / kapasite });
    });
    out.derslikler.sort((a, b) => b.doluluk - a.doluluk);

    /* --- Öğretmen bazlı doluluk --- */
    state.ogretmenler.forEach(o => {
      const yuk = Store.ogretmenYuku(o.id);
      if (!yuk) return;
      const kap = ogrKapasite(state, o);
      out.ogretmenler.push({ ad: o.ad, id: o.id, yuk, kapasite: kap, doluluk: kap ? yuk / kap : 99 });
    });
    out.ogretmenler.sort((a, b) => b.doluluk - a.doluluk);

    /* --- Sözlü notlar --- */
    out.gunler.forEach(g => {
      if (g.gerekli > g.mevcut) {
        out.notlar.push({
          seviye: 'kritik',
          metin: g.gun + ' günü ' + g.gerekli + ' saat ders var ama o gün derse girebilecek öğretmen ' +
            'kapasitesi ' + g.mevcut + ' saat. ' + g.yokSayisi + ' öğretmen o gün okulda olmayacak. ' +
            'Bu gün matematiksel olarak dolmaz — o güne ait isteklerden bazıları geri alınmalı.',
        });
      } else if (g.doluluk > 0.92) {
        out.notlar.push({
          seviye: 'dikkat',
          metin: g.gun + ' günü çok sıkışık (%' + Math.round(g.doluluk * 100) + ' doluluk). ' +
            'Program bu günde boşluk ve sarkma üretmeye zorlanır.',
        });
      }
    });
    out.branslar.forEach(b => {
      if (b.doluluk > 1) {
        out.notlar.push({
          seviye: 'kritik',
          metin: b.ad + ' branşında ' + b.yuk + ' saat ders var, ' + b.ogretmenler.length +
            ' öğretmenin toplam kapasitesi ' + b.kapasite + ' saat. En az ' +
            Math.ceil((b.yuk - b.kapasite) / (b.kapasite / b.ogretmenler.length)) +
            ' öğretmen daha gerekiyor.',
        });
      } else if (b.doluluk > 0.88) {
        out.notlar.push({
          seviye: 'dikkat',
          metin: b.ad + ' branşı sınırda: ' + b.yuk + '/' + b.kapasite + ' saat (%' +
            Math.round(b.doluluk * 100) + '). Bu branştaki öğretmenlerin isteklerini karşılamak zor olacak.',
        });
      }
    });
    out.derslikler.forEach(d => {
      if (d.doluluk > 0.62) {
        out.notlar.push({
          seviye: d.doluluk > 0.85 ? 'kritik' : 'dikkat',
          metin: d.ad + ' dersliği %' + Math.round(d.doluluk * 100) + ' dolu (' + d.yuk + '/' +
            d.kapasite + ' saat). Bu seviyede bazı dersler yerleşemeyebilir; ikinci bir mekân çok işe yarar.',
        });
      }
    });

    return out;
  }

  /* ================================================================
   *  2) ADAYLAR — denenecek değişiklikler
   * ================================================================ */

  function adaylariUret(state, db) {
    const ad = [];
    const gunAd = state.ayarlar.gunler || [];

    /* --- a) Öğretmen istekleri --- */
    state.ogretmenler.forEach(o => {
      const k = o.kisitlar || {};
      if (!Store.ogretmenYuku(o.id)) return;

      if (typeof k.bosGunIstegi === 'number' && k.bosGunKesin !== false) {
        ad.push({
          tip: 'istek', zorluk: 2, ogretmenId: o.id,
          baslik: o.ad + ' — ' + (gunAd[k.bosGunIstegi] || '') + ' boş gün isteği',
          eylem: 'Bu istekten vazgeçilirse',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.bosGunIstegi = null;
          },
        });
      }
      if (k.tercih && k.tercih !== 'yok') {
        ad.push({
          tip: 'istek', zorluk: 1, ogretmenId: o.id,
          baslik: o.ad + ' — ' + (k.tercih === 'sabah' ? 'sabah' : 'öğleden sonra') + ' tercihi',
          eylem: 'Bu tercihten vazgeçilirse',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.tercih = 'yok';
          },
        });
      }
      if ((k.kapaliSaatler || []).length) {
        ad.push({
          tip: 'istek', zorluk: 2, ogretmenId: o.id,
          baslik: o.ad + ' — ' + k.kapaliSaatler.length + ' kapalı saat',
          eylem: 'Kapalı saatleri açılırsa',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.kapaliSaatler = [];
          },
        });
      }
      if (k.maxGunlukSaat) {
        ad.push({
          tip: 'istek', zorluk: 1, ogretmenId: o.id,
          baslik: o.ad + ' — günlük en fazla ' + k.maxGunlukSaat + ' saat sınırı',
          eylem: 'Bu sınır kaldırılırsa',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.maxGunlukSaat = null;
          },
        });
      }
      if ((k.kapaliGunler || []).length) {
        ad.push({
          tip: 'kapaliGun', zorluk: 3, ogretmenId: o.id,
          baslik: o.ad + ' — ' + k.kapaliGunler.map(d => gunAd[d]).join(', ') + ' okulda değil',
          eylem: 'Bu gün(ler)de okula gelebilirse',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.kapaliGunler = [];
          },
        });
      }
    });

    /* --- b) Sıkışık branşlara öğretmen ekleme --- */
    (db.branslar || []).filter(b => b.doluluk > 0.7).slice(0, 5).forEach(b => {
      ad.push({
        tip: 'kadro', zorluk: 3,
        baslik: b.ad + ' branşı — ' + b.yuk + '/' + b.kapasite + ' saat (%' + Math.round(b.doluluk * 100) + ')',
        eylem: '1 öğretmen daha eklenirse',
        uygula: (st) => {
          const yeni = {
            id: 'sanal_' + Math.random().toString(36).slice(2, 8),
            ad: b.ad + ' (yeni öğretmen)', brans: b.ad, telefon: '',
            nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null,
            nobetYeriId: null, oncelik: 3, maasKarsiligi: null,
            kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok',
              bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null },
          };
          st.ogretmenler.push(yeni);
          bransDengele(st, b.ad);
        },
      });
    });

    /* --- c) Dolu dersliklere ikinci mekân --- */
    (db.derslikler || []).filter(d => d.doluluk > 0.5).slice(0, 3).forEach(d => {
      ad.push({
        tip: 'derslik', zorluk: 3,
        baslik: d.ad + ' — %' + Math.round(d.doluluk * 100) + ' dolu',
        eylem: 'İkinci bir mekân açılırsa',
        uygula: (st) => {
          const yeniId = 'sanal_' + Math.random().toString(36).slice(2, 8);
          st.derslikler.push({ id: yeniId, ad: d.ad + ' 2', aciklama: '' });
          let i = 0;
          st.dagitim.forEach(a => { if (a.derslikId === d.id && (i++ % 2)) a.derslikId = yeniId; });
        },
      });
    });

    /* --- d) Günlük ders saati üst sınırını 1 artırma --- */
    const otoSinif = state.siniflar.filter(c => !Array.isArray(c.gunUzunluk)).length;
    if (otoSinif) {
      ad.push({
        tip: 'duzen', zorluk: 3,
        baslik: 'Günlük en çok ders saati: ' + (state.ayarlar.maxGunlukSaat || 10),
        eylem: '1 saat artırılırsa',
        uygula: (st) => { st.ayarlar.maxGunlukSaat = (st.ayarlar.maxGunlukSaat || 10) + 1; },
      });
    }

    return ad;
  }

  /** Bir branşın derslerini o branştaki öğretmenlere yükü eşitleyerek yeniden dağıtır */
  function bransDengele(st, brans) {
    const ogr = st.ogretmenler.filter(o => norm(o.brans) === norm(brans));
    if (ogr.length < 2) return;
    const satirlar = st.dagitim.filter(a => bransUyar(Store.dersAdi(a.dersId), brans));
    const yuk = {};
    ogr.forEach(o => { yuk[o.id] = 0; });
    satirlar.sort((a, b) => (Number(b.haftalikSaat) || 0) - (Number(a.haftalikSaat) || 0));
    satirlar.forEach(a => {
      ogr.sort((x, y) => yuk[x.id] - yuk[y.id]);
      a.ogretmenId = ogr[0].id;
      yuk[ogr[0].id] += Number(a.haftalikSaat) || 0;
    });
  }

  /* ================================================================
   *  3) ÖLÇÜM
   * ================================================================ */

  function olc(sonuc) {
    // Ön kontrolden geçemedi: veri tutarsız (kapasite aşımı, saat uyuşmazlığı...)
    if (sonuc && sonuc.onHatalar && sonuc.onHatalar.length) {
      return {
        yerlesemeyen: 0, feragat: 0, bosluk: 0, sarkma: 0, tamam: false,
        onHatalar: sonuc.onHatalar, kurulamaz: true,
        puan: 50000 + sonuc.onHatalar.length * 500,
      };
    }
    if (!sonuc || !sonuc.rapor) {
      return { yerlesemeyen: 999, feragat: 999, bosluk: 999, sarkma: 999, puan: 999999, hata: true };
    }
    const r = sonuc.rapor;
    const yerlesemeyen = r.yerlesemeyen.length;
    const feragat = r.feragatler.length;
    const bosluk = r.ogretmenOzet.reduce((t, o) => t + o.bosluk, 0);
    const sarkma = r.ogretmenOzet.reduce((t, o) => t + o.sarkma, 0);
    return {
      yerlesemeyen, feragat, bosluk, sarkma, tamam: !!sonuc.ok,
      puan: yerlesemeyen * 1000 + feragat * 150 + bosluk * 4 + sarkma,
    };
  }

  async function coz(st, hizli) {
    const opt = hizli
      ? { deneme: 3, kurmaMs: 1500, iyilestirmeMs: 700, toplamMs: 7000 }
      : { deneme: 6, kurmaMs: 2500, iyilestirmeMs: 1800, toplamMs: 20000 };
    const on = Solver.dogrula(st);
    if (on.hatalar.length) {
      return { ok: false, rapor: null, onHatalar: on.hatalar };
    }
    opt.tekCozum=true;
    const result=await (global.api?.hesap ? global.api.hesap.baslat(st,opt) : Solver.cozAsync(st, opt));
    if(result.iptal)throw Error('Analiz iptal edildi.');
    return result;
  }

  /* ================================================================
   *  4) ANA ANALİZ
   * ================================================================ */

  /**
   * onProgress({ asama, adim, toplam, metin })
   * Dönüş: { db, taban, sonuclar[], zincir[], mesaj }
   */
  async function analiz(state, onProgress) {
    const bildir = onProgress || function () {};
    const db = darbogaz(state);

    bildir({ asama: 'taban', metin: 'Mevcut durum ölçülüyor...' });
    const tabanSt = kopya(state);
    const tabanSonuc = await coz(tabanSt, false);
    const taban = olc(tabanSonuc);
    taban.onHatalar = tabanSonuc.onHatalar || [];

    // Doğrulama hatası varsa DURMA — asıl öneriye şimdi ihtiyaç var.
    // Adaylardan biri bu tutarsızlığı da çözüyor olabilir.

    // Zaten kusursuzsa uğraşma
    if (!taban.kurulamaz && taban.tamam && taban.feragat === 0 && taban.bosluk === 0 && taban.sarkma === 0) {
      return { db, taban, sonuclar: [], zincir: [],
        mesaj: 'Program şu an kusursuz: bütün istekler karşılanıyor, hiç boşluk ve sarkma yok. ' +
               'Değiştirilecek bir şey önermiyorum.' };
    }

    const adaylar = adaylariUret(state, db);
    if (!adaylar.length) {
      return { db, taban, sonuclar: [], zincir: [],
        mesaj: 'Denenecek bir değişiklik bulunamadı: öğretmen isteği yok, branşlar ve derslikler rahat.' };
    }

    /* --- Her adayı tek tek dene --- */
    const sonuclar = [];
    for (let i = 0; i < adaylar.length; i++) {
      const a = adaylar[i];
      bildir({ asama: 'aday', adim: i + 1, toplam: adaylar.length,
        metin: a.baslik + ' — ' + a.eylem.toLowerCase() + '...' });
      const st = kopya(state);
      try { a.uygula(st); } catch (_) { continue; }
      const r = await coz(st, true);
      const m = olc(r);
      sonuclar.push({
        aday: a, olcum: m,
        kazanc: taban.puan - m.puan,
        fark: {
          yerlesemeyen: taban.yerlesemeyen - m.yerlesemeyen,
          feragat: taban.feragat - m.feragat,
          bosluk: taban.bosluk - m.bosluk,
          sarkma: taban.sarkma - m.sarkma,
        },
      });
    }

    // Kazanca göre sırala; eşitse daha az can sıkıcı olan (zorluk düşük) önce
    sonuclar.sort((x, y) => (y.kazanc - x.kazanc) || (x.aday.zorluk - y.aday.zorluk));

    /* --- Zincir: en iyiyi uygula, sonra tekrar ara (en fazla 3 adım) --- */
    const zincir = [];
    let birikmisSt = kopya(state);
    let oncekiOlcum = taban;
    const kullanilan = new Set();

    for (let adim = 0; adim < 3; adim++) {
      const kalan = sonuclar.filter(x => !kullanilan.has(x.aday.baslik) && x.kazanc > 0);
      if (!kalan.length) break;

      // birikmiş durum üzerinde en umutlu 4 adayı yeniden ölç
      let enIyi = null;
      const denenecek = kalan.slice(0, 4);
      for (let j = 0; j < denenecek.length; j++) {
        const c = denenecek[j];
        bildir({ asama: 'zincir', adim: adim + 1, toplam: denenecek.length, sira: j + 1,
          metin: (adim + 1) + '. adım adayı deneniyor: ' + c.aday.baslik });
        const st = JSON.parse(JSON.stringify(birikmisSt));
        try { c.aday.uygula(st); } catch (_) { continue; }
        const r = await coz(st, true);
        const m = olc(r);
        if (!enIyi || m.puan < enIyi.olcum.puan) enIyi = { aday: c.aday, olcum: m, st };
      }
      if (!enIyi || enIyi.olcum.puan >= oncekiOlcum.puan) break;

      zincir.push({
        aday: enIyi.aday, olcum: enIyi.olcum,
        oncesi: oncekiOlcum, sonrasi: enIyi.olcum,
      });
      kullanilan.add(enIyi.aday.baslik);
      birikmisSt = enIyi.st;
      oncekiOlcum = enIyi.olcum;

      if (!enIyi.olcum.kurulamaz && enIyi.olcum.tamam &&
          enIyi.olcum.feragat === 0 && enIyi.olcum.bosluk <= 2) break;
    }

    let mesaj;
    const kurtaran = sonuclar.filter(x => taban.kurulamaz && !x.olcum.kurulamaz);
    if (zincir.length) {
      const son = zincir[zincir.length - 1].olcum;
      if (son.kurulamaz) {
        mesaj = zincir.length + ' değişiklik durumu iyileştiriyor ama program hâlâ kurulamıyor. ' +
          'Kalan tutarsızlıklar için kadro takviyesi gerekiyor.';
      } else {
        mesaj = (taban.kurulamaz ? 'Program şu an hiç kurulamıyor. ' : '') +
          zincir.length + ' değişiklikle şu hâle geliyor: ' +
          (son.tamam ? 'program tam kuruluyor' : son.yerlesemeyen + ' ders yerleşemiyor') +
          ', ' + son.feragat + ' karşılanmayan istek, ' + son.bosluk + ' boşluk.';
      }
    } else if (kurtaran.length) {
      mesaj = 'Program şu an kurulamıyor. Tek başına çözen bir değişiklik bulunamadı, ' +
        'ama aşağıdaki ' + kurtaran.length + ' değişiklik tutarsızlığı gideriyor — ' +
        'birkaçını birlikte uygulamayı deneyin.';
    } else if (!sonuclar.some(x => x.kazanc > 0)) {
      mesaj = taban.kurulamaz
        ? 'Program kurulamıyor ve denenen tek bir değişiklik de bunu çözmüyor. ' +
          'Yukarıdaki tıkanıklık listesine bakın: büyük olasılıkla kadro takviyesi şart.'
        : 'Denenen değişikliklerin hiçbiri programı iyileştirmedi. Mevcut program, bu kadro ve ' +
          'bu isteklerle ulaşılabilecek en iyi hâle yakın görünüyor.';
    } else {
      mesaj = 'Tek tek denemelerde iyileşme görülse de birleşik bir iyileştirme zinciri kurulamadı.';
    }

    return { db, taban, sonuclar, zincir, mesaj, adaySayisi: adaylar.length };
  }

  /** Bir öneriyi gerçek projeye uygular */
  function uygulaGercek(aday) {
    Store.guncelle(st => { aday.uygula(st); });
  }

  global.Oneri = { darbogaz, analiz, uygulaGercek, adaylariUret, olc };

})(window);
