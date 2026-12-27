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
  function kopya(state, kilitKoru = true) {
    const s = JSON.parse(JSON.stringify(state));
    if (!kilitKoru || !(s.kilitler && s.kilitler.length)) {
      s.program = null;
      s.kilitler = [];
    }
    return s;
  }
  function ogrKapasite(st, o) {
    if (global.Store && typeof global.Store.ogretmenKapasitesi === 'function') {
      return global.Store.ogretmenKapasitesi(st, o);
    }
    const G = (st.ayarlar.gunler || []).length || 5;
    const k = o.kisitlar || {};
    const kapaliGun = new Set(k.kapaliGunler || []);
    if (typeof k.bosGunIstegi === 'number' && k.bosGunKesin !== false) kapaliGun.add(k.bosGunIstegi);
    const maxSaat = st.ayarlar.maxGunlukSaat || 10;
    const gunlukTavan = k.maxGunlukSaat || maxSaat;
    let toplam = 0;
    for (let d = 0; d < G; d++) {
      if (kapaliGun.has(d)) continue;
      const yasak = new Set((k.kapaliSaatler || []).filter(z => z[0] === d && z[1] >= 0 && z[1] < maxSaat).map(z => z[1]));
      toplam += Math.min(Math.max(0, maxSaat - yasak.size), gunlukTavan);
    }
    return toplam;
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
        const yasakSaat = new Set((k.kapaliSaatler || []).filter(z => z[0] === d && z[1] >= 0 && z[1] < gunUzun).map(z => z[1])).size;
        mevcut += Math.min(gunlukTavan, Math.max(0, gunUzun - yasakSaat));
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
   *  2) ADAYLAR — 6 seviyeli gevşetme merdiveni (Katman 1 korumalı)
   * ================================================================ */

  function adaylariUret(state, db, celiski) {
    const ad = [];
    const gunAd = state.ayarlar.gunler || [];
    const kokOgr = new Set((celiski?.kokNedenler || []).map(k => k.ogretmenId).filter(Boolean));
    const kokDerslik = new Set((celiski?.kokNedenler || []).map(k => k.derslikId).filter(Boolean));
    const kilitSorunu = (celiski?.kokNedenler || []).some(k => k.tur === 'kilit');

    /* --- a) Öğretmen istekleri (Katman 1 yasal korumalılar asla eklenmez) --- */
    state.ogretmenler.forEach(o => {
      const k = o.kisitlar || {};
      if (!Store.ogretmenYuku(o.id)) return;
      if (k.yasalKoruma) return; // Katman 1 dokunulmaz!
      const musOncelik = kokOgr.has(o.id) ? 0 : 1;

      // Seviye 1: Saat tercihleri (sabah/öğleden sonra/ilk-son)
      if ((k.tercih && k.tercih !== 'yok') || k.yogunluk) {
        ad.push({
          tip: 'istek', seviye: 1, zorluk: 1, musOncelik, ogretmenId: o.id,
          baslik: o.ad + ' — saat tercihi (' + (k.yogunluk || k.tercih) + ')',
          eylem: 'Seviye 1: Bu saat tercihi gevşetilirse',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) { t.kisitlar.tercih = 'yok'; t.kisitlar.yogunluk = null; }
          },
        });
      }
      // Seviye 2: Günlük ders üst sınırını +1 saat esnetme
      if (k.maxGunlukSaat && k.maxGunlukSaat < (state.ayarlar.maxGunlukSaat || 10)) {
        ad.push({
          tip: 'istek', seviye: 2, zorluk: 1, musOncelik, ogretmenId: o.id,
          baslik: o.ad + ' — günlük azami ' + k.maxGunlukSaat + ' saat sınırı',
          eylem: 'Seviye 2: Günlük sınır +1 saat (' + (k.maxGunlukSaat + 1) + ') yapılırsa',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t && t.kisitlar.maxGunlukSaat) t.kisitlar.maxGunlukSaat = t.kisitlar.maxGunlukSaat + 1;
          },
        });
      }
      // Seviye 3: Kesin boş günü yumuşatma (tercihli hale getirme)
      if (typeof k.bosGunIstegi === 'number' && k.bosGunKesin !== false) {
        ad.push({
          tip: 'istek', seviye: 3, zorluk: 2, musOncelik, ogretmenId: o.id,
          baslik: o.ad + ' — ' + (gunAd[k.bosGunIstegi] || '') + ' kesin boş gün isteği',
          eylem: 'Seviye 3: Kesin yerine esnek (tercihli) boş gün yapılırsa',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.bosGunKesin = false;
          },
        });
      }
      // Seviye 5: Kişisel kapalı saatleri açma (yalnız yasal koruması olmayanlar)
      if ((k.kapaliSaatler || []).length) {
        ad.push({
          tip: 'istek', seviye: 5, zorluk: 2, musOncelik, ogretmenId: o.id,
          baslik: o.ad + ' — ' + k.kapaliSaatler.length + ' kapalı saat',
          eylem: 'Seviye 5: Kapalı saatleri açılırsa',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.kisitlar.kapaliSaatler = [];
          },
        });
      }
    });

    /* --- Seviye 4: Tıkanan 2 saatlik ders bloklarını kontrollü 1+1 bölme --- */
    const yerlesmeyenDersler = (celiski?.parcalar || []).filter(p => p.saat === 2).slice(0, 4);
    yerlesmeyenDersler.forEach(p => {
      const a = state.dagitim.find(x => {
        const c = state.siniflar.find(s => s.id === x.sinifId);
        const d = state.dersler.find(dr => dr.id === x.dersId);
        return c && d && c.ad === p.sinif && d.ad === p.ders && Number(x.haftalikSaat) >= 2 && !x.havuzId;
      });
      if (a) {
        const saat = Number(a.haftalikSaat);
        const birler = Array(saat).fill(1).join(',');
        ad.push({
          tip: 'blok', seviye: 4, zorluk: 2, musOncelik: 0,
          baslik: p.sinif + ' • ' + p.ders + ' (2 saatlik blok)',
          eylem: 'Seviye 4: Blok 1+1 bölünmesine izin verilirse',
          uygula: (st) => {
            const r = st.dagitim.find(x => x.id === a.id);
            if (r) r.bolunme = birler;
          },
        });
      }
    });

    /* --- Seviye 5b: Kilit çakışması varsa kilitleri açmayı dene --- */
    if (kilitSorunu && (state.kilitler || []).length) {
      ad.push({
        tip: 'kilit', seviye: 5, zorluk: 2, musOncelik: 0,
        baslik: 'Kilitli ders hücreleri (' + state.kilitler.length + ' kilit)',
        eylem: 'Seviye 5: Kilitler açılarak yeniden dağıtılırsa',
        uygula: (st) => { st.kilitler = []; st.program = null; },
      });
    }

    /* --- Seviye 6a: Mevcut branş içi yük dengeleme (yeni öğretmen eklemeden) --- */
    (db.branslar || []).filter(b => b.ogretmenler.length >= 2 && b.doluluk > 0.65).slice(0, 4).forEach(b => {
      ad.push({
        tip: 'denge', seviye: 6, zorluk: 2, musOncelik: 0,
        baslik: b.ad + ' branşı (' + b.ogretmenler.length + ' öğretmen)',
        eylem: 'Seviye 6: Mevcut öğretmenler arasında ders yükü yeniden dengelenirse',
        uygula: (st) => { st.kilitler = []; st.program = null; bransDengele(st, b.ad); },
      });
    });

    /* --- Seviye 6b: Sıkışık branşlara öğretmen ekleme --- */
    (db.branslar || []).filter(b => b.doluluk > 0.7).slice(0, 5).forEach(b => {
      ad.push({
        tip: 'kadro', seviye: 6, zorluk: 3, musOncelik: 0,
        baslik: b.ad + ' branşı — ' + b.yuk + '/' + b.kapasite + ' saat (%' + Math.round(b.doluluk * 100) + ')',
        eylem: 'Seviye 6: 1 öğretmen daha eklenirse',
        uygula: (st) => {
          st.kilitler = []; st.program = null;
          const yeni = {
            id: 'sanal_' + Math.random().toString(36).slice(2, 8),
            ad: b.ad + ' (yeni öğretmen)', brans: b.ad, telefon: '',
            nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null,
            nobetYeriId: null, oncelik: 3, maasKarsiligi: null,
            kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok',
              bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null,
              yasalKoruma: false, yasalGerekce: '' },
          };
          st.ogretmenler.push(yeni);
          bransDengele(st, b.ad);
        },
      });
    });

    /* --- Seviye 6c: Dolu dersliklere ikinci mekân --- */
    (db.derslikler || []).filter(d => d.doluluk > 0.5 || kokDerslik.has(d.id)).slice(0, 3).forEach(d => {
      ad.push({
        tip: 'derslik', seviye: 6, zorluk: 3, musOncelik: kokDerslik.has(d.id) ? 0 : 1,
        baslik: d.ad + ' — %' + Math.round(d.doluluk * 100) + ' dolu',
        eylem: 'Seviye 6: İkinci bir mekân açılırsa',
        uygula: (st) => {
          st.kilitler = []; st.program = null;
          const yeniId = 'sanal_' + Math.random().toString(36).slice(2, 8);
          st.derslikler.push({ id: yeniId, ad: d.ad + ' 2', aciklama: '' });
          let i = 0;
          st.dagitim.forEach(a => { if (a.derslikId === d.id && (i++ % 2)) a.derslikId = yeniId; });
        },
      });
    });

    /* --- Seviye 6d: Günlük ders saati üst sınırını 1 artırma --- */
    const otoSinif = state.siniflar.filter(c => !Array.isArray(c.gunUzunluk)).length;
    if (otoSinif) {
      ad.push({
        tip: 'duzen', seviye: 6, zorluk: 3, musOncelik: 1,
        baslik: 'Günlük en çok ders saati: ' + (state.ayarlar.maxGunlukSaat || 10),
        eylem: 'Seviye 6: Günlük üst sınır 1 saat artırılırsa',
        uygula: (st) => { st.kilitler = []; st.program = null; st.ayarlar.maxGunlukSaat = (st.ayarlar.maxGunlukSaat || 10) + 1; },
      });
    }

    ad.sort((x, y) => (x.musOncelik - y.musOncelik) || (x.seviye - y.seviye) || (x.zorluk - y.zorluk));
    return ad.slice(0, 24);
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
    const tabanSt = kopya(state, true);
    const tabanSonuc = await coz(tabanSt, false);
    const taban = olc(tabanSonuc);
    taban.onHatalar = tabanSonuc.onHatalar || [];
    taban.celiskiAnalizi = tabanSonuc.rapor?.celiskiAnalizi || { parcalar: [], kokNedenler: [] };

    // Doğrulama hatası varsa DURMA — asıl öneriye şimdi ihtiyaç var.
    // Adaylardan biri bu tutarsızlığı da çözüyor olabilir.

    // Zaten kusursuzsa uğraşma
    if (!taban.kurulamaz && taban.tamam && taban.feragat === 0 && taban.bosluk === 0 && taban.sarkma === 0) {
      return { db, taban, sonuclar: [], zincir: [],
        mesaj: 'Program şu an kusursuz: bütün istekler karşılanıyor, hiç boşluk ve sarkma yok. ' +
               'Değiştirilecek bir şey önermiyorum.' };
    }

    const adaylar = adaylariUret(state, db, taban.celiskiAnalizi);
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
      const adayState = r && r.program ? Object.assign({}, JSON.parse(JSON.stringify(st)), { program: r.program }) : null;
      sonuclar.push({
        aday: a, olcum: m, adayState,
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
        if (!enIyi || m.puan < enIyi.olcum.puan) {
          enIyi = { aday: c.aday, olcum: m, st, program: r && r.program ? r.program : null };
        }
      }
      if (!enIyi || enIyi.olcum.puan >= oncekiOlcum.puan) break;

      const adayState = enIyi.program ? Object.assign({}, JSON.parse(JSON.stringify(enIyi.st)), { program: enIyi.program }) : null;
      zincir.push({
        aday: enIyi.aday, olcum: enIyi.olcum, adayState,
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

  /* ================================================================
   *  3) EN KÖTÜ PROGRAMLAR İÇİN AKILLI ONARIM ÖNERİLERİ + GÜVENLİ ÖNİZLEME
   * ================================================================ */

  function enKotuOnarimOnerileri(state) {
    if (!state || !state.program || !global.Rapor?.enKotuProgramlar) return [];
    const G = state.ayarlar.gunler || [];
    const H = state.ayarlar.ogretimSekli === 'ikili'
      ? Math.max(state.ayarlar.ikili.sabahDers || 7, state.ayarlar.ikili.ogleDers || 7)
      : (state.ayarlar.maxGunlukSaat || 8);
    const { satirlar, ozet } = Rapor.enKotuProgramlar(state, 12);
    const oneriler = [];
    const ekli = new Set();
    const ekle = (item) => {
      if (ekli.has(item.anahtar) || oneriler.length >= 6) return;
      ekli.add(item.anahtar);
      oneriler.push(item);
    };

    // Aynı özel dersliği paylaşan öğretmenlerin aynı ilk/son ders talebi çakışmasını tespit et
    const derslikOgr = new Map();
    (state.dagitim || []).forEach(a => {
      if (!a.derslikId || !a.ogretmenId) return;
      if (!derslikOgr.has(a.derslikId)) derslikOgr.set(a.derslikId, new Set());
      derslikOgr.get(a.derslikId).add(a.ogretmenId);
    });

    for (const r of satirlar) {
      if (!r.sorunlar.length && r.skor <= 20) continue;
      const o = (state.ogretmenler || []).find(x => x.id === r.id);
      if (!o) continue;
      const k = o.kisitlar || {};
      const yasal = !!k.yasalKoruma;

      // 1) Normal günde boşluk varsa
      if (r.normalBosluk > 0) {
        if (!yasal && ((k.tercih && k.tercih !== 'yok') || k.yogunluk)) {
          ekle({
            anahtar: 'norm-tercih:' + o.id,
            ogretmenId: o.id,
            baslik: o.ad + ' — saat tercihini esnetip normal boşluğu (' + r.normalBosluk + 's) kapat',
            neden: o.ad + ' öğretmeninin "' + (k.yogunluk || k.tercih) + '" kısıtı diğer şubelerle çakıştığı için normal günde ' +
              r.normalBosluk + ' saat boşluk oluşuyor. Bu tercih esnetilirse hem kendisi hem komşu şubeler rahatlar.',
            etki: 'Normal boşluk azalır',
            uygula: (st) => {
              const t = st.ogretmenler.find(x => x.id === o.id);
              if (t) { t.kisitlar.tercih = 'yok'; t.kisitlar.yogunluk = null; }
            },
          });
        } else if (!yasal && k.maxGunlukSaat && k.maxGunlukSaat < H) {
          ekle({
            anahtar: 'norm-max:' + o.id,
            ogretmenId: o.id,
            baslik: o.ad + ' — günlük üst sınırı ' + k.maxGunlukSaat + ' → ' + (k.maxGunlukSaat + 1) + ' saat yap',
            neden: 'Günlük ' + k.maxGunlukSaat + ' saat sınırı ders bloklarını sıkıştırıp normal günde ' + r.normalBosluk + ' saat boşluk bırakıyor.',
            etki: 'Boşluk & yerleşim rahatlar',
            uygula: (st) => {
              const t = st.ogretmenler.find(x => x.id === o.id);
              if (t && t.kisitlar.maxGunlukSaat) t.kisitlar.maxGunlukSaat = t.kisitlar.maxGunlukSaat + 1;
            },
          });
        } else if (!yasal && typeof k.bosGunIstegi === 'number' && k.bosGunKesin !== false) {
          ekle({
            anahtar: 'norm-bosgun:' + o.id,
            ogretmenId: o.id,
            baslik: o.ad + ' — ' + (G[k.bosGunIstegi] || '') + ' kesin boş gününü esnek yap',
            neden: 'Kesin boş gün kalan günleri daralttığı için ' + r.normalBosluk + ' saat normal boşluk oluşuyor; esnek yapılırsa boşluk kapanabilir.',
            etki: 'Normal boşluk kapanır',
            uygula: (st) => {
              const t = st.ogretmenler.find(x => x.id === o.id);
              if (t) t.kisitlar.bosGunKesin = false;
            },
          });
        }
      }

      // 2) Kaçırılan esnek boş gün: kesinleştirilebiliyorsa öner
      if (r.bosGunKacan > 0 && typeof k.bosGunIstegi === 'number' && k.bosGunKesin === false) {
        const testSt = kopya(state, false);
        const to = testSt.ogretmenler.find(x => x.id === o.id);
        if (to) to.kisitlar.bosGunKesin = true;
        if (Solver.dogrula(testSt).hatalar.length === 0) {
          ekle({
            anahtar: 'bosgun-kesin:' + o.id,
            ogretmenId: o.id,
            baslik: o.ad + ' — ' + (G[k.bosGunIstegi] || '') + ' boş gününü kesinleştirip yeniden çöz',
            neden: 'Esnek boş gün isteği karşılanamamış; okul kapasitesi bu günün kesin boş bırakılmasına izin veriyor.',
            etki: 'Boş gün garanti edilir',
            uygula: (st) => {
              const t = st.ogretmenler.find(x => x.id === o.id);
              if (t) {
                t.kisitlar.bosGunKesin = true;
                if (st.nobet?.atama?.[o.id]?.gun === k.bosGunIstegi) {
                  delete st.nobet.atama[o.id]; t.nobetGunu = null;
                }
              }
            },
          });
        }
      }

      // 3) İlk / son ders tercihi kaçtıysa (özellikle aynı derslik/branş çakışmasında)
      if (r.tercihKacan > 0 && !yasal && (k.yogunluk === 'ilk' || k.yogunluk === 'son')) {
        const paylasilanOda = (state.dagitim || []).find(a => a.ogretmenId === o.id && a.derslikId);
        const odaAd = paylasilanOda ? (state.derslikler.find(d => d.id === paylasilanOda.derslikId)?.ad || '') : '';
        const ayniTalep = paylasilanOda
          ? Array.from(derslikOgr.get(paylasilanOda.derslikId) || []).filter(id =>
              state.ogretmenler.find(x => x.id === id)?.kisitlar?.yogunluk === k.yogunluk).length
          : 0;
        const neden = (odaAd && ayniTalep > 1)
          ? o.ad + ' ile aynı mekânı (' + odaAd + ') paylaşan ' + ayniTalep + ' öğretmen "' +
            (k.yogunluk === 'ilk' ? 'İlk dersler dolu' : 'Son dersler dolu') + '" istiyor; kapasite çakışmasını gidermek için bu tercih esnetilebilir.'
          : o.ad + ' için "' + (k.yogunluk === 'ilk' ? 'İlk dersler dolu' : 'Son dersler dolu') + '" isteği ' +
            r.tercihKacan + ' gün tutmamış; esnetilirse gün içi dağılımı ve tüm okul dengesi iyileşir.';
        ekle({
          anahtar: 'tercih-esnet:' + o.id,
          ogretmenId: o.id,
          baslik: o.ad + ' — "' + (k.yogunluk === 'ilk' ? 'İlk dersler dolu' : 'Son dersler dolu') + '" tercihini esnet ve yeniden dengele',
          neden,
          etki: 'Çakışma & saat zıplaması azalır',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) { t.kisitlar.tercih = 'yok'; t.kisitlar.yogunluk = null; }
          },
        });
      }

      // 4) Nöbet gününde az ders (<4) veya 0 ders varsa açık/dolu bir güne taşı
      const nbGun = state.nobet?.atama?.[o.id]?.gun;
      if (typeof nbGun === 'number' && !o.nobetTutmaz && r.yuk >= 12 && r.nbDers < 4) {
        const ist = global.Nobet?.gunIstatistik ? Nobet.gunIstatistik(state, o.id) : [];
        const kapali = new Set([].concat(k.kapaliGunler || [], k.bosGunIstegi != null ? [k.bosGunIstegi] : []));
        const adayGun = ist
          .filter(x => x.gun !== nbGun && !kapali.has(x.gun) && x.adet >= 4 && !x.sabahKapali && !x.sonKapali)
          .sort((a, b) => b.adet - a.adet)[0]
          || ist.filter(x => x.gun !== nbGun && !kapali.has(x.gun) && x.adet > r.nbDers).sort((a, b) => b.adet - a.adet)[0];
        if (adayGun) {
          ekle({
            anahtar: 'nobet-tasi:' + o.id,
            ogretmenId: o.id,
            baslik: o.ad + ' — nöbet gününü ' + G[nbGun] + ' (' + r.nbDers + 's) → ' + G[adayGun.gun] + ' (' + adayGun.adet + 's) yap',
            neden: G[nbGun] + ' günü yalnızca ' + r.nbDers + ' ders olduğu için ' + r.nbBosSaat + ' saat boş nöbet oluşuyor; ' +
              G[adayGun.gun] + ' gününe taşınıp yeniden dengelenirse boş nöbet saati düşer.',
            etki: 'Nöbet boşluğu azalır',
            uygula: (st) => {
              const t = st.ogretmenler.find(x => x.id === o.id);
              if (t && st.nobet?.atama?.[o.id]) {
                st.nobet.atama[o.id].gun = adayGun.gun;
                t.nobetGunu = adayGun.gun;
                t.nobetGunSecimi = 'manuel';
              }
            },
          });
        }
      }

      // 5) Nöbette gereksiz ara boşluk varsa profili 'bosluklu' yap veya hedefli düzelt
      if (typeof nbGun === 'number' && o.nobetGunSecimi !== 'bosluklu' && r.nbAraBos >= 2) {
        ekle({
          anahtar: 'nobet-profil:' + o.id,
          ogretmenId: o.id,
          baslik: o.ad + ' — nöbet gününü ' + (r.nbDers <= 4 ? '"En çok dersli gün"' : '"Dengeli"') + ' yapıp ara boşluğu (' + r.nbAraBos + 's) kapat',
          neden: G[nbGun] + ' nöbet gününde dersler arasında ' + r.nbAraBos + ' saat bölünme var; nöbet gününe yük toplanarak tek parça blok yapılabilir.',
          etki: 'Nöbet günü tek parça olur',
          uygula: (st) => {
            const t = st.ogretmenler.find(x => x.id === o.id);
            if (t) t.nobetGunSecimi = 'enCokDersGunu';
          },
        });
      }
    }

    // Her zaman güvenli, hiçbir kısıtı bozmayan genel derin yeniden dengeleme önerisi ekle
    oneriler.push({
      anahtar: 'derin-dengele',
      ogretmenId: null,
      baslik: '⚡ Hiçbir Kısıtı Bozmadan Tüm Programı Derin Yeniden Dengele',
      neden: (ozet.normalBosluklu || ozet.bosGunKacan || ozet.tercihKacan || ozet.nobetAzDers)
        ? 'Öğretmen kısıtlarına dokunmadan farklı başlangıç tohumu ve daha uzun iyileştirme süresiyle daha iyi bir yerleşim arar.'
        : 'Program zaten oldukça temiz; yine de saat tutarlılığı ve nöbet doluluğunu artırmak için yeni bir aday deneyebilirsiniz.',
      etki: 'Tüm okulda ek iyileştirme',
      uygula: () => {},
    });

    return oneriler;
  }

  /** Öneriyi canlı veriye dokunmadan bir kopyada dener ve Önce / Sonra sonucunu döndürür */
  async function oneriDeneAsync(state, oneri, opt) {
    const ayar = Object.assign({ limit: 10, toplamMs: 14000, iyilestirmeMs: 7000, kurmaMs: 2500, deneme: 4 }, opt || {});
    const onceki = Rapor.enKotuProgramlar(state, ayar.limit);
    const seciciOnce = global.Secici?.degerlendir ? Secici.degerlendir(state, state.program) : null;

    const aday = kopya(state, true);
    try {
      if (oneri && typeof oneri.uygula === 'function') oneri.uygula(aday);
    } catch (e) {
      return { ok: false, hatalar: ['Öneri uygulanamadı: ' + (e.message || e)] };
    }
    const dog = Solver.dogrula(aday);
    if (dog.hatalar.length) return { ok: false, hatalar: dog.hatalar };

    const cozOpt = {
      tekCozum: true,
      deneme: ayar.deneme,
      kurmaMs: ayar.kurmaMs,
      iyilestirmeMs: ayar.iyilestirmeMs,
      toplamMs: ayar.toplamMs,
      tercihCarpani: 2,
      onProgress: ayar.onProgress,
    };
    const res = typeof ayar.cozFn === 'function'
      ? await ayar.cozFn(aday, cozOpt)
      : await Solver.cozAsync(aday, cozOpt);
    if (!res || !res.ok || !res.program) {
      return { ok: false, hatalar: (res && res.hatalar && res.hatalar.length) ? res.hatalar : ['Yeni aday program tam kurulamadı. Eski program korundu.'] };
    }
    aday.program = res.program;

    // Aday kopyada derssiz kalan nöbet günü varsa canlı Store'a dokunmadan düzelt
    const G = (aday.ayarlar.gunler || []).length || 5;
    (aday.ogretmenler || []).forEach(o => {
      const a = aday.nobet?.atama?.[o.id];
      if (!a || o.nobetTutmaz || o.nobetGunSecimi === 'manuel') return;
      const dersSay = (d) => (aday.siniflar || []).reduce((t, c) =>
        t + ((aday.program[c.id]?.[d] || []).filter(x => x && (x.ogretmenId === o.id || (x.ekOgretmenIds || []).includes(o.id))).length), 0);
      if (dersSay(a.gun) === 0) {
        const kapali = new Set([].concat(o.kisitlar?.kapaliGunler || [], o.kisitlar?.bosGunIstegi != null ? [o.kisitlar.bosGunIstegi] : []));
        let enGun = -1, enAdet = 0;
        for (let d = 0; d < G; d++) {
          if (kapali.has(d)) continue;
          const n = dersSay(d);
          if (n > enAdet) { enAdet = n; enGun = d; }
        }
        if (enGun >= 0) { a.gun = enGun; o.nobetGunu = enGun; }
      }
    });

    const hatalar = global.Yayin?.denetle ? Yayin.denetle(aday, state.program) : [];
    if (hatalar.length) return { ok: false, hatalar };

    const yeni = Rapor.enKotuProgramlar(aday, ayar.limit);
    const seciciYeni = global.Secici?.degerlendir ? Secici.degerlendir(aday, aday.program) : null;
    return { ok: true, adayState: aday, onceki, yeni, seciciOnce, seciciYeni, oneri };
  }

  /* ================================================================
   *  4) DÖNEM İÇİ MİNİMAL UYARLAMA (Diğer öğretmenleri olabildiğince koru)
   * ================================================================ */

  function _ogrImza(st, oid) {
    const G = (st.ayarlar.gunler || []).length;
    const out = [];
    for (let d = 0; d < G; d++) {
      for (const c of (st.siniflar || [])) {
        (st.program?.[c.id]?.[d] || []).forEach((x, h) => {
          if (x && (x.ogretmenId === oid || (x.ekOgretmenIds || []).includes(oid))) {
            out.push(d + ':' + h + ':' + c.id + ':' + x.dersId);
          }
        });
      }
    }
    return out.sort().join(',');
  }

  function _nobetBosDuzelt(aday) {
    const G = (aday.ayarlar.gunler || []).length || 5;
    (aday.ogretmenler || []).forEach(o => {
      const a = aday.nobet?.atama?.[o.id];
      if (!a || o.nobetTutmaz) return;
      const kapali = new Set([].concat(o.kisitlar?.kapaliGunler || [], (o.kisitlar?.bosGunKesin !== false && typeof o.kisitlar?.bosGunIstegi === 'number') ? [o.kisitlar.bosGunIstegi] : []));
      const yasak = kapali.has(a.gun);
      if (!yasak && o.nobetGunSecimi === 'manuel') return;
      const dersSay = (d) => (aday.siniflar || []).reduce((t, c) =>
        t + ((aday.program[c.id]?.[d] || []).filter(x => x && (x.ogretmenId === o.id || (x.ekOgretmenIds || []).includes(o.id))).length), 0);
      if (yasak || dersSay(a.gun) === 0) {
        let enGun = -1, enAdet = -1;
        for (let d = 0; d < G; d++) {
          if (kapali.has(d)) continue;
          const n = dersSay(d);
          if (n > enAdet) { enAdet = n; enGun = d; }
        }
        if (enGun >= 0) { a.gun = enGun; o.nobetGunu = enGun; }
      }
    });
  }

  /**
   * Dönem içi öğretmen/istek değişikliğini canlı programa dokunmadan 3 aşamalı kilitlemeyle dener:
   *   Aşama 1: Hedef öğretmenlerin girmediği tüm sınıfları kilitle (minimum oynama)
   *   Aşama 2: Yalnız hedef + 1. derece komşu sınıfları serbest bırak
   *   Aşama 3: Tüm okulu serbestçe yeniden dengele
   */
  async function minimalUyarlaAsync(state, hedefOgrIds, mutatorFn, opt) {
    const ayar = Object.assign({ toplamMs: 14000, iyilestirmeMs: 5000, kurmaMs: 2200, deneme: 3, onProgress: null }, opt || {});
    const bildir = ayar.onProgress || function () {};
    const base = JSON.parse(JSON.stringify(state));
    const mevcutKilit = new Set(base.kilitler || []);
    let ekstraHedef = [];
    try {
      if (typeof mutatorFn === 'function') {
        const ret = mutatorFn(base);
        if (Array.isArray(ret)) ekstraHedef = ret;
      }
    } catch (e) {
      return { ok: false, hatalar: ['Değişiklik uygulanamadı: ' + (e.message || e)] };
    }

    const dog = Solver.dogrula(base);
    if (dog.hatalar.length) return { ok: false, hatalar: dog.hatalar };

    const hedefSet = new Set([].concat(hedefOgrIds || [], ekstraHedef).filter(Boolean));

    // Hedef öğretmenlerin ders verdiği sınıflar
    const etkilenenSinif1 = new Set();
    (base.dagitim || []).forEach(a => {
      if (hedefSet.has(a.ogretmenId) || (a.ekOgretmenIds || []).some(id => hedefSet.has(id))) {
        etkilenenSinif1.add(a.sinifId);
      }
    });
    // 1. derece komşu öğretmenler -> sınıfları
    const komsuOgr = new Set(hedefSet);
    (base.dagitim || []).forEach(a => {
      if (etkilenenSinif1.has(a.sinifId)) {
        if (a.ogretmenId) komsuOgr.add(a.ogretmenId);
        (a.ekOgretmenIds || []).forEach(id => komsuOgr.add(id));
      }
    });
    const etkilenenSinif2 = new Set(etkilenenSinif1);
    (base.dagitim || []).forEach(a => {
      if (komsuOgr.has(a.ogretmenId)) etkilenenSinif2.add(a.sinifId);
    });

    // Geçerli kilit oluşturucu (verilen sınıflardaki hücreleri kilitle; dağıtımda değişen/çelişen hücreleri atla)
    const kilitUret = (serbestSinifSet) => {
      if (!base.program) return [];
      const dagMap = new Map((base.dagitim || []).map(a => [a.id, a]));
      const out = [];
      for (const c of (base.siniflar || [])) {
        if (serbestSinifSet.has(c.id)) continue;
        const p = base.program[c.id] || [];
        for (let d = 0; d < p.length; d++) {
          const row = p[d] || [];
          for (let h = 0; h < row.length; h++) {
            const x = row[h];
            if (!x) continue;
            if (hedefSet.has(x.ogretmenId) || (x.ekOgretmenIds || []).some(id => hedefSet.has(id))) continue;
            const dag = x.dagitimId ? dagMap.get(x.dagitimId) : null;
            if (dag && dag.ogretmenId !== x.ogretmenId) continue;
            out.push(c.id + '|' + d + '|' + h);
          }
        }
      }
      return out;
    };

    const asamalar = [];
    if (base.program && etkilenenSinif1.size && etkilenenSinif1.size < (base.siniflar || []).length) {
      asamalar.push({ no: 1, ad: 'Aşama 1 · Yalnız etkilenen ' + etkilenenSinif1.size + ' sınıf serbest (diğerleri kilitli)', kilitler: kilitUret(etkilenenSinif1), sure: Math.round(ayar.toplamMs * 0.45) });
    }
    if (base.program && etkilenenSinif2.size > etkilenenSinif1.size && etkilenenSinif2.size < (base.siniflar || []).length) {
      asamalar.push({ no: 2, ad: 'Aşama 2 · Komşu ' + etkilenenSinif2.size + ' sınıf serbest (dış sınıflar kilitli)', kilitler: kilitUret(etkilenenSinif2), sure: Math.round(ayar.toplamMs * 0.55) });
    }
    asamalar.push({ no: 3, ad: 'Aşama 3 · Tüm okul serbest (en temiz yeniden yerleşim)', kilitler: [], sure: ayar.toplamMs });

    let sonHatalar = [];
    for (const as of asamalar) {
      bildir({ mesaj: as.ad + ' deneniyor...' });
      const aday = JSON.parse(JSON.stringify(base));
      aday.kilitler = as.kilitler;
      if (!as.kilitler.length) aday.program = null;
      const dKont = Solver.dogrula(aday);
      if (dKont.hatalar.length) { sonHatalar = dKont.hatalar; continue; }
      const cozOpt = {
        tekCozum: true,
        deneme: ayar.deneme,
        kurmaMs: ayar.kurmaMs,
        iyilestirmeMs: ayar.iyilestirmeMs,
        toplamMs: as.sure,
        tercihCarpani: 2,
      };
      const res = typeof ayar.cozFn === 'function'
        ? await ayar.cozFn(aday, cozOpt)
        : await Solver.cozAsync(aday, cozOpt);
      if (res && res.ok && res.program) {
        aday.program = res.program;
        // Geçici aşama kilitlerini temizle; kullanıcının eski kilitlerinden yalnızca hâlâ değişmemiş olanları koru
        aday.kilitler = Array.from(mevcutKilit).filter(key => {
          const [c, d, h] = key.split('|');
          const once = state.program?.[c]?.[Number(d)]?.[Number(h)];
          const simdi = aday.program?.[c]?.[Number(d)]?.[Number(h)];
          return once && simdi && JSON.stringify(once) === JSON.stringify(simdi);
        });
        _nobetBosDuzelt(aday);
        const hErr = global.Yayin?.denetle ? Yayin.denetle(aday) : [];
        if (!hErr.length) {
          let degisenOgrSay = 0;
          const ortakOgr = new Set((state.ogretmenler || []).map(o => o.id));
          (aday.ogretmenler || []).forEach(o => {
            if (!ortakOgr.has(o.id) || _ogrImza(state, o.id) !== _ogrImza(aday, o.id)) degisenOgrSay++;
          });
          return { ok: true, adayState: aday, asama: as.no, asamaAciklama: as.ad, degisenOgrSay, hatalar: [] };
        }
        sonHatalar = hErr;
      } else {
        sonHatalar = (res && res.hatalar && res.hatalar.length) ? res.hatalar : ['Bu aşamada tam yerleşim bulunamadı.'];
      }
    }
    return { ok: false, hatalar: sonHatalar.length ? sonHatalar : ['Yeni kısıtlarla geçerli program kurulamadı.'] };
  }

  global.Oneri = { darbogaz, analiz, uygulaGercek, adaylariUret, olc, enKotuOnarimOnerileri, oneriDeneAsync, minimalUyarlaAsync };

})(window);
