'use strict';
/* ==================================================================
 *  VERİ MODELİ ve KALICI SAKLAMA
 * ================================================================== */

(function (global) {

  const GUNLER_5 = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];

  let sayac = 0;
  function uid(p) {
    return (p || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + '_' + (++sayac).toString(36);
  }

  function bosProje() {
    return {
      surum: 1,
      meta: {
        okulAdi: '',
        egitimYili: yilOnerisi(),
        donem: '1. Dönem',
        guncelleme: new Date().toISOString(),
      },
      ayarlar: {
        okulTuru: 'anadolu',
        gunler: GUNLER_5.slice(),
        dersSuresi: 40,
        teneffus: 10, gecisDakika: 0,
        ozelTeneffusler: {},       // ders no -> dk (örn. {'2': 15, '4': 45}; ikilide 'sabah:2', 'ogle:2')
        ilkDersSaati: '08:30',
        minGunlukSaat: 6,
        maxGunlukSaat: 10,
        ogleArasiSonrasi: 5,       // 5. dersten sonra öğle arası (0 = yok)
        ogleArasiDakika: 40,
        ogleBlokKilidi: false,     // blok derslerin öğle arasını bölmesini engelle
        cumaNamazi: { aktif: false, gun: 4, saat: 4 },
        ogretimSekli: 'normal',    // 'normal' | 'ikili'
        ikili: {
          sabahDers: 7, sabahBaslangic: '07:30',
          ogleDers: 7, ogleBaslangic: '12:40',
        },
      },
      dersler: [],
      derslikler: [],
      cizelgeler: [],
      siniflar: [],
      ogretmenler: [],
      dagitim: [],
      program: null,
      kilitler: [],
      nobet: {
        yerler: [],
        gunBasinaKisi: 4,
        atama: {},                 // ogretmenId -> { gun, yerId }
        programaYaz: true,
        otomatikKural: 'enAz',     // 'enAz' | 'enCok'
        maxDersGunu: null,         // nöbet gününde önerilen en çok ders (opsiyonel)
        rotasyon: [],              // aylık / dönemlik nöbet yeri rotasyonu
      },
      wa: {
        sablon: 'Sayın {ad},\n\n{yil} {donem} ders programınız ektedir.\nNöbet günü: {nobet}\n\nİyi çalışmalar dileriz.\n{okul}',
        delayMs: 7000,
        countryCode: '90',
        dosyaGonder: true,
      },
      cikti: {
        tarihGoster: true,
        imzaGoster: true,
        imzalar: [
          { unvan: 'Müdür Yardımcısı', ad: '' },
          { unvan: 'Okul Müdürü', ad: '' },
        ],
      },
      vekalet: [],   // { id, tarih:'YYYY-MM-DD', yokOgretmenId, sebep, atamalar:{ 'sinifId|saat': vekilOgretmenId } }
    };
  }

  function yilOnerisi() {
    const d = new Date();
    const y = d.getFullYear();
    return (d.getMonth() >= 7) ? (y + '-' + (y + 1)) : ((y - 1) + '-' + y);
  }

  /* ---------------- Varsayılan ders listeleri ---------------- */

  const OKUL_TURLERI = [
    { id: 'anadolu', ad: 'Anadolu Lisesi (40 saat)' },
    { id: 'fen', ad: 'Fen Lisesi (40 saat • yoğun lab)' },
    { id: 'sosyal', ad: 'Sosyal Bilimler Lisesi (Hazırlık + 40 saat)' },
    { id: 'mtal', ad: 'Mesleki ve Teknik Anadolu Lisesi (MTAL • atölye + İBE)' },
    { id: 'mesem', ad: 'Mesleki Eğitim Merkezi (MESEM • 1 gün okul)' },
    { id: 'aihl', ad: 'Anadolu İmam Hatip Lisesi (AİHL • 40 saat)' },
    { id: 'guzel_sanatlar', ad: 'Güzel Sanatlar Lisesi (40 saat • bireysel oda)' },
    { id: 'spor', ad: 'Spor Lisesi (40 saat • salon/saha)' },
    { id: 'ozel_cpal', ad: 'Özel Lise / ÇPAL (35–45 saat esnek)' },
  ];

  const DERSLIK_TURLERI = [
    { id: 'normal', ad: 'Genel / Özel Derslik' },
    { id: 'lab', ad: 'Fen Laboratuvarı' },
    { id: 'atolye', ad: 'Meslek Atölyesi' },
    { id: 'bilisim', ad: 'Bilişim Sınıfı' },
    { id: 'spor', ad: 'Spor Salonu / Saha' },
    { id: 'muzik', ad: 'Müzik / Bireysel Çalışma Odası' },
    { id: 'mescit', ad: 'Uygulama Mescidi' },
  ];

  const MEB_SABLONLARI = {
    anadolu: {
      minGunlukSaat: 8, maxGunlukSaat: 8, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [{ ad: 'Spor Salonu', tur: 'spor', kapasite: 40 }, { ad: 'Bilişim Lab', tur: 'bilisim', kapasite: 32 }],
      cizelgeler: [
        { ad: 'Anadolu 9-10. Sınıf (40 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 6], ['İngilizce', 4], ['İkinci Yabancı Dil', 2],
          ['Fizik', 2], ['Kimya', 2], ['Biyoloji', 2], ['Tarih', 2], ['Coğrafya', 2],
          ['Din Kültürü', 2], ['Beden Eğitimi', 2, null, 'Spor Salonu'], ['Görsel Sanatlar / Müzik', 2],
          ['Bilişim Teknolojileri', 2, null, 'Bilişim Lab'], ['Seçmeli Ders', 4], ['Rehberlik', 1],
        ]},
      ],
    },
    fen: {
      minGunlukSaat: 8, maxGunlukSaat: 8, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [
        { ad: 'Fizik Lab', tur: 'lab', kapasite: 30 }, { ad: 'Kimya Lab', tur: 'lab', kapasite: 30 },
        { ad: 'Biyoloji Lab', tur: 'lab', kapasite: 30 }, { ad: 'Spor Salonu', tur: 'spor', kapasite: 40 },
      ],
      cizelgeler: [
        { ad: 'Fen Lisesi 9-10. Sınıf (40 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 6], ['İngilizce', 4], ['İkinci Yabancı Dil', 2],
          ['Fizik', 4, '2,2', 'Fizik Lab'], ['Kimya', 4, '2,2', 'Kimya Lab'], ['Biyoloji', 4, '2,2', 'Biyoloji Lab'],
          ['Tarih', 2], ['Coğrafya', 2], ['Din Kültürü', 2], ['Beden Eğitimi', 2, null, 'Spor Salonu'],
          ['Bilgisayar Bilimi', 2], ['Rehberlik', 1],
        ]},
      ],
    },
    mtal: {
      minGunlukSaat: 8, maxGunlukSaat: 10, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [
        { ad: 'Atölye 1', tur: 'atolye', kapasite: 32 }, { ad: 'Atölye 2', tur: 'atolye', kapasite: 32 },
        { ad: 'Bilişim Atölyesi', tur: 'bilisim', kapasite: 32 },
      ],
      cizelgeler: [
        { ad: 'MTAL 10-11. Sınıf (40 saat • Atölye Bloklu)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 4], ['İngilizce', 2], ['Tarih', 2], ['Din Kültürü', 2],
          ['Beden Eğitimi', 2], ['Atölye Uygulama', 8, '8', 'Atölye 1'], ['Meslek Dersi (Teorik)', 6, '3,3', 'Atölye 2'],
          ['Alan Laboratuvarı', 6, '6', 'Bilişim Atölyesi'], ['Seçmeli Meslek', 2], ['Rehberlik', 1],
        ]},
        { ad: 'MTAL 12. Sınıf (2 Gün Okul • 16 saat + 3 Gün İBE)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['İnkılap Tarihi', 2], ['Din Kültürü', 2],
          ['İngilizce', 2], ['Mesleki Yabancı Dil', 2], ['Seçmeli Ders', 3],
        ]},
      ],
    },
    mesem: {
      minGunlukSaat: 8, maxGunlukSaat: 10, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [{ ad: 'Uygulama Atölyesi', tur: 'atolye', kapasite: 30 }],
      cizelgeler: [
        { ad: 'MESEM 1 Gün Okul (8 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 2], ['Matematik', 2], ['Meslek Dersi', 4, '4', 'Uygulama Atölyesi'],
        ]},
      ],
    },
    aihl: {
      minGunlukSaat: 8, maxGunlukSaat: 8, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      cumaNamazi: { aktif: true, gun: 4, saat: 4 },
      derslikler: [{ ad: 'Uygulama Mescidi', tur: 'mescit', kapasite: 40 }, { ad: 'Spor Salonu', tur: 'spor', kapasite: 40 }],
      cizelgeler: [
        { ad: 'AİHL 9-10. Sınıf (40 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 6], ['İngilizce', 4],
          ['Kur\'an-ı Kerim', 4, '2,2', 'Uygulama Mescidi'], ['Arapça', 4], ['Temel Dini Bilgiler / Siyer', 2],
          ['Fıkıh / Hadis', 2], ['Fizik', 2], ['Kimya', 2], ['Biyoloji', 2],
          ['Tarih', 2], ['Coğrafya', 2], ['Beden Eğitimi', 2, null, 'Spor Salonu'], ['Rehberlik', 1],
        ]},
      ],
    },
    sosyal: {
      minGunlukSaat: 8, maxGunlukSaat: 8, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [{ ad: 'Seminer Salonu', tur: 'normal', kapasite: 35 }],
      cizelgeler: [
        { ad: 'Sosyal Bilimler Hazırlık (40 saat)', dersler: [
          ['İngilizce', 20], ['Türk Dili ve Edebiyatı', 4], ['İkinci Yabancı Dil', 4],
          ['Matematik', 4], ['Bilişim Teknolojileri', 2], ['Beden Eğitimi', 2],
          ['Müzik / Görsel Sanatlar', 2], ['Seminer / Proje', 2, '2', 'Seminer Salonu'],
        ]},
      ],
    },
    guzel_sanatlar: {
      minGunlukSaat: 8, maxGunlukSaat: 8, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [
        { ad: 'Müzik Odası 1', tur: 'muzik', kapasite: 4 }, { ad: 'Müzik Odası 2', tur: 'muzik', kapasite: 4 },
        { ad: 'Resim Atölyesi', tur: 'atolye', kapasite: 20 },
      ],
      cizelgeler: [
        { ad: 'Güzel Sanatlar 9-10. Sınıf (40 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 4], ['İngilizce', 4], ['Tarih', 2], ['Coğrafya', 2],
          ['Din Kültürü', 2], ['Beden Eğitimi', 2], ['Bireysel Çalgı / Piyano', 4, '2,2', 'Müzik Odası 1'],
          ['Atölye / Resim', 8, '4,4', 'Resim Atölyesi'], ['Müzik Teorisi', 4], ['Seçmeli Sanat', 2], ['Rehberlik', 1],
        ]},
      ],
    },
    spor: {
      minGunlukSaat: 8, maxGunlukSaat: 8, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [{ ad: 'Ana Spor Salonu', tur: 'spor', kapasite: 40 }, { ad: 'Açık Saha', tur: 'spor', kapasite: 40 }],
      cizelgeler: [
        { ad: 'Spor Lisesi 9-10. Sınıf (40 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 4], ['İngilizce', 4], ['Tarih', 2], ['Coğrafya', 2],
          ['Din Kültürü', 2], ['Biyoloji / Spor Anatomisi', 4], ['Takım Sporları', 6, '3,3', 'Ana Spor Salonu'],
          ['Bireysel Sporlar / Atletizm', 6, '3,3', 'Açık Saha'], ['Antrenman Bilimi', 4], ['Rehberlik', 1],
        ]},
      ],
    },
    ozel_cpal: {
      minGunlukSaat: 7, maxGunlukSaat: 9, ogleArasiSonrasi: 4, ogleBlokKilidi: true,
      derslikler: [{ ad: 'Fen Lab', tur: 'lab', kapasite: 30 }, { ad: 'Spor Salonu', tur: 'spor', kapasite: 40 }],
      cizelgeler: [
        { ad: 'Özel Lise / ÇPAL (42 saat)', dersler: [
          ['Türk Dili ve Edebiyatı', 5], ['Matematik', 6], ['İngilizce', 6], ['Fizik', 3], ['Kimya', 3],
          ['Biyoloji', 3], ['Tarih', 2], ['Coğrafya', 2], ['Din Kültürü', 2],
          ['Beden Eğitimi', 2, null, 'Spor Salonu'], ['Etüt / Proje', 4], ['Seçmeli Ders', 3], ['Rehberlik', 1],
        ]},
      ],
    },
  };

  /** MEB Norm Yönetmeliği Madde 22'ye göre MTAL atölye grup sayısı */
  function mtalGrupSayisi(sinifSeviye, mevcut) {
    const m = Number(mevcut) || 0;
    if (m <= 0) return 1;
    if (Number(sinifSeviye) >= 11) {
      if (m <= 16) return 1;
      if (m <= 24) return 2;
      if (m <= 32) return 3;
      return 4;
    }
    if (m <= 21) return 1;
    if (m <= 31) return 2;
    if (m <= 40) return 3;
    return 4;
  }

  /** Seçilen lise türüne göre MEB hazır ders, derslik ve çizelge şablonlarını projeye ekler */
  function mebSablonuYukle(st, okulTuru) {
    const tur = MEB_SABLONLARI[okulTuru] ? okulTuru : 'anadolu';
    const sab = MEB_SABLONLARI[tur];
    st.ayarlar.okulTuru = tur;
    if (sab.minGunlukSaat) st.ayarlar.minGunlukSaat = sab.minGunlukSaat;
    if (sab.maxGunlukSaat) st.ayarlar.maxGunlukSaat = sab.maxGunlukSaat;
    if (sab.ogleArasiSonrasi != null) st.ayarlar.ogleArasiSonrasi = sab.ogleArasiSonrasi;
    if (sab.ogleBlokKilidi != null) st.ayarlar.ogleBlokKilidi = sab.ogleBlokKilidi;
    if (sab.cumaNamazi) st.ayarlar.cumaNamazi = Object.assign({}, sab.cumaNamazi);

    const odaBul = (ad, oTur, kap) => {
      if (!ad) return null;
      let r = st.derslikler.find(x => x.ad === ad);
      if (!r) {
        r = { id: uid('drs'), ad, aciklama: '', tur: oTur || 'normal', kapasite: kap || 30 };
        st.derslikler.push(r);
      }
      return r.id;
    };
    (sab.derslikler || []).forEach(r => odaBul(r.ad, r.tur, r.kapasite));

    const dersBul = (ad) => {
      let d = st.dersler.find(x => x.ad === ad);
      if (!d) {
        const kisa = ad.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(w => w[0]).join('').toUpperCase();
        d = { id: uid('ders'), ad, kisa, renk: RENKLER[st.dersler.length % RENKLER.length] };
        st.dersler.push(d);
      }
      return d.id;
    };

    let eklenen = 0;
    (sab.cizelgeler || []).forEach(cz => {
      if (st.cizelgeler.some(x => x.ad === cz.ad)) return;
      st.cizelgeler.push({
        id: uid('cz'),
        ad: cz.ad,
        dersler: cz.dersler.map(([ad, saat, bolunme, odaAd]) => ({
          dersId: dersBul(ad),
          saat,
          bolunme: bolunme || null,
          derslikId: odaAd ? odaBul(odaAd) : null,
        })),
      });
      eklenen++;
    });
    return eklenen;
  }

  const HAZIR_DERSLER = {
    'Ortaokul (5-8)': ['Türkçe', 'Matematik', 'Fen Bilimleri', 'Sosyal Bilgiler', 'T.C. İnkılap Tarihi',
      'İngilizce', 'Din Kültürü ve Ahlak Bilgisi', 'Görsel Sanatlar', 'Müzik', 'Beden Eğitimi ve Spor',
      'Teknoloji ve Tasarım', 'Bilişim Teknolojileri', 'Rehberlik ve Yönlendirme'],
    'Lise (9-12)': ['Türk Dili ve Edebiyatı', 'Matematik', 'Fizik', 'Kimya', 'Biyoloji', 'Tarih',
      'Coğrafya', 'İngilizce', 'Din Kültürü ve Ahlak Bilgisi', 'Felsefe', 'Sağlık Bilgisi',
      'Görsel Sanatlar', 'Müzik', 'Beden Eğitimi ve Spor', 'Rehberlik'],
    'İlkokul (1-4)': ['Türkçe', 'Matematik', 'Hayat Bilgisi', 'Fen Bilimleri', 'Sosyal Bilgiler',
      'İngilizce', 'Din Kültürü ve Ahlak Bilgisi', 'Görsel Sanatlar', 'Müzik', 'Beden Eğitimi ve Oyun',
      'Serbest Etkinlikler', 'Trafik Güvenliği', 'İnsan Hakları, Yurttaşlık ve Demokrasi'],
    'İmam Hatip ek dersleri': ['Kur\'an-ı Kerim', 'Arapça', 'Temel Dini Bilgiler', 'Siyer',
      'Hadis', 'Fıkıh', 'Tefsir', 'Akaid', 'Hitabet ve Mesleki Uygulama'],
    'Meslek Lisesi ortak': ['Mesleki Gelişim Atölyesi', 'Meslek Matematiği', 'Mesleki Yabancı Dil',
      'İşletmelerde Beceri Eğitimi', 'Atölye', 'Meslek Resmi', 'Teknik Resim'],
  };

  const RENKLER = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899',
    '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#06b6d4', '#d946ef',
    '#0ea5e9', '#22c55e', '#eab308', '#a855f7', '#f43f5e', '#64748b'];

  /* ---------------- Durum ---------------- */

  let state = bosProje();
  let dirty = false;
  const dinleyiciler = [];
  const gecmis = [];
  const ileri = [];
  const GECMIS_LIMIT = 30;

  function gecmisTemizle() { gecmis.length = 0; ileri.length = 0; }
  function geriAlabilirMi() { return gecmis.length > 0; }
  function yineleyebilirMi() { return ileri.length > 0; }

  function get() { return state; }

  function set(yeni) {
    const proje = normalize(yeni);
    gecmisTemizle();
    state = proje;
    otoKaydetGecikmeli();
    dirty = true;
    bildir();
  }

  function guncelle(fn) {
    gecmis.push(JSON.stringify(state));
    if (gecmis.length > GECMIS_LIMIT) gecmis.shift();
    ileri.length = 0;
    const oncekiSubeler = state.siniflar.map(c=>c.id);
    const oncekiKadro = state.ogretmenler.map(o=>o.id);
    const oncekiDersler = state.dersler.map(d=>d.id);
    const oncekiDerslikler = state.derslikler.map(d=>d.id);
    fn(state);
    const subeler = new Set(state.siniflar.map(c=>c.id)), kadro = new Set(state.ogretmenler.map(o=>o.id));
    const derslerSet = new Set(state.dersler.map(d=>d.id)), derslikSet = new Set(state.derslikler.map(d=>d.id));
    if (oncekiSubeler.some(id=>!subeler.has(id)) || oncekiKadro.some(id=>!kadro.has(id))) {
      if (state.program) {
        for (const id of Object.keys(state.program)) if (!subeler.has(id)) delete state.program[id];
      }
      state.kilitler=state.kilitler.filter(key=>subeler.has(key.split('|')[0]));
      state.dagitim=(state.dagitim||[]).filter(a=>subeler.has(a.sinifId) && (!a.ogretmenId || kadro.has(a.ogretmenId)));
      (state.siniflar||[]).forEach(c=>{ if (c.rehberOgretmenId && !kadro.has(c.rehberOgretmenId)) c.rehberOgretmenId = null; });
      for (const id of Object.keys(state.nobet.atama||{})) if (!kadro.has(id)) delete state.nobet.atama[id];
      for (const gun of state.vekalet||[]) {
        gun.yoklar=(gun.yoklar||[]).filter(id=>kadro.has(id));
        for (const [anahtar,oid] of Object.entries(gun.atamalar||{})) {
          if (!kadro.has(oid) || !subeler.has(anahtar.split('|')[0])) delete gun.atamalar[anahtar];
        }
      }
    }
    if (oncekiDersler.some(id=>!derslerSet.has(id))) {
      (state.cizelgeler||[]).forEach(z=>{ z.dersler=(z.dersler||[]).filter(d=>derslerSet.has(d.dersId)); });
    }
    if (oncekiDerslikler.some(id=>!derslikSet.has(id))) {
      (state.dagitim||[]).forEach(a=>{ if (a.derslikId && !derslikSet.has(a.derslikId)) a.derslikId = null; });
      (state.cizelgeler||[]).forEach(z=>{ (z.dersler||[]).forEach(d=>{ if (d.derslikId && !derslikSet.has(d.derslikId)) d.derslikId = null; }); });
    }
    state.meta.guncelleme = new Date().toISOString();
    dirty = true;
    bildir();
    otoKaydetGecikmeli();
  }

  function geriAl() {
    if (!gecmis.length) return false;
    ileri.push(JSON.stringify(state));
    state = normalize(JSON.parse(gecmis.pop()));
    dirty = true;
    bildir();
    otoKaydetGecikmeli();
    return true;
  }

  function yinele() {
    if (!ileri.length) return false;
    gecmis.push(JSON.stringify(state));
    state = normalize(JSON.parse(ileri.pop()));
    dirty = true;
    bildir();
    otoKaydetGecikmeli();
    return true;
  }

  function bildir() { dinleyiciler.forEach(f => { try { f(state); } catch (e) { console.error(e); } }); }
  function abone(fn) { dinleyiciler.push(fn); return () => { const i = dinleyiciler.indexOf(fn); if (i >= 0) dinleyiciler.splice(i, 1); }; }


  const kayitDinleyen = new Set();
  let otoTimer = null, revizyon = 0, bekliyor = false;
  let kayitMesaj = 'Henüz değişiklik yok', suren = null;
  function kayitAbone(fn) {
    kayitDinleyen.add(fn);
    return () => kayitDinleyen.delete(fn);
  }
  function kayitDurum() { return kayitMesaj; }
  function durum(metin, hatali = false) {
    kayitMesaj = metin;
    for (const fn of kayitDinleyen) { try { fn(metin, hatali); } catch (e) { console.error(e); } }
  }
  function otoKaydetGecikmeli() {
    revizyon++;
    bekliyor = true;
    durum('Kayıt bekliyor');
    clearTimeout(otoTimer);
    otoTimer = setTimeout(bekleyenKaydet, 900);
  }
  async function yaz() {
    while (bekliyor) {
      const no = revizyon;
      const kopya = JSON.parse(JSON.stringify(state));
      durum('Kaydediliyor…');
      let r;
      try { r = await window.api.project.autosave(kopya); }
      catch (e) { r = {ok:false, error:e.message}; }
      if (!r || !r.ok) {
        const error = r?.error || 'Disk yanıt vermedi.';
        durum('Kaydedilemedi. ' + error, true);
        return {ok:false, error};
      }
      if (no === revizyon) {
        bekliyor = false;
        durum('Otomatik kaydedildi · ' + new Date().toLocaleTimeString('tr-TR'));
      }
    }
    return {ok:true};
  }
  function bekleyenKaydet() {
    clearTimeout(otoTimer);
    if (!suren) suren = yaz().finally(() => { suren = null; });
    return suren;
  }
  const IDARI_GOREVLER = Object.freeze(['Müdür', 'Müdür Yardımcısı', 'Müdür Başyardımcısı', 'İdareci']);

  function projeOku(d) {
    const nesne = x => x && typeof x === 'object' && !Array.isArray(x);
    const hata = alan => { throw new Error('Proje yapısı geçersiz. Alan: ' + alan); };
    if (!nesne(d) || (d.surum != null && d.surum !== 1) || !['siniflar','ogretmenler','dersler','dagitim'].some(k => k in d)) hata('sürüm veya içerik');
    for (const k of ['ayarlar','meta','nobet','wa','cikti','program']) if (d[k]!=null && !nesne(d[k])) hata(k);
    const kodlar={};
    for (const k of ['dersler','derslikler','cizelgeler','siniflar','ogretmenler','dagitim','kilitler','vekalet']) {
      if (k in d && !Array.isArray(d[k])) hata(k);
      const ids=kodlar[k]=new Set();
      for (const x of d[k] || []) {
        if (k==='kilitler') { if (typeof x!=='string') hata(k); continue; }
        if (!nesne(x)) hata(k);
        if (k==='vekalet') {
          if (typeof x.tarih!=='string' || !Array.isArray(x.yoklar) || !nesne(x.atamalar)) hata(k);
          continue;
        }
        if (!x.id || ids.has(x.id)) hata(k + ' kodu');
        if (k!=='dagitim' && typeof x.ad!=='string') hata(k + ' adı');
        ids.add(x.id);
      }
    }
    for (const a of d.dagitim || []) {
      if (!kodlar.siniflar.has(a.sinifId) || !kodlar.dersler.has(a.dersId) ||
         (a.ogretmenId && !kodlar.ogretmenler.has(a.ogretmenId)) ||
         (a.derslikId && !kodlar.derslikler.has(a.derslikId)) ||
         !Number.isInteger(a.haftalikSaat) || a.haftalikSaat<0) hata('dağıtım ' + a.id);
    }
    for (const o of d.ogretmenler || []) {
      if (o.rol != null && !['ogretmen','idareci'].includes(o.rol)) hata('personel rolü');
      if (o.gorev != null && o.gorev !== '' && (o.rol !== 'idareci' || !IDARI_GOREVLER.includes(o.gorev))) hata('idari görev');
      if (o.kisitlar != null && !nesne(o.kisitlar)) hata('öğretmen kısıtları');
      if (Array.isArray(o.kisitlar?.kapaliSaatler) && !o.kisitlar.kapaliSaatler.every(x=>Array.isArray(x) && x.length===2 && x.every(Number.isInteger))) hata('kapalı saatler');
      for (const k of ['kapaliGunler','kapaliSaatler']) if (o.kisitlar?.[k]!=null && !Array.isArray(o.kisitlar[k])) hata(k);
    }
    for (const c of d.cizelgeler||[]) if (!Array.isArray(c.dersler) || !c.dersler.every(nesne)) hata('çizelge');
    for (const days of Object.values(d.program || {})) {
      if (!Array.isArray(days) || !days.every(day => Array.isArray(day) && day.every(x => !x || nesne(x)))) hata('program');
    }
    const okul = normalize(d);
    const a = okul.ayarlar;
    if (!Array.isArray(a.gunler) || !a.gunler.length || a.gunler.length>7 || !a.gunler.every(x=>typeof x==='string')) hata('günler');
    for (const [v,alt,ust] of [[a.dersSuresi,20,60],[a.teneffus,0,30],[a.minGunlukSaat,1,12],[a.maxGunlukSaat,a.minGunlukSaat,12],[a.ikili.sabahDers,1,12],[a.ikili.ogleDers,1,12]]) {
      if (!Number.isInteger(v) || v<alt || v>ust) hata('zil çizelgesi');
    }
    if (a.ozelTeneffusler != null) {
      if (!nesne(a.ozelTeneffusler)) hata('özel teneffüsler');
      for (const v of Object.values(a.ozelTeneffusler)) {
        if (!Number.isInteger(v) || v < 0 || v > 180) hata('özel teneffüs süresi');
      }
    }
    if (!Number.isInteger(a.gecisDakika??0)||(a.gecisDakika??0)<0||(a.gecisDakika??0)>120) hata('geçiş süresi');
    if (![a.ilkDersSaati,a.ikili.sabahBaslangic,a.ikili.ogleBaslangic].every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) hata('ders başlangıcı');
    if (okul.yayin!=null) {
      if(!nesne(okul.yayin)||!Number.isSafeInteger(okul.yayin.no)||okul.yayin.no<1)hata('onay');
      for (const k of ['onay','dagitilan']) if(okul.yayin[k]!=null) {
        const copy=okul.yayin[k];
        if(!nesne(copy)||copy.yayin!=null||!nesne(copy.program)||!nesne(copy.nobet)||!nesne(copy.meta)||!nesne(copy.ayarlar)||!Array.isArray(copy.ogretmenler)||!Array.isArray(copy.siniflar))hata('onay içeriği');
        projeOku(copy);
      }
    }
    if (!Array.isArray(okul.nobet.yerler) || !nesne(okul.nobet.atama)) hata('nöbet');
    return okul;
  }

  function normalize(d) {
    const b = bosProje();
    const s = Object.assign({}, b, d || {});
    s.meta = Object.assign({}, b.meta, d && d.meta);
    s.ayarlar = Object.assign({}, b.ayarlar, d && d.ayarlar);
    s.ayarlar.ozelTeneffusler = Object.assign({}, d && d.ayarlar && d.ayarlar.ozelTeneffusler);
    s.ayarlar.ikili = Object.assign({}, b.ayarlar.ikili, d && d.ayarlar && d.ayarlar.ikili);
    s.ayarlar.cumaNamazi = Object.assign({}, b.ayarlar.cumaNamazi, d && d.ayarlar && d.ayarlar.cumaNamazi);
    s.nobet = Object.assign({}, b.nobet, d && d.nobet);
    if (!Array.isArray(s.nobet.rotasyon)) s.nobet.rotasyon = [];
    s.wa = Object.assign({}, b.wa, d && d.wa);
    s.cikti = Object.assign({}, b.cikti, d && d.cikti);
    if (!Array.isArray(s.cikti.imzalar) || !s.cikti.imzalar.length) s.cikti.imzalar = b.cikti.imzalar;
    ['dersler', 'derslikler', 'cizelgeler', 'siniflar', 'ogretmenler', 'dagitim', 'kilitler', 'vekalet'].forEach(k => {
      if (!Array.isArray(s[k])) s[k] = [];
    });
    s.derslikler.forEach(r => {
      if (!r.tur) r.tur = 'normal';
      if (r.kapasite === undefined) r.kapasite = null;
    });
    s.dagitim.forEach(a => {
      if (!Array.isArray(a.ekOgretmenIds)) a.ekOgretmenIds = [];
    });
    s.cizelgeler.forEach(c => { if (!Array.isArray(c.dersler)) c.dersler = []; });
    s.ogretmenler.forEach(o => {
      o.rol = o.rol || 'ogretmen';
      o.gorev = o.rol === 'idareci' ? (o.gorev || 'İdareci') : '';
      o.kisitlar = Object.assign({ kapaliGunler: [], kapaliSaatler: [], tercih: 'yok',
        bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null,
        yasalKoruma: false, yasalGerekce: '', sutIzni: null }, o.kisitlar || {});
      o.nobetMuafiyet = Object.assign({ neden: '', bitisTarihi: '' }, o.nobetMuafiyet || {});
      if (typeof o.koordinatorlukSaat !== 'number') o.koordinatorlukSaat = Number(o.koordinatorlukSaat) || 0;
      if (typeof o.oncelik !== 'number') o.oncelik = 3;
      if (o.maasKarsiligi === undefined) o.maasKarsiligi = null;
      if (o.telefon === undefined) o.telefon = '';
    });
    return s;
  }

  /* ---------------- Kayıt / yükleme ---------------- */

  async function otoYukle() {
    const res = await window.api.project.loadAutosave();
    if (!res.ok) { durum(res.error || "Otomatik kayıt okunamadı",true); return false; }
    if (res.ok && res.data) {
      try {
        state = projeOku(res.data);
        gecmisTemizle(); bildir(); durum('Otomatik kayıt açıldı'); return true;
      } catch (e) { durum(e.message, true); if (global.UI?.bildir) global.UI.bildir(e.message,'hata'); }
    }
    return false;
  }

  async function kaydetFarkli() {
    const ad = (state.meta.okulAdi || 'ders-programi').replace(/[\\/:*?"<>|]/g, '-') + '-' + state.meta.egitimYili;
    const once=revizyon;
    const res = await window.api.project.saveAs(state, ad);
    if (res.ok && revizyon===once) dirty = false;
    return res;
  }

  async function ac(yedekten = false) {
    const res = await window.api.project.open(yedekten);
    if (res.ok) {
      let proje;
      try { proje = projeOku(res.data); }
      catch(e) { return {ok:false, error:e.message}; }
      const sonuc = await bekleyenKaydet();
      if (!sonuc.ok) return sonuc;
      if (yedekten || dirty || state.ogretmenler.length || state.siniflar.length) {
        const once = revizyon;
        const yedek = await yedekle();
        if (!yedek.ok) return yedek;
        if (once !== revizyon) return {ok:false,error:'Proje değişti. Tekrar deneyin.'};
      }
      gecmisTemizle(); state = proje; dirty = false; bildir(); otoKaydetGecikmeli();
    }
    return res;
  }

  async function yedekle() { return window.api.project.backup(state); }

  /* ---------------- Yardımcı sorgular ---------------- */

  function ders(id) { return state.dersler.find(d => d.id === id); }
  function sinif(id) { return state.siniflar.find(s => s.id === id); }
  function ogretmen(id) { return state.ogretmenler.find(o => o.id === id); }
  function derslik(id) { return state.derslikler.find(d => d.id === id); }
  function dersAdi(id) { const d = ders(id); return d ? d.ad : '—'; }
  function dersKisa(id) { const d = ders(id); return d ? (d.kisa || d.ad) : '—'; }
  function ogretmenAdi(id) { const o = ogretmen(id); return o ? o.ad : '—'; }
  function sinifAdi(id) { const s = sinif(id); return s ? s.ad : '—'; }

  function cizelge(id) { return state.cizelgeler.find(c => c.id === id); }
  function cizelgeToplam(c) {
    return (c && c.dersler || []).reduce((t, r) => t + (Number(r.saat) || 0), 0);
  }

  function rehberlikDersiMi(d) {
    const ad = String(d?.ad || '').trim().toLocaleLowerCase('tr');
    return ad === 'rehberlik' || ad.startsWith('rehberlik ');
  }

  /** Sınıf rehber öğretmenini o sınıfın haftalık 1 saatlik Rehberlik dersiyle eşler */
  function rehberOgretmenEsitle(st, sinifId, eksikseEkle = false) {
    const hedefler = sinifId ? st.siniflar.filter(c => c.id === sinifId) : (st.siniflar || []);
    let rehberDers = (st.dersler || []).find(rehberlikDersiMi);
    let guncellenen = 0;
    hedefler.forEach(c => {
      if (!c.rehberOgretmenId) return;
      let satir = (st.dagitim || []).find(a => a.sinifId === c.id && rehberlikDersiMi((st.dersler || []).find(d => d.id === a.dersId)));
      if (!satir && eksikseEkle) {
        if (!rehberDers) {
          rehberDers = { id: uid('ders'), ad: 'Rehberlik', kisa: 'REH', renk: RENKLER[st.dersler.length % RENKLER.length] };
          st.dersler.push(rehberDers);
        }
        satir = { id: uid('dag'), sinifId: c.id, dersId: rehberDers.id, ogretmenId: c.rehberOgretmenId, haftalikSaat: 1, derslikId: null, bolunme: null, ekOgretmenIds: [] };
        st.dagitim.push(satir);
        guncellenen++;
      } else if (satir && satir.ogretmenId !== c.rehberOgretmenId) {
        satir.ogretmenId = c.rehberOgretmenId;
        guncellenen++;
      }
    });
    return guncellenen;
  }

  /** Bir çizelgeyi sınıfa uygular. Mevcut öğretmen atamaları ve rehber öğretmen eşleşmesi korunur. */
  function cizelgeUygula(st, sinifId, cizelgeId) {
    const c = st.cizelgeler.find(x => x.id === cizelgeId);
    if (!c) return 0;
    const sf = st.siniflar.find(x => x.id === sinifId);
    const eski = st.dagitim.filter(a => a.sinifId === sinifId);
    const ogrHarita = {};
    eski.forEach(a => { ogrHarita[a.dersId] = a.ogretmenId; });
    st.dagitim = st.dagitim.filter(a => a.sinifId !== sinifId);
    let n = 0;
    (c.dersler || []).forEach(r => {
      if (!r.dersId || !(Number(r.saat) > 0)) return;
      const dersObj = (st.dersler || []).find(d => d.id === r.dersId);
      const ogrId = (sf && sf.rehberOgretmenId && rehberlikDersiMi(dersObj))
        ? sf.rehberOgretmenId
        : (ogrHarita[r.dersId] || '');
      st.dagitim.push({
        id: uid('dag'), sinifId, dersId: r.dersId,
        ogretmenId: ogrId,
        haftalikSaat: Number(r.saat), derslikId: r.derslikId || null, bolunme: r.bolunme || null,
        ekOgretmenIds: [],
      });
      n++;
    });
    if (sf) sf.cizelgeId = cizelgeId;
    return n;
  }

  /** Bir öğretmenin kısıtlarıyla haftada en fazla kaç saat ders alabileceği */
  function ogretmenKapasitesi(st, o) {
    const G = (st.ayarlar.gunler || []).length || 5;
    const k = o.kisitlar || {};
    const kapali = new Set(k.kapaliGunler || []);
    if (Number.isInteger(k.bosGunIstegi) && k.bosGunKesin !== false) kapali.add(k.bosGunIstegi);
    const a=st.ayarlar;
    const ikili=a.ogretimSekli==='ikili';
    const saatler = ikili ? Math.min(a.ikili.sabahDers,a.maxGunlukSaat)+Math.min(a.ikili.ogleDers,a.maxGunlukSaat) : a.maxGunlukSaat;
    const saatListesi=ikili ? ['sabah','ogle'].flatMap(grup=>saatCetveli(grup,st).slice(0,a.maxGunlukSaat).map(z=>({...z,grup}))) : [];
    const dakika=z=>Number(z.slice(0,2))*60+Number(z.slice(3));
    saatListesi.sort((x,y)=>x.bas.localeCompare(y.bas));
    let toplam=0;
    for (let g=0;g<G;g++) {
      if (kapali.has(g)) continue;
      const yasak = new Set((k.kapaliSaatler||[]).filter(([gun,h])=>gun===g && h>=0 && h<saatler).map(x=>x[1]));
      let uygun=saatler-yasak.size;
      if (ikili) {
        // En uzun geçerli ders dizisini bul. Geçiş süresini sadece grup değişince ekle.
        const zaman=saatListesi.filter(z=>!yasak.has(z.no-1));
        const uzunluk=[];
        zaman.forEach((z,i)=>{
          let once=0;
          for (let j=0;j<i;j++) {
            const t=zaman[j];
            const ara=t.grup===z.grup ? 0 : Number(a.gecisDakika||0);
            if (dakika(t.bit)+ara<=dakika(z.bas)) once=Math.max(once,uzunluk[j]);
          }
          uzunluk.push(once+1);
        });
        uygun=Math.max(0,...uzunluk);
      }
      toplam+=Math.min(uygun,k.maxGunlukSaat||saatler);
    }
    return toplam;
  }

  // Gerçek saat aralıkları. Aynı sıra numarası farklı gruplarda farklı zamanları gösterir.
  function ogretmenSaatleri(st,id) {
    const ikili = st.ayarlar.ogretimSekli==='ikili';
    const gruplar = ikili ? ['sabah','ogle'] : ['sabah'];
    const satirlar=[];
    for (const grup of gruplar) {
      const tablo = saatCetveli(grup,st).map((z,saat)=>({...z,saat,grup,gunler:st.ayarlar.gunler.map(()=>null)}));
      let son = -1;
      for (const c of st.siniflar) {
        if (ikili && (c.grup||'sabah')!==grup) continue;
        (st.program?.[c.id]||[]).forEach((gun,g)=>gun.forEach((x,h)=>{
          if (x && (x.ogretmenId===id || (x.ekOgretmenIds||[]).includes(id)) && tablo[h]) {
            tablo[h].gunler[g]={...x,sinifId:c.id};
            son=Math.max(son,h);
          }
        }));
      }
      if (son>=0) satirlar.push(...tablo.slice(0,son+1));
    }
    return satirlar.sort((a,b)=>a.bas.localeCompare(b.bas));
  }

  function vekaletGunu(st, gunIndex, yokIdListe, mevcutAtamalar) {
    const yok = new Set(yokIdListe || []);
    const atama = mevcutAtamalar || {};
    if (gunIndex == null || gunIndex < 0 || gunIndex >= st.ayarlar.gunler.length || !st.program) return {dersler:[],uyari:'Program yok'};
    const dk = z=>Number(z.slice(0,2))*60+Number(z.slice(3));
    const gorev=new Map(), dersler=[];
    const ekle=(id,aralik)=>{
      if (!gorev.has(id)) gorev.set(id,[]);
      gorev.get(id).push(aralik);
    };
    for (const c of st.siniflar) {
      const grup=st.ayarlar.ogretimSekli==='ikili' ? c.grup||'sabah' : 'sabah';
      const cetvel=saatCetveli(grup,st);
      (st.program[c.id]?.[gunIndex] || []).forEach((x,h)=>{
        if (!x || !x.ogretmenId || !cetvel[h]) return;
        const z=cetvel[h], saat={grup,bas:dk(z.bas),bit:dk(z.bit)};
        if (!yok.has(x.ogretmenId)) { ekle(x.ogretmenId,saat); return; }
        const anahtar=c.id+'|'+h;
        dersler.push({anahtar,sinifId:c.id,sinifAd:c.ad,saat:h,bas:z.bas,bit:z.bit,aralik:saat,
          dersId:x.dersId,dersAd:dersAdi(x.dersId),yokOgretmenId:x.ogretmenId,
          yokOgretmenAd:ogretmenAdi(x.ogretmenId),secili:''});
      });
    }
    dersler.sort((a,b)=>a.bas.localeCompare(b.bas)||a.sinifAd.localeCompare(b.sinifAd,'tr'));
    const uygun=(o,d)=>{
      const k=o.kisitlar||{};
      if (yok.has(o.id) || (k.kapaliGunler||[]).includes(gunIndex) ||
        (k.bosGunKesin!==false && k.bosGunIstegi===gunIndex) ||
        (k.kapaliSaatler||[]).some(([g,h])=>g===gunIndex && h===d.saat)) return false;
      let yuk=0;
      for (const t of gorev.get(o.id)||[]) {
        if (t.anahtar===d.anahtar) continue;
        const ara=t.grup===d.aralik.grup ? 0 : Number(st.ayarlar.gecisDakika||0);
        if (t.bas < d.aralik.bit+ara && d.aralik.bas < t.bit+ara) return false;
        yuk++;
      }
      return yuk < (k.maxGunlukSaat||(st.ayarlar.ogretimSekli==='ikili' ? Infinity : st.ayarlar.maxGunlukSaat));
    };
    for (const d of dersler) {
      const o=st.ogretmenler.find(o=>o.id===atama[d.anahtar]);
      if (o && uygun(o,d)) {
        d.secili=o.id;
        ekle(o.id,{...d.aralik,anahtar:d.anahtar});
      }
    }
    const norm=s=>String(s||'').trim().toLocaleLowerCase('tr');
    const adaylar=st.ogretmenler.filter(o=>!yok.has(o.id)).map(o=>{
      const gorevler=gorev.get(o.id)||[], vekalet=gorevler.filter(t=>t.anahtar).length;
      return {id:o.id,ad:o.ad,brans:o.brans||'',gunlukDers:gorevler.length-vekalet,vekalet,
        okuldaMi:gorevler.length>vekalet,o};
    });
    for (const d of dersler) {
      const ad=norm(st.dersler.find(x=>x.id===d.dersId)?.brans||st.ayarlar.bransEslesme?.[d.dersAd]||d.dersAd);
      d.adaylar=adaylar.filter(a=>uygun(a.o,d)).map(({o,...a})=>({...a,bransUyar:!!a.brans && norm(a.brans)===ad}))
        .sort((a,b)=>b.bransUyar-a.bransUyar||b.okuldaMi-a.okuldaMi||a.vekalet-b.vekalet||a.gunlukDers-b.gunlukDers||a.ad.localeCompare(b.ad,'tr'));
    }
    return {dersler,uyari:null};
  }

  /** Tahmini ek ders. Dağıtım ve varsayımlardan hesaplanır. Fiilî ödeme kaydı değildir. */
  function puantaj(st, secenek) {
    const se = Object.assign({ nobetSaati: 3, hazirlikDahil: true, hafta: 4 }, secenek || {});
    const G = (st.ayarlar.gunler || []).length || 5;
    const satirlar = (st.ogretmenler || []).map(o => {
      const yuk = (st.dagitim || []).filter(a => a.ogretmenId === o.id || (a.ekOgretmenIds || []).includes(o.id))
        .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      const karsilik = (typeof o.maasKarsiligi === 'number' && o.maasKarsiligi >= 0) ? o.maasKarsiligi : 15;
      const aylikKarsiligi = Math.min(yuk, karsilik);
      const ders = Math.max(0, yuk - karsilik);
      const nobetVar = !o.nobetTutmaz && !!(st.nobet && st.nobet.atama && st.nobet.atama[o.id]);
      const nobet = nobetVar ? se.nobetSaati : 0;
      const hazirlik = se.hazirlikDahil ? Math.min(3, Math.floor(yuk / 3)) : 0;
      const koordinatorluk = Math.max(0, Number(o.koordinatorlukSaat) || 0);
      // Programda fiilen kaç gün okulda
      let gunSayisi = 0;
      if (st.program) {
        const gorulen = {};
        (st.siniflar || []).forEach(c => {
          const p = st.program[c.id]; if (!p) return;
          for (let d = 0; d < G; d++) (p[d] || []).forEach(x => {
            if (x && (x.ogretmenId === o.id || (x.ekOgretmenIds || []).includes(o.id))) gorulen[d] = 1;
          });
        });
        gunSayisi = Object.keys(gorulen).length;
      }
      const haftalikEk = ders + nobet + hazirlik + koordinatorluk;
      return {
        id: o.id, ad: o.ad, brans: o.brans || '',
        yuk, karsilik, aylikKarsiligi, ders, nobet, hazirlik, koordinatorluk,
        gunSayisi, haftalikEk, aylikEk: haftalikEk * se.hafta,
      };
    }).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const toplam = satirlar.reduce((t, r) => ({
      yuk: t.yuk + r.yuk, aylikKarsiligi: t.aylikKarsiligi + r.aylikKarsiligi,
      ders: t.ders + r.ders, nobet: t.nobet + r.nobet, hazirlik: t.hazirlik + r.hazirlik,
      koordinatorluk: t.koordinatorluk + r.koordinatorluk,
      haftalikEk: t.haftalikEk + r.haftalikEk, aylikEk: t.aylikEk + r.aylikEk,
    }), { yuk: 0, aylikKarsiligi: 0, ders: 0, nobet: 0, hazirlik: 0, koordinatorluk: 0, haftalikEk: 0, aylikEk: 0 });
    return { satirlar, toplam, secenek: se };
  }

  /** Branş adıyla ders adını eşleştirip boş öğretmen alanlarını doldurur.
   *  Yükü dengeler ve kimseyi kapasitesinin üstüne çıkarmaz. */
  function ogretmenleriOtomatikAta(st, sadeceBoslar) {
    const norm = (x) => String(x || '').toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
    const yuk = {}, kapasite = {};
    st.ogretmenler.forEach(o => { yuk[o.id] = 0; kapasite[o.id] = ogretmenKapasitesi(st, o); });
    if (sadeceBoslar===false) st.dagitim.forEach(a=>{a.ogretmenId=null;});
    st.dagitim.forEach(a => { if (a.ogretmenId && yuk[a.ogretmenId] != null) yuk[a.ogretmenId] += Number(a.haftalikSaat) || 0; });

    let atanan = 0, atanamayan = [], asiriYuk = [];
    st.dagitim.forEach(a => {
      if (sadeceBoslar !== false && a.ogretmenId) return;
      const ders = st.dersler.find(d => d.id === a.dersId) || {};
      const saat = Number(a.haftalikSaat) || 0;
      // Rehberlik dersi: sınıfın tanımlı rehber öğretmenine doğrudan ata
      if (rehberlikDersiMi(ders)) {
        const sinifObj = st.siniflar.find(c => c.id === a.sinifId);
        const rehberOgr = sinifObj && sinifObj.rehberOgretmenId
          ? st.ogretmenler.find(o => o.id === sinifObj.rehberOgretmenId) : null;
        if (rehberOgr && (yuk[rehberOgr.id] || 0) + saat <= (kapasite[rehberOgr.id] || 0)) {
          a.ogretmenId = rehberOgr.id;
          yuk[rehberOgr.id] = (yuk[rehberOgr.id] || 0) + saat;
          atanan++;
          return;
        }
      }
      const dAd = norm(ders.brans || st.ayarlar.bransEslesme?.[ders.ad] || ders.ad);
      if (!dAd) return;
      const adaylar = st.ogretmenler.filter(o => {
        const b = norm(o.brans);
        if (!b) return false;
        return b === dAd;
      });
      if (!adaylar.length) {
        const ad = (st.dersler.find(d => d.id === a.dersId) || {}).ad;
        if (ad && atanamayan.indexOf(ad) < 0) atanamayan.push(ad);
        return;
      }
      // Önce kapasitesi yeten adaylar, onların içinde en az yüklü olan
      const sigan = adaylar.filter(x => (yuk[x.id] || 0) + saat <= (kapasite[x.id] || 0) && !global.Solver?.blokSorunu?.(st,a,x));
      if (!sigan.length) {
        for(const o of adaylar) if (!asiriYuk.includes(o.ad)) asiriYuk.push(o.ad);
        if (!atanamayan.includes(ders.ad)) atanamayan.push(ders.ad);
        return;
      }
      const havuz = sigan;
      // Önce 15 saatin altındaki öğretmenleri tamamla. İdarecinin yüküne tavan koyma.
      const oncelik = o => o.rol !== 'idareci' && yuk[o.id] < 15 ? 0 : 1;
      havuz.sort((x, y) => oncelik(x) - oncelik(y) || yuk[x.id] - yuk[y.id]);
      const sec = havuz[0];
      a.ogretmenId = sec.id;
      yuk[sec.id] += saat;
      atanan++;

    });
    return { atanan, atanamayan, asiriYuk };
  }

  function ogretmenYuku(ogretmenId) {
    return state.dagitim.filter(a => a.ogretmenId === ogretmenId || (a.ekOgretmenIds || []).includes(ogretmenId))
      .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
  }
  function sinifYuku(sinifId) {
    return state.dagitim.filter(a => a.sinifId === sinifId)
      .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
  }

  /** Belirli bir dersin hemen sonrasındaki teneffüs / öğle arası süresi (dk) */
  function teneffusDakika(a, grup, dersNo) {
    const map = a.ozelTeneffusler || {};
    const ozel = a.ogretimSekli === 'ikili'
      ? (map[grup + ':' + dersNo] ?? map[String(dersNo)])
      : map[String(dersNo)];
    if (ozel != null && ozel !== '' && Number.isFinite(Number(ozel))) return Number(ozel);
    if (a.ogretimSekli !== 'ikili' && a.ogleArasiSonrasi && dersNo === a.ogleArasiSonrasi) {
      return Number(a.ogleArasiDakika ?? a.teneffus ?? 10);
    }
    return Number(a.teneffus ?? 10);
  }

  /** Ders saatlerinin başlangıç-bitiş zamanları */
  function saatCetveli(grup, st = state) {
    const a = st.ayarlar;
    let bas, adet;
    const g = a.ogretimSekli === 'ikili' ? (grup === 'ogle' ? 'ogle' : 'sabah') : 'normal';
    if (a.ogretimSekli === 'ikili') {
      if (g === 'ogle') { bas = a.ikili.ogleBaslangic; adet = a.ikili.ogleDers; }
      else { bas = a.ikili.sabahBaslangic; adet = a.ikili.sabahDers; }
    } else {
      bas = a.ilkDersSaati;
      adet = a.maxGunlukSaat;
    }
    const [hh, mm] = String(bas || '08:30').split(':').map(Number);
    let t = (Number.isFinite(hh) ? hh : 8) * 60 + (mm || 0);
    const map = a.ozelTeneffusler || {};
    const out = [];
    for (let i = 0; i < adet; i++) {
      const no = i + 1;
      const bit = t + a.dersSuresi;
      const sonraTeneffus = (i + 1 < adet) ? teneffusDakika(a, g, no) : 0;
      const ozelKey = a.ogretimSekli === 'ikili' ? (g + ':' + no) : String(no);
      const ozelMi = map[ozelKey] != null;
      out.push({ no, bas: dk2s(t), bit: dk2s(bit), sonraTeneffus, ozelMi, grup: g });
      t = bit + sonraTeneffus;
    }
    return out;
  }
  function dk2s(m) {
    const h = Math.floor(m / 60) % 24, k = m % 60;
    return String(h).padStart(2, '0') + ':' + String(k).padStart(2, '0');
  }
  function s2dk(str) {
    const [h, m] = String(str || '08:30').split(':').map(Number);
    return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
  }

  /**
   * 657 DMK Md. 104/D gerçek dakika bazlı süt izni hesaplayıcı:
   *   - ilk6ay   : 180 dk (3 saat)
   *   - ikinci6ay:  90 dk (1,5 saat)
   *   - ozel     : sureDk / basSaat-bitSaat
   * Kullanım: 'sabah' | 'son' | 'bolunmus' | 'ozelSaat'
   * Okulun gerçek zil cetveline (özel teneffüsler dahil) göre çakışan ders saatlerini hesaplar.
   */
  function sutIzniSaatleri(sutIzni, grup, st = state) {
    const cetvel = saatCetveli(grup || 'sabah', st);
    const G = (st.ayarlar.gunler || []).length || 5;
    if (!sutIzni || !sutIzni.aktif || !cetvel.length) {
      return { araliklar: [], araliklarMetin: '', toplamDk: 0, kapaliIndexler: [], kapaliDersEtiket: '', kapaliSaatler: [], gerekce: '' };
    }
    const donem = sutIzni.donem || 'ilk6ay';
    const varsSure = donem === 'ikinci6ay' ? 90 : (donem === 'ilk6ay' ? 180 : (Number(sutIzni.sureDk) || 180));
    const sureDk = donem === 'ozel' ? Math.max(15, Math.min(360, Number(sutIzni.sureDk) || 180)) : varsSure;
    const ilkBas = s2dk(cetvel[0].bas);
    const sonBit = s2dk(cetvel[cetvel.length - 1].bit);
    const kullanim = sutIzni.kullanim || 'sabah';
    const araliklar = [];

    if (kullanim === 'son') {
      const bas = Math.max(ilkBas, sonBit - sureDk);
      araliklar.push([bas, sonBit]);
    } else if (kullanim === 'bolunmus') {
      const sb = Math.max(0, Math.min(sureDk, Number(sutIzni.sabahDk) || Math.round(sureDk / 2)));
      const sn = Math.max(0, Math.min(sureDk, sutIzni.sonDk != null ? Number(sutIzni.sonDk) : (sureDk - sb)));
      if (sb > 0) araliklar.push([ilkBas, Math.min(sonBit, ilkBas + sb)]);
      if (sn > 0) araliklar.push([Math.max(ilkBas, sonBit - sn), sonBit]);
    } else if (kullanim === 'ozelSaat') {
      const b1 = s2dk(sutIzni.basSaat || cetvel[0].bas);
      const b2 = s2dk(sutIzni.bitSaat || dk2s(b1 + sureDk));
      if (b2 > b1) araliklar.push([b1, b2]);
      else araliklar.push([b1, b1 + sureDk]);
    } else {
      // 'sabah' — gün başından itibaren sureDk gerçek dakika
      araliklar.push([ilkBas, Math.min(sonBit, ilkBas + sureDk)]);
    }

    const kapaliIndexler = [];
    cetvel.forEach((c, idx) => {
      const dBas = s2dk(c.bas), dBit = s2dk(c.bit);
      if (araliklar.some(([aBas, aBit]) => dBas < aBit && aBas < dBit)) kapaliIndexler.push(idx);
    });
    const gunler = Array.isArray(sutIzni.gunler) && sutIzni.gunler.length
      ? sutIzni.gunler.filter(d => Number.isInteger(d) && d >= 0 && d < G)
      : Array.from({ length: G }, (_, d) => d);
    const kapaliSaatler = [];
    gunler.forEach(d => kapaliIndexler.forEach(h => kapaliSaatler.push([d, h])));
    const toplamDk = araliklar.reduce((t, [a, b]) => t + Math.max(0, b - a), 0);
    const araliklarMetin = araliklar.map(([a, b]) => dk2s(a) + '–' + dk2s(b)).join(' + ');
    const kapaliDersEtiket = kapaliIndexler.length
      ? kapaliIndexler.map(i => (i + 1)).join(', ') + '. dersler'
      : 'ders saatiyle çakışmıyor';
    const donemEtiket = donem === 'ilk6ay' ? 'İlk 6 ay' : (donem === 'ikinci6ay' ? '2. 6 ay' : 'Özel');
    const gerekce = 'Süt izni (' + donemEtiket + ' · ' + toplamDk + ' dk: ' + araliklarMetin + ')';
    return { araliklar, araliklarMetin, toplamDk, kapaliIndexler, kapaliDersEtiket, kapaliSaatler, gerekce };
  }

  /** Zil/teneffüs değiştiğinde aktif süt izni olan öğretmenlerin kapalı saatlerini yeni saatlere uyarlar */
  function sutIzniSenkronize(st = state) {
    let guncellenen = 0;
    (st.ogretmenler || []).forEach(o => {
      const si = o.kisitlar && o.kisitlar.sutIzni;
      if (!si || !si.aktif) return;
      const eskiSet = new Set((si.sonUygulanan || []).map(([d, h]) => d + ':' + h));
      const elleKalan = (o.kisitlar.kapaliSaatler || []).filter(([d, h]) => !eskiSet.has(d + ':' + h));
      const hesap = sutIzniSaatleri(si, 'sabah', st);
      const birlesik = elleKalan.slice();
      hesap.kapaliSaatler.forEach(([d, h]) => {
        if (!birlesik.some(x => x[0] === d && x[1] === h)) birlesik.push([d, h]);
      });
      o.kisitlar.kapaliSaatler = birlesik;
      o.kisitlar.yasalKoruma = true;
      o.kisitlar.yasalGerekce = hesap.gerekce;
      si.sonUygulanan = hesap.kapaliSaatler;
      guncellenen++;
    });
    return guncellenen;
  }

  /* ---------------- CSV ---------------- */

  function csvParse(text) {
    const rows = [];
    let i = 0, alan = '', satir = [], tirnak = false;
    const ayirici = tahminAyirici(text);
    while (i < text.length) {
      const c = text[i];
      if (tirnak) {
        if (c === '"') {
          if (text[i + 1] === '"') { alan += '"'; i += 2; continue; }
          tirnak = false; i++; continue;
        }
        alan += c; i++; continue;
      }
      if (c === '"') { tirnak = true; i++; continue; }
      if (c === ayirici) { satir.push(alan); alan = ''; i++; continue; }
      if (c === '\n') { satir.push(alan); rows.push(satir); satir = []; alan = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      alan += c; i++;
    }
    if (alan.length || satir.length) { satir.push(alan); rows.push(satir); }
    return rows.filter(r => r.some(x => String(x).trim() !== ''));
  }

  function tahminAyirici(text) {
    const ilk = text.split('\n')[0] || '';
    const sayac = { ',': 0, ';': 0, '\t': 0 };
    for (const ch of ilk) if (ch in sayac) sayac[ch]++;
    let en = ',', v = -1;
    for (const k in sayac) if (sayac[k] > v) { v = sayac[k]; en = k; }
    return en;
  }

  function csvUret(rows) {
    return rows.map(r => r.map(c => {
      const s = String(c == null ? '' : c);
      return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(';')).join('\r\n');
  }

  global.Store = {
    uid, bosProje, IDARI_GOREVLER, OKUL_TURLERI, DERSLIK_TURLERI, MEB_SABLONLARI, mtalGrupSayisi, mebSablonuYukle,
    HAZIR_DERSLER, RENKLER, GUNLER_5,
    get, set, guncelle, geriAl, yinele, geriAlabilirMi, yineleyebilirMi, abone,
    kayitAbone, kayitDurum, bekleyenKaydet, flush: bekleyenKaydet, projeOku, otoYukle, kaydetFarkli, ac, yedekle,
    ders, sinif, ogretmen, derslik, cizelge, dersAdi, dersKisa, ogretmenAdi, sinifAdi,
    cizelgeToplam, cizelgeUygula, rehberlikDersiMi, rehberOgretmenEsitle, ogretmenleriOtomatikAta, ogretmenKapasitesi,
    ogretmenYuku, sinifYuku, teneffusDakika, saatCetveli, sutIzniSaatleri, sutIzniSenkronize, ogretmenSaatleri, puantaj, vekaletGunu,
    csvParse, csvUret,
    get dirty() { return dirty; },
    set dirty(v) { dirty = v; },
  };

})(window);
