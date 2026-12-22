'use strict';
/* ==================================================================
 *  YERLEŞTİRME ALGORİTMASI
 *  ------------------------------------------------------------------
 *  Kesin (ihlal edilemez) kurallar:
 *    K1  Bir öğretmen aynı saatte iki sınıfta olamaz.
 *    K2  Bir sınıf aynı saatte iki ders alamaz.
 *    K3  Özel derslik (atölye/lab/salon) aynı saatte tek sınıfa verilir.
 *    K4  Kapalı gün/saat ve kesin boş gün korunur, günlük üst sınır aşılmaz.
 *    K5  Sınıfın günlük ders saati birebir doldurulur (arada boşluk olmaz).
 *    K6  Bölünmeyen ders bütün kalır (2 saatlik ders 1+1 yapılmaz).
 *    K7  Aynı dersin parçaları farklı günlere dağılır. Haftalık saat buna izin
 *        vermeyecek kadar çoksa (örn. hazırlık sınıfında 20 saat İngilizce) aynı güne
 *        birden çok blok gelebilir, ama bu bloklar ASLA bitişik olmaz — yani hiçbir
 *        sınıfta aynı ders üst üste 2 saatten fazla sürmez.
 *
 *  Tercih (puanlı) kuralları:
 *    T1  Öğretmenin günü içinde boşluk olmaz          (nöbet gününde serbest)
 *    T2  Sabaha sığabilecek gün öğleden sonraya sarkmaz (nöbet gününde serbest)
 *    T3  Öğretmenin boş gün isteği karşılanır
 *    T4  Öğretmenin sabah / öğleden sonra tercihi
 *    T5  İlk veya son ders tercihi
 *    T6  Öğretmenin dersleri az sayıda güne toplanır
 * ================================================================== */

