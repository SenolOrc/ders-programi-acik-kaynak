'use strict';
/* Nöbet çizelgesi */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  /** Öğretmenin gün gün ders sayısı, boşluk ve kapalı saat (sabah/son) bilgisi */
  function gunIstatistik(s, ogretmenId) {
    const G = s.ayarlar.gunler.length;
    const o = (s.ogretmenler || []).find(x => x.id === ogretmenId);
    const kapaliSaatler = (o && o.kisitlar && o.kisitlar.kapaliSaatler) || [];
    const maxH = s.ayarlar.ogretimSekli === 'ikili'
      ? Math.max(s.ayarlar.ikili.sabahDers, s.ayarlar.ikili.ogleDers)
      : (s.ayarlar.maxGunlukSaat || 8);
    const saatler = Store.ogretmenSaatleri(s, ogretmenId), H = saatler.length;
    const out = [];
    const tab = s.program ? s.ayarlar.gunler.map((_, g) => saatler.map(z => z.gunler[g])) : null;
    for (let d = 0; d < G; d++) {
      let ilk = -1, son = -1, adet = 0;
      if (tab) {
        for (let h = 0; h < H; h++) if (tab[d][h]) { if (ilk < 0) ilk = h; son = h; adet++; }
      }
      const gunKapali = kapaliSaatler.filter(k => k[0] === d).map(k => k[1]);
      const sabahKapali = gunKapali.includes(0) || gunKapali.includes(1);
      const sonKapali = gunKapali.includes(maxH - 1);
      out.push({
        gun: d, adet, bosluk: adet ? (son - ilk + 1) - adet : 0,
        sabahKapali, sonKapali, kapaliSay: gunKapali.length,
      });
    }
    return out;
  }

  const MUAFIYET_NEDENLERI = [
    { deger: '', ad: '— muaf değil —' },
    { deger: 'hamile', ad: 'Hamile / Analık sonrası 2 yıl (MEB Md. 91)' },
    { deger: 'engelli', ad: 'Engelli öğretmen (MEB Md. 91)' },
    { deger: 'engelli_yakini', ad: 'Engelli yakını bakımı (MEB Md. 91)' },
    { deger: 'kidem', ad: 'Kıdem (Kadın 20 / Erkek 25 yıl)' },
    { deger: 'diger', ad: 'Diğer muafiyet' },
  ];

  /** Aylık / dönemlik adil nöbet yeri rotasyonu üretir (ardışık aynı yer tekrarlanmaz) */
  function rotasyonUret(st, donemSayisi) {
    const n = Math.max(2, Math.min(12, Number(donemSayisi) || 4));
    const yerler = (st.nobet && st.nobet.yerler) || [];
    const G = (st.ayarlar.gunler || []).length || 5;
    if (!yerler.length) return [];
    const plan = [];
    for (let donem = 0; donem < n; donem++) {
      const atama = {};
      for (let d = 0; d < G; d++) {
        const kisiler = (st.ogretmenler || []).filter(o => !o.nobetTutmaz && st.nobet.atama?.[o.id]?.gun === d);
        kisiler.forEach((o, idx) => {
          const basIdx = Math.max(0, yerler.findIndex(y => y.id === st.nobet.atama[o.id].yerId));
          const yeniYer = yerler[(basIdx + donem + Math.floor(idx / Math.max(1, yerler.length))) % yerler.length];
          atama[o.id] = yeniYer.id;
        });
      }
      plan.push({ donem: donem + 1, ad: (donem + 1) + '. Ay / Dönem', atama });
    }
    return plan;
  }

  /** Belirli bir günde izinli nöbetçinin yerine geçebilecek yedek nöbetçi havuzu */
  function yedekHavuzu(st, gun) {
    const atama = (st.nobet && st.nobet.atama) || {};
    return (st.ogretmenler || []).filter(o => {
      if (o.nobetTutmaz) return false;
      if (atama[o.id]?.gun === gun) return false;
      const k = o.kisitlar || {};
      if ((k.kapaliGunler || []).includes(gun)) return false;
      if (k.bosGunKesin !== false && k.bosGunIstegi === gun) return false;
      return true;
    }).map(o => {
      const ist = gunIstatistik(st, o.id)[gun] || { adet: 0, bosluk: 0 };
      return { id: o.id, ad: o.ad, brans: o.brans || '', adet: ist.adet, bosluk: ist.bosluk, okulda: ist.adet > 0 };
    }).filter(x => x.okulda).sort((a, b) => a.adet - b.adet || a.ad.localeCompare(b.ad, 'tr'));
  }

  /** Nöbet günlerini kurala göre belirler. force=true ise elle atananları da yeniden hesaplar. */
  function otomatikAta(force) {
    const s = Store.get();
    const G = s.ayarlar.gunler.length;
    const gunSayac = new Array(G).fill(0);

    // mevcut atamaları say
    if (!force) {
      Object.keys(s.nobet.atama || {}).forEach(oid => {
        const o = Store.ogretmen(oid);
        if (o && !o.nobetTutmaz) gunSayac[s.nobet.atama[oid].gun]++;
      });
    }

    Store.guncelle(st => {
      if (force) st.nobet.atama = {};
      const atama = st.nobet.atama || (st.nobet.atama = {});

      const otoKural = st.nobet.otomatikKural === 'enCok' ? 'enCok' : 'enAz';
      const maxDersGunu = Number(st.nobet.maxDersGunu) || 0;

      st.ogretmenler.forEach(o => {
        if (o.nobetTutmaz || (o.nobetMuafiyet && o.nobetMuafiyet.neden)) { delete atama[o.id]; o.nobetGunu = null; return; }
        const ist = gunIstatistik(st, o.id);
        const kapali = new Set([].concat(o.kisitlar.kapaliGunler || [],
          (o.kisitlar.bosGunIstegi != null ? [o.kisitlar.bosGunIstegi] : [])));
        const uygunGunler = ist.filter(x => !kapali.has(x.gun) && x.adet > 0);
        // Sabah ilk 2 saati (çocuk bırakma / süt izni) veya son saati kapalı olmayan günler öncelikli
        const tamAcikUygun = uygunGunler.filter(x => !x.sabahKapali && !x.sonKapali);
        const oncelikliUygun = tamAcikUygun.length ? tamAcikUygun : uygunGunler;
        let mevcutYer = atama[o.id] && atama[o.id].yerId;

        if (!force && atama[o.id] && Number.isInteger(atama[o.id].gun)) {
          const gun = atama[o.id].gun;
          const gecerliGun = gun >= 0 && gun < G && !(o.kisitlar?.kapaliGunler || []).includes(gun) &&
            !(o.kisitlar?.bosGunKesin !== false && o.kisitlar?.bosGunIstegi === gun);
          const derssizKaldi = st.program && o.nobetGunSecimi !== 'manuel' &&
            (ist[gun]?.adet || 0) === 0 && uygunGunler.length > 0;
          const mazeretliCakisti = o.nobetGunSecimi !== 'manuel' &&
            (ist[gun]?.sabahKapali || ist[gun]?.sonKapali) && tamAcikUygun.length > 0;
          if (gecerliGun && !derssizKaldi && !mazeretliCakisti) return;
          if (gun >= 0 && gun < G) gunSayac[gun]--;
          delete atama[o.id];
        }

        const sinirliUygun = maxDersGunu > 0 ? oncelikliUygun.filter(x => x.adet <= maxDersGunu) : [];
        const acikTum = ist.filter(x => !kapali.has(x.gun));
        const tamAcikTum = acikTum.filter(x => !x.sabahKapali && !x.sonKapali);
        const havuz = sinirliUygun.length
          ? sinirliUygun
          : (oncelikliUygun.length ? oncelikliUygun : (tamAcikTum.length ? tamAcikTum : acikTum));
        if (!havuz.length) { delete atama[o.id]; o.nobetGunu = null; return; }

        let secilen;
        switch (o.nobetGunSecimi) {
          case 'manuel':
            secilen = (typeof o.nobetGunu === 'number' && !kapali.has(o.nobetGunu)) ? o.nobetGunu : havuz[0].gun;
            break;
          case 'enAzDersGunu':
            secilen = havuz.slice().sort((a, b) => a.adet - b.adet || gunSayac[a.gun] - gunSayac[b.gun])[0].gun;
            break;
          case 'enCokDersGunu':
            secilen = havuz.slice().sort((a, b) => b.adet - a.adet || gunSayac[a.gun] - gunSayac[b.gun])[0].gun;
            break;
          case 'bosluklu': {
            const b = havuz.filter(x => x.bosluk > 0).sort((a, b2) => b2.bosluk - a.bosluk);
            secilen = b.length ? b[0].gun : havuz.slice().sort((a, b2) => a.adet - b2.adet)[0].gun;
            break;
          }
          default: // otomatik / adil (okul tercihine göre en az veya en çok dersli gün önceliği)
            secilen = havuz.slice().sort((a, b) =>
              gunSayac[a.gun] - gunSayac[b.gun] || (otoKural === 'enCok' ? b.adet - a.adet : a.adet - b.adet)
            )[0].gun;
        }
        gunSayac[secilen]++;
        atama[o.id] = { gun: secilen, yerId: mevcutYer || null };
        o.nobetGunu = secilen;
      });

      // Nöbet yerlerini gün içinde dengeli dağıt
      const yerler = st.nobet.yerler || [];
      if (yerler.length) {
        for (let d = 0; d < G; d++) {
          const gunluk = st.ogretmenler.filter(o => atama[o.id] && atama[o.id].gun === d);
          const adet = y => gunluk.filter(o=>atama[o.id].yerId===y.id).length;
          for (const o of gunluk) {
            if (yerler.some(y=>y.id===atama[o.id].yerId)) continue;
            const bos=yerler.filter(y=>adet(y)<(y.hedef||1));
            const havuz=bos.length ? bos : yerler;
            atama[o.id].yerId=havuz.slice().sort((a,b)=>adet(a)-adet(b))[0].id;
          }
        }
      }
    });
  }

  V.nobet = function (kap) {
    const s = Store.get();
    const G = s.ayarlar.gunler;
    const yenile = UI.yenileyici(kap, V.nobet);

    /* ---- Nöbet yerleri ---- */
    const yerSatir = (s.nobet.yerler || []).map((y, i) => el('tr', {},
      el('td', {}, girdi('text', y.ad, v => Store.guncelle(st => { st.nobet.yerler[i].ad = v; }))),
      el('td', {}, girdi('number',y.hedef||1,v=>Store.guncelle(st=>{st.nobet.yerler[i].hedef=v;}),{min:1,max:40})),
      el('td', { class: 'orta' }, String(Object.values(s.nobet.atama || {}).filter(a => a.yerId === y.id).length)),
      el('td', { class: 'sag' }, el('button', {
        class: 'btn kirmizi kucuk', onclick: () => {
          Store.guncelle(st => {
            st.nobet.yerler.splice(i, 1);
            Object.keys(st.nobet.atama).forEach(k => { if (st.nobet.atama[k].yerId === y.id) st.nobet.atama[k].yerId = null; });
          });
          yenile();
        }
      }, 'Sil'))));

    // Nöbet atandıysa, programı yeniden kurmanın kazancını hatırlat
    if (Object.keys(s.nobet.atama || {}).length && s.program) {
      kap.appendChild(el('div', { class: 'uyari bilgi', html:
        '<b>Nöbet günleri atandıktan sonra programı yeniden oluşturabilirsiniz.</b> ' +
        'Çözücü, öğretmen boşluklarını nöbet günlerinde toplamayı dener. ' +
        'Elle düzelttiğiniz hücreler varsa önce onları çift tıklayıp kilitleyin.' }));
    }

    kap.appendChild(kart('Nöbet Yerleri',
      (s.nobet.yerler || []).length
        ? tablo(['Nöbet Yeri', 'Günlük hedef', { ad: 'Atanan Kişi', sinif: 'orta', genislik: '100px' }, { ad: '', genislik: '55px' }], yerSatir)
        : bosDurum('Nöbet yeri eklenmedi. Örnek: Bahçe, Giriş Kapısı, 1. Kat Koridor, Kantin, Yemekhane.'),
      [el('button', {
        class: 'btn', onclick: () => {
          const varsayilan = ['Bahçe', 'Giriş Kapısı', '1. Kat Koridor', '2. Kat Koridor', 'Kantin', 'Yemekhane'];
          Store.guncelle(st => {
            varsayilan.forEach(ad => {
              if (!st.nobet.yerler.some(y => y.ad === ad)) st.nobet.yerler.push({ id: Store.uid('yer'), ad });
            });
          });
          yenile();
        }
      }, '⚡ Örnek Yerleri Ekle'),
      el('button', {
        class: 'btn ana', onclick: () => {
          Store.guncelle(st => { st.nobet.yerler.push({ id: Store.uid('yer'), ad: 'Yeni Nöbet Yeri' }); });
          yenile();
        }
      }, '+ Yer Ekle')], true));

    /* ---- Ayarlar ---- */
    kap.appendChild(kart('Nöbet Ayarları', el('div', { class: 'satir' },
      alan('Gün başına nöbetçi sayısı (hedef)',
        girdi('number', s.nobet.gunBasinaKisi, v => Store.guncelle(st => { st.nobet.gunBasinaKisi = v || 4; }), { min: 1, max: 40 }),
        'Yalnızca bilgi amaçlıdır; dağıtımda denge için kullanılır.', 'g1'),
      alan('Otomatik dağıtımda gün önceliği',
        secim([
          { deger: 'enAz', ad: 'Eşitlikte en az dersi olan gün' },
          { deger: 'enCok', ad: 'Eşitlikte en çok dersi olan gün' },
        ], s.nobet.otomatikKural === 'enCok' ? 'enCok' : 'enAz',
          v => Store.guncelle(st => { st.nobet.otomatikKural = v; })),
        'Öğretmen bazında "En az" veya "En çok dersi olan gün" ayrıca seçilebilir.', 'g1'),
      alan('Nöbet günü ders üst sınırı (opsiyonel)',
        girdi('number', s.nobet.maxDersGunu || '', v => Store.guncelle(st => { st.nobet.maxDersGunu = v || null; }), { min: 1, max: 10, placeholder: 'sınır yok' }),
        'Örn. 5 yazarsanız nöbet öncelikle 5 ve altı dersli günlere verilir.', 'g1'),
      alan('Öğretmen programında göster',
        el('div', { style: { paddingTop: '5px' } },
          onayKutu('Nöbet günü ve yeri öğretmenin PDF programında yazsın',
            s.nobet.programaYaz !== false, v => Store.guncelle(st => { st.nobet.programaYaz = v; }))), null, 'g1'))));

    /* ---- Atama tablosu ---- */
    const satirlar = s.ogretmenler.map((o, i) => {
      const a = (s.nobet.atama || {})[o.id];
      const ist = gunIstatistik(s, o.id);
      return el('tr', { style: o.nobetTutmaz ? { opacity: '.55' } : null },
        el('td', {}, el('b', {}, o.ad), el('div', { style: { fontSize: '11px', color: 'var(--muted)' } }, o.brans || '')),
        el('td', {}, secim([
          { deger: 'manuel', ad: 'Elle seçilen gün' },
          { deger: 'enAzDersGunu', ad: 'En az dersi olan gün' },
          { deger: 'enCokDersGunu', ad: 'En çok dersi olan gün' },
          { deger: 'bosluklu', ad: 'Boşluğu olan gün' },
          { deger: 'otomatik', ad: 'Program dağıtsın (adil)' },
        ], o.nobetGunSecimi || 'otomatik', v => Store.guncelle(st => { st.ogretmenler[i].nobetGunSecimi = v; }))),
        el('td', {}, secim([{ deger: '', ad: '— yok —' }].concat(G.map((g, d) => ({ deger: String(d), ad: g }))),
          a ? String(a.gun) : '', v => {
            Store.guncelle(st => {
              if (v === '') {
                delete st.nobet.atama[o.id];
                st.ogretmenler[i].nobetGunu=null;
              }
              else if (o.nobetTutmaz || (o.kisitlar?.kapaliGunler||[]).includes(Number(v)) ||
                (o.kisitlar?.bosGunKesin!==false && o.kisitlar?.bosGunIstegi===Number(v))) {
                bildir('Öğretmen bu gün nöbet tutamaz.', 'hata');
              }
              else {
                st.nobet.atama[o.id] = Object.assign({ yerId: null }, st.nobet.atama[o.id], { gun: Number(v) });
                st.ogretmenler[i].nobetGunu = Number(v);
              }
            });
            yenile();
          })),
        el('td', {}, secim([{ deger: '', ad: '— yok —' }].concat((s.nobet.yerler || []).map(y => ({ deger: y.id, ad: y.ad }))),
          (a && a.yerId) || '', v => Store.guncelle(st => {
            if (st.nobet.atama[o.id]) st.nobet.atama[o.id].yerId = v || null;
          }))),
        el('td', {}, el('div', { style: { display: 'flex', gap: '3px', flexWrap: 'wrap' } },
          ist.map(x => el('span', {
            class: 'etiket ' + (a && a.gun === x.gun ? (x.sabahKapali || x.sonKapali ? 'kirmizi' : 'sari') : (x.adet === 0 ? 'yesil' : 'gri')),
            title: G[x.gun] + ': ' + x.adet + ' ders' + (x.bosluk ? ', ' + x.bosluk + ' boşluk' : '') +
              (x.sabahKapali ? ' · ⚠️ İlk 2 saat kapalı (kısmi/yedek gerekir)' : '') +
              (x.sonKapali ? ' · ⚠️ Son saat kapalı' : ''),
          }, G[x.gun].slice(0, 2) + ':' + x.adet + (x.bosluk ? '+' + x.bosluk : '') +
            (a && a.gun === x.gun && (x.sabahKapali || x.sonKapali) ? ' ⚠️' : ''))))),
        el('td', { class: 'orta' }, el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' } },
          onayKutu('', o.nobetTutmaz, v => {
            Store.guncelle(st => {
              st.ogretmenler[i].nobetTutmaz = v;
              if (v) { delete st.nobet.atama[o.id]; st.ogretmenler[i].nobetGunu = null; }
            });
            yenile();
          }),
          secim(MUAFIYET_NEDENLERI, (o.nobetMuafiyet && o.nobetMuafiyet.neden) || '', v => {
            Store.guncelle(st => {
              st.ogretmenler[i].nobetMuafiyet = Object.assign({ neden: '', bitisTarihi: '' }, st.ogretmenler[i].nobetMuafiyet, { neden: v });
              st.ogretmenler[i].nobetTutmaz = !!v;
              if (v) { delete st.nobet.atama[o.id]; st.ogretmenler[i].nobetGunu = null; }
            });
            yenile();
          }, { style: 'font-size:11px;max-width:140px' }))),
      );
    });

    kap.appendChild(kart('Nöbet Atamaları',
      s.ogretmenler.length
        ? tablo(['Öğretmen', { ad: 'Gün Belirleme Kuralı', genislik: '190px' }, { ad: 'Nöbet Günü', genislik: '140px' },
            { ad: 'Nöbet Yeri', genislik: '170px' }, 'Gün Dağılımı (ders+boşluk)',
            { ad: 'Tutamaz', sinif: 'orta', genislik: '70px' }], satirlar)
        : bosDurum('Öğretmen yok.'),
      [el('button', {
        class: 'btn', onclick: () => {
          onay('Elle yapılmış tüm nöbet atamaları silinip kurallara göre yeniden dağıtılacak. Onaylıyor musunuz?', () => {
            otomatikAta(true); bildir('Nöbet günleri yeniden dağıtıldı.', 'iyi'); yenile();
          });
        }
      }, '🔄 Tümünü Yeniden Dağıt'),
      el('button', {
        class: 'btn ana', onclick: () => { otomatikAta(false); bildir('Boş olanlar dolduruldu.', 'iyi'); yenile(); }
      }, '⚡ Eksikleri Otomatik Ata')], true));

    /* ---- Günlük özet ---- */
    const gunTablo = G.map((g, d) => {
      const kisiler = s.ogretmenler.filter(o => (s.nobet.atama || {})[o.id] && s.nobet.atama[o.id].gun === d);
      return el('tr', {},
        el('td', {}, el('b', {}, g)),
        el('td', { class: 'orta' }, el('span', {
          class: 'etiket ' + (kisiler.length >= (s.nobet.gunBasinaKisi || 4) ? 'yesil' : 'sari')
        }, String(kisiler.length))),
        el('td', {}, el('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap' } },
          kisiler.map(o => {
            const yer = (s.nobet.yerler || []).find(y => y.id === s.nobet.atama[o.id].yerId);
            return el('span', { class: 'etiket gri' }, o.ad + (yer ? ' — ' + yer.ad : ''));
          }))));
    });
    kap.appendChild(kart('Günlük Nöbet Özeti ve Yedek Havuzu',
      tablo(['Gün', { ad: 'Kişi', sinif: 'orta', genislik: '60px' }, 'Nöbetçiler', 'Yedek Havuzu (ilk 4)'], G.map((g, d) => {
        const kisiler = s.ogretmenler.filter(o => (s.nobet.atama || {})[o.id] && s.nobet.atama[o.id].gun === d);
        const yedekler = yedekHavuzu(s, d).slice(0, 4);
        return el('tr', {},
          el('td', {}, el('b', {}, g)),
          el('td', { class: 'orta' }, el('span', {
            class: 'etiket ' + (kisiler.length >= (s.nobet.gunBasinaKisi || 4) ? 'yesil' : 'sari')
          }, String(kisiler.length))),
          el('td', {}, el('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap' } },
            kisiler.map(o => {
              const yer = (s.nobet.yerler || []).find(y => y.id === s.nobet.atama[o.id].yerId);
              return el('span', { class: 'etiket gri' }, o.ad + (yer ? ' — ' + yer.ad : ''));
            }))),
          el('td', {}, yedekler.length
            ? yedekler.map(y => y.ad + ' (' + y.adet + 's)').join(', ')
            : el('span', { style: { color: 'var(--muted)' } }, '—')));
      })),
      [el('button', {
        class: 'btn', onclick: () => {
          const rot = rotasyonUret(Store.get(), 4);
          if (!rot.length) return bildir('Önce nöbet yerlerini ve atamaları tanımlayın.', 'hata');
          Store.guncelle(st => { st.nobet.rotasyon = rot; });
          const yerAd = id => (Store.get().nobet.yerler.find(y => y.id === id) || {}).ad || '—';
          modal('4 Aylık Adil Nöbet Yeri Rotasyonu',
            tablo(['Öğretmen', ...rot.map(r => r.ad)],
              Store.get().ogretmenler.filter(o => !o.nobetTutmaz && Store.get().nobet.atama[o.id]).map(o =>
                el('tr', {}, el('td', {}, el('b', {}, o.ad)), ...rot.map(r => el('td', {}, yerAd(r.atama[o.id])))))),
            [{ text: 'Kapat' }], '860px');
        }
      }, '🔁 4 Aylık Nöbet Yeri Rotasyonu')], true));
  };

  global.Nobet = { otomatikAta, gunIstatistik, rotasyonUret, yedekHavuzu, MUAFIYET_NEDENLERI };

})(window);
