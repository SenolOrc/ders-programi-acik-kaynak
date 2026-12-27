'use strict';
/* Dönem İçi Kadro ve İstek Değişikliği Sihirbazı:
 *  1) Ayrılan → Gelen Öğretmen Devri (birebir veya gelenin isteklerine göre minimal uyarlama)
 *  2) Kimse Gitmedi, Yeni Öğretmen Geldi (en yüklü zümrelerden çakışmasız ders toplama)
 *  3) Öğretmen Gitti, Gelen Yok (dersleri müsait zümrelere dağıtıp programı sıfırlamadan çıkarma)
 *  4) Mevcut Öğretmenin İsteğini Sonradan Değiştirip Minimal Uyarlama (Önce / Sonra) */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  const norm = s => String(s || '').trim().toLocaleLowerCase('tr');

  function atamaHucreleri(s, dag) {
    const out = [];
    if (!s.program || !dag) return out;
    const p = s.program[dag.sinifId] || [];
    p.forEach((gun, d) => (gun || []).forEach((x, h) => {
      if (!x) return;
      const esles = x.dagitimId ? x.dagitimId === dag.id : (x.dersId === dag.dersId && x.ogretmenId === dag.ogretmenId);
      if (esles) out.push({ sinifId: dag.sinifId, gun: d, saat: h });
    }));
    return out;
  }

  function hucreOzet(s, hucreler) {
    const G = s.ayarlar.gunler || [];
    const byG = new Map();
    hucreler.forEach(x => { if (!byG.has(x.gun)) byG.set(x.gun, []); byG.get(x.gun).push(x.saat + 1); });
    return Array.from(byG.entries()).map(([g, hs]) => (G[g] || '').slice(0, 3) + ' ' + hs.sort((a, b) => a - b).join(',')).join(' · ');
  }

  function kisitYap(G, form, st) {
    const kapaliSaatler = [];
    const sabahKap = Number(form.sabahKapali) || 0;
    if (sabahKap > 0) {
      for (let d = 0; d < G.length; d++) {
        for (let h = 0; h < sabahKap; h++) kapaliSaatler.push([d, h]);
      }
    }
    let sutIzni = null;
    let yasalKoruma = !!form.yasalKoruma;
    let yasalGerekce = yasalKoruma ? (form.yasalGerekce || 'Yasal mazeret') : '';
    if (form.sutIzniMod && form.sutIzniMod !== 'yok' && Store.sutIzniSaatleri) {
      const [donem, kullanim] = String(form.sutIzniMod).split(':');
      sutIzni = {
        aktif: true,
        donem: donem || 'ilk6ay',
        sureDk: donem === 'ikinci6ay' ? 90 : 180,
        kullanim: kullanim || 'sabah',
        nobetMuaf: true,
      };
      const hesap = Store.sutIzniSaatleri(sutIzni, 'sabah', st || Store.get());
      sutIzni.sonUygulanan = hesap.kapaliSaatler;
      hesap.kapaliSaatler.forEach(([d, h]) => {
        if (!kapaliSaatler.some(k => k[0] === d && k[1] === h)) kapaliSaatler.push([d, h]);
      });
      yasalKoruma = true;
      yasalGerekce = hesap.gerekce;
    }
    const tercih = form.saatTercihi === 'ilk' || form.saatTercihi === 'sabah'
      ? 'sabah'
      : (form.saatTercihi === 'son' || form.saatTercihi === 'ogleden_sonra' ? 'ogleden_sonra' : 'yok');
    const yogunluk = form.saatTercihi === 'ilk' ? 'ilk' : (form.saatTercihi === 'son' ? 'son' : null);
    return {
      kapaliGunler: [],
      kapaliSaatler,
      tercih,
      yogunluk,
      bosGunIstegi: form.bosGun === '' || form.bosGun == null ? null : Number(form.bosGun),
      bosGunKesin: form.bosGunKesin !== false,
      maxGunlukSaat: form.maxGunluk ? Number(form.maxGunluk) : null,
      yasalKoruma,
      yasalGerekce,
      sutIzni,
    };
  }

  function kisitFormBlok(s, form, onDegisim) {
    const G = s.ayarlar.gunler || [];
    const bosSec = [{ deger: '', ad: 'Boş gün istemiyor' }, ...G.map((g, i) => ({ deger: String(i), ad: g }))];
    const saatSec = [
      { deger: 'yok', ad: 'Farketmez' },
      { deger: 'ilk', ad: 'İlk dersler dolu (baştan)' },
      { deger: 'ogleden_sonra', ad: 'İlk dersleri boş (sondan doldur)' },
      { deger: 'son', ad: 'Son dersler kesin dolu (sondan)' },
      { deger: 'sabah', ad: 'Sabahları ağırlıklı' },
    ];
    const sabahKapSec = [
      { deger: '0', ad: 'Yok' },
      { deger: '1', ad: 'İlk 1 saat kapalı' },
      { deger: '2', ad: 'İlk 2 saat kapalı (çocuk bırakma)' },
      { deger: '3', ad: 'İlk 3 saat kapalı' },
    ];
    const nobetSec = [
      { deger: 'otomatik', ad: 'Dengeli (otomatik)' },
      { deger: 'enCokDersGunu', ad: 'En çok dersli gün' },
      { deger: 'bosluklu', ad: 'Boşluklu nöbet' },
      { deger: 'enAzDersGunu', ad: 'En az dersli gün' },
      { deger: 'muaf', ad: 'Nöbet tutmaz (Muaf)' },
    ];
    const sutSec = [
      { deger: 'yok', ad: 'Yok' },
      { deger: 'ilk6ay:sabah', ad: 'İlk 6 ay · 180 dk (sabah)' },
      { deger: 'ilk6ay:son', ad: 'İlk 6 ay · 180 dk (gün sonu)' },
      { deger: 'ikinci6ay:sabah', ad: '2. 6 ay · 90 dk (sabah)' },
      { deger: 'ikinci6ay:son', ad: '2. 6 ay · 90 dk (gün sonu)' },
    ];
    return el('div', { style: { background: '#f8fafc', border: '1px solid var(--line)', borderRadius: '7px', padding: '10px', marginBottom: '10px' } },
      el('div', { class: 'form-grid-3' },
        alan('Boş Gün İsteği', secim(bosSec, form.bosGun ?? '', v => { form.bosGun = v; onDegisim(); })),
        alan('Saat Tercihi', secim(saatSec, form.saatTercihi || 'yok', v => { form.saatTercihi = v; onDegisim(); })),
        alan('Sabah Kapalı Saat', secim(sabahKapSec, String(form.sabahKapali || 0), v => { form.sabahKapali = Number(v); onDegisim(); })),
        alan('🍼 Süt İzni (657 DMK)', secim(sutSec, form.sutIzniMod || 'yok', v => {
          form.sutIzniMod = v;
          if (v !== 'yok') { form.yasalKoruma = true; form.nobetProfil = 'muaf'; }
          onDegisim();
        })),
        alan('Nöbet Profili', secim(nobetSec, form.nobetProfil || 'otomatik', v => { form.nobetProfil = v; onDegisim(); }))),
      el('div', { style: { display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' } },
        onayKutu('Boş gün kesin olsun', form.bosGunKesin !== false, v => { form.bosGunKesin = v; onDegisim(); }),
        onayKutu('🛡️ Yasal koruma (Katman 1 — süt izni / engelli / nöbette de korunur)', !!form.yasalKoruma, v => { form.yasalKoruma = v; onDegisim(); })));
  }

  function tamDurumUygula(yeniState, mesaj, yenile, kapatModal) {
    Store.guncelle(st => {
      st.ogretmenler = JSON.parse(JSON.stringify(yeniState.ogretmenler));
      st.siniflar = JSON.parse(JSON.stringify(yeniState.siniflar));
      st.dagitim = JSON.parse(JSON.stringify(yeniState.dagitim));
      st.nobet = JSON.parse(JSON.stringify(yeniState.nobet));
      st.program = yeniState.program ? JSON.parse(JSON.stringify(yeniState.program)) : null;
      st.kilitler = JSON.parse(JSON.stringify(yeniState.kilitler || []));
    });
    if (kapatModal) kapatModal();
    bildir(mesaj + ' (Ctrl+Z ile geri alabilirsiniz)', 'iyi', 5500);
    if (yenile) yenile();
  }

  /** En yüklü zümrelerden yeni gelen öğretmene 0 çakışmayla ders seçer (test edilebilir saf yardımcı) */
  function otomatikZumreSec(s, brans, hedefSaat, kisit) {
    const bNorm = norm(brans);
    const G = (s.ayarlar.gunler || []).length || 5;
    const kapGun = new Set(kisit?.kapaliGunler || []);
    if (typeof kisit?.bosGunIstegi === 'number' && kisit?.bosGunKesin !== false) kapGun.add(kisit.bosGunIstegi);
    const kapSaat = new Set((kisit?.kapaliSaatler || []).map(([g, h]) => g + ':' + h));

    // Aynı branştaki öğretmenleri yüküne göre büyükten küçüğe sırala
    const yukMap = new Map((s.ogretmenler || []).map(o => [o.id, Store.ogretmenYuku(o.id)]));
    const adayAtamalar = (s.dagitim || [])
      .filter(a => {
        if (!a.ogretmenId) return false;
        const o = (s.ogretmenler || []).find(x => x.id === a.ogretmenId);
        const dObj = Store.ders(a.dersId);
        if (!o || !dObj || Store.rehberlikDersiMi(dObj)) return false;
        return bNorm && (norm(o.brans) === bNorm || norm(dObj.ad).includes(bNorm) || bNorm.includes(norm(dObj.ad)));
      })
      .map(a => ({ dag: a, hucreler: atamaHucreleri(s, a), ogrYuk: yukMap.get(a.ogretmenId) || 0 }))
      .filter(x => x.hucreler.length > 0);

    const secilenIds = new Set();
    const kullanilanSlot = new Set();
    const kalanYuk = new Map(yukMap);
    let topSaat = 0;

    // Açgözlü seçim: 1. turda öğretmeni 12s altına düşürmeden en yüklüden al, hedef dolmazsa 2. turda 6s tabanıyla tamamla
    for (const tabanYuk of [12, 6]) {
      let devam = true;
      while (devam && topSaat < hedefSaat) {
        devam = false;
        adayAtamalar.sort((a, b) =>
          (kalanYuk.get(b.dag.ogretmenId) - kalanYuk.get(a.dag.ogretmenId)) ||
          (Number(a.dag.haftalikSaat) - Number(b.dag.haftalikSaat)));
        for (const item of adayAtamalar) {
          if (secilenIds.has(item.dag.id)) continue;
          const saat = Number(item.dag.haftalikSaat) || 0;
          if ((kalanYuk.get(item.dag.ogretmenId) - saat) < tabanYuk && topSaat > 0) continue;
          const uygun = item.hucreler.every(h => !kapGun.has(h.gun) && !kapSaat.has(h.gun + ':' + h.saat) && !kullanilanSlot.has(h.gun + ':' + h.saat));
          if (!uygun) continue;
          secilenIds.add(item.dag.id);
          item.hucreler.forEach(h => kullanilanSlot.add(h.gun + ':' + h.saat));
          kalanYuk.set(item.dag.ogretmenId, (kalanYuk.get(item.dag.ogretmenId) || 0) - saat);
          topSaat += saat;
          devam = true;
          break;
        }
      }
    }
    return { secilenIds, topSaat };
  }

  /** Ana 4-sekmeli Dönem İçi Kadro / İstek Değişikliği Modalı */
  function kadroDegisiklikModal(baslangicMod, baslangicOgrId, yenile) {
    const s = Store.get();
    if (!s.ogretmenler.length) return bildir('Önce öğretmen ekleyin.', 'hata');

    let aktifTab = baslangicMod || 'devir';
    const branslar = Array.from(new Set(s.ogretmenler.map(o => (o.brans || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'tr'));

    // Sekme 1: Ayrılan -> Gelen
    const devirSt = {
      ayrilanId: (baslangicOgrId && s.ogretmenler.some(o => o.id === baslangicOgrId)) ? baslangicOgrId : s.ogretmenler[0].id,
      gelenAd: '',
      gelenTel: '',
      rehberDevret: true,
      kulupDevret: true,
      nobetDevret: true,
      ayrilaniSil: true,
      form: { bosGun: '', bosGunKesin: true, saatTercihi: 'yok', sabahKapali: 0, nobetProfil: 'otomatik', yasalKoruma: false },
    };

    // Sekme 2: Kimse gitmedi, yeni öğretmen geldi
    const yeniSt = {
      ad: '',
      brans: branslar[0] || '',
      tel: '',
      hedefSaat: 18,
      seciliDagIds: new Set(),
      form: { bosGun: '', bosGunKesin: true, saatTercihi: 'yok', sabahKapali: 0, nobetProfil: 'otomatik', yasalKoruma: false },
    };

    // Sekme 3: Öğretmen gitti, gelen yok (zümrelere dağıt)
    const dagitSt = {
      ayrilanId: devirSt.ayrilanId,
      hedefler: {}, // dagId -> hedefOgrId
      rehberHedefId: '',
      ayrilaniSil: true,
    };

    // Sekme 4: Mevcut öğretmenin isteğini değiştir & minimal uyarla
    const mevcutInit = s.ogretmenler.find(o => o.id === devirSt.ayrilanId) || s.ogretmenler[0];
    const istekFormDoldur = (o) => {
      const k = (o && o.kisitlar) || {};
      const saatT = k.yogunluk === 'ilk' ? 'ilk' : k.yogunluk === 'son' ? 'son' : (k.tercih === 'sabah' ? 'sabah' : k.tercih === 'ogleden_sonra' ? 'ogleden_sonra' : 'yok');
      const nbP = o.nobetTutmaz ? 'muaf' : (o.nobetGunSecimi || 'otomatik');
      let sb = 0;
      const kapSet = new Set((k.kapaliSaatler || []).map(([g, h]) => g + ':' + h));
      for (let h = 0; h < 3; h++) {
        if ((s.ayarlar.gunler || []).every((_, g) => kapSet.has(g + ':' + h))) sb = h + 1; else break;
      }
      return {
        bosGun: typeof k.bosGunIstegi === 'number' ? String(k.bosGunIstegi) : '',
        bosGunKesin: k.bosGunKesin !== false,
        saatTercihi: saatT,
        sabahKapali: sb,
        nobetProfil: nbP,
        yasalKoruma: !!k.yasalKoruma,
        yasalGerekce: k.yasalGerekce || '',
      };
    };
    const istekSt = { ogrId: mevcutInit.id, form: istekFormDoldur(mevcutInit) };

    let calisiyor = false;
    const durumEl = el('div', { style: { fontSize: '12px', color: '#0369a1', marginBottom: '8px', display: 'none' } });
    const govde = el('div');
    let mRef = null;

    const ogrSecenek = () => Store.get().ogretmenler.map(o => ({
      deger: o.id,
      ad: o.ad + (o.brans ? ' · ' + o.brans : '') + ' (' + Store.ogretmenYuku(o.id) + 's)',
    }));

    const yeniOgretmenObj = (st, ad, brans, tel, form) => {
      const G = st.ayarlar.gunler || [];
      return {
        id: Store.uid('ogr'),
        ad: ad.trim(),
        brans: (brans || '').trim(),
        telefon: (tel || '').trim(),
        rol: 'ogretmen',
        gorev: '',
        kulup: '',
        nobetTutmaz: form.nobetProfil === 'muaf',
        nobetGunSecimi: form.nobetProfil === 'muaf' ? 'otomatik' : (form.nobetProfil || 'otomatik'),
        nobetGunu: null,
        nobetYeriId: null,
        oncelik: 3,
        maasKarsiligi: null,
        kisitlar: kisitYap(G, form),
      };
    };

    const minimalCalistir = async (hedefIds, mutator, baslik, odakOidFn) => {
      if (calisiyor) return;
      calisiyor = true;
      durumEl.style.display = 'block';
      durumEl.textContent = '▶ Diğer öğretmenler korunarak en az dokunuşlu yerleşim aranıyor...';
      try {
        const canli = Store.get();
        let yeniOid = null;
        const sarMutator = (base) => {
          const r = mutator(base);
          if (r && r.yeniOid) yeniOid = r.yeniOid;
          return r && r.hedefIds ? r.hedefIds : [];
        };
        const res = await Oneri.minimalUyarlaAsync(canli, hedefIds, sarMutator, {
          toplamMs: 15000,
          iyilestirmeMs: 5500,
          onProgress: p => { if (p && p.mesaj) durumEl.textContent = '▶ ' + p.mesaj; },
        });
        if (!res.ok) {
          bildir((res.hatalar && res.hatalar[0]) || 'Geçerli program kurulamadı; canlı program korundu.', 'hata', 6000);
          return;
        }
        const odak = (typeof odakOidFn === 'function' ? odakOidFn(yeniOid) : yeniOid) || hedefIds[0] || null;
        if (typeof V.ogretmenKarsilastirModal === 'function') {
          V.ogretmenKarsilastirModal(canli, res.adayState, odak, yenile, {
            baslik: '🔍 ' + baslik + ' (' + res.asamaAciklama + ' · ' + res.degisenOgrSay + ' öğretmen etkilendi)',
            onUygula: () => tamDurumUygula(res.adayState, baslik + ' uygulandı (' + res.degisenOgrSay + ' kişi güncellendi).', yenile, () => mRef && mRef.kapat()),
            onReddet: () => bildir('Eski program korundu.', 'bilgi'),
          });
        }
      } catch (err) {
        bildir(String(err.message || err), 'hata', 5500);
      } finally {
        calisiyor = false;
        durumEl.style.display = 'none';
      }
    };

    /* ---- TAB 1: AYRILAN -> GELEN ÖĞRETMEN DEVRİ ---- */
    const cizDevir = (st) => {
      const ayrilan = st.ogretmenler.find(o => o.id === devirSt.ayrilanId) || st.ogretmenler[0];
      const dersleri = st.dagitim.filter(a => a.ogretmenId === ayrilan.id);
      const topSaat = dersleri.reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      const rehSinif = st.siniflar.find(c => c.rehberOgretmenId === ayrilan.id);
      const nb = st.nobet?.atama?.[ayrilan.id];
      const G = st.ayarlar.gunler || [];

      // Gelenin kısıtları ayrılanın mevcut saatleriyle çakışıyor mu kontrol et
      const yeniKisit = kisitYap(G, devirSt.form);
      const cakisanSaatler = [];
      if (st.program) {
        const kapSet = new Set(yeniKisit.kapaliSaatler.map(([g, h]) => g + ':' + h));
        dersleri.forEach(a => {
          atamaHucreleri(st, a).forEach(hcr => {
            if (typeof yeniKisit.bosGunIstegi === 'number' && yeniKisit.bosGunKesin !== false && hcr.gun === yeniKisit.bosGunIstegi) {
              cakisanSaatler.push(G[hcr.gun] + ' ' + (hcr.saat + 1) + '. ders (boş gün isteği)');
            } else if (kapSet.has(hcr.gun + ':' + hcr.saat)) {
              cakisanSaatler.push(G[hcr.gun] + ' ' + (hcr.saat + 1) + '. ders (kapalı saat)');
            }
          });
        });
      }

      const devirMutator = (base) => {
        const gelen = yeniOgretmenObj(base, devirSt.gelenAd || (ayrilan.ad + ' (Yeni)'), ayrilan.brans, devirSt.gelenTel, devirSt.form);
        if (devirSt.kulupDevret && ayrilan.kulup) gelen.kulup = ayrilan.kulup;
        base.ogretmenler.push(gelen);
        (base.dagitim || []).forEach(a => {
          if (a.ogretmenId === ayrilan.id) a.ogretmenId = gelen.id;
          if (Array.isArray(a.ekOgretmenIds)) a.ekOgretmenIds = a.ekOgretmenIds.map(id => id === ayrilan.id ? gelen.id : id);
        });
        if (base.program) {
          for (const sid in base.program) {
            (base.program[sid] || []).forEach(gun => (gun || []).forEach(x => {
              if (!x) return;
              if (x.ogretmenId === ayrilan.id) x.ogretmenId = gelen.id;
              if (Array.isArray(x.ekOgretmenIds)) x.ekOgretmenIds = x.ekOgretmenIds.map(id => id === ayrilan.id ? gelen.id : id);
            }));
          }
        }
        if (devirSt.rehberDevret) {
          (base.siniflar || []).forEach(c => { if (c.rehberOgretmenId === ayrilan.id) c.rehberOgretmenId = gelen.id; });
        }
        if (devirSt.nobetDevret && base.nobet?.atama?.[ayrilan.id] && !gelen.nobetTutmaz) {
          const kopyaNb = JSON.parse(JSON.stringify(base.nobet.atama[ayrilan.id]));
          const gK = gelen.kisitlar || {};
          const yasakNb = (gK.kapaliGunler || []).includes(kopyaNb.gun) || (gK.bosGunKesin !== false && gK.bosGunIstegi === kopyaNb.gun);
          if (yasakNb) {
            const gSay = (base.ayarlar.gunler || []).length || 5;
            let enG = -1, enN = -1;
            for (let d = 0; d < gSay; d++) {
              if ((gK.kapaliGunler || []).includes(d) || (gK.bosGunKesin !== false && gK.bosGunIstegi === d)) continue;
              const n = base.program ? (base.siniflar || []).reduce((t, c) => t + (base.program[c.id]?.[d] || []).filter(x => x && x.ogretmenId === gelen.id).length, 0) : 0;
              if (n > enN) { enN = n; enG = d; }
            }
            if (enG >= 0) kopyaNb.gun = enG;
          }
          base.nobet.atama[gelen.id] = kopyaNb;
          gelen.nobetGunu = kopyaNb.gun;
          delete base.nobet.atama[ayrilan.id];
        }
        if (devirSt.ayrilaniSil) {
          base.ogretmenler = base.ogretmenler.filter(o => o.id !== ayrilan.id);
          if (base.nobet?.atama) delete base.nobet.atama[ayrilan.id];
          (base.siniflar || []).forEach(c => { if (c.rehberOgretmenId === ayrilan.id) c.rehberOgretmenId = null; });
        }
        return { yeniOid: gelen.id, hedefIds: [gelen.id] };
      };

      const k = el('div', {},
        el('div', { class: 'uyari bilgi' },
          'Ayrılan öğretmenin tüm derslerini, sınıf rehberliğini ve nöbetini gelen yeni öğretmene aktarın. Gelen öğretmenin farklı boş gün/saat isteği varsa diğer öğretmenleri koruyarak minimal uyarlama yapabilirsiniz.'),
        el('div', { class: 'satir' },
          alan('Ayrılan Öğretmen', secim(ogrSecenek(), ayrilan.id, v => { devirSt.ayrilanId = v; ciz(); }),
            topSaat + ' saat ders · ' + dersleri.length + ' kayıt' + (rehSinif ? ' · Rehber: ' + rehSinif.ad : '') + (nb ? ' · Nöbet: ' + G[nb.gun] : ''), 'g2'),
          alan('Gelen Yeni Öğretmen Adı Soyadı', girdi('text', devirSt.gelenAd, v => { devirSt.gelenAd = v; }, { placeholder: 'Örn. Zeynep Kaya' }), null, 'g2'),
          alan('Telefon (isteğe bağlı)', girdi('text', devirSt.gelenTel, v => { devirSt.gelenTel = v; }, { placeholder: '05XX...' }), null, 'g1')),
        el('div', { style: { fontWeight: '700', fontSize: '12.5px', marginBottom: '5px' } }, 'Gelen Öğretmenin Kendi İstekleri (isteğe bağlı):'),
        kisitFormBlok(st, devirSt.form, ciz),
        el('div', { style: { display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '10px' } },
          rehSinif ? onayKutu('Sınıf rehberliğini devret (' + rehSinif.ad + ')', devirSt.rehberDevret, v => { devirSt.rehberDevret = v; }) : null,
          ayrilan.kulup ? onayKutu('Kulübü devret (' + ayrilan.kulup + ')', devirSt.kulupDevret, v => { devirSt.kulupDevret = v; }) : null,
          nb ? onayKutu('Nöbet görevini devret (' + G[nb.gun] + ')', devirSt.nobetDevret, v => { devirSt.nobetDevret = v; }) : null,
          onayKutu('Ayrılan öğretmeni kadrodan çıkar', devirSt.ayrilaniSil, v => { devirSt.ayrilaniSil = v; })),
        cakisanSaatler.length
          ? el('div', { class: 'uyari dikkat' },
              '⚠️ Gelen öğretmenin yeni kısıtları ayrılanın mevcut ' + cakisanSaatler.length + ' ders saatiyle çakışıyor (' + cakisanSaatler.slice(0, 3).join(', ') + (cakisanSaatler.length > 3 ? '…' : '') + '). ' +
              '"Minimal Uyarla (Önce / Sonra)" ile diğer öğretmenleri koruyarak yerleştirebilirsiniz.')
          : el('div', { class: 'uyari iyi' }, '✔ Gelen öğretmenin kısıtları mevcut saatlerle çakışmıyor — "Birebir Yerine Koy" ile okulda 0 kişi oynar.'),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' } },
          el('button', {
            class: 'btn ' + (cakisanSaatler.length ? '' : 'ana'),
            disabled: cakisanSaatler.length > 0,
            onclick: () => {
              if (!devirSt.gelenAd.trim()) return bildir('Gelen öğretmenin adını yazın.', 'hata');
              const kopya = JSON.parse(JSON.stringify(Store.get()));
              devirMutator(kopya);
              const err = kopya.program ? Yayin.denetle(kopya) : [];
              if (err.length) return bildir('Birebir devirde kural çakışması: ' + err[0], 'hata', 6000);
              tamDurumUygula(kopya, ayrilan.ad + ' → ' + devirSt.gelenAd.trim() + ' birebir devredildi (0 kişi değişti).', yenile, () => mRef && mRef.kapat());
            },
          }, '✅ Birebir Yerine Koy (0 Kişi Oynar)'),
          el('button', {
            class: 'btn ' + (cakisanSaatler.length ? 'ana' : ''),
            onclick: () => {
              if (!devirSt.gelenAd.trim()) return bildir('Gelen öğretmenin adını yazın.', 'hata');
              minimalCalistir([], devirMutator, ayrilan.ad + ' → ' + devirSt.gelenAd.trim() + ' Devir ve Uyarlama');
            },
          }, '🔍 Gelenin İsteklerine Göre Minimal Uyarla (Önce / Sonra)')));
      return k;
    };

    /* ---- TAB 2: KİMSE GİTMEDİ, YENİ ÖĞRETMEN GELDİ (ZÜMREDEN DERS TOPLA) ---- */
    const cizYeniGelen = (st) => {
      const G = st.ayarlar.gunler || [];
      const bNorm = norm(yeniSt.brans);
      const bransOgr = st.ogretmenler
        .filter(o => !bNorm || norm(o.brans) === bNorm)
        .sort((a, b) => Store.ogretmenYuku(b.id) - Store.ogretmenYuku(a.id));
      const bransOgrIds = new Set(bransOgr.map(o => o.id));
      const adayAtamalar = st.dagitim
        .filter(a => {
          if (!a.ogretmenId) return false;
          const dObj = Store.ders(a.dersId);
          if (!dObj || Store.rehberlikDersiMi(dObj)) return false;
          return !bNorm || bransOgrIds.has(a.ogretmenId) || norm(dObj.ad).includes(bNorm);
        })
        .map(a => ({ dag: a, hucreler: atamaHucreleri(st, a), ogrYuk: Store.ogretmenYuku(a.ogretmenId) }))
        .sort((a, b) => b.ogrYuk - a.ogrYuk || Store.ogretmenAdi(a.dag.ogretmenId).localeCompare(Store.ogretmenAdi(b.dag.ogretmenId), 'tr'));

      // Seçili derslerin toplam saati ve kendi aralarında/yeni kısıtla çakışması
      const yeniKisit = kisitYap(G, yeniSt.form);
      const kapSet = new Set(yeniKisit.kapaliSaatler.map(([g, h]) => g + ':' + h));
      const slotSahip = new Map();
      const cakismalar = [];
      let seciliSaat = 0;
      const etkilenenOgrIds = new Set();

      adayAtamalar.forEach(item => {
        if (!yeniSt.seciliDagIds.has(item.dag.id)) return;
        seciliSaat += Number(item.dag.haftalikSaat) || 0;
        etkilenenOgrIds.add(item.dag.ogretmenId);
        const etiket = Store.sinifAdi(item.dag.sinifId) + ' ' + Store.dersAdi(item.dag.dersId);
        item.hucreler.forEach(hcr => {
          const sk = hcr.gun + ':' + hcr.saat;
          if (slotSahip.has(sk)) {
            cakismalar.push(G[hcr.gun] + ' ' + (hcr.saat + 1) + '. saatte ' + slotSahip.get(sk) + ' ↔ ' + etiket + ' çakışıyor');
          } else {
            slotSahip.set(sk, etiket);
          }
          if (typeof yeniKisit.bosGunIstegi === 'number' && yeniKisit.bosGunKesin !== false && hcr.gun === yeniKisit.bosGunIstegi) {
            cakismalar.push(etiket + ' (' + G[hcr.gun] + ') yeni öğretmenin boş gününe denk geliyor');
          } else if (kapSet.has(sk)) {
            cakismalar.push(etiket + ' (' + G[hcr.gun] + ' ' + (hcr.saat + 1) + '. saat) kapalı saate denk geliyor');
          }
        });
      });

      const yeniMutator = (base) => {
        const gelen = yeniOgretmenObj(base, yeniSt.ad || (yeniSt.brans + ' (Yeni)'), yeniSt.brans, yeniSt.tel, yeniSt.form);
        base.ogretmenler.push(gelen);
        const secSet = yeniSt.seciliDagIds;
        (base.dagitim || []).forEach(a => { if (secSet.has(a.id)) a.ogretmenId = gelen.id; });
        if (base.program) {
          adayAtamalar.forEach(item => {
            if (!secSet.has(item.dag.id)) return;
            item.hucreler.forEach(hcr => {
              const x = base.program[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
              if (x) x.ogretmenId = gelen.id;
            });
          });
        }
        return { yeniOid: gelen.id, hedefIds: [gelen.id, ...Array.from(etkilenenOgrIds)] };
      };

      const bransSec = [{ deger: '', ad: 'Tüm branşlar' }, ...branslar.map(b => ({ deger: b, ad: b }))];
      return el('div', {},
        el('div', { class: 'uyari bilgi' },
          'Kimse ayrılmadan okula yeni öğretmen geldiğinde: branşını seçin, en yüklü zümrelerden çakışmasız ders toplayıp yeni öğretmene verin. Çakışma yoksa okulda 0 kişinin saati oynar; çakışma/istek varsa minimal uyarlama yapılır.'),
        el('div', { class: 'satir' },
          alan('Yeni Gelen Öğretmen Adı Soyadı', girdi('text', yeniSt.ad, v => { yeniSt.ad = v; }, { placeholder: 'Örn. Kemal Arslan' }), null, 'g2'),
          alan('Branşı', secim(bransSec, yeniSt.brans, v => { yeniSt.brans = v; yeniSt.seciliDagIds.clear(); ciz(); }), null, 'g1'),
          alan('Hedef Saat', girdi('number', yeniSt.hedefSaat, v => { yeniSt.hedefSaat = v || 18; }, { min: 4, max: 30 }), null, 'g1'),
          alan('Telefon', girdi('text', yeniSt.tel, v => { yeniSt.tel = v; }, { placeholder: '05XX...' }), null, 'g1')),
        kisitFormBlok(st, yeniSt.form, ciz),
        el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' } },
          el('button', {
            class: 'btn ana kucuk',
            onclick: () => {
              const r = otomatikZumreSec(st, yeniSt.brans, yeniSt.hedefSaat, yeniKisit);
              yeniSt.seciliDagIds = r.secilenIds;
              bildir('En yüklü zümrelerden 0 çakışmayla ' + r.topSaat + ' saat ders seçildi.', 'iyi');
              ciz();
            },
          }, '⚡ Otomatik Öner (0 Çakışmayla ~' + yeniSt.hedefSaat + 's Topla)'),
          el('button', { class: 'btn kucuk', onclick: () => { yeniSt.seciliDagIds.clear(); ciz(); } }, 'Seçimi Temizle'),
          el('span', { class: 'etiket ' + (seciliSaat ? (cakismalar.length ? 'sari' : 'yesil') : 'gri'), style: { marginLeft: 'auto', fontSize: '12px' } },
            'Seçilen: ' + seciliSaat + ' saat (' + yeniSt.seciliDagIds.size + ' ders) · ' + (cakismalar.length ? cakismalar.length + ' çakışma' : '0 çakışma'))),
        cakismalar.length
          ? el('div', { class: 'uyari dikkat', style: { marginBottom: '8px' } }, '⚠️ ' + cakismalar.slice(0, 3).join(' · ') + (cakismalar.length > 3 ? '…' : ''))
          : null,
        el('div', { style: { maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px', marginBottom: '10px' } },
          tablo([{ ad: 'Al', sinif: 'orta', genislik: '40px' }, 'Mevcut Öğretmen (Yük)', 'Sınıf', 'Ders', { ad: 'Saat', sinif: 'orta', genislik: '48px' }, 'Yerleştiği Saatler'],
            adayAtamalar.map(item => {
              const secili = yeniSt.seciliDagIds.has(item.dag.id);
              return el('tr', secili ? { style: { background: '#f0fdf4' } } : {},
                el('td', { class: 'orta' }, onayKutu('', secili, v => { if (v) yeniSt.seciliDagIds.add(item.dag.id); else yeniSt.seciliDagIds.delete(item.dag.id); ciz(); })),
                el('td', {}, el('b', {}, Store.ogretmenAdi(item.dag.ogretmenId)), ' ', el('span', { class: 'etiket gri' }, item.ogrYuk + 's')),
                el('td', {}, el('b', {}, Store.sinifAdi(item.dag.sinifId))),
                el('td', {}, Store.dersAdi(item.dag.dersId)),
                el('td', { class: 'orta' }, String(item.dag.haftalikSaat)),
                el('td', { style: { fontSize: '11px', color: 'var(--muted)' } }, hucreOzet(st, item.hucreler)));
            }))),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          el('button', {
            class: 'btn ' + (!cakismalar.length && seciliSaat ? 'ana' : ''),
            disabled: !seciliSaat || cakismalar.length > 0,
            onclick: () => {
              if (!yeniSt.ad.trim()) return bildir('Yeni öğretmenin adını yazın.', 'hata');
              const kopya = JSON.parse(JSON.stringify(Store.get()));
              yeniMutator(kopya);
              const err = kopya.program ? Yayin.denetle(kopya) : [];
              if (err.length) return bildir('Çakışma: ' + err[0], 'hata', 6000);
              tamDurumUygula(kopya, yeniSt.ad.trim() + ' eklendi ve ' + seciliSaat + ' saat ders 0 değişiklikle aktarıldı.', yenile, () => mRef && mRef.kapat());
            },
          }, '✅ Yeni Öğretmene Aktar (Okulda 0 Kişi Oynar)'),
          el('button', {
            class: 'btn ' + (cakismalar.length && seciliSaat ? 'ana' : ''),
            disabled: !seciliSaat,
            onclick: () => {
              if (!yeniSt.ad.trim()) return bildir('Yeni öğretmenin adını yazın.', 'hata');
              minimalCalistir([], yeniMutator, yeniSt.ad.trim() + ' (' + seciliSaat + 's) Ekleme & Minimal Uyarlama');
            },
          }, '🔍 İstek/Çakışmaya Göre Minimal Uyarla (Önce / Sonra)')));
    };

    /* ---- TAB 3: ÖĞRETMEN GİTTİ, GELEN YOK (ZÜMRELERE TOPLU DAĞIT) ---- */
    const cizAyrilanDagit = (st) => {
      const ayrilan = st.ogretmenler.find(o => o.id === dagitSt.ayrilanId) || st.ogretmenler[0];
      const dersleri = st.dagitim.filter(a => a.ogretmenId === ayrilan.id && !Store.rehberlikDersiMi(Store.ders(a.dersId)));
      const rehSinif = st.siniflar.find(c => c.rehberOgretmenId === ayrilan.id);
      const digerOgr = st.ogretmenler.filter(o => o.id !== ayrilan.id);

      let tumuYesil = dersleri.length > 0;
      const satirlar = dersleri.map(a => {
        const adaylar = digerOgr.map(o => {
          const k = typeof V.dersAktarmaKontrol === 'function' ? V.dersAktarmaKontrol(st, a.id, o.id) : { uygun: false, neden: '' };
          const ayniB = !!(ayrilan.brans && o.brans && norm(ayrilan.brans) === norm(o.brans));
          return { o, uygun: k.uygun, ayniB, yuk: Store.ogretmenYuku(o.id), neden: k.neden };
        }).sort((x, y) => (y.uygun ? 1 : 0) - (x.uygun ? 1 : 0) || (y.ayniB ? 1 : 0) - (x.ayniB ? 1 : 0) || x.yuk - y.yuk);

        if (!dagitSt.hedefler[a.id] || !digerOgr.some(o => o.id === dagitSt.hedefler[a.id])) {
          const enIyi = adaylar.find(x => x.uygun && x.ayniB) || adaylar.find(x => x.uygun) || adaylar.find(x => x.ayniB) || adaylar[0];
          dagitSt.hedefler[a.id] = enIyi ? enIyi.o.id : '';
        }
        const secAday = adaylar.find(x => x.o.id === dagitSt.hedefler[a.id]);
        if (!secAday || !secAday.uygun) tumuYesil = false;

        const secOpts = adaylar.map(x => ({
          deger: x.o.id,
          ad: (x.uygun ? '🟢 ' : '🟡 ') + x.o.ad + (x.ayniB ? ' [Zümre]' : '') + ' (' + x.yuk + 's)' + (!x.uygun ? ' — ' + x.neden.slice(0, 32) : ''),
        }));
        return el('tr', {},
          el('td', {}, el('b', {}, Store.sinifAdi(a.sinifId))),
          el('td', {}, Store.dersAdi(a.dersId)),
          el('td', { class: 'orta' }, String(a.haftalikSaat)),
          el('td', { style: { fontSize: '11px', color: 'var(--muted)' } }, hucreOzet(st, atamaHucreleri(st, a))),
          el('td', {}, secim(secOpts, dagitSt.hedefler[a.id] || '', v => { dagitSt.hedefler[a.id] = v; ciz(); }, { style: 'width:100%' })));
      });

      // Aynı hedef öğretmene seçilen iki ders kendi arasında çakışıyor mu kontrol et
      const hedefSlot = new Map();
      let icCakisma = false;
      dersleri.forEach(a => {
        const hId = dagitSt.hedefler[a.id];
        if (!hId) return;
        atamaHucreleri(st, a).forEach(hcr => {
          const key = hId + '|' + hcr.gun + ':' + hcr.saat;
          if (hedefSlot.has(key)) icCakisma = true;
          hedefSlot.set(key, a.id);
        });
      });
      if (icCakisma) tumuYesil = false;

      const dagitMutator = (base) => {
        const etkilenen = new Set();
        dersleri.forEach(a => {
          const hId = dagitSt.hedefler[a.id];
          if (!hId) return;
          etkilenen.add(hId);
          const ba = base.dagitim.find(x => x.id === a.id);
          if (ba) ba.ogretmenId = hId;
          if (base.program) {
            atamaHucreleri(st, a).forEach(hcr => {
              const cell = base.program[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
              if (cell) cell.ogretmenId = hId;
            });
          }
        });
        if (rehSinif && dagitSt.rehberHedefId) {
          etkilenen.add(dagitSt.rehberHedefId);
          const bc = base.siniflar.find(c => c.id === rehSinif.id);
          if (bc) {
            bc.rehberOgretmenId = dagitSt.rehberHedefId;
            const rehDag = base.dagitim.find(a => a.sinifId === rehSinif.id && Store.rehberlikDersiMi(Store.ders(a.dersId)));
            if (rehDag) {
              rehDag.ogretmenId = dagitSt.rehberHedefId;
              if (base.program) {
                atamaHucreleri(st, rehDag).forEach(hcr => {
                  const cell = base.program[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
                  if (cell) cell.ogretmenId = dagitSt.rehberHedefId;
                });
              }
            }
          }
        }
        if (dagitSt.ayrilaniSil) {
          base.ogretmenler = base.ogretmenler.filter(o => o.id !== ayrilan.id);
          if (base.nobet?.atama) delete base.nobet.atama[ayrilan.id];
          base.siniflar.forEach(c => { if (c.rehberOgretmenId === ayrilan.id) c.rehberOgretmenId = null; });
        }
        const ilkH = Array.from(etkilenen)[0] || null;
        return { yeniOid: ilkH, hedefIds: Array.from(etkilenen) };
      };

      const rehSecOpts = [{ deger: '', ad: '— Rehberlik boş kalsın —' }, ...digerOgr.map(o => ({ deger: o.id, ad: o.ad + (o.brans ? ' · ' + o.brans : '') }))];
      return el('div', {},
        el('div', { class: 'uyari bilgi' },
          'Ayrılan öğretmenin yerine kimse gelmediğinde: her sınıfı yeşil (müsait) zümresine dağıtın ve ayrılanı programı sıfırlamadan kadrodan çıkarın.'),
        alan('Ayrılan Öğretmen', secim(ogrSecenek(), ayrilan.id, v => { dagitSt.ayrilanId = v; dagitSt.hedefler = {}; dagitSt.rehberHedefId = ''; ciz(); })),
        dersleri.length
          ? el('div', { style: { maxHeight: '240px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px', marginBottom: '10px' } },
              tablo(['Sınıf', 'Ders', { ad: 'Saat', sinif: 'orta', genislik: '46px' }, 'Saatler', 'Kime Verilsin? (🟢 = 0 Çakışma)'], satirlar))
          : bosDurum('Bu öğretmenin dağıtılacak dersi yok.'),
        rehSinif ? alan('Sınıf Rehberliği Devri (' + rehSinif.ad + ')', secim(rehSecOpts, dagitSt.rehberHedefId, v => { dagitSt.rehberHedefId = v; ciz(); })) : null,
        el('div', { style: { marginBottom: '10px' } },
          onayKutu('Ayrılan öğretmeni kadrodan çıkar (mevcut okul programı sıfırlanmaz)', dagitSt.ayrilaniSil, v => { dagitSt.ayrilaniSil = v; })),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          el('button', {
            class: 'btn ' + (tumuYesil ? 'ana' : ''),
            disabled: !tumuYesil,
            onclick: () => {
              const kopya = JSON.parse(JSON.stringify(Store.get()));
              dagitMutator(kopya);
              const err = kopya.program ? Yayin.denetle(kopya) : [];
              if (err.length) return bildir('Çakışma tespit edildi ("Minimal Uyarla"yı deneyin): ' + err[0], 'hata', 6000);
              tamDurumUygula(kopya, ayrilan.ad + ' dersleri zümrelere dağıtıldı (okul programı korundu).', yenile, () => mRef && mRef.kapat());
            },
          }, '✅ Tümünü Aktar (Okul Programı Bozulmaz)'),
          el('button', {
            class: 'btn ' + (!tumuYesil ? 'ana' : ''),
            onclick: () => minimalCalistir([], dagitMutator, ayrilan.ad + ' Derslerini Zümrelere Dağıtma'),
          }, '🔍 Saat Kaydırmalı Minimal Uyarla (Önce / Sonra)')));
    };

    /* ---- TAB 4: MEVCUT ÖĞRETMENİN İSTEĞİNİ DEĞİŞTİR & MİNİMAL UYARLA ---- */
    const cizIstekUyarla = (st) => {
      const ogr = st.ogretmenler.find(o => o.id === istekSt.ogrId) || st.ogretmenler[0];
      const istekMutator = (base) => {
        const t = base.ogretmenler.find(o => o.id === ogr.id);
        if (t) {
          const yeniK = kisitYap(base.ayarlar.gunler || [], istekSt.form);
          t.kisitlar = Object.assign({}, t.kisitlar, yeniK);
          t.nobetTutmaz = istekSt.form.nobetProfil === 'muaf';
          if (!t.nobetTutmaz) t.nobetGunSecimi = istekSt.form.nobetProfil || 'otomatik';
          else if (base.nobet?.atama) delete base.nobet.atama[t.id];
        }
        return { yeniOid: ogr.id, hedefIds: [ogr.id] };
      };
      return el('div', {},
        el('div', { class: 'uyari bilgi' },
          'Program kurulduktan sonra bir öğretmenin isteği değiştiyse aşağıdan düzenleyin; diğer öğretmenlerin dersleri olabildiğince kilitli tutularak yeni aday üretilir ve Önce / Sonra gösterilir.'),
        alan('Öğretmen Seç', secim(ogrSecenek(), ogr.id, v => {
          istekSt.ogrId = v;
          const yeniO = Store.get().ogretmenler.find(x => x.id === v);
          istekSt.form = istekFormDoldur(yeniO);
          ciz();
        })),
        kisitFormBlok(st, istekSt.form, ciz),
        el('button', {
          class: 'btn ana',
          onclick: () => minimalCalistir([ogr.id], istekMutator, ogr.ad + ' — İstek Değişikliği Minimal Uyarlama', () => ogr.id),
        }, '🔍 Sadece Bu Değişikliğe Göre Uyarla (Önce / Sonra Gör)'));
    };

    const ciz = () => {
      UI.temizle(govde);
      const guncel = Store.get();
      const tabBar = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px', borderBottom: '1px solid var(--line)', paddingBottom: '10px' } },
        [
          ['devir', '1) Ayrılan → Gelen Devri'],
          ['yeniGelen', '2) Yeni Öğretmen Geldi (Zümreden Topla)'],
          ['ayrilanDagit', '3) Ayrılan Gitti (Zümrelere Dağıt)'],
          ['istekUyarla', '4) Tek Öğretmen İsteğini Uyarla'],
        ].map(([id, ad]) => el('button', {
          class: 'btn kucuk ' + (aktifTab === id ? 'ana' : ''),
          onclick: () => { aktifTab = id; ciz(); },
        }, ad)));

      govde.appendChild(tabBar);
      govde.appendChild(durumEl);
      if (aktifTab === 'devir') govde.appendChild(cizDevir(guncel));
      else if (aktifTab === 'yeniGelen') govde.appendChild(cizYeniGelen(guncel));
      else if (aktifTab === 'ayrilanDagit') govde.appendChild(cizAyrilanDagit(guncel));
      else govde.appendChild(cizIstekUyarla(guncel));
    };

    ciz();
    mRef = modal('🔄 Dönem İçi Kadro & İstek Değişikliği (Okulu Bozmadan)', govde, [{ text: 'Kapat' }], '960px');
  }

  V.kadroDegisiklikModal = kadroDegisiklikModal;
  V._otomatikZumreSec = otomatikZumreSec;

})(window);