(function (global) {

  /* Ağırlıklar, okulun asıl kuralına göre sıralanmıştır:
     "Nöbet hariç öğretmenin dersleri arasında boşluk olmayacak."
     Bu yüzden T1 açık ara en ağır kalemdir. Yumuşak boş gün isteği (T3)
     eskiden saat başına 300 puandı; tek bir tercih, boşluk kuralını eziyordu.
     T7 (dersi sabaha çekme) de boşluk kapatmanın önüne geçiyordu. */
  const W = {
    ogretmenBosluk: 220,    // T1 — saat başına (asıl kural)
    sabahSarkma: 45,        // T2 — gün başına
    bosGun: 90,             // T3 — yumuşak haldeyken saat başına
    zamanTercihi: 12,       // T4 — saat başına
    gunlukAsim: 60,         // T5 — aşan saat başına
    calismaGunu: 60,        // T6 — çalışılan gün başına (boşluğu bitirmenin asıl yolu:
                            //      18 saati 5 güne yaymak yerine 4 güne toplamak)
    erkenlik: 1.5,          // T7 — dersleri günün başına çekme eğilimi
    dengesizlik: 0.5,
  };

  function rnd(n) { return Math.floor(Math.random() * n); }

  /* ---------------- Ders parçalama (K6 / K7) ---------------- */
  // 1 -> [1] | 2 -> [2] | 3 -> [2,1] | 4 -> [2,2] | 5 -> [2,2,1] | 6 -> [2,2,2]
  function parcala(saat, ozelBolunme, gunSayisi) {
    if (!Number.isSafeInteger(saat) || saat < 1 || saat > 84) return [];
    if (ozelBolunme) {
      const parts = String(ozelBolunme).split(/[^\d]+/).map(Number).filter(n => n > 0);
      if (parts.length && parts.reduce((a, b) => a + b, 0) === saat) return parts;
    }
    if (saat <= 0) return [];
    if (saat === 1) return [1];
    if (saat === 2) return [2];
    const parts = [];
    let kalan = saat;
    while (kalan >= 2) { parts.push(2); kalan -= 2; }
    if (kalan === 1) parts.push(1);
    // Parça sayısı gün sayısını aşarsa blokları BİRLEŞTİRMEYİZ; bunun yerine aynı güne
    // birden çok 2'lik blok konur ve bloklar bitişik olmayacak şekilde yerleştirilir.
    parts.sort((a, b) => b - a);
    return parts;
  }

  /* ---------------- Model kurulumu ---------------- */

  function buildModel(state, gevsetilen) {
    const gunSayisi = state.ayarlar.gunler.length;
    const gevsek = gevsetilen || {};

    const siniflar = state.siniflar.map((s, i) => ({
      i, id: s.id, ad: s.ad,
      gunUzunluk: sinifGunUzunluklari(state, s),
      grup: s.grup || null,
      ofset: state.ayarlar.ogretimSekli === 'ikili' && s.grup === 'ogle' ? state.ayarlar.ikili.sabahDers : 0,
    }));
    const sinifIdx = {}; siniflar.forEach(s => { sinifIdx[s.id] = s.i; });

    const ogretmenler = state.ogretmenler.map((o, i) => {
      const k = o.kisitlar || {};
      const relax = (tip) => !!gevsek[o.id + ':' + tip];
      return {
        i, id: o.id, ad: o.ad, idareci:o.rol==="idareci",
        nobetGunu: (o.nobetTutmaz ? null : (typeof o.nobetGunu === 'number' ? o.nobetGunu : null)),
        kapaliGunler: (k.kapaliGunler || []).slice(),
        kapaliSaatler: (k.kapaliSaatler || []).slice(),
        bosGun: relax('bosGun') ? null : (typeof k.bosGunIstegi === 'number' ? k.bosGunIstegi : null),
        bosGunHard: relax('bosGun') ? false : (k.bosGunKesin !== false),
        tercih: relax('tercih') ? 'yok' : (k.tercih || 'yok'),
        yogunluk: relax('tercih') ? null : (k.yogunluk || null),
        maxGunluk: k.maxGunlukSaat || null,
        oncelik: typeof o.oncelik === 'number' ? o.oncelik : 3,
      };
    });
    const ogrIdx = {}; ogretmenler.forEach(o => { ogrIdx[o.id] = o.i; });

    const derslikler = (state.derslikler || []).map((d, i) => ({ i, id: d.id, ad: d.ad }));
    const derslikIdx = {}; derslikler.forEach(d => { derslikIdx[d.id] = d.i; });

    const dersAd = {};
    (state.dersler || []).forEach(d => { dersAd[d.id] = d.ad; });

    // Ders bazlı saat sınırları (1 tabanlı girilir, 0 tabanlı kullanılır)
    const dersSinir = {};
    (state.dersler || []).forEach(d => {
      dersSinir[d.id] = {
        enErken: d.enErkenSaat ? Math.max(0, Number(d.enErkenSaat) - 1) : 0,
        enGec: d.enGecSaat ? (Number(d.enGecSaat) - 1) : 99,
      };
    });

    // Seçmeli havuzları: aynı havuzdaki dersler AYNI gün-saate konur
    const havuzlar = Object.create(null);
    const tekil = [];
    (state.dagitim || []).forEach(a => {
      if (!(a.sinifId in sinifIdx) || !(a.ogretmenId in ogrIdx)) return;
      if ((Number(a.haftalikSaat) || 0) <= 0) return;
      const h = (a.havuzId || '').trim();
      if (h) (havuzlar[h] = havuzlar[h] || []).push(a);
      else tekil.push(a);
    });

    const atamalar = [];
    const uyeYap = (a) => ({
      dagitimId: a.id, dersId: a.dersId,
      ci: sinifIdx[a.sinifId], oi: ogrIdx[a.ogretmenId],
      di: derslikIdx[a.derslikId] != null ? derslikIdx[a.derslikId] : -1,
    });
    const sinirBirlestir = (liste) => {
      let en = 0, ge = 99;
      liste.forEach(a => {
        const x = dersSinir[a.dersId] || { enErken: 0, enGec: 99 };
        if (x.enErken > en) en = x.enErken;
        if (x.enGec < ge) ge = x.enGec;
      });
      return { enErken: en, enGec: ge };
    };

    tekil.forEach(a => {
      const u = uyeYap(a);
      const sn = sinirBirlestir([a]);
      atamalar.push({
        id: a.id, uyeler: [u], coklu: false,
        ci: u.ci, oi: u.oi, di: u.di,
        dersId: a.dersId, dersAdi: dersAd[a.dersId] || '?',
        saat: Number(a.haftalikSaat) || 0, bolunme: a.bolunme || null,
        gunlukAzamiBlok: 1, enErken: sn.enErken, enGec: sn.enGec, havuzId: null,
      });
    });
    Object.keys(havuzlar).forEach(hid => {
      const grup = havuzlar[hid];
      const u = grup.map(uyeYap);
      const sn = sinirBirlestir(grup);
      const saat = Math.max.apply(null, grup.map(a => Number(a.haftalikSaat) || 0));
      atamalar.push({
        id: grup[0].id, uyeler: u, coklu: u.length > 1,
        ci: u[0].ci, oi: u[0].oi, di: u[0].di,
        dersId: grup[0].dersId, dersAdi: (dersAd[grup[0].dersId] || '?') + ' (havuz: ' + hid + ')',
        saat, bolunme: grup[0].bolunme || null,
        gunlukAzamiBlok: 1, enErken: sn.enErken, enGec: sn.enGec, havuzId: hid,
      });
    });

    // Atamanın yerleşebileceği gün uzunluğu = üye sınıfların en kısası
    atamalar.forEach(a => {
      a.gunUzunluk = new Array(gunSayisi);
      for (let d = 0; d < gunSayisi; d++) {
        a.gunUzunluk[d] = Math.min.apply(null, a.uyeler.map(x => siniflar[x.ci].gunUzunluk[d]));
      }
    });

    // Bir şubenin aynı dersi birden fazla öğretmene dağıtılabilir.
    const dersUyeleri = siniflar.map(() => new Map());
    for (const a of atamalar) for (const u of a.uyeler) {
      const onceki = dersUyeleri[u.ci].get(u.dersId);
      if (onceki) onceki.paylasilan = u.paylasilan = true;
      else dersUyeleri[u.ci].set(u.dersId, u);
    }

    // Kilitli hücrelerden sabit bloklar
    const kilitli = kilitBloklari(state);
    const atamaIdx = {}; atamalar.forEach((a, i) => {
      a.uyeler.forEach(u => { atamaIdx[u.dagitimId] = i; });
    });
    const sabitler = atamalar.map(() => []);
    kilitli.forEach(k => {
      const ai = atamaIdx[k.dagitimId];
      if (ai == null) return;
      if (sabitler[ai].some(x => x.gun === k.gun && x.saat === k.saat && x.len === k.len)) return;
      sabitler[ai].push(k);
    });

    const parcalar = [];
    atamalar.forEach((a, ai) => {
      const sabit = sabitler[ai].slice().sort((x, y) => x.gun - y.gun || x.saat - y.saat);
      let sabitSaat = sabit.reduce((t, x) => t + x.len, 0);
      if (sabitSaat > a.saat) throw new Error(a.dersAdi + ": Kilitli ders sayısı haftalık saati aşıyor.");
      const boyutlar = parcala(a.saat, a.bolunme, gunSayisi);
      for (const kilit of sabit) {
        const idx = boyutlar.indexOf(kilit.len);
        if (idx < 0) throw new Error(a.dersAdi + ': Kilitli dersin blok uzunluğunu kontrol edin.');
        boyutlar.splice(idx,1);
      }
      // Örneğin 10 blok ve 4 açık gün için en az bir gün 3 blok gerekir.
      const acik = a.gunUzunluk.filter((n,d) => n && a.uyeler.every(u => {
        const o = ogretmenler[u.oi];
        return !o.kapaliGunler.includes(d) && !(o.bosGunHard && o.bosGun === d);
      })).length;
      a.gunlukAzamiBlok = Math.max(1, Math.ceil((boyutlar.length + sabit.length) / Math.max(1,acik)));
      sabit.forEach(k => {
        parcalar.push({ ai, ci: a.ci, oi: a.oi, di: a.di, len: k.len,
          gun: k.gun, saat: k.saat, sabit: true });
      });
      boyutlar.forEach(len => {
        parcalar.push({ ai, ci: a.ci, oi: a.oi, di: a.di, len, gun: -1, saat: -1, sabit: false });
      });
    });

    return { gunSayisi, siniflar, ogretmenler, derslikler, atamalar, parcalar, sinifIdx, ogrIdx };
  }

  /** Kilitli hücrelerden bitişik blokları çıkarır */
  function kilitBloklari(state) {
    const out = [];
    if (!state.program || !(state.kilitler || []).length) return out;
    const kset = {};
    (state.kilitler || []).forEach(k => { kset[k] = true; });
    (state.siniflar || []).forEach(c => {
      const p = state.program[c.id];
      if (!p) return;
      for (let d = 0; d < p.length; d++) {
        const satir = p[d] || [];
        let h = 0;
        while (h < satir.length) {
          const hucre = satir[h];
          if (hucre && hucre.dagitimId) {
            let len = 1;
            while (h + len < satir.length && satir[h + len] &&
                   satir[h + len].dagitimId === hucre.dagitimId) len++;
            // Bir çift dersin tek hücresi kilitliyse bloğu parçalama.
            for (let j = 0; j < len; j++) {
              if (!kset[c.id + '|' + d + '|' + (h+j)]) continue;
              out.push({ dagitimId: hucre.dagitimId, sinifId: c.id, gun: d, saat: h, len });
              break;
            }
            h += len;
          } else h++;
        }
      }
    });
    return out;
  }

  function sinifGunUzunluklari(state, sinif) {
    const gunSayisi = state.ayarlar.gunler.length;
    if (!gunSayisi) return [];
    if (Array.isArray(sinif.gunUzunluk) && sinif.gunUzunluk.length === gunSayisi) {
      return sinif.gunUzunluk.slice();
    }
    const toplam = (state.dagitim || [])
      .filter(a => a.sinifId === sinif.id)
      .reduce((s, a) => s + (Number(a.haftalikSaat) || 0), 0);
    const max = state.ayarlar.maxGunlukSaat || 10;
    const arr = new Array(gunSayisi).fill(0);
    const taban = Math.floor(toplam / gunSayisi);
    let kalan = toplam - taban * gunSayisi;
    for (let d = 0; d < gunSayisi; d++) arr[d] = taban;
    // Üst sınıra sığdığı kadar dağıt
    let d = 0, tur = 0;
    while (kalan > 0 && tur < gunSayisi) {
      if (arr[d] < max) { arr[d]++; kalan--; tur = 0; } else tur++;
      d = (d + 1) % gunSayisi;
    }
    // Hiçbir güne sığmadıysa sınırı aşarak dağıt; dogrula() bunu zaten uyarı olarak bildirir.
    // (Eski sürümde bu durum sonsuz döngüye giriyordu.)
    for (let i = 0; i < Math.min(gunSayisi, kalan); i++) arr[(d + i) % gunSayisi]++;
    return arr;
  }

  /* ---------------- Çalışma alanı ---------------- */

  // Bir gün b adet ikili blok varsa aralarında b−1 başka ders gerekir.
  // Her arayı tekli kullanmadan kapatmak en az 2(b−1) ek saat ister.
  // Dolayısıyla n saatlik günde en az max(0,4b−2−n) tek ders zorunludur.
  // Günlerin olası paylarını birleştirerek gerekli en az tek ders sayısını bul.
  function blokSorunu(s,a,o) {
    if (!o || +a.haftalikSaat < 4) return '';
    const G = s.ayarlar.gunler.length, k = o.kisitlar || {};
    const parts = parcala(+a.haftalikSaat, a.bolunme, G);
    if (!parts.length || parts.some(v => v !== 2)) return '';
    const c = s.siniflar.find(x=>x.id === a.sinifId);
    if (!c) return '';
    const gu = sinifGunUzunluklari(s,c);
    const n = parts.length;
    let maliyet = new Array(n+1).fill(Infinity);
    maliyet[0] = 0;
    for (let d=0; d<G; d++) {
      if (k.kapaliGunler?.includes(d) || (k.bosGunIstegi === d && k.bosGunKesin !== false)) continue;
      const yeni = maliyet.slice();
      const max = Math.min(n,Math.floor((gu[d]+1)/3),Math.floor((k.maxGunlukSaat || gu[d])/2));
      for (let i=0; i<n; i++) {
        if (!Number.isFinite(maliyet[i])) continue;
        for (let b=1; b<=max && i+b<=n; b++)
          yeni[i+b] = Math.min(yeni[i+b],maliyet[i]+Math.max(0,4*b-2-gu[d]));
      }
      maliyet = yeni;
    }
    const prefix = c.ad + ' / ' + s.dersler.find(x=>x.id===a.dersId)?.ad + ' / ' + o.ad + ': ';
    if (!Number.isFinite(maliyet[n])) return prefix + n + ' ikili blok açık günlere sığmıyor. Öğretmen atamasını veya blokları kontrol edin.';
    if (!maliyet[n]) return '';
    const tek = s.dagitim.filter(x=>x.sinifId===a.sinifId && x.id!==a.id)
      .reduce((t,x)=>t+parcala(+x.haftalikSaat,x.bolunme,G).filter(v=>v===1).length,0);
    return maliyet[n] > tek ? prefix + 'İkili blokların arasına en az ' + maliyet[n] +
      ' tek ders gerekir. Mevcut sayı ' + tek + '. Öğretmen atamasını veya diğer derslerin bloklarını değiştirin.' : '';
  }

  function gunlukBlokTavani(s,a) {
    const gun = s.ayarlar.gunler.length;
    const havuz = (a.havuzId || '').trim();
    const rows = havuz ? s.dagitim.filter(x => (x.havuzId || '').trim() === havuz) : [a];
    const kosullar = rows.map(x => ({
      gu: sinifGunUzunluklari(s,s.siniflar.find(c => c.id === x.sinifId)),
      k: s.ogretmenler.find(o => o.id === x.ogretmenId)?.kisitlar || {}
    }));
    const acik = s.ayarlar.gunler.filter((_,d) => kosullar.every(({gu,k}) => gu[d] &&
      !(k.kapaliGunler || []).includes(d) && !(k.bosGunIstegi === d && k.bosGunKesin !== false))).length;
    return Math.max(1,Math.ceil(parcala(+a.haftalikSaat,a.bolunme,gun).length / Math.max(1,acik)));
  }

  function dakika(a, grup, h) {
    const ogle = grup === 'ogle';
    const saat = ogle ? a.ikili.ogleBaslangic || '12:40' : a.ikili.sabahBaslangic || '07:30';
    const [s, dk] = saat.split(':').map(Number);
    return s * 60 + dk + h * ((a.dersSuresi || 40) + (a.teneffus ?? 10));
  }

  function createWorkspace(M, ayarlar) {
    const G = M.gunSayisi;
    // Şubelerde ders sıra numarası, kaynaklarda iki grubun ayrı zaman dilimleri.
    const ikili = ayarlar.ogretimSekli === 'ikili' ? ayarlar.ikili : null;
    const H = ikili ? ikili.sabahDers + ikili.ogleDers :
      Math.max(1, Math.max.apply(null, M.siniflar.map(s => Math.max.apply(null, s.gunUzunluk))));
    const cakisan = [], gecis = [];
    if (ikili) {
      const baslar = Array.from({ length: H }, (_, i) =>
        dakika(ayarlar, i < ikili.sabahDers ? 'sabah' : 'ogle', i < ikili.sabahDers ? i : i - ikili.sabahDers));
      baslar.forEach((t,i) => gecis.push(baslar.map((v,j) =>
        (j < ikili.sabahDers) !== (i < ikili.sabahDers) &&
        Math.abs(t-v) < (ayarlar.dersSuresi || 40) + (ayarlar.gecisDakika || 0) ? j : -1).filter(j=>j>=0)));
      baslar.forEach(t => cakisan.push(baslar.map((v, i) => Math.abs(t-v) < (ayarlar.dersSuresi || 40) ? i : -1).filter(i => i >= 0)));
    }
    return {
      G, H, ayarlar, gecis, cakisan: ikili ? cakisan : null,
      sinifGrid: M.siniflar.map(() => new Int32Array(G * H).fill(-1)),
      ogrGrid: M.ogretmenler.map(() => new Int32Array(G * H).fill(-1)),
      derslikGrid: M.derslikler.map(() => new Int32Array(G * H).fill(-1)),
      atamaGun: M.atamalar.map(() => new Uint8Array(G)),
    };
  }

  function ix(d, h, H) { return d * H + h; }

  function anlikGoruntu(M, WS) {
    return {
      s: WS.sinifGrid.map(g => g.slice()),
      o: WS.ogrGrid.map(g => g.slice()),
      r: WS.derslikGrid.map(g => g.slice()),
      a: WS.atamaGun.map(g => g.slice()),
      y: M.parcalar.map(p => (p.gun << 8) | (p.saat & 0xff)),
      yg: M.parcalar.map(p => p.gun),
      ys: M.parcalar.map(p => p.saat),
    };
  }

  function geriYukle(M, WS, sn) {
    for (let i = 0; i < WS.sinifGrid.length; i++) WS.sinifGrid[i].set(sn.s[i]);
    for (let i = 0; i < WS.ogrGrid.length; i++) WS.ogrGrid[i].set(sn.o[i]);
    for (let i = 0; i < WS.derslikGrid.length; i++) WS.derslikGrid[i].set(sn.r[i]);
    for (let i = 0; i < WS.atamaGun.length; i++) WS.atamaGun[i].set(sn.a[i]);
    for (let i = 0; i < M.parcalar.length; i++) {
      M.parcalar[i].gun = sn.yg[i];
      M.parcalar[i].saat = sn.ys[i];
    }
  }

  function komsuDers(M, grid, i, u) {
    const q = grid[i];
    if (q === -1) return false;
    const a = M.atamalar[M.parcalar[q].ai];
    if (!a.coklu) return a.dersId === u.dersId;
    return a.uyeler.some(v => v.ci === u.ci && v.dersId === u.dersId);
  }

  // K7: Dağıtım değişse de aynı şubede aynı ders en çok iki saat sürer.
  // Farklı öğretmenlerden birer tek saat yan yana gelebilir.
  function komsuEngel(M, WS, p, u, d, h, ekle) {
    const grid = WS.sinifGrid[u.ci], H = WS.H;
    const sol = ix(d, h - 1, H), sag = sol + p.len + 1;
    const son = M.siniflar[u.ci].gunUzunluk[d];
    const varSol = h > 0 && grid[sol] !== -1;
    const varSag = h + p.len < son && grid[sag] !== -1;
    let engelSol = varSol && M.parcalar[grid[sol]].ai === p.ai;
    let engelSag = varSag && M.parcalar[grid[sag]].ai === p.ai;
    if (u.paylasilan) {
      const ayniSol = varSol && komsuDers(M, grid, sol, u);
      const ayniSag = varSag && komsuDers(M, grid, sag, u);
      if (ayniSol && (p.len === 2 || ayniSag || (h > 1 && komsuDers(M, grid, sol - 1, u)))) engelSol = true;
      if (ayniSag && (p.len === 2 || ayniSol || (h + p.len + 1 < son && komsuDers(M, grid, sag + 1, u)))) engelSag = true;
    }
    if (ekle) {
      if (engelSol) ekle(grid[sol]);
      if (engelSag) ekle(grid[sag]);
    }
    return engelSol || engelSag;
  }

  function uygunMu(M, WS, p, d, h) {
    const H = WS.H;
    const a = M.atamalar[p.ai];
    if (h < 0 || h + p.len > a.gunUzunluk[d]) return false;
    // Ders bazlı saat sınırı (örn. beden eğitimi ilk derse konmasın)
    if (h < a.enErken || (h + p.len - 1) > a.enGec) return false;
    if (WS.atamaGun[p.ai][d] >= a.gunlukAzamiBlok) return false;

    for (let ui = 0; ui < a.uyeler.length; ui++) {
      const u = a.uyeler[ui];
      const ogr = M.ogretmenler[u.oi];
      if (ogr.kapaliGunler.indexOf(d) >= 0) return false;
      if (ogr.bosGun === d && ogr.bosGunHard) return false;
      if (ogr.maxGunluk) {
        let yuk = p.len;
        for (let j = d*H; j < (d+1)*H; j++) if (WS.ogrGrid[u.oi][j] !== -1) yuk++;
        if (yuk > ogr.maxGunluk) return false;
      }
      if (komsuEngel(M, WS, p, u, d, h)) return false;
      for (let k = 0; k < p.len; k++) {
        const s = ix(d, h + k, H);
        if (WS.sinifGrid[u.ci][s] !== -1) return false;
        if (WS.cakisan) {
          for (const v of WS.gecis[M.siniflar[u.ci].ofset + h + k]) {
            if (WS.ogrGrid[u.oi][ix(d,v,H)] !== -1) return false;
          }
          for (const v of WS.cakisan[M.siniflar[u.ci].ofset + h + k]) {
            const j = ix(d, v, H);
            if (WS.ogrGrid[u.oi][j] !== -1 || (u.di >= 0 && WS.derslikGrid[u.di][j] !== -1)) return false;
          }
        } else if (WS.ogrGrid[u.oi][s] !== -1 || (u.di >= 0 && WS.derslikGrid[u.di][s] !== -1)) return false;
        for (let q = 0; q < ogr.kapaliSaatler.length; q++) {
          const ks = ogr.kapaliSaatler[q];
          if (ks[0] === d && ks[1] === h + k) return false;
        }
      }
    }
    return true;
  }

  function yerlestir(M, WS, pi) {
    const p = M.parcalar[pi], H = WS.H;
    const uy = M.atamalar[p.ai].uyeler;
    for (let ui = 0; ui < uy.length; ui++) {
      const u = uy[ui];
      for (let k = 0; k < p.len; k++) {
        const s = ix(p.gun, p.saat + k, H);
        WS.sinifGrid[u.ci][s] = pi;
        const j = s + M.siniflar[u.ci].ofset;
        WS.ogrGrid[u.oi][j] = pi;
        if (u.di >= 0) WS.derslikGrid[u.di][j] = pi;
      }
    }
    WS.atamaGun[p.ai][p.gun]++;
  }

  function kaldir(M, WS, pi) {
    const p = M.parcalar[pi], H = WS.H;
    if (p.gun < 0) return;
    if (p.sabit) return;                       // kilitli ders yerinden oynatılmaz
    const uy = M.atamalar[p.ai].uyeler;
    for (let ui = 0; ui < uy.length; ui++) {
      const u = uy[ui];
      for (let k = 0; k < p.len; k++) {
        const s = ix(p.gun, p.saat + k, H);
        if (WS.sinifGrid[u.ci][s] === pi) WS.sinifGrid[u.ci][s] = -1;
        const j = s + M.siniflar[u.ci].ofset;
        if (WS.ogrGrid[u.oi][j] === pi) WS.ogrGrid[u.oi][j] = -1;
        if (u.di >= 0 && WS.derslikGrid[u.di][j] === pi) WS.derslikGrid[u.di][j] = -1;
      }
    }
    if (WS.atamaGun[p.ai][p.gun] > 0) WS.atamaGun[p.ai][p.gun]--;
    p.gun = -1; p.saat = -1;
  }

  /* ---------------- Tercih maliyeti ---------------- */

  function ogretmenMaliyet(M, WS, oi) {
    const G = WS.G, H = WS.H;
    const ogr = M.ogretmenler[oi];
    const grid = WS.ogrGrid[oi];
    const ogleSonrasi = WS.cakisan ? WS.ayarlar.ikili.sabahDers : WS.ayarlar.ogleArasiSonrasi || 0;
    let cost = 0, calisilanGun = 0, toplam = 0;
    const gunluk = [];

    for (let d = 0; d < G; d++) {
      let ilk = -1, son = -1, adet = 0, sabah = 0, ogleden = 0;
      for (let h = 0; h < H; h++) {
        if (grid[ix(d, h, H)] !== -1) {
          if (ilk < 0) ilk = h;
          son = h; adet++;
          if (ogleSonrasi > 0 && h >= ogleSonrasi) ogleden++; else sabah++;
        }
      }
      gunluk.push(adet);
      toplam += adet;
      if (adet === 0) continue;
      calisilanGun++;

      const nobetGunu = ogr.nobetGunu === d;
      const bosluk = (son - ilk + 1) - adet;
      cost += bosluk * (nobetGunu ? 25 : W.ogretmenBosluk);

      // T2: gün tamamen sabaha sığabilecekken öğleden sonraya taşmış
      if (!nobetGunu && ogleSonrasi > 0 && sabah > 0 && ogleden > 0 && adet <= ogleSonrasi) {
        cost += W.sabahSarkma;
      }
      // T7: özel tercihi olmayanlarda dersi günün erken saatlerine çek
      if (!ogr.yogunluk && ogr.tercih === 'yok' && ilk > 0) cost += ilk * W.erkenlik;
      if (ogr.tercih === 'sabah' && ogleden > 0) cost += ogleden * W.zamanTercihi;
      if (ogr.tercih === 'ogleden_sonra' && sabah > 0) cost += sabah * W.zamanTercihi;
      if (ogr.bosGun === d && !ogr.bosGunHard) cost += adet * W.bosGun;
      // İstek her şubenin o günkü ilk veya son dersine göre puanlanır.
      if (ogr.yogunluk) {
        let enYakin = Infinity;
        for (let j = ilk; j <= son; j++) {
          const pi = grid[ix(d,j,H)];
          if (pi === -1) continue;
          const parca = M.parcalar[pi];
          const u = M.atamalar[parca.ai].uyeler.find(x=>x.oi===oi);
          const c = M.siniflar[u.ci], h = j - c.ofset;
          enYakin = Math.min(enYakin, ogr.yogunluk === 'ilk' ? h : c.gunUzunluk[d] - h - 1);
        }
        cost += W.zamanTercihi * (enYakin + (enYakin > 0 ? 2 : 0));
      }
    }

    if (!ogr.idareci) cost += Math.max(0,Math.min(G-1,toplam)-calisilanGun)*320;
    cost += calisilanGun * W.calismaGunu;
    if (toplam > 0 && calisilanGun > 0) {
      const ort = toplam / calisilanGun;
      gunluk.forEach(n => { if (n > 0) cost += Math.abs(n - ort) * W.dengesizlik; });
    }
    return cost;
  }

  function toplamMaliyet(M, WS) {
    let c = 0;
    for (let oi = 0; oi < M.ogretmenler.length; oi++) c += ogretmenMaliyet(M, WS, oi);
    return c;
  }

  /* ---------------- Kurma ---------------- */

  function zorlukSirasi(M) {
    // Öğretmenleri zorluğa göre sırala, her öğretmenin parçalarını birlikte yerleştir
    const ogrZor = M.ogretmenler.map(o => {
      let z = 0;
      z += o.kapaliGunler.length * 40;
      z += o.kapaliSaatler.length * 5;
      if (o.bosGun != null) z += o.bosGunHard ? 35 : 12;
      if (o.tercih !== 'yok') z += 18;
      if (o.maxGunluk) z += 25;
      return z;
    });
    // öğretmen yükü + paylaşılan derslik baskısı
    const derslikYuk = M.derslikler.map(() => 0);
    M.parcalar.forEach(p => { if (p.di >= 0) derslikYuk[p.di] += p.len; });
    const derslikKapasite = Math.max(1, M.siniflar.length
      ? Math.max.apply(null, M.siniflar.map(c => c.gunUzunluk.reduce((a, b) => a + b, 0))) : 1);
    M.parcalar.forEach(p => {
      ogrZor[p.oi] += p.len * 1.2;
      if (p.di >= 0) ogrZor[p.oi] += 60 * (derslikYuk[p.di] / derslikKapasite);
    });

    const ogrSira = M.ogretmenler.map((o, i) => i).sort((a, b) => ogrZor[b] - ogrZor[a]);
    const sira = [];
    const alindi = new Uint8Array(M.parcalar.length);

    // Yerleştirme sırası — en kısıtlıdan en esneğe:
    //   1) Paylaşılan derslik kullanan BLOK dersler   (hem mekân hem bitişiklik kısıtı)
    //   2) Paylaşılan derslik kullanan tekil dersler
    //   3) Diğer BLOK dersler                          (bitişik yer gerektirir)
    //   4) Tekil dersler                               (kalan boşlukları doldurur)
    // Her aşamada, aynı öğretmenin dersleri peş peşe yerleşir (boşluksuz gün için).
    const asamalar = [
      { blok: true, derslik: true }, { blok: false, derslik: true },
      { blok: true, derslik: false }, { blok: false, derslik: false },
    ];

    M.parcalar.forEach((p, i) => { if (p.sabit) alindi[i] = 1; });

    asamalar.forEach(as => {
      if (as.derslik) {
        const grup = [];
        M.parcalar.forEach((p, i) => {
          if (alindi[i] || p.di < 0) return;
          if (as.blok !== (p.len >= 2)) return;
          grup.push(i);
        });
        grup.sort((a, b) => {
          const pa = M.parcalar[a], pb = M.parcalar[b];
          return (derslikYuk[pb.di] - derslikYuk[pa.di]) || (pb.len - pa.len) || (ogrZor[pb.oi] - ogrZor[pa.oi]);
        });
        grup.forEach(i => { alindi[i] = 1; sira.push(i); });
        return;
      }
      ogrSira.forEach(oi => {
        const kendi = [];
        M.parcalar.forEach((p, i) => {
          if (alindi[i] || p.oi !== oi || p.di >= 0) return;
          if (as.blok !== (p.len >= 2)) return;
          kendi.push(i);
        });
        kendi.sort((a, b) => {
          const pa = M.parcalar[a], pb = M.parcalar[b];
          const da = M.siniflar[pa.ci].gunUzunluk.reduce((x, y) => x + y, 0);
          const db = M.siniflar[pb.ci].gunUzunluk.reduce((x, y) => x + y, 0);
          return (pb.len - pa.len) || (db - da);
        });
        kendi.forEach(i => { alindi[i] = 1; sira.push(i); });
      });
    });

    // güvenlik: gözden kaçan varsa ekle
    M.parcalar.forEach((p, i) => { if (!alindi[i]) sira.push(i); });
    return sira;
  }

  function adaylar(M, WS, pi) {
    const p = M.parcalar[pi];
    const out = [];
    for (let d = 0; d < WS.G; d++) {
      const gl = M.siniflar[p.ci].gunUzunluk[d];
      for (let h = 0; h + p.len <= gl; h++) {
        if (uygunMu(M, WS, p, d, h)) out.push([d, h]);
      }
    }
    return out;
  }

  function kur(M, WS, limitMs) {
    const t0 = Date.now();
    const basarisiz = [];

    // Kilitli (sabit) parçalar önce ve olduğu gibi yerleşir
    M.parcalar.forEach((p, pi) => {
      if (!p.sabit || p.gun < 0) return;
      const a = M.atamalar[p.ai];
      if (!uygunMu(M, WS, p, p.gun, p.saat)) throw new Error(a.dersAdi + ': Kilit çelişkisi.');
      yerlestir(M, WS, pi);
    });

    const sira = zorlukSirasi(M);

    for (let s = 0; s < sira.length; s++) {
      const pi = sira[s];
      const p = M.parcalar[pi];
      const cands = adaylar(M, WS, pi);

      if (!cands.length) {
        if (!zorlaYerlestir(M, WS, pi, 0)) basarisiz.push(pi);
        continue;
      }

      const puanli = cands.map(c => {
        p.gun = c[0]; p.saat = c[1];
        yerlestir(M, WS, pi);
        const cost = ogretmenMaliyet(M, WS, p.oi) + sinifDolulukPuani(M, WS, p.ci, c[0])
          + derslikPuani(M, WS, p, c[0]);
        kaldir(M, WS, pi);
        return { c, cost };
      }).sort((a, b) => a.cost - b.cost);

      // %75 en iyi, %25 ilk üçten rastgele (çeşitlilik için)
      const sec = (Math.random() < 0.75 || puanli.length < 2)
        ? puanli[0].c : puanli[rnd(Math.min(3, puanli.length))].c;
      p.gun = sec[0]; p.saat = sec[1];
      yerlestir(M, WS, pi);

      if (limitMs && (s % 64 === 0) && Date.now() - t0 > limitMs) {
        for (let r = s + 1; r < sira.length; r++) basarisiz.push(sira[r]);
        break;
      }
    }

    // bütünlük denetimi: ızgarada karşılığı olmayan parça kalmasın
    M.parcalar.forEach((p, i) => {
      if (p.gun < 0) { if (basarisiz.indexOf(i) < 0) basarisiz.push(i); return; }
      const uy = M.atamalar[p.ai].uyeler;
      for (let ui = 0; ui < uy.length; ui++) {
        for (let k = 0; k < p.len; k++) {
          if (WS.sinifGrid[uy[ui].ci][ix(p.gun, p.saat + k, WS.H)] !== i) {
            if (basarisiz.indexOf(i) < 0) basarisiz.push(i);
            return;
          }
        }
      }
    });

    if (basarisiz.length) {
      // Onarım kısa tutulur; başarısız olursa yeni rastgele deneme daha verimlidir.
      const kalanSure = Math.max(300, Math.min(1500, (limitMs || 2500) * 0.3));
      return tamamlamaOnar(M, WS, basarisiz, kalanSure);
    }
    return basarisiz;
  }

  /** Paylaşılan dersliğin gün içinde parçalanmasını cezalandırır.
   *  (2 saatlik blok kullanılan bir atölyede tek saatlik boşluklar israftır) */
  function derslikPuani(M, WS, p, d) {
    if (p.di < 0) return 0;
    const H = WS.H, grid = WS.derslikGrid[p.di];
    if (!WS._blokluDerslik) {
      WS._blokluDerslik = M.derslikler.map(() => false);
      M.parcalar.forEach(q => { if (q.di >= 0 && q.len >= 2) WS._blokluDerslik[q.di] = true; });
    }
    if (!WS._blokluDerslik[p.di]) return 0;
    let ceza = 0, run = 0, dolu = 0;
    for (let h = 0; h <= H; h++) {
      const bos = h < H && grid[ix(d, h, H)] === -1;
      if (bos) run++;
      else {
        if (h < H) dolu++;
        if (run > 0) ceza += (run % 2) * 14;
        run = 0;
      }
    }
    ceza += dolu * 2;          // aynı güne yığılmayı hafifçe cezalandır
    return ceza;
  }

  /** Sınıfın günü baştan doluyor mu — boşluk bırakmayı cezalandırır (K5) */
  function sinifDolulukPuani(M, WS, ci, d) {
    const grid = WS.sinifGrid[ci], H = WS.H;
    const gl = M.siniflar[ci].gunUzunluk[d];
    let bosluk = 0, doluGoruldu = false;
    for (let h = gl - 1; h >= 0; h--) {
      if (grid[ix(d, h, H)] !== -1) doluGoruldu = true;
      else if (doluGoruldu) bosluk++;
    }
    return bosluk * 3;
  }

  function engelleyenler(M, WS, p, d, h) {
    const H = WS.H;
    const a = M.atamalar[p.ai];
    if (h + p.len > a.gunUzunluk[d]) return null;
    if (h < a.enErken || (h + p.len - 1) > a.enGec) return null;

    const set = [];
    const ekle = (v) => {
      if (v === -1 || set.indexOf(v) >= 0) return;
      if (M.parcalar[v] && M.parcalar[v].sabit) { set.push(-2); return; }  // kilitli: taşınamaz
      set.push(v);
    };

    for (let ui = 0; ui < a.uyeler.length; ui++) {
      const u = a.uyeler[ui];
      const ogr = M.ogretmenler[u.oi];
      if (ogr.kapaliGunler.indexOf(d) >= 0) return null;
      if (ogr.bosGun === d && ogr.bosGunHard) return null;
      for (let k = 0; k < p.len; k++) {
        for (let q = 0; q < ogr.kapaliSaatler.length; q++) {
          const ks = ogr.kapaliSaatler[q];
          if (ks[0] === d && ks[1] === h + k) return null;
        }
      }
      for (let k = 0; k < p.len; k++) {
        const s = ix(d, h + k, H);
        ekle(WS.sinifGrid[u.ci][s]);
        if (WS.cakisan) for (const v of WS.gecis[M.siniflar[u.ci].ofset + h + k]) ekle(WS.ogrGrid[u.oi][ix(d,v,H)]);
        const konumlar = WS.cakisan ? WS.cakisan[M.siniflar[u.ci].ofset + h + k] : [h+k];
        for (const v of konumlar) {
          const j = ix(d,v,H);
          ekle(WS.ogrGrid[u.oi][j]);
          if (u.di >= 0) ekle(WS.derslikGrid[u.di][j]);
        }
      }
      komsuEngel(M, WS, p, u, d, h, ekle);
    }
    if (WS.atamaGun[p.ai][d] >= a.gunlukAzamiBlok) {
      M.parcalar.forEach((q, qi) => { if (q.ai === p.ai && q.gun === d) ekle(qi); });
    }
    if (set.indexOf(-2) >= 0) return null;   // kilitli parçaya çarpıyor, bu yer kullanılamaz
    return set;
  }

  /** Engelleyen parçaları geçici kaldırıp yeniden yerleştirmeyi dener (sınırlı geri izleme) */
  function zorlaYerlestir(M, WS, pi, derinlik, maxDerinlik, maxDeneme) {
    const MD = maxDerinlik == null ? 2 : maxDerinlik;
    const MT = maxDeneme == null ? 10 : maxDeneme;
    if (derinlik > MD) return false;
    const p = M.parcalar[pi];
    const denemeler = [];
    for (let d = 0; d < WS.G; d++) {
      const gl = M.siniflar[p.ci].gunUzunluk[d];
      for (let h = 0; h + p.len <= gl; h++) {
        const engel = engelleyenler(M, WS, p, d, h);
        if (engel === null) continue;
        denemeler.push({ d, h, engel });
      }
    }
    if (!denemeler.length) return false;
    denemeler.sort((a, b) => a.engel.length - b.engel.length);

    const sn = anlikGoruntu(M, WS);
    for (let t = 0; t < Math.min(denemeler.length, MT); t++) {
      const dn = denemeler[t];
      dn.engel.forEach(qi => kaldir(M, WS, qi));
      if (uygunMu(M, WS, p, dn.d, dn.h)) {
        p.gun = dn.d; p.saat = dn.h;
        yerlestir(M, WS, pi);
        let hepsi = true;
        for (let e = 0; e < dn.engel.length; e++) {
          const qi = dn.engel[e];
          const cands = adaylar(M, WS, qi);
          if (cands.length) {
            const en = enIyiAday(M, WS, qi, cands);
            M.parcalar[qi].gun = en[0]; M.parcalar[qi].saat = en[1];
            yerlestir(M, WS, qi);
          } else if (!zorlaYerlestir(M, WS, qi, derinlik + 1, MD, MT)) { hepsi = false; break; }
        }
        if (hepsi) return true;
      }
      geriYukle(M, WS, sn);   // tam eski hale dön
    }
    geriYukle(M, WS, sn);
    return false;
  }

  /* ---------------- Tamamlama onarımı ---------------- *
   * Kurma sonunda yerleşemeyen parçalar için daha derin geri izleme ve
   * sarsıntı (rastgele parçaları söküp yeniden yerleştirme) uygular.
   * ------------------------------------------------------------------ */
  function tamamlamaOnar(M, WS, basarisiz, limitMs) {
    const t0 = Date.now();
    const bitti = () => Date.now() - t0 > limitMs;
    let kalan = basarisiz.filter(pi => M.parcalar[pi].gun < 0);
    let kisirTur = 0;

    const yerlestirmeyiDene = (pi) => {
      if (M.parcalar[pi].gun >= 0) return true;
      const cands = adaylar(M, WS, pi);
      if (cands.length) {
        const en = enIyiAday(M, WS, pi, cands);
        M.parcalar[pi].gun = en[0]; M.parcalar[pi].saat = en[1];
        yerlestir(M, WS, pi);
        return true;
      }
      return zorlaYerlestir(M, WS, pi, 0, 3, 20);
    };

    while (kalan.length && !bitti() && kisirTur < 30) {
      const yeni = [];
      for (let i = 0; i < kalan.length && !bitti(); i++) {
        if (!yerlestirmeyiDene(kalan[i])) yeni.push(kalan[i]);
      }
      if (!yeni.length) { kalan = []; break; }

      if (yeni.length >= kalan.length) {
        kisirTur++;
        // SINIF YENİDEN ÇÖZÜMÜ: sorunlu sınıfın tüm derslerini söküp
        // rastgele sırayla yeniden yerleştir (diğer sınıflar sabit kalır)
        const hedefSinif = M.parcalar[yeni[rnd(yeni.length)]].ci;
        const sn = anlikGoruntu(M, WS);
        const sinifParca = [];
        M.parcalar.forEach((q, qi) => { if (q.ci === hedefSinif && !q.sabit) sinifParca.push(qi); });
        sinifParca.forEach(qi => kaldir(M, WS, qi));

        // bloklar önce, sonra tekiller; içinde rastgele karıştır
        const blok = sinifParca.filter(qi => M.parcalar[qi].len >= 2);
        const tek = sinifParca.filter(qi => M.parcalar[qi].len < 2);
        [blok, tek].forEach(grup => {
          for (let i = grup.length - 1; i > 0; i--) {
            const j = rnd(i + 1); const t = grup[i]; grup[i] = grup[j]; grup[j] = t;
          }
        });
        const sirali = blok.concat(tek);
        let hepsi = true;
        for (const qi of sirali) {
          if (!yerlestirmeyiDene(qi)) { hepsi = false; break; }
        }
        if (!hepsi) {
          geriYukle(M, WS, sn);
          // sarsıntı: aynı öğretmenin başka sınıflardaki birkaç dersini söküp bırak
          const hedef = M.parcalar[yeni[0]];
          const sokulan = [];
          M.parcalar.forEach((q, qi) => {
            if (q.oi === hedef.oi && q.gun >= 0 && sokulan.length < 8 && Math.random() < 0.35) {
              kaldir(M, WS, qi); sokulan.push(qi);
            }
          });
          kalan = yeni.concat(sokulan);
        } else {
          kisirTur = 0;
          kalan = M.parcalar.map((q, i) => i).filter(i => M.parcalar[i].gun < 0);
        }
      } else {
        kisirTur = 0;
        kalan = yeni;
      }
    }
    return M.parcalar.map((p, i) => i).filter(i => M.parcalar[i].gun < 0);
  }


  function enIyiAday(M, WS, pi, cands) {
    const p = M.parcalar[pi];
    let en = cands[0], enC = Infinity;
    for (let i = 0; i < cands.length; i++) {
      p.gun = cands[i][0]; p.saat = cands[i][1];
      yerlestir(M, WS, pi);
      const c = ogretmenMaliyet(M, WS, p.oi) + sinifDolulukPuani(M, WS, p.ci, cands[i][0])
        + derslikPuani(M, WS, p, cands[i][0]);
      kaldir(M, WS, pi);
      if (c < enC) { enC = c; en = cands[i]; }
    }
    return en;
  }

  /* ---------------- İyileştirme: yönlendirilmiş takas ---------------- *
   * Sınıfın tüm saatleri dolu olduğu için tek geçerli hamle, aynı sınıf
   * içinde EŞİT UZUNLUKTAKİ iki ders parçasının yerini değiştirmektir.
   * Bu, K5 (boşluksuzluk) kuralını hiçbir zaman bozmaz.
   * ------------------------------------------------------------------ */

  function takas(M, WS, ia, ib, esitKabul) {
    const pa = M.parcalar[ia], pb = M.parcalar[ib];
    if (ia === ib) return false;
    if (pa.sabit || pb.sabit) return false;
    if (M.atamalar[pa.ai].coklu || M.atamalar[pb.ai].coklu) return false;
    if (pa.ci !== pb.ci || pa.len !== pb.len) return false;
    if (pa.gun < 0 || pb.gun < 0) return false;
    if (pa.gun === pb.gun && pa.saat === pb.saat) return false;

    const oncekiA = ogretmenMaliyet(M, WS, pa.oi);
    const oncekiB = pa.oi === pb.oi ? 0 : ogretmenMaliyet(M, WS, pb.oi);
    const oncekiBos = esitKabul
      ? ogretmenBoslugu(M, WS, pa.oi) + (pa.oi === pb.oi ? 0 : ogretmenBoslugu(M, WS, pb.oi)) : 0;
    const ag = pa.gun, as = pa.saat, bg = pb.gun, bs = pb.saat;

    kaldir(M, WS, ia); kaldir(M, WS, ib);

    let ok = false;
    if (uygunMu(M, WS, pa, bg, bs)) {
      pa.gun = bg; pa.saat = bs; yerlestir(M, WS, ia);
      if (uygunMu(M, WS, pb, ag, as)) {
        pb.gun = ag; pb.saat = as; yerlestir(M, WS, ib);
        const yeniA = ogretmenMaliyet(M, WS, pa.oi);
        const yeniB = pa.oi === pb.oi ? 0 : ogretmenMaliyet(M, WS, pb.oi);
        const yeni = yeniA + yeniB, onceki = oncekiA + oncekiB;
        if (yeni < onceki) return true;
        // Eşit maliyetli takas ancak boşluğu gerçekten azaltıyorsa kabul edilir;
        // yoksa yan yürüyüş boşluğu başka kalemlerle takas edip artırabiliyor.
        if (esitKabul && yeni === onceki) {
          const yeniBos = ogretmenBoslugu(M, WS, pa.oi) +
            (pa.oi === pb.oi ? 0 : ogretmenBoslugu(M, WS, pb.oi));
          if (yeniBos < oncekiBos) return true;
        }
        kaldir(M, WS, ia); kaldir(M, WS, ib);
      } else {
        kaldir(M, WS, ia);
      }
    }
    // geri al
    pa.gun = ag; pa.saat = as; yerlestir(M, WS, ia);
    pb.gun = bg; pb.saat = bs; yerlestir(M, WS, ib);
    return ok;
  }

  /** Bir öğretmenin sorunlu günlerini bulur: boşluk / sarkma */
  function sorunluGunler(M, WS, oi) {
    const G = WS.G, H = WS.H;
    const ogr = M.ogretmenler[oi];
    const grid = WS.ogrGrid[oi];
    const ogleSonrasi = WS.cakisan ? WS.ayarlar.ikili.sabahDers : WS.ayarlar.ogleArasiSonrasi || 0;
    const out = [];
    for (let d = 0; d < G; d++) {
      
      let ilk = -1, son = -1, adet = 0, ogleden = 0, sabah = 0;
      for (let h = 0; h < H; h++) {
        if (grid[ix(d, h, H)] !== -1) {
          if (ilk < 0) ilk = h;
          son = h; adet++;
          if (ogleSonrasi > 0 && h >= ogleSonrasi) ogleden++; else sabah++;
        }
      }
      if (!adet) continue;
      const bosluk = (son - ilk + 1) - adet;
      const sarkma = ogleSonrasi > 0 && sabah > 0 && ogleden > 0 && adet <= ogleSonrasi;
      const tercihIhlal = (ogr.tercih === 'sabah' && ogleden > 0) || (ogr.tercih === 'ogleden_sonra' && sabah > 0);
      if (ogr.yogunluk || bosluk > 0 || sarkma || tercihIhlal || (ogr.bosGun === d && !ogr.bosGunHard)) {
        out.push({ d, ilk, son, adet, bosluk, sarkma, tercihIhlal });
      }
    }
    return out;
  }

  /** Üçlü döndürme: a→b'nin yeri, b→c'nin yeri, c→a'nın yeri.
   *  Üçü de aynı sınıftan ve aynı uzunlukta olmalı. İkili takasın tek başına
   *  iyileştiremediği, ama zincir halinde iyileşen durumları çözer. */
  function ucluDondur(M, WS, ia, ib, ic) {
    const pa = M.parcalar[ia], pb = M.parcalar[ib], pc = M.parcalar[ic];
    if (ia === ib || ib === ic || ia === ic) return false;
    if (pa.sabit || pb.sabit || pc.sabit) return false;
    if (M.atamalar[pa.ai].coklu || M.atamalar[pb.ai].coklu || M.atamalar[pc.ai].coklu) return false;
    if (pa.ci !== pb.ci || pb.ci !== pc.ci) return false;
    if (pa.len !== pb.len || pb.len !== pc.len) return false;
    if (pa.gun < 0 || pb.gun < 0 || pc.gun < 0) return false;

    const ois = [];
    [pa.oi, pb.oi, pc.oi].forEach(o => { if (ois.indexOf(o) < 0) ois.push(o); });
    const onceki = ois.reduce((t, o) => t + ogretmenMaliyet(M, WS, o), 0);
    const yer = [[pa.gun, pa.saat], [pb.gun, pb.saat], [pc.gun, pc.saat]];

    kaldir(M, WS, ia); kaldir(M, WS, ib); kaldir(M, WS, ic);
    const geri = () => {
      [[ia, pa, 0], [ib, pb, 1], [ic, pc, 2]].forEach(([i, p, z]) => {
        if (p.gun >= 0) kaldir(M, WS, i);
        p.gun = yer[z][0]; p.saat = yer[z][1]; yerlestir(M, WS, i);
      });
    };

    // a -> yer[1], b -> yer[2], c -> yer[0]
    if (!uygunMu(M, WS, pa, yer[1][0], yer[1][1])) { geri(); return false; }
    pa.gun = yer[1][0]; pa.saat = yer[1][1]; yerlestir(M, WS, ia);
    if (!uygunMu(M, WS, pb, yer[2][0], yer[2][1])) { kaldir(M, WS, ia); geri(); return false; }
    pb.gun = yer[2][0]; pb.saat = yer[2][1]; yerlestir(M, WS, ib);
    if (!uygunMu(M, WS, pc, yer[0][0], yer[0][1])) {
      kaldir(M, WS, ia); kaldir(M, WS, ib); geri(); return false;
    }
    pc.gun = yer[0][0]; pc.saat = yer[0][1]; yerlestir(M, WS, ic);

    const yeni = ois.reduce((t, o) => t + ogretmenMaliyet(M, WS, o), 0);
    if (yeni < onceki) return true;
    kaldir(M, WS, ia); kaldir(M, WS, ib); kaldir(M, WS, ic);
    geri();
    return false;
  }

  /** Bir öğretmenin boşluklarını DOĞRUDAN hedefleyip kapatmaya çalışır.
   *  Rastgele takas denemek yerine, boş kalan saati kaplayan parçayı bulup
   *  öğretmenin başka bir parçasıyla yer değiştirmeyi dener. */
  function boslukOnar(M, WS, oi, ogrParca, esitKabul, sinifParca, ucluDeneme) {
    const G = WS.G, H = WS.H;
    const ogr = M.ogretmenler[oi];
    const grid = WS.ogrGrid[oi];
    const kendi = ogrParca[oi];
    if (!kendi || kendi.length < 2) return 0;
    let kazanim = 0;

    for (let d = 0; d < G; d++) {
              // nöbet gününde boşluk serbest
      let ilk = -1, son = -1;
      for (let h = 0; h < H; h++) if (grid[ix(d, h, H)] !== -1) { if (ilk < 0) ilk = h; son = h; }
      if (ilk < 0 || son - ilk < 1) continue;

      for (let h = ilk + 1; h < son; h++) {
        if (grid[ix(d, h, H)] !== -1) continue;   // burada dersi var
        // Bu boş saati kapatacak takası ara
        for (let z = 0; z < kendi.length; z++) {
          const ia = kendi[z];
          const pa = M.parcalar[ia];
          if (pa.gun < 0 || pa.sabit || M.atamalar[pa.ai].coklu) continue;
          const yerel = h - M.siniflar[pa.ci].ofset;
          if (yerel < 0 || yerel >= M.siniflar[pa.ci].gunUzunluk[d]) continue;
          if (pa.gun === d && pa.saat <= yerel && yerel < pa.saat + pa.len) continue;
          // pa'nın sınıfında (d,h) saatini kaplayan parça
          const ib = WS.sinifGrid[pa.ci][ix(d, yerel, H)];
          if (ib === -1 || ib === ia) continue;
          const pb = M.parcalar[ib];
          if (pb.len !== pa.len || pb.gun !== d || pb.saat !== yerel) continue;
          if (takas(M, WS, ia, ib, esitKabul)) { kazanim++; break; }
          // İkili takas tutmadıysa üçlü döndürmeyi dene: pa boşluğa girsin,
          // oradaki parça üçüncü bir yere, o da pa'nın yerine geçsin.
          if (ucluDeneme) {
            const aday = sinifParca[pa.ci] || [];
            let oldu = false;
            for (let q = 0; q < aday.length && q < 14; q++) {
              const ic = aday[(q * 7 + z) % aday.length];
              if (ic === ia || ic === ib) continue;
              if (M.parcalar[ic].len !== pa.len) continue;
              if (ucluDondur(M, WS, ia, ib, ic)) { kazanim++; oldu = true; break; }
            }
            if (oldu) break;
          }
        }
      }
    }
    return kazanim;
  }

  /** Gün birleştirme: öğretmenin en az dersi olan gününü boşaltıp dersleri
   *  zaten okulda olduğu günlere taşımayı dener. Hem gün sayısını hem de
   *  dağınıklıktan doğan boşlukları azaltır. takas() yalnızca maliyet
   *  düşüyorsa kabul ettiği için boşluk yaratan taşımalar reddedilir. */
  function gunBirlestir(M, WS, oi, ogrParca, sinifParca) {
    const G = WS.G, H = WS.H;
    const ogr = M.ogretmenler[oi];
    const grid = WS.ogrGrid[oi];
    const kendi = ogrParca[oi];
    if (!kendi || kendi.length < 2) return 0;

    const gunAdet = [];
    for (let d = 0; d < G; d++) {
      let n = 0;
      for (let h = 0; h < H; h++) if (grid[ix(d, h, H)] !== -1) n++;
      gunAdet.push(n);
    }
    const calisilan = gunAdet.filter(n => n > 0).length;
    if (calisilan < 2) return 0;
    // en hafif çalışılan gün
    let hedefGun = -1, enAz = Infinity;
    for (let d = 0; d < G; d++) {
      if (!gunAdet[d] || ogr.nobetGunu === d) continue;
      if (gunAdet[d] < enAz) { enAz = gunAdet[d]; hedefGun = d; }
    }
    if (hedefGun < 0) return 0;

    let kazanim = 0;
    for (let z = 0; z < kendi.length; z++) {
      const ia = kendi[z];
      const pa = M.parcalar[ia];
      if (pa.gun !== hedefGun || pa.sabit || M.atamalar[pa.ai].coklu) continue;
      const aday = sinifParca[pa.ci] || [];
      for (let q = 0; q < aday.length; q++) {
        const ib = aday[q];
        if (ib === ia) continue;
        const pb = M.parcalar[ib];
        if (pb.len !== pa.len || pb.gun === hedefGun) continue;
        if (!gunAdet[pb.gun]) continue;          // öğretmen o gün zaten okulda olmalı
        if (takas(M, WS, ia, ib)) { kazanim++; break; }
      }
    }
    return kazanim;
  }

  function iyilestir(M, WS, limitMs, onProgress, derin) {
    const t0 = Date.now();
    const P = M.parcalar.length;
    if (!P) return 0;

    // sınıf -> parçalar dizini
    const sinifParcalari = M.siniflar.map(() => []);
    M.parcalar.forEach((p, i) => {
      if (p.gun >= 0 && !p.sabit && !M.atamalar[p.ai].coklu) sinifParcalari[p.ci].push(i);
    });
    // öğretmen -> parçalar dizini (hedefli boşluk onarımı için)
    const ogrParca = M.ogretmenler.map(() => []);
    M.parcalar.forEach((p, i) => {
      if (p.gun >= 0 && !p.sabit && !M.atamalar[p.ai].coklu && ogrParca[p.oi]) ogrParca[p.oi].push(i);
    });

    let sonBildirim = 0;
    let tur = 0;
    let bosTur = 0;
    let enIyiGoruntu = null, enIyiMaliyet = Infinity, sonKazanc = Date.now();
    const bosTurSiniri = derin ? 25 : 3;

    while (Date.now() - t0 < limitMs) {
      tur++;

      /* --- 1. AŞAMA: boşlukları doğrudan hedefle --- */
      // Önce en çok boşluğu olan öğretmenler. Derin turlarda ara sıra eşit
      // maliyetli takaslar da kabul edilir; yoksa yerel en iyide takılıp kalıyor.
      const bosluklu = M.ogretmenler
        .map((o, i) => ({ i, b: ogretmenBoslugu(M, WS, i) }))
        .filter(x => x.b > 0)
        .sort((a, b) => b.b - a.b);
      let onarim = 0;
      const esitKabul = derin && (tur % 4 === 0);
      for (let n = 0; n < bosluklu.length; n++) {
        if (Date.now() - t0 > limitMs) break;
        onarim += boslukOnar(M, WS, bosluklu[n].i, ogrParca, esitKabul,
          sinifParcalari, derin);
        if (derin) onarim += gunBirlestir(M, WS, bosluklu[n].i, ogrParca, sinifParcalari);
      }
      if (onProgress && Date.now() - sonBildirim > 500) {
        sonBildirim = Date.now();
        onProgress(Math.round(toplamMaliyet(M, WS)));
      }
      if (Date.now() - t0 > limitMs) break;
      // maliyeti yüksek öğretmenleri öne al
      const maliyetler = M.ogretmenler.map((o, i) => ({ i, c: ogretmenMaliyet(M, WS, i) }))
        .filter(x => x.c > W.calismaGunu * WS.G)
        .sort((a, b) => b.c - a.c);
      if (!maliyetler.length) break;

      let iyilesme = 0;
      const kacKisi = Math.min(maliyetler.length, 14);
      for (let n = 0; n < kacKisi; n++) {
        if (Date.now() - t0 > limitMs) break;
        const oi = maliyetler[rnd(kacKisi)].i;
        const gunler = sorunluGunler(M, WS, oi);
        for (const g of gunler) {
          // bu öğretmenin o günkü parçaları
          const kendi = [];
          for (let h = 0; h < WS.H; h++) {
            const v = WS.ogrGrid[oi][ix(g.d, h, WS.H)];
            if (v !== -1 && kendi.indexOf(v) < 0) kendi.push(v);
          }
          // ayrıca diğer günlerdeki parçaları da taşımayı dene
          const hepsi = [];
          M.parcalar.forEach((p, i) => {
            if (p.oi === oi && p.gun >= 0 && !p.sabit && !M.atamalar[p.ai].coklu) hepsi.push(i);
          });

          let bulundu = false;
          for (const ia of hepsi) {
            const pa = M.parcalar[ia];
            const adaylarListe = sinifParcalari[pa.ci];
            for (let z = 0; z < adaylarListe.length; z++) {
              const ib = adaylarListe[z];
              if (ib === ia) continue;
              if (M.parcalar[ib].len !== pa.len) continue;
              if (takas(M, WS, ia, ib)) { iyilesme++; bulundu = true; break; }
            }
            if (bulundu) break;
          }
        }
      }

      if (Date.now() - sonBildirim > 500) {
        sonBildirim = Date.now();
        if (onProgress) onProgress(Math.round(toplamMaliyet(M, WS)));
      }
      if (!iyilesme && !onarim) bosTur++; else bosTur = 0;

      /* --- Takıldıysa: sars ve yeniden dene (yinelemeli yerel arama) ---
         Sadece "iyileştiren hamle" kabul eden arama hızla yerel en iyide
         kalıyor ve boşluklar olduğu yerde donuyor. Burada en iyi durum
         saklanır, program birkaç rastgele takasla sarsılır ve arama devam
         eder; daha kötüye giderse saklanan duruma dönülür. */
      if (derin && bosTur > 2) {
        const simdiki = toplamMaliyet(M, WS);
        if (!enIyiGoruntu || simdiki < enIyiMaliyet) {
          enIyiMaliyet = simdiki; enIyiGoruntu = anlikGoruntu(M, WS);
          sonKazanc = Date.now();
        } else if (simdiki > enIyiMaliyet) {
          geriYukle(M, WS, enIyiGoruntu);
        }
        // Boşluk tamamen bittiyse dur. Yoksa, bir süredir hiç kazanç yoksa dur —
        // küçük okullarda bütün süreyi boş yere harcamanın anlamı yok, ama
        // ölçüt tur sayısı değil SÜRE olmalı: turlar küçük okulda saniyede
        // onlarca dönüyor ve sayaç arama daha ısınmadan dolabiliyor.
        if (toplamBosluk(M, WS) === 0) break;
        if (Date.now() - sonKazanc > Math.max(10000, limitMs * 0.3)) break;
        if (Date.now() - t0 > limitMs - 500) break;
        sarsIntiVer(M, WS, sinifParcalari);
        bosTur = 0;
        continue;
      }
      if (bosTur > bosTurSiniri) break;   // yerel en iyiye takıldı
    }
    // Derin turda en iyi bulunan duruma dön
    if (derin && enIyiGoruntu && toplamMaliyet(M, WS) > enIyiMaliyet) {
      geriYukle(M, WS, enIyiGoruntu);
    }
    return toplamMaliyet(M, WS);
  }

  /** Programı küçük ölçekte bozar: rastgele sınıflarda eşit uzunlukta
   *  birkaç parçayı maliyete bakmadan yer değiştirir. Aramanın yerel
   *  en iyiden çıkmasını sağlar. */
  function sarsIntiVer(M, WS, sinifParcalari) {
    const kacSinif = Math.max(2, Math.round(M.siniflar.length * 0.12));
    for (let n = 0; n < kacSinif; n++) {
      const ci = rnd(M.siniflar.length);
      const liste = sinifParcalari[ci];
      if (!liste || liste.length < 2) continue;
      for (let deneme = 0; deneme < 3; deneme++) {
        const ia = liste[rnd(liste.length)], ib = liste[rnd(liste.length)];
        if (ia === ib) continue;
        const pa = M.parcalar[ia], pb = M.parcalar[ib];
        if (pa.len !== pb.len || pa.sabit || pb.sabit) continue;
        if (M.atamalar[pa.ai].coklu || M.atamalar[pb.ai].coklu) continue;
        if (pa.gun < 0 || pb.gun < 0) continue;
        const ag = pa.gun, as = pa.saat, bg = pb.gun, bs = pb.saat;
        kaldir(M, WS, ia); kaldir(M, WS, ib);
        if (uygunMu(M, WS, pa, bg, bs)) {
          pa.gun = bg; pa.saat = bs; yerlestir(M, WS, ia);
          if (uygunMu(M, WS, pb, ag, as)) {
            pb.gun = ag; pb.saat = as; yerlestir(M, WS, ib);
            break;                       // sarsıntı uygulandı
          }
          kaldir(M, WS, ia);
        }
        pa.gun = ag; pa.saat = as; yerlestir(M, WS, ia);
        pb.gun = bg; pb.saat = bs; yerlestir(M, WS, ib);
      }
    }
  }

  /** Bütün öğretmenlerin nöbet günü dahil toplam boşluğu */
  // İkinci aşama. Şubede bitişik blokları döndür veya eşit uzunlukta
  // iki aralığı değiştir. Geçici çakışmalara yalnızca arama kopyasında
  // izin ver. En iyi geçerli konumu özgün kurallarla tekrar kur.
  function dengele(M, ws, bitis, bildir, tercihCarpani = 1) {
    const {G,H}=ws, O=M.ogretmenler, N=O.length, L=G*H, P=M.parcalar;
    if(ws.cakisan || H<2 || H>12 || Date.now()>=bitis || !P.length) return;
    if(ws.sinifGrid.length*P.length>4000000)return;
    const grids=ws.sinifGrid.map(a=>a.slice()), best=grids.map(a=>a.slice());
    const frozen=P.map(p=>p.sabit||!!M.atamalar[p.ai].havuzId);
    const count=Array.from({length:N+M.derslikler.length},()=>new Int16Array(L));
    const mask=new Int32Array(N*G), days=new Int16Array(N), load=new Int16Array(N);
    const teacher=grids.map(()=>new Int32Array(P.length));
    const room=grids.map(()=>new Int32Array(P.length));
    const subject=grids.map(()=>new Array(P.length));
    P.forEach((p,x)=>{
      for(const u of M.atamalar[p.ai].uyeler){
        teacher[u.ci][x]=u.oi; room[u.ci][x]=u.di; subject[u.ci][x]=u.dersId;
        load[u.oi]+=p.len;
      }
    });
    const target=O.map((o,i)=>o.idareci?0:Math.min(load[i],G-1));
    const size=1<<H, pop=new Uint8Array(size);
    for(let m=1;m<size;m++)pop[m]=pop[m>>1]+(m&1);
    const cost=new Int32Array(N*size), max=O.map(o=>o.maxGunluk||H);
    const lunch=ws.ayarlar.ogleArasiSonrasi||Math.ceil(H/2);
    const morning=(1<<Math.min(H,lunch))-1;
    const blocked=new Uint8Array(N*L);
    O.forEach((o,i)=>{
      for(let d=0;d<G;d++)if(o.kapaliGunler.includes(d)||(d===o.bosGun&&o.bosGunHard))
        blocked.fill(1,i*L+d*H,i*L+(d+1)*H);
      for(const [d,h] of o.kapaliSaatler)if(h<H)blocked[i*L+d*H+h]=1;
      for(let m=1;m<size;m++){
        const n=pop[m],last=31-Math.clz32(m),first=31-Math.clz32(m&-m);
        const gap=last-first+1-n;
        const wrong=o.tercih==='sabah'?pop[m&~morning]:o.tercih==='ogleden_sonra'?pop[m&morning]:0;
        const edge=o.yogunluk==='ilk'?first:o.yogunluk==='son'?H-1-last:0;
        cost[i*size+m]=gap*32+Math.max(0,gap-1)*60+(n===1?10:0)+Math.max(0,n-6)*5+
          Math.round((wrong*2+edge*5)*tercihCarpani)+Math.max(0,n-max[i])*350;
      }
    });
    const gaps=new Int8Array(size);
    for(let m=1;m<size;m++)gaps[m]=32-Math.clz32(m)-(31-Math.clz32(m&-m))-pop[m];
    let score=0, violations=0, missing=target.reduce((a,b)=>a+b,0),holes=0;
    function change(c,x,pos,v){
      const u=teacher[c][x],r=room[c][x],d=(pos/H)|0,j=u*G+d,old=mask[j],bit=1<<(pos%H);
      const n=count[u][pos]+=v;
      const m=mask[j]=n?old|bit:old&~bit;
      holes+=gaps[m]-gaps[old];
      let collisions=n>(v>0?1:0)?v:0;
      if(r>=0 && (count[N+r][pos]+=v)>(v>0?1:0))collisions+=v;
      violations+=collisions+(pop[m]>max[u]?1:0)-(pop[old]>max[u]?1:0);
      score+=collisions*65+cost[u*size+m]-cost[u*size+old];
      if(!m||!old){
        const prev=days[u],delta=m?1:-1;
        days[u]+=delta;
        const diff=Math.max(0,target[u]-days[u])-Math.max(0,target[u]-prev);
        missing+=diff;score+=diff*320;
        if(O[u].bosGun===d)score+=delta*Math.round((65+O[u].oncelik*5)*tercihCarpani);
      }
    }
    for(let c=0;c<grids.length;c++)for(let i=0;i<L;i++)if(grids[c][i]>=0)change(c,grids[c][i],i,1);
    function valid(c,a,start){
      const end=start+M.siniflar[c].gunUzunluk[start/H];
      for(let i=start;i<end;i++){
        const x=a[i],p=P[x],b=M.atamalar[p.ai];
        if(blocked[teacher[c][x]*L+i]||i-start<b.enErken||i-start>b.enGec)return false;
        if(i>=start+2&&subject[c][x]===subject[c][a[i-1]]&&subject[c][x]===subject[c][a[i-2]])return false;
        if(i>start&&x===a[i-1])continue;
        if(i>start&&P[a[i-1]].ai===p.ai)return false;
        let n=1;
        for(let j=start;j<i;j++)if(P[a[j]].ai===p.ai&&(j===start||a[j-1]!==a[j]))n++;
        if(n>b.gunlukAzamiBlok)return false;
      }
      return true;
    }
    function edge(a,i){return i%H===0||a[i]!==a[i-1];}
    let low=score, lowMiss=missing, lowHoles=holes, seed=(Math.random()*0xffffffff)>>>0||1;
    function random(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0;}
    const tmp=new Int32Array(L);
    let now=Date.now(),start=now,span=Math.max(1,bitis-start),next=start+5000;
    let temp=22, focus=false, safe=false;
    for(let it=0;;it++){
      if(!(it&32767)){
        now=Date.now();if(now>=bitis)break;
        const fraction=(now-start)/span;
        focus=fraction>=.63;
        temp=focus?1+14*(1-((fraction-.63)/.37*3)%1)**2:1+22*(1-fraction/.63)**2;
        // Geçici bir çakışmaya takılı kalırsak kalan sürede yalnızca
        // geçerli komşular üzerinden en iyi kayıttan devam et.
        if(!safe&&fraction>.74&&violations&&lowHoles>Math.max(8,N/3)){
          safe=true;
          for(let c=0;c<grids.length;c++)for(let j=0;j<L;j++){
            if(grids[c][j]===best[c][j])continue;
            change(c,grids[c][j],j,-1);
            grids[c][j]=best[c][j];change(c,grids[c][j],j,1);
          }
        }
        if(safe)temp=1+17*((1-fraction)/.26)**2;
        if(!lowHoles&&!lowMiss&&fraction>.7)break;
        if(now>=next){bildir({asama:'kurma',mesaj:'En iyi ara boşluk '+lowHoles+' saat. Kalan süre '+Math.ceil((bitis-now)/1000)+' sn.'});next=now+5000;}
      }
      const c=random()%grids.length,a=grids[c],p=random()%L,day=p-p%H;
      if(a[p]<0||!edge(a,p)||frozen[a[p]])continue;
      let q,w,end,rotate=it%5===0;
      if(rotate){
        if(p%H===H-1)continue;
        q=p+1+random()%(day+H-p-1);
        end=q+1+random()%(day+H-q);w=end-p;
      }else{
        q=random()%L;w=1+random()%Math.min(3,H);end=q+w;
        if(Math.abs(p-q)<w||p%H+w>H||q%H+w>H||!edge(a,p+w))continue;
      }
      if(!edge(a,q)||!edge(a,end))continue;
      let ok=true;
      for(let i=0;i<w;i++){
        if(a[p+i]<0||frozen[a[p+i]]||(!rotate&&(a[q+i]<0||frozen[a[q+i]]))){ok=false;break;}
        tmp[p+i]=a[p+i];if(!rotate)tmp[q+i]=a[q+i];
      }
      if(!ok)continue;
      for(let i=0;i<w;i++){
        a[p+i]=rotate?tmp[p+(i+q-p)%w]:tmp[q+i];
        if(!rotate)a[q+i]=tmp[p+i];
      }
      const other=q-q%H,old=score,prevHoles=holes,prevMiss=missing,prevViolations=violations;
      ok=valid(c,a,day)&&(day===other||valid(c,a,other));
      if(ok){
        for(let i=0;i<(rotate?w:2*w);i++){
          const j=i<w?p+i:q+i-w;
          change(c,tmp[j],j,-1);change(c,a[j],j,1);
        }
        // Son aşamada kalan boşluklar için tercih maliyetinin etkisini azalt.
        const delta=focus ? 0.4*(score-old)+20*(holes-prevHoles)+150*(missing-prevMiss)+45*(violations-prevViolations):score-old;
        if((safe&&violations)||(delta>0&&random()/4294967296>Math.exp(-delta/temp))){
          for(let i=0;i<(rotate?w:2*w);i++){
            const j=i<w?p+i:q+i-w;
            change(c,a[j],j,-1);change(c,tmp[j],j,1);
          }
          ok=false;
        }else if(!violations&&(missing<lowMiss||(missing===lowMiss&&
          (holes<lowHoles||(holes===lowHoles&&score<low))))){
          lowHoles=holes;lowMiss=missing;
          low=score;
          for(let i=0;i<grids.length;i++)best[i].set(grids[i]);
        }
      }
      if(!ok)for(let i=0;i<w;i++){a[p+i]=tmp[p+i];if(!rotate)a[q+i]=tmp[q+i];}
    }
    const backup=anlikGoruntu(M,ws);
    for(let i=0;i<P.length;i++)if(!frozen[i])kaldir(M,ws,i);
    for(const a of best)for(let j=0;j<L;j++){
      const x=a[j];if(x<0||frozen[x]||(j%H&&a[j-1]===x))continue;
      const p=P[x],d=(j/H)|0,h=j%H;
      if(!uygunMu(M,ws,p,d,h)){geriYukle(M,ws,backup);return;}
      p.gun=d;p.saat=h;yerlestir(M,ws,x);
    }
  }

  function toplamBosluk(M, WS) {
    let t = 0;
    for (let i = 0; i < M.ogretmenler.length; i++) t += ogretmenBoslugu(M, WS, i);
    return t;
  }

  /** Bir öğretmenin nöbet günü dahil toplam boşluğu */
  function ogretmenBoslugu(M, WS, oi) {
    const G = WS.G, H = WS.H;
    const ogr = M.ogretmenler[oi];
    const grid = WS.ogrGrid[oi];
    let b = 0;
    for (let d = 0; d < G; d++) {
      
      let ilk = -1, son = -1, adet = 0;
      for (let h = 0; h < H; h++) if (grid[ix(d, h, H)] !== -1) { if (ilk < 0) ilk = h; son = h; adet++; }
      if (adet) b += (son - ilk + 1) - adet;
    }
    return b;
  }

  /* ---------------- Ana giriş ---------------- */

  /** Belirli sayıda isteği feda ederek çözmeyi dener */
  function tekSeferCoz(state, gevsetilen, opt, onP, iyilestirsin) {
    let enIyi = null;
    const sonTarih = opt.sonTarih || Infinity;
    for (let deneme = 0; deneme < opt.deneme; deneme++) {
      if (Date.now() > sonTarih && enIyi) break;
      const M = buildModel(state, gevsetilen);
      const WS = createWorkspace(M, state.ayarlar);
      const basarisiz = kur(M, WS, Math.max(1, Math.min(opt.kurmaMs, sonTarih - Date.now())));
      const yerlesen = M.parcalar.length - basarisiz.length;
      if (!basarisiz.length) {
        if (iyilestirsin !== false) {
          iyilestir(M, WS, Math.max(0, Math.min(opt.iyilestirmeMs, sonTarih - Date.now())), c => onP({ asama: 'iyilestirme', maliyet: c }));
        }
        const maliyet = toplamMaliyet(M, WS);
        if (!enIyi || !enIyi.tamam || maliyet < enIyi.maliyet) enIyi = { M, WS, tamam: true, maliyet, basarisiz: [] };
      } else if (!enIyi || (!enIyi.tamam && yerlesen > (enIyi.yerlesen || 0))) {
        enIyi = { M, WS, tamam: false, maliyet: toplamMaliyet(M, WS), basarisiz, yerlesen };
      }
      onP({ asama: 'deneme', deneme: deneme + 1, toplam: opt.deneme, yerlesen, hedef: M.parcalar.length,
        maliyet: enIyi && enIyi.tamam ? Math.round(enIyi.maliyet) : null });
      if (enIyi && enIyi.tamam && iyilestirsin === false) break;
      if (Date.now() > sonTarih) break;
    }
    return enIyi;
  }

  function gevsekHarita(liste, k) {
    const h = {};
    for (let i = 0; i < k && i < liste.length; i++) h[liste[i].anahtar] = true;
    return h;
  }

  function coz(state, options) {
    const opt = Object.assign({ deneme: 6, kurmaMs: 4000, iyilestirmeMs: 4000, toplamMs: 90000 }, options || {});
    opt.sonTarih = Date.now() + opt.toplamMs;
    const onP = opt.onProgress || function () {};
    const onKontrol = dogrula(state);
    if (onKontrol.hatalar.length) return { ok: false, hatalar: onKontrol.hatalar, uyarilar: onKontrol.uyarilar };

    const liste = gevsetmeListesi(state);
    const aramaSonu = Date.now() + opt.toplamMs * 0.65;
    const hizli = Object.assign({}, opt, { deneme: Math.max(3, Math.round(opt.deneme / 2)), sonTarih: aramaSonu });
    let sonuc = tekSeferCoz(state, {}, opt, onP);
    let k = 0;

    if (!sonuc.tamam && liste.length) {
      let lo = 0, hi = -1, adim = 1;
      while (adim <= liste.length && Date.now() < aramaSonu) {
        const r = tekSeferCoz(state, gevsekHarita(liste, adim), hizli, onP, false);
        if (r.tamam) { hi = adim; break; }
        lo = adim; adim = Math.min(adim * 2, liste.length) === adim ? adim + 1 : adim * 2;
        if (adim > liste.length) break;
      }
      if (hi < 0) hi = liste.length;
      while (hi - lo > 1 && Date.now() < aramaSonu) {
        const orta = Math.floor((lo + hi) / 2);
        const r = tekSeferCoz(state, gevsekHarita(liste, orta), hizli, onP, false);
        if (r.tamam) hi = orta; else lo = orta;
      }
      k = hi;
      sonuc = tekSeferCoz(state, gevsekHarita(liste, k),
        Object.assign({}, opt, { sonTarih: Math.max(Date.now() + 4000, opt.sonTarih) }), onP);
    }

    if(sonuc.tamam && !sonuc.WS.cakisan && opt.sonTarih-Date.now()>500){
      dengele(sonuc.M,sonuc.WS,Math.min(Date.now()+opt.iyilestirmeMs,opt.sonTarih-150),onP);
      sonuc.maliyet=toplamMaliyet(sonuc.M,sonuc.WS);
    }
    const feragat = liste.slice(0, k);
    const program = programaDonustur(state, sonuc.M, sonuc.WS);
    const rapor = raporla(state, sonuc.M, sonuc.WS, sonuc, feragat, onKontrol.uyarilar);
    return { ok: sonuc.tamam, program, rapor, maliyet: Math.round(sonuc.maliyet) };
  }

  /** Arayüzü kilitlememek için aralarda nefes alan sürüm */
  /** Okulun büyüklüğüne göre önerilen azami hesaplama süresi (saniye).
   *  Sabit süre büyük okullarda yetmiyor; feragat araması yarıda kalıp
   *  gereğinden çok istek feda ediliyordu. */
  function parcaSayisi(state) {
    const G = (state.ayarlar.gunler || []).length || 5;
    return (state.dagitim || []).reduce((t, a) =>
      t + parcala(Number(a.haftalikSaat) || 0, a.bolunme, G).length, 0);
  }

  function onerilenSure(state) {
    const sinif = (state.siniflar || []).length;
    const istek = gevsetmeListesi(state).length;
    const sn = 15 + sinif * 4 + istek * 3 + parcaSayisi(state) * 0.08;
    return Math.max(45, Math.min(900, Math.round(sn)));
  }

  /** Okul büyüklüğüne göre önerilen hesaplama ayarları.
   *  Küçük okulda sabit 2,5 sn kurma süresi yeterken 40 şubede yetmiyor;
   *  yetmeyince yoklamalar "kurulamıyor" sanılıp fazladan istek feda ediliyor. */
  function onerilenAyar(state) {
    const parca = parcaSayisi(state);
    return {
      deneme: 6,
      kurmaMs: Math.max(2500, Math.min(12000, Math.round(600 + parca * 6))),
      iyilestirmeMs: Math.max(1800, Math.min(8000, Math.round(parca * 4))),
      toplamSure: onerilenSure(state),
    };
  }

  async function tekTurAsync(state, options) {
    const opt = Object.assign({ deneme: 6, kurmaMs: 2500, iyilestirmeMs: 1800, toplamMs: 90000 }, options || {});
    opt.sonTarih = Math.min(options?.sonTarih ?? Infinity, Date.now() + opt.toplamMs);
    const onP = opt.onProgress || function () {};
    const nefes = () => new Promise(r => setTimeout(r, 8));

    const onKontrol = dogrula(state);
    if (onKontrol.hatalar.length) return { ok: false, hatalar: onKontrol.hatalar, uyarilar: onKontrol.uyarilar };

    const liste = gevsetmeListesi(state);
    const baslangic = Date.now();
    // Bütçe üç parçaya ayrılır: ilk deneme · feragat araması · son kurulum.
    // Arama parçası kendi içinde "kaç feragat yeter" sorusunu yanıtlar; bitmezse
    // bulunan en iyi değer kullanılır ve bunun kesin olmadığı rapora yazılır.
    const ilkSonu   = baslangic + opt.toplamMs * 0.25;
    const probSonu  = baslangic + opt.toplamMs * 0.50;
    const aramaSonu = baslangic + opt.toplamMs * 0.75;
    // Yoklama yalnızca "kurulabiliyor mu" sorusunu sorar; kalite aranmaz.
    const hizli = Object.assign({}, opt, {
      deneme: 2,
      kurmaMs: Math.max(1200, Math.round(opt.kurmaMs * 0.6)),
      iyilestirmeMs: 0,
    });
    // Yeni deneme daha kötü sonuçlanırsa daha az eksik veya tam olanı koru.
    let yedek = null;
    const sakla = (r, adet) => {
      if (!yedek || r.basarisiz.length < yedek.r.basarisiz.length ||
          (r.basarisiz.length === yedek.r.basarisiz.length && adet < yedek.adet)) yedek = {r,adet};
      return r;
    };
    const yokla = (adet, sonTarih) => sakla(tekSeferCoz(
      state, gevsekHarita(liste, adet),
      Object.assign({}, hizli, { sonTarih: Math.min(sonTarih, aramaSonu) }), onP, false), adet);

    onP({ asama: 'kurma', mesaj: 'Kesin kurallar korunarak tüm tercihler değerlendiriliyor...' });
    await nefes();
    let sonuc = tekSeferCoz(state, {}, Object.assign({}, opt, { sonTarih: ilkSonu }), onP);
    await nefes();
    let k = 0, kesildi = false;

    if (!sonuc.tamam && liste.length) {
      let lo = 0, hi = -1, adim = 1;
      sakla(sonuc, 0);
      // 1) Üstel yoklama: kurulabilen ilk feragat sayısını bul
      while (adim <= liste.length && Date.now() < probSonu) {
        onP({ asama: 'kurma', mesaj: 'Bütün istekler aynı anda karşılanamıyor. ' + adim +
          ' istekten feragat ederek deneniyor...' });
        await nefes();
        const r = yokla(adim, probSonu);
        await nefes();
        if (r && r.tamam) { hi = adim; break; }
        lo = adim;
        const yeni = adim * 2;
        adim = yeni > liste.length ? (adim < liste.length ? liste.length : adim + 1) : yeni;
      }
      if (hi < 0) {
        // Süre doldu ya da hiçbir yoklama tutmadı: üst sınır listenin tamamı.
        // ESKİ HATA: burada ikili arama atlanıyor ve BÜTÜN istekler feda ediliyordu.
        hi = liste.length;
        if (Date.now() >= probSonu) kesildi = true;
      }

      // 2) İkili arama — yoklama süresi dolmuş olsa bile kendi bütçesiyle çalışır
      while (hi - lo > 1 && Date.now() < aramaSonu) {
        const orta = Math.floor((lo + hi) / 2);
        onP({ asama: 'kurma', mesaj: 'En az sayıda feragat aranıyor... (' + orta + ' istek deneniyor)' });
        await nefes();
        const r = yokla(orta, aramaSonu);
        await nefes();
        if (r && r.tamam) { hi = orta; kesildi = false; } else lo = orta;
      }
      if (hi - lo > 1) kesildi = true;   // aralık kapanmadan süre bitti
      k = hi;

      onP({ asama: 'kurma', mesaj: (kesildi ? 'Süre sınırına gelindi; ' : 'En uygun çözüm ') +
        k + ' feragatle kuruluyor...' });
      await nefes();
      const sonOpt = Object.assign({}, opt, { sonTarih: opt.sonTarih });
      sonuc = tekSeferCoz(state, gevsekHarita(liste, k), sonOpt, onP);
      if (!sonuc.tamam && yedek.r.basarisiz.length <= sonuc.basarisiz.length) {
        sonuc = yedek.r;
        k = yedek.adet;
      }
      await nefes();
      // 3) Son bir ucuz deneme: bir eksiğiyle de kuruluyor mu?
      if (sonuc && sonuc.tamam && k > 0 && Date.now() < opt.sonTarih - 3000) {
        const r = tekSeferCoz(state, gevsekHarita(liste, k - 1),
          Object.assign({}, hizli, { sonTarih: opt.sonTarih - 1500 }), onP, false);
        if (r && r.tamam) {
          k = k - 1; kesildi = true;
          sonuc = tekSeferCoz(state, gevsekHarita(liste, k),
            Object.assign({}, opt, { sonTarih: opt.sonTarih }), onP);
          if (!sonuc.tamam) sonuc = r;
        }
      }
    }

    /* --- SON CİLA: kalan bütçenin tamamı boşluk kapatmaya harcanır ---
       Kurulum çoğu zaman süre dolmadan biter; eskiden bu zaman boşa gidiyor,
       öğretmenlerde kapatılabilecek boşluklar kalıyordu. */
    if (sonuc && sonuc.tamam) {
      const kalan = opt.sonTarih - Date.now() - 1200;
      if (kalan > 2500) {
        const onceB = toplamBosluk(sonuc.M, sonuc.WS);
        onP({ asama: 'kurma', mesaj: 'Program kuruldu. Kalan ' + Math.round(kalan / 1000) +
          ' saniye öğretmen boşluklarını kapatmaya harcanıyor (şu an ' + onceB + ' boş saat)...' });
        await nefes();
        if(!sonuc.WS.cakisan) dengele(sonuc.M,sonuc.WS,Math.min(opt.sonTarih-250,Date.now()+Math.max(1200,sonuc.M.parcalar.length*100)),onP,opt.tercihCarpani || 1);
        else iyilestir(sonuc.M, sonuc.WS, kalan, c => onP({ asama: 'iyilestirme', maliyet: c }), true);
        await nefes();
        sonuc.maliyet = toplamMaliyet(sonuc.M, sonuc.WS);
        onP({ asama: 'kurma', mesaj: 'Boşluk kapatma bitti: ' + onceB + ' → ' +
          toplamBosluk(sonuc.M, sonuc.WS) + ' boş saat.' });
        await nefes();
      }
    }

    const feragat = liste.slice(0, k);
    const program = programaDonustur(state, sonuc.M, sonuc.WS);
    const rapor = raporla(state, sonuc.M, sonuc.WS, sonuc, feragat, onKontrol.uyarilar);
    rapor.aramaKesildi = kesildi;
    if (kesildi && k > 0) {
      rapor.uyarilar.unshift('Süre sınırına gelindiği için "en az kaç istekten feragat edilmeli" ' +
        'sorusu sonuna kadar araştırılamadı. Şu an ' + k + ' istek feda edilmiş görünüyor, ' +
        'ama daha azıyla da kurulabilir. Program Oluştur ekranından süreyi artırıp ' +
        'yeniden çalıştırırsanız bu sayı düşebilir.');
    }
    return { ok: sonuc.tamam, program, rapor, maliyet: Math.round(sonuc.maliyet) };
  }

  async function cozAsync(state, options) {
    const opt = options || {};
    const secici = global.Secici;
    if (opt.tekCozum || !secici || typeof secici.degerlendir !== 'function' || typeof secici.dahaIyi !== 'function')
      return tekTurAsync(state, opt);
    const toplam = Math.max(0, Number(opt.toplamMs ?? 90000));
    const istenenTur = opt.turSayisi == null ? 3 : Number(opt.turSayisi);
    const turSayisi = toplam < 10000 ? 1 : Math.max(1, Math.min(5, Math.floor(Number.isFinite(istenenTur) ? istenenTur : 3)));
    const bitis = Date.now() + toplam;
    const adaylar = [];
    let kazanan = null, enIyi = null, enIyiOlcum = null, son = null;
    function ekle(tur, sonuc) {
      const olcum = sonuc.ok && sonuc.program
        ? secici.degerlendir(state, sonuc.program)
        : { gecerli: false, hatalar: sonuc.hatalar?.length ? sonuc.hatalar : ['Tam program kurulamadı.'] };
      if (!olcum || !olcum.gecerli) {
        adaylar.push({ tur, gecerli: false, hatalar: olcum?.hatalar?.length ? olcum.hatalar : ['Program doğrulanamadı.'] });
        return;
      }
      adaylar.push({ ...olcum, tur });
      if (!enIyi || secici.dahaIyi(olcum, enIyiOlcum)) {
        enIyi = sonuc; enIyiOlcum = olcum; kazanan = tur;
      }
    }
    if (state.program) ekle(0, { ok: true, program: state.program, mevcut: true });
    for (let tur = 1; tur <= turSayisi; tur++) {
      const kalan = bitis - Date.now();
      if (kalan <= 0) break;
      const sure = Math.floor(kalan / (turSayisi - tur + 1));
      opt.onProgress?.({ asama: 'kurma', mesaj: 'Tam çözüm turu ' + tur + '/' + turSayisi + ' hazırlanıyor...' });
      son = await tekTurAsync(state, { ...opt, toplamMs: sure,
        kurmaMs: Math.min(opt.kurmaMs ?? 2500, Math.max(1, Math.floor(sure * 0.25))),
        iyilestirmeMs: Math.min(opt.iyilestirmeMs ?? 1800, Math.max(0, Math.floor(sure * 0.25))),
        tercihCarpani: tur === 1 ? 1 : 1 + 2 * (tur - 1),
        sonTarih: Math.min(bitis, Date.now() + sure) });
      ekle(tur, son);
    }
    if (enIyi) return { ...enIyi, secim: { adaylar, kazanan } };
    const { program, ...hataSonucu } = son || {};
    return { ...hataSonucu, ok: false, secim: { adaylar, kazanan } };
  }

  function gevsetmeListesi(state) {
    const list = [];
    (state.ogretmenler || []).forEach(o => {
      const k = o.kisitlar || {};
      const onc = typeof o.oncelik === 'number' ? o.oncelik : 3;
      if (typeof k.bosGunIstegi === 'number' && k.bosGunKesin === false) {
        list.push({ anahtar: o.id + ':bosGun', ogretmenId: o.id, ogretmen: o.ad, onc,
          tip: 'Boş gün tercihi', detay: gunAdi(state, k.bosGunIstegi) + ' günü boş olsun' });
      }
      if (k.tercih && k.tercih !== 'yok') {
        list.push({ anahtar: o.id + ':tercih', ogretmenId: o.id, ogretmen: o.ad, onc,
          tip: 'Zaman tercihi', detay: (k.tercih === 'sabah' ? 'Sabah saatleri' : 'Öğleden sonra') + ' tercihi' });
      }
    });
    list.sort((a, b) => a.onc - b.onc);
    return list;
  }

  function gunAdi(state, d) { return (state.ayarlar.gunler || [])[d] || ('Gün ' + (d + 1)); }

  /* ---------------- Ön doğrulama ---------------- */

  function dogrula(state) {
    const hatalar = [], uyarilar = [];
    const G = (state.ayarlar.gunler || []).length;
    const A = state.ayarlar;
    const ikili = A.ogretimSekli === 'ikili' ? A.ikili : null;
    const aralik = (n, alt, ust) => Number.isInteger(n) && n >= alt && n <= ust;
    if (!aralik(A.dersSuresi ?? 40,20,60) || !aralik(A.teneffus ?? 10,0,30))
      hatalar.push('Ders süresi 20–60 ve teneffüs 0–30 dakika olmalı.');
    if (G > 7 || !aralik(A.maxGunlukSaat ?? 10,1,12) || !aralik(A.minGunlukSaat ?? 1,1,A.maxGunlukSaat ?? 10))
      hatalar.push('Günlük ders sınırlarını kontrol edin (1–12, alt sınır üst sınırı geçemez).');
    if (A.ogretimSekli === 'ikili' && (!ikili || !aralik(ikili.sabahDers,1,12) || !aralik(ikili.ogleDers,1,12) ||
        ![ikili.sabahBaslangic,ikili.ogleBaslangic].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
        !aralik(A.gecisDakika ?? 0,0,120)))
      hatalar.push('İkili öğretim için grup saatlerini ve geçiş süresini kontrol edin.');
    if (ikili && !hatalar.length && (dakika(A,'sabah',0) >= dakika(A,'ogle',0) ||
        dakika(A,'ogle',ikili.ogleDers-1) + (A.dersSuresi || 40) > 1440 ||
        dakika(A,'sabah',ikili.sabahDers-1) + (A.dersSuresi || 40) > 1440))
      hatalar.push('Sabah grubu önce başlamalı. Dersler aynı gün tamamlanmalı.');
    if (!G) hatalar.push('Gün tanımlı değil.');
    if (!(state.siniflar || []).length) hatalar.push('Hiç sınıf tanımlanmamış.');
    if (!(state.ogretmenler || []).length) hatalar.push('Hiç öğretmen tanımlanmamış.');
    if (!(state.dagitim || []).length) hatalar.push('Ders dağıtımı boş.');
    const ids = {};
    for (const key of ['siniflar','ogretmenler','derslikler','dersler','dagitim']) {
      ids[key] = new Set();
      for (const row of state[key] || []) {
        if (!row?.id || ids[key].has(row.id)) hatalar.push(key + ': Eksik veya tekrarlanan kayıt kodu.');
        ids[key].add(row?.id);
      }
    }
    if (hatalar.length) return { hatalar, uyarilar };
    for (const a of state.dagitim) {
      if (!ids.siniflar.has(a.sinifId) || !ids.dersler.has(a.dersId) ||
          (a.ogretmenId && !ids.ogretmenler.has(a.ogretmenId)) ||
          (a.derslikId && !ids.derslikler.has(a.derslikId)))
        hatalar.push(a.id + ': Şube, ders, öğretmen veya derslik kodu geçersiz.');
      if (!aralik(Number(a.haftalikSaat), 0, G * 12)) hatalar.push(a.id + ': Haftalık ders saati geçersiz.');
      if (a.bolunme) {
        const parts = String(a.bolunme).split(/[^0-9]+/).map(Number).filter(Boolean);
        if (parts.some(n=>n>2) || parts.reduce((n,m)=>n+m,0) !== Number(a.haftalikSaat))
          hatalar.push(a.id + ': Bloklar 1 veya 2 saat olmalı ve toplamları haftalık saate eşit olmalı.');
      }
    }
    for (const o of state.ogretmenler) {
      const k = o.kisitlar || {};
      if ((k.maxGunlukSaat != null && !aralik(k.maxGunlukSaat,1,12)) ||
          (k.bosGunIstegi != null && !aralik(k.bosGunIstegi,0,G-1)) ||
          (k.kapaliGunler || []).some(d => !aralik(d,0,G-1)) ||
          (k.kapaliSaatler || []).some(z => !aralik(z[0],0,G-1) || !aralik(z[1],0,11)))
        hatalar.push(o.ad + ': Kapalı saat, gün veya günlük ders sınırı geçersiz.');
    }
    for (const d of state.dersler || []) {
      if (d.enErkenSaat && d.enGecSaat && +d.enErkenSaat>+d.enGecSaat) hatalar.push(d.ad+' • En erken saat son saatten büyük olamaz.');
      if ([d.enErkenSaat, d.enGecSaat].some(n => n != null && !aralik(Number(n),1,12)))
        hatalar.push(d.ad + ': Ders saati 1–12 arasında olmalı.');
    }
    if (hatalar.length) return { hatalar, uyarilar };

    (state.siniflar || []).forEach(s => {
      const toplam = (state.dagitim || []).filter(a => a.sinifId === s.id)
        .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      const gu = sinifGunUzunluklari(state, s);
      if (!ikili) {
        const time=A.ilkDersSaati??'08:30';
        const [hh,mm]=time.split(':').map(Number);
        const n=Math.max(...gu),dur=A.dersSuresi??40,gap=A.teneffus??10;
        const extra=A.ogleArasiSonrasi>0&&A.ogleArasiSonrasi<n?Math.max(0,(A.ogleArasiDakika??0)-gap):0;
        if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||hh*60+mm+n*dur+(n-1)*gap+extra>1440)
          hatalar.push(s.ad+' • Başlangıç saatini kontrol edin. Dersler aynı gün bitmeli.');
      }
      const kapasite = gu.reduce((a, b) => a + b, 0);
      if (toplam === 0) hatalar.push(s.ad + ' sınıfına hiç ders atanmamış.');
      else if (toplam !== kapasite) {
        hatalar.push(s.ad + ' sınıfı: haftalık ders toplamı ' + toplam + ' saat, gün planı ' +
          kapasite + ' saat (' + gu.join('+') + '). Eşitleyin.');
      }
      const max = ikili ? Math.min(A.maxGunlukSaat || 10, s.grup === 'ogle' ? ikili.ogleDers : ikili.sabahDers) : A.maxGunlukSaat || 10;
      const min = state.ayarlar.minGunlukSaat || 6;
      gu.forEach((n, d) => {
        if (!Number.isInteger(n) || n < 0) hatalar.push(s.ad + ': Geçersiz günlük saat.');
        if (n > max) hatalar.push(s.ad + ' - ' + gunAdi(state, d) + ': ' + n + ' saat (üst sınır ' + max + ').');
        if (n > 0 && n < min) uyarilar.push(s.ad + ' - ' + gunAdi(state, d) + ': ' + n + ' saat (alt sınır ' + min + ').');
      });
    });

    for (const a of state.dagitim) {
      const sorun = blokSorunu(state,a,state.ogretmenler.find(o=>o.id===a.ogretmenId));
      if (sorun) hatalar.push(sorun);
    }

    // Özel derslik kapasitesi
    const derslikYuk = {};
    (state.dagitim || []).forEach(a => {
      if (a.derslikId) derslikYuk[a.derslikId] = (derslikYuk[a.derslikId] || 0) + (Number(a.haftalikSaat) || 0);
    });
    const gunlukTavan = state.ayarlar.maxGunlukSaat || 10;
    const grupTavanlar = ikili ? [Math.min(ikili.sabahDers, gunlukTavan), Math.min(ikili.ogleDers, gunlukTavan)] : [gunlukTavan];
    const kaynakTavan = grupTavanlar.reduce((x,y) => x+y,0);
    // Dersin günün hangi saat aralığına konulabileceği (0 tabanlı, dahil)
    const dersPencere = (dersId) => {
      const ders = (state.dersler || []).find(x => x.id === dersId);
      const en = ders && ders.enErkenSaat ? Math.max(1, Number(ders.enErkenSaat)) : 1;
      const ge = ders && ders.enGecSaat ? Math.min(gunlukTavan, Number(ders.enGecSaat)) : gunlukTavan;
      return [en - 1, ge - 1];
    };

    (state.derslikler || []).forEach(d => {
      const t = derslikYuk[d.id] || 0;
      const kapasite = G * kaynakTavan;

      // Saat sınırlı dersler dersliğin kullanılabilir saatini daraltır.
      // Hall koşulu: her pencere için, o pencereye sığan derslerin toplamı
      // gün sayısı × pencere genişliğini aşamaz.
      const satirlar = (state.dagitim || []).filter(a => a.derslikId === d.id);
      const pencereler = [];
      satirlar.forEach(a => {
        const p = dersPencere(a.dersId);
        if (!pencereler.some(x => x[0] === p[0] && x[1] === p[1])) pencereler.push(p);
      });
      let pencereHatasi = null;
      pencereler.forEach(P => {
        if (P[0] === 0 && P[1] === gunlukTavan - 1) return;   // sınırsız: genel kontrol zaten var
        const kapsanan = satirlar.filter(a => {
          const p = dersPencere(a.dersId);
          return p[0] >= P[0] && p[1] <= P[1];
        });
        const saat = kapsanan.reduce((s, a) => s + (Number(a.haftalikSaat) || 0), 0);
        const genislik = P[1] - P[0] + 1;
        const yer = G * grupTavanlar.reduce((n, t) => n + Math.max(0, Math.min(t, P[1]+1) - P[0]), 0);
        if (saat > yer && (!pencereHatasi || saat - yer > pencereHatasi.fark)) {
          const adlar = Array.from(new Set(kapsanan.map(a => {
            const x = (state.dersler || []).find(y => y.id === a.dersId);
            return x ? x.ad : '?';
          })));
          pencereHatasi = {
            fark: saat - yer,
            metin: d.ad + ' dersliği: ' + adlar.join(', ') + ' dersi yalnızca günün ' +
              (P[0] + 1) + '-' + (P[1] + 1) + '. saatleri arasına konulabildiği için bu derslikte ' +
              'haftada en fazla ' + yer + ' saat yer var (' + G + ' gün × ' + genislik + ' saat), ' +
              'ama ' + saat + ' saat atanmış. ' + (saat - yer) + ' saat açıkta kalır. ' +
              'Dersin "En Erken / En Geç" sınırını gevşetin, bu derslikteki saati azaltın ' +
              'veya ikinci bir derslik tanımlayıp dersleri paylaştırın.',
          };
        }
      });
      if (pencereHatasi) hatalar.push(pencereHatasi.metin);

      if (t > kapasite) {
        hatalar.push(d.ad + ' dersliği: haftada ' + t + ' saat ders atanmış ama en fazla ' + kapasite +
          ' saat yer var (' + G + ' gün × ' + kaynakTavan + ' saat). Bu dersliği kullanan ders saatlerini azaltın ' +
          'veya ikinci bir derslik tanımlayıp dersleri paylaştırın.');
      } else if (!pencereHatasi && t > kapasite * 0.8) {
        uyarilar.push(d.ad + ' dersliği çok yoğun: haftada ' + t + ' saat / ' + kapasite + ' saat kapasite (%' +
          Math.round(100 * t / kapasite) + ' doluluk). Bu seviyede programı kurmak zorlaşır, bazı dersler ' +
          'yerleşemeyebilir. İkinci bir derslik tanımlayıp dersleri paylaştırmanız önerilir.');
      }
      // 2 saatlik blok kullanan derslikler için blok kapasitesi
      const blokSaat = (state.dagitim || [])
        .filter(a => a.derslikId === d.id)
        .flatMap(a => parcala(Number(a.haftalikSaat), a.bolunme, G))
        .reduce((n, boy) => n + (boy === 2 ? 2 : 0), 0);
      if (blokSaat > 0) {
        const blokKapasite = G * grupTavanlar.reduce((n,t) => n + Math.floor(t/2)*2,0);
        if (blokSaat > blokKapasite) {
          hatalar.push(d.ad + ' dersliği: 2 saatlik blok dersler için haftada ' + blokSaat +
            ' saat gerekiyor ama bitişik blok olarak en fazla ' + blokKapasite + ' saat yerleştirilebilir. ' +
            'İkinci bir derslik ekleyin veya bu dersleri tek saatlik yapın.');
        }
      }
    });

    // Seçmeli havuzları: aynı havuzdaki derslerin saatleri eşit olmalı
    const havuz = Object.create(null);
    (state.dagitim || []).forEach(a => {
      const h = (a.havuzId || '').trim();
      if (h) (havuz[h] = havuz[h] || []).push(a);
    });
    Object.keys(havuz).forEach(h => {
      const g = havuz[h];
      const saatler = Array.from(new Set(g.map(a => Number(a.haftalikSaat) || 0)));
      if (saatler.length > 1) {
        hatalar.push('"' + h + '" seçmeli havuzundaki derslerin haftalık saatleri farklı (' +
          saatler.join(', ') + '). Aynı saatte yapılacakları için hepsinin saati eşit olmalı.');
      }
      for (const [alan, ad] of [['ogretmenId','öğretmen'],['derslikId','derslik']]) {
        const ids = g.map(a => a[alan]).filter(Boolean);
        if (new Set(ids).size !== ids.length) hatalar.push(h + ' havuzunda aynı ' + ad + ' iki kez kullanılıyor.');
      }
      if (ikili && new Set(g.map(a => state.siniflar.find(c => c.id === a.sinifId)?.grup || 'sabah')).size > 1)
        hatalar.push(h + ' havuzu farklı öğretim gruplarına dağılmış. Her grup için ayrı havuz tanımlayın.');
      if (new Set(g.map(x => parcala(+x.haftalikSaat,x.bolunme,G).sort().join(','))).size > 1)
        hatalar.push(h + ' havuzundaki ders blokları eşit olmalı.');
      const sinifSay = new Set(g.map(a => a.sinifId)).size;
      if (sinifSay < g.length) {
        hatalar.push('"' + h + '" seçmeli havuzunda aynı sınıftan birden fazla ders var. ' +
          'Bir sınıf aynı saatte tek derse girebilir.');
      }
    });

    // Ders bazlı saat sınırları uygulanabilir mi
    (state.dersler || []).forEach(d => {
      const en = d.enErkenSaat ? Number(d.enErkenSaat) : 1;
      const ge = d.enGecSaat ? Number(d.enGecSaat) : 99;
      if (en > ge) {
        hatalar.push(d.ad + ' dersi: en erken ' + en + '. saat, en geç ' + ge +
          '. saat girilmiş — aralık ters.');
        return;
      }
      if (!d.enErkenSaat && !d.enGecSaat) return;
      const pencere = Math.min(ge, gunlukTavan) - en + 1;
      if (pencere <= 0) {
        hatalar.push(d.ad + ' dersi için tanımlı saat aralığı okul gününün dışında kalıyor.');
        return;
      }
      const saat = (state.dagitim || []).filter(a => a.dersId === d.id)
        .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      const sinifSay = new Set((state.dagitim || []).filter(a => a.dersId === d.id)
        .map(a => a.sinifId)).size;
      if (sinifSay && saat / sinifSay > pencere * G / 2) {
        uyarilar.push(d.ad + ' dersi yalnızca ' + en + '-' + Math.min(ge, gunlukTavan) +
          '. saatler arasına konabiliyor; bu aralık dar olduğu için yerleştirme zorlaşabilir.');
      }
    });

    // Öğretmeni atanmamış dersler
    const ogrYok = (state.dagitim || []).filter(a => !a.ogretmenId && (Number(a.haftalikSaat) || 0) > 0);
    if (ogrYok.length) {
      const dersAdlari = [];
      ogrYok.forEach(a => {
        const sf = (state.siniflar || []).find(x => x.id === a.sinifId);
        const dr = (state.dersler || []).find(x => x.id === a.dersId);
        const t = (sf ? sf.ad : '?') + ' / ' + (dr ? dr.ad : '?');
        if (dersAdlari.length < 6 && dersAdlari.indexOf(t) < 0) dersAdlari.push(t);
      });
      hatalar.push(ogrYok.length + ' derse öğretmen atanmamış (' + dersAdlari.join(', ') +
        (ogrYok.length > 6 ? ' …' : '') + '). Ders Dağıtımı sayfasında öğretmenleri seçin ' +
        'veya "Branşa Göre Otomatik Ata" düğmesini kullanın.');
    }

    const yuk = {};
    (state.dagitim || []).forEach(a => { yuk[a.ogretmenId] = (yuk[a.ogretmenId] || 0) + (Number(a.haftalikSaat) || 0); });
    (state.ogretmenler || []).forEach(o => {
      const k = o.kisitlar || {};
      const kapaliGun = new Set([...(k.kapaliGunler || []),
        ...(typeof k.bosGunIstegi === 'number' && k.bosGunKesin !== false ? [k.bosGunIstegi] : [])]).size;
      const acikGun = G - kapaliGun;
      const max = Math.min(k.maxGunlukSaat || kaynakTavan, kaynakTavan);
      const kapasite = acikGun * max;
      const t = yuk[o.id] || 0;
      if (t > kapasite) {
        hatalar.push(o.ad + ': haftalık ' + t + ' saat dersi var ama kısıtlarıyla en fazla ' + kapasite +
          ' saate yer var (' + acikGun + ' gün × ' + max + ' saat).');
      }
      if (!t) return;

      /* --- İstek çakışması / üst üste binme --- */
      const istekler = [];
      if ((k.kapaliGunler || []).length) istekler.push('okulda olmadığı gün');
      if (typeof k.bosGunIstegi === 'number') {
        istekler.push(k.bosGunKesin !== false ? 'kesin boş gün' : 'tercihli boş gün');
      }
      if (k.tercih && k.tercih !== 'yok') {
        istekler.push(k.tercih === 'sabah' ? 'sabah tercihi' : 'öğleden sonra tercihi');
      }
      if (k.maxGunlukSaat) istekler.push('günlük azami ' + k.maxGunlukSaat + ' saat');
      if ((k.kapaliSaatler || []).length) istekler.push((k.kapaliSaatler || []).length + ' kapalı saat');

      // Aynı gün hem "okulda yok" hem "boş gün" ise biri gereksiz
      if (typeof k.bosGunIstegi === 'number' &&
          (k.kapaliGunler || []).indexOf(k.bosGunIstegi) >= 0) {
        uyarilar.push(o.ad + ': ' + gunAdi(state, k.bosGunIstegi) + ' günü zaten "okulda değil" ' +
          'olarak işaretli, ayrıca boş gün istemesine gerek yok. Boş gün isteğini kaldırın ki ' +
          'program başka bir gün için esneklik kazansın.');
      }

      // Sabah tercihi + ders yükü: sabaha sığıyor mu
      const ogleSonrasi = state.ayarlar.ogretimSekli === 'ikili' ? state.ayarlar.ikili.sabahDers : state.ayarlar.ogleArasiSonrasi || 0;
      if (k.tercih === 'sabah' && ogleSonrasi > 0 && t > acikGun * ogleSonrasi) {
        uyarilar.push(o.ad + ': sabah tercihi var ama haftalık ' + t + ' saat dersi, ' +
          acikGun + ' günün sabahlarına (günde ' + ogleSonrasi + ' saat = ' +
          (acikGun * ogleSonrasi) + ' saat) sığmıyor. En az ' + (t - acikGun * ogleSonrasi) +
          ' saat öğleden sonraya kalacak.');
      }

      // Birden fazla istek: okul müdürlüğünün bilerek karar vermesi gereken durum
      if (istekler.length > 1) {
        uyarilar.push(o.ad + ' için ' + istekler.length + ' ayrı istek girilmiş (' +
          istekler.join(' + ') + '). Bir öğretmene birden çok istek vermek programı ' +
          'belirgin şekilde zorlaştırır ve genelde bu isteklerden biri yine de karşılanamaz. ' +
          'Mümkünse öğretmen başına tek istek bırakın; hangisinin daha önemli olduğunu ' +
          'siz seçerseniz program kalan isteklere daha iyi uyar.');
      }
    });
    if (!hatalar.length && state.kilitler?.length) {
      const dagitim = new Map(state.dagitim.map(a => [a.id,a]));
      for (const key of state.kilitler) {
        const [id,d,h] = key.split('|');
        const cell = state.program?.[id]?.[d]?.[h];
        const row = dagitim.get(cell?.dagitimId);
        if (!cell || !row || !row.haftalikSaat || row.sinifId !== id || row.ogretmenId !== cell.ogretmenId ||
            row.dersId !== cell.dersId || (row.derslikId || null) !== (cell.derslikId || null))
          hatalar.push('Kilitli hücrenin dağıtımı değişti. Kilidi kontrol edin: ' + key);
      }
      if (!hatalar.length) {
        try {
          const model = buildModel(state, {});
          const ws = createWorkspace(model, A);
          model.parcalar.forEach((p,pi) => {
            if (!p.sabit) return;
            if (p.len > 2 || p.gun >= G || !uygunMu(model, ws, p, p.gun, p.saat)) {
              hatalar.push('Kilit çelişkisi: ' + model.siniflar[p.ci].ad + ' ' + gunAdi(state,p.gun) +
                ' ' + (p.saat+1) + '. ders. Kilidi veya kısıtı düzeltin.');
            } else yerlestir(model, ws, pi);
          });
        } catch (e) { hatalar.push(e.message); }
      }
    }
    return { hatalar, uyarilar };
  }

  /* ---------------- Çıktı ---------------- */

  function programaDonustur(state, M, WS) {
    const prog = {};
    M.siniflar.forEach(s => {
      const grid = WS.sinifGrid[s.i];
      const gunler = [];
      for (let d = 0; d < WS.G; d++) {
        const satir = [];
        for (let h = 0; h < s.gunUzunluk[d]; h++) {
          const pi = grid[ix(d, h, WS.H)];
          if (pi === -1) satir.push(null);
          else {
            const p = M.parcalar[pi];
            const a = M.atamalar[p.ai];
            const u = a.uyeler.find(x => x.ci === s.i) || a.uyeler[0];
            satir.push({
              dagitimId: u.dagitimId, dersId: u.dersId,
              ogretmenId: state.ogretmenler[u.oi].id,
              derslikId: u.di >= 0 ? M.derslikler[u.di].id : null,
              havuzId: a.havuzId || null,
            });
          }
        }
        gunler.push(satir);
      }
      prog[s.id] = gunler;
    });
    return prog;
  }

  function raporla(state, M, WS, sonuc, feragat, uyarilar) {
    const rapor = {
      tamam: sonuc.tamam, maliyet: Math.round(sonuc.maliyet),
      feragatler: [], uyarilar: (uyarilar || []).slice(),
      yerlesemeyen: [], ogretmenOzet: [],
    };

    (sonuc.basarisiz || []).forEach(pi => {
      const p = M.parcalar[pi];
      const a = M.atamalar[p.ai];
      rapor.yerlesemeyen.push({
        sinif: a.uyeler.map(u => M.siniflar[u.ci].ad).join(', '),
        ders: a.dersAdi,
        ogretmen: a.uyeler.map(u => M.ogretmenler[u.oi].ad).join(', '),
        saat: p.len,
      });
    });

    feragat.forEach(f => {
      const oi = M.ogrIdx[f.ogretmenId];
      const alternatif = [];
      if (oi != null) {
        const grid = WS.ogrGrid[oi];
        for (let d = 0; d < WS.G; d++) {
          let adet = 0;
          for (let h = 0; h < WS.H; h++) if (grid[ix(d, h, WS.H)] !== -1) adet++;
          alternatif.push({ gun: gunAdi(state, d), adet });
        }
      }
      const bosGunler = alternatif.filter(a => a.adet === 0).map(a => a.gun);
      const hafif = alternatif.slice().sort((a, b) => a.adet - b.adet).slice(0, 2)
        .map(a => a.gun + ' (' + a.adet + ' saat)');
      rapor.feragatler.push({
        ogretmen: f.ogretmen, tip: f.tip, detay: f.detay, oncelik: f.onc,
        telafi: bosGunler.length
          ? ('Karşılığında ' + bosGunler.join(' ve ') + ' günü tamamen boş kalıyor.')
          : ('Tam boş gün verilemedi; en hafif günleri: ' + hafif.join(', ') + '.'),
      });
    });

    const ogleSonrasi = state.ayarlar.ogretimSekli === 'ikili' ? state.ayarlar.ikili.sabahDers : state.ayarlar.ogleArasiSonrasi || 0;
    const asimlar = [];
    M.ogretmenler.forEach(o => {
      const grid = WS.ogrGrid[o.i];
      let bosluk = 0, sarkma = 0, toplam = 0;
      const gunDetay = [];
      for (let d = 0; d < WS.G; d++) {
        let ilk = -1, son = -1, adet = 0, sabah = 0, ogleden = 0;
        for (let h = 0; h < WS.H; h++) {
          if (grid[ix(d, h, WS.H)] !== -1) {
            if (ilk < 0) ilk = h;
            son = h; adet++;
            if (ogleSonrasi > 0 && h >= ogleSonrasi) ogleden++; else sabah++;
          }
        }
        toplam += adet;
        const nb = o.nobetGunu === d;
        const b = adet ? (son - ilk + 1) - adet : 0;
        bosluk += b;
        if (!nb && ogleSonrasi > 0 && sabah > 0 && ogleden > 0 && adet <= ogleSonrasi) sarkma++;
        gunDetay.push({ gun: gunAdi(state, d), adet, bosluk: b, nobet: nb });
        if (o.maxGunluk && adet > o.maxGunluk) {
          asimlar.push(o.ad + ' — ' + gunAdi(state, d) + ': ' + adet +
            ' saat (istediği azami ' + o.maxGunluk + ')');
        }
      }
      rapor.ogretmenOzet.push({ ad: o.ad, toplam, bosluk, sarkma, gunDetay });
    });

    if (asimlar.length) throw new Error('Günlük üst sınır aşıldı: ' + asimlar.join(', '));
    return rapor;
  }

  /* ---------------- Manuel düzenleme yardımcıları ---------------- */

  function tasimaKontrol(state, program, kaynak, hedef) {
    const hatalar = [];
    const src = program[kaynak.sinifId] && program[kaynak.sinifId][kaynak.gun]
      ? program[kaynak.sinifId][kaynak.gun][kaynak.saat] : null;
    const dst = program[hedef.sinifId] && program[hedef.sinifId][hedef.gun]
      ? program[hedef.sinifId][hedef.gun][hedef.saat] : null;

    const sinifAd = (id) => (state.siniflar.find(s => s.id === id) || {}).ad || id;
    const ogrAd = (id) => (state.ogretmenler.find(o => o.id === id) || {}).ad || id;

    const a = state.ayarlar;
    const grup = id => state.siniflar.find(c => c.id === id)?.grup || 'sabah';
    if (kaynak.sinifId !== hedef.sinifId) return ['Ders başka bir şubeye taşınamaz.'];
    if (!src || !dst) return ['Yalnızca iki dolu ders yer değiştirebilir.'];
    const kilitli = p => (state.kilitler || []).includes([p.sinifId,p.gun,p.saat].join('|'));
    if (kilitli(kaynak) || kilitli(hedef)) return ['Kilitli ders taşınamaz.'];
    if (src.havuzId || dst.havuzId) return ['Seçmeli havuzun tüm üyelerini birlikte yeniden planlayın.'];
    const p = program[kaynak.sinifId].map(row=>row.slice());
    p[hedef.gun][hedef.saat] = src;
    p[kaynak.gun][kaynak.saat] = dst;
    for (const yer of [kaynak, hedef]) {
      const {sinifId:id,gun:d,saat:h} = yer;
      const c = p[d][h];
      const ogr = state.ogretmenler.find(o=>o.id===c.ogretmenId);
      const k = ogr?.kisitlar || {};
      const ad = ogrAd(c.ogretmenId);
      const ders = state.dersler.find(x=>x.id===c.dersId);
      if (!ders || !ogr) { hatalar.push('Öğretmen veya ders bulunamadı.'); continue; }
      if (h+1 < (ders.enErkenSaat || 1) || h+1 > (ders.enGecSaat || 12))
        hatalar.push(ders.ad + ' dersinin saat sınırı aşılıyor.');
      if ((k.kapaliGunler || []).includes(d) || (k.bosGunIstegi === d && k.bosGunKesin !== false) ||
          (k.kapaliSaatler || []).some(z=>z[0]===d && z[1]===h))
        hatalar.push(ad + ' bu saatte uygun değil.');
      let adet = 0;
      for (const sid of Object.keys(program)) {
        const gun = (sid===id ? p : program[sid])[d] || [];
        gun.forEach((v,j) => {
          if (!v) return;
          const ayni = v.ogretmenId === c.ogretmenId;
          if (ayni) adet++;
          if (sid === id) return;
          const ikili = a.ogretimSekli === 'ikili' && grup(sid)!==grup(id);
          const fark = ikili ? Math.abs(dakika(a,grup(sid),j)-dakika(a,grup(id),h)) : j===h ? 0 : Infinity;
          if (ayni && fark < (a.dersSuresi || 40) + (ikili ? a.gecisDakika || 0 : 0))
            hatalar.push(ad + ' için ' + sinifAd(sid) + ' sınıfıyla zaman çakışması var.');
          if (v.derslikId && v.derslikId===c.derslikId && fark < (a.dersSuresi || 40))
            hatalar.push('Derslik ' + sinifAd(sid) + ' tarafından kullanılıyor.');
        });
      }
      if (k.maxGunlukSaat && adet>k.maxGunlukSaat) hatalar.push(ad + ' günlük sınırı aşıyor.');
      let run = 0;
      for (const v of p[d]) {
        run = v?.dersId === c.dersId ? run + 1 : 0;
        if (run > 2) { hatalar.push(ders.ad + ' üst üste ikiden fazla olamaz.'); break; }
      }
    }
    return hatalar;
  }

  global.Solver = { blokSorunu, gunlukBlokTavani, coz, cozAsync, dogrula, parcala, tasimaKontrol, sinifGunUzunluklari, onerilenSure, onerilenAyar, W };

})(window);
