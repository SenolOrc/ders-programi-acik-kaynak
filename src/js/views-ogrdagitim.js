'use strict';
/* Öğretmen Bazlı Dağıtım — "Şenol hoca: 9/A,B,C,D · 10/G,H · 11/F · 12/G"
   Sınıf sınıf dolaşmak yerine öğretmeni seçip şubelerini işaretlersiniz. */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let seciliOgr = null;
  let tumDersler = false;

  /** "9-A" → "9", "Hazırlık-B" → "Hazırlık", "10/G" → "10" */
  function seviye(ad) {
    const m = String(ad || '').split(/[-/\s]/)[0];
    return m || ad;
  }

  function normAd(x) {
    return String(x || '').toLocaleLowerCase('tr').replace(/[^a-zçğıöşü ]/g, '').trim();
  }

  /** Bu ders, öğretmenin branşıyla eşleşiyor mu? */
  function bransUyar(dersAd, brans) {
    const d = normAd(dersAd), b = normAd(brans);
    if (!d || !b) return false;
    return d === b || d.indexOf(b) >= 0 || b.indexOf(d) >= 0;
  }

  V.ogrDagitim = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.ogrDagitim);

    if (!s.ogretmenler.length || !s.siniflar.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Bu ekran için önce <b>Öğretmenler</b> ve <b>Sınıflar</b> tanımlanmalı.' }));
      return;
    }
    if (!s.dagitim.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Sınıfların dersleri henüz belli değil. Önce <b>Ders Çizelgeleri</b> hazırlayıp ' +
        '<b>Sınıflar</b> sayfasından şubelere uygulayın — bu ekran o derslerin sahibini belirler.' }));
      return;
    }
    if (!seciliOgr || !s.ogretmenler.some(o => o.id === seciliOgr)) seciliOgr = s.ogretmenler[0].id;

    const o = Store.ogretmen(seciliOgr);
    const oi = s.ogretmenler.findIndex(x => x.id === seciliOgr);

    /* ---------------- Üst çubuk: öğretmen seçimi ---------------- */
    const ogrSecenek = s.ogretmenler.map(x => {
      const y = Store.ogretmenYuku(x.id);
      return { deger: x.id, ad: x.ad + (x.brans ? ' — ' + x.brans : '') + '  (' + y + ' saat)' };
    });

    const ust = el('div', { class: 'gorunumSec' },
      el('b', {}, 'Öğretmen:'),
      secim(ogrSecenek, seciliOgr, v => { seciliOgr = v; yenile(); }, { style: 'min-width:320px' }),
      el('button', {
        class: 'btn kucuk', title: 'Önceki öğretmen',
        onclick: () => { seciliOgr = s.ogretmenler[(oi - 1 + s.ogretmenler.length) % s.ogretmenler.length].id; yenile(); }
      }, '‹ Önceki'),
      el('button', {
        class: 'btn kucuk', title: 'Sonraki öğretmen',
        onclick: () => { seciliOgr = s.ogretmenler[(oi + 1) % s.ogretmenler.length].id; yenile(); }
      }, 'Sonraki ›'),
      el('div', { style: { marginLeft: 'auto' } },
        onayKutu('Branş dışı dersleri de göster', tumDersler, v => { tumDersler = v; yenile(); })));
    kap.appendChild(ust);

    /* ---------------- Öğretmenin mevcut yükü ---------------- */
    const kendi = s.dagitim.filter(a => a.ogretmenId === o.id);
    const toplamSaat = kendi.reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
    const subeler = Array.from(new Set(kendi.map(a => a.sinifId)))
      .map(id => Store.sinifAdi(id));
    const maas = o.maasKarsiligi || 0;
    const ekDers = maas ? Math.max(0, toplamSaat - maas) : null;

    const ozet = el('div', { class: 'ozetKutu' },
      kutu(toplamSaat, 'Haftalık ders saati'),
      kutu(subeler.length, 'Girdiği şube'),
      kutu(kendi.length, 'Ders kaydı'),
      maas ? kutu(ekDers, 'Ek ders saati', ekDers > 0 ? 'var(--brand)' : 'var(--muted)') : null);
    kap.appendChild(ozet);

    // Şube özeti: "9-A, 9-B, 9-C · 10-G, 10-H · 11-F"
    const grupluOzet = {};
    kendi.forEach(a => {
      const c = Store.sinif(a.sinifId);
      if (!c) return;
      const sv = seviye(c.ad);
      (grupluOzet[sv] = grupluOzet[sv] || new Set()).add(c.ad);
    });
    const ozetSatir = Object.keys(grupluOzet).sort(karsilastir).map(sv =>
      el('span', { class: 'etiket mavi', style: { fontSize: '12px' } },
        Array.from(grupluOzet[sv]).sort(karsilastir).join(', ')));

    kap.appendChild(kart(o.ad + (o.brans ? ' — ' + o.brans : ''),
      el('div', {},
        ozetSatir.length
          ? el('div', { style: { display: 'flex', gap: '7px', flexWrap: 'wrap', marginBottom: '12px' } }, ozetSatir)
          : el('div', { class: 'uyari dikkat', style: { marginBottom: '12px' },
              html: 'Bu öğretmene henüz hiçbir şube verilmemiş.' }),
        el('div', { class: 'satir' },
          alan('Maaş karşılığı ders saati',
            girdi('number', o.maasKarsiligi || '', v => {
              Store.guncelle(st => { st.ogretmenler[oi].maasKarsiligi = v || null; }); yenile();
            }, { min: 0, max: 40, placeholder: 'örn. 15' }),
            'Girerseniz ek ders saati otomatik hesaplanır. Boş bırakabilirsiniz.', 'g1'),
          alan('Branş', girdi('text', o.brans || '',
            v => { Store.guncelle(st => { st.ogretmenler[oi].brans = v; }); yenile(); }),
            'Aşağıdaki liste bu branşa göre süzülür.', 'g1')))));

    /* ---------------- Şube seçim listesi ---------------- */
    // Seviyeye göre gruplanmış sınıflar
    const seviyeler = {};
    s.siniflar.forEach(c => { (seviyeler[seviye(c.ad)] = seviyeler[seviye(c.ad)] || []).push(c); });

    const govde = el('div');
    let gosterilenSatir = 0;

    Object.keys(seviyeler).sort(karsilastir).forEach(sv => {
      const siniflar = seviyeler[sv].slice().sort((a, b) => karsilastir(a.ad, b.ad));
      const satirlar = [];

      siniflar.forEach(c => {
        const adaylar = s.dagitim.filter(a => a.sinifId === c.id)
          .filter(a => tumDersler || bransUyar(Store.dersAdi(a.dersId), o.brans) || a.ogretmenId === o.id);
        adaylar.sort((a, b) => karsilastir(Store.dersAdi(a.dersId), Store.dersAdi(b.dersId)));

        adaylar.forEach(a => {
          gosterilenSatir++;
          const bende = a.ogretmenId === o.id;
          const baskasinda = a.ogretmenId && !bende;
          const cb = el('input', { type: 'checkbox' });
          cb.checked = bende;
          cb.addEventListener('change', () => {
            const yeniSecim = cb.checked;
            const uygulaDevir = () => {
              Store.guncelle(st => {
                const row = st.dagitim.find(x => x.id === a.id);
                if (row) row.ogretmenId = yeniSecim ? o.id : '';
              });
              yenile();
            };
            if (yeniSecim && baskasinda) {
              cb.checked = false;
              onay('<b>' + UI.esc(c.ad) + ' / ' + UI.esc(Store.dersAdi(a.dersId)) + '</b> dersi şu an ' +
                '<b>' + UI.esc(Store.ogretmenAdi(a.ogretmenId)) + '</b> üzerinde. ' +
                UI.esc(o.ad) + ' adına alınsın mı?', uygulaDevir, 'Ders Devri');
            } else uygulaDevir();
          });

          satirlar.push(el('tr', { style: bende ? { background: '#f0f7ff' } : null },
            el('td', { class: 'orta' }, cb),
            el('td', { style: { fontWeight: '600' } }, c.ad),
            el('td', {}, Store.dersAdi(a.dersId)),
            el('td', { class: 'orta' }, String(a.haftalikSaat)),
            el('td', {}, a.ogretmenId
              ? (bende
                  ? el('span', { class: 'etiket yesil' }, 'sizde')
                  : el('span', { class: 'etiket sari' }, Store.ogretmenAdi(a.ogretmenId)))
              : el('span', { class: 'etiket kirmizi' }, 'boşta'))));
        });
      });

      if (!satirlar.length) return;

      const seviyeSaat = siniflar.reduce((t, c) =>
        t + s.dagitim.filter(a => a.sinifId === c.id && a.ogretmenId === o.id)
          .reduce((x, a) => x + (Number(a.haftalikSaat) || 0), 0), 0);

      govde.appendChild(kart(sv + '. seviye — ' + siniflar.length + ' şube' +
        (seviyeSaat ? '  ·  bu öğretmende ' + seviyeSaat + ' saat' : ''),
        tablo([{ ad: '', genislik: '36px', sinif: 'orta' }, { ad: 'Şube', genislik: '110px' }, 'Ders',
          { ad: 'Saat', sinif: 'orta', genislik: '60px' }, { ad: 'Durum', genislik: '170px' }], satirlar),
        [el('button', {
          class: 'btn kucuk', onclick: () => {
            let n = 0;
            Store.guncelle(st => {
              siniflar.forEach(c => {
                st.dagitim.forEach(a => {
                  if (a.sinifId !== c.id) return;
                  if (a.ogretmenId) return;                       // başkasındakine dokunma
                  if (!tumDersler && !bransUyar(Store.dersAdi(a.dersId), o.brans)) return;
                  a.ogretmenId = o.id; n++;
                });
              });
            });
            bildir(n ? (n + ' boştaki ders ' + o.ad + ' adına alındı.') : 'Boşta ders kalmadı.',
              n ? 'iyi' : 'hata');
            yenile();
          }
        }, '＋ Boştakilerin hepsini al'),
        el('button', {
          class: 'btn kucuk', onclick: () => {
            let n = 0;
            Store.guncelle(st => {
              siniflar.forEach(c => {
                st.dagitim.forEach(a => {
                  if (a.sinifId === c.id && a.ogretmenId === o.id) { a.ogretmenId = ''; n++; }
                });
              });
            });
            bildir(n + ' ders bırakıldı.', 'iyi');
            yenile();
          }
        }, '− Bu seviyeyi bırak')], true));
    });

    if (!gosterilenSatir) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        o.brans
          ? '<b>' + UI.esc(o.brans) + '</b> branşıyla eşleşen ders bulunamadı. Branş adını ders adına ' +
            'yaklaştırın (örn. "Matematik") ya da yukarıdaki <b>Branş dışı dersleri de göster</b> ' +
            'kutusunu işaretleyin.'
          : 'Bu öğretmenin branşı boş. Branş girin ya da <b>Branş dışı dersleri de göster</b> kutusunu işaretleyin.' }));
    } else {
      kap.appendChild(govde);
    }

    /* ---------------- Sahipsiz dersler ---------------- */
    const bosta = s.dagitim.filter(a => !a.ogretmenId && (Number(a.haftalikSaat) || 0) > 0);
    if (bosta.length) {
      const grup = {};
      bosta.forEach(a => {
        const d = Store.dersAdi(a.dersId);
        (grup[d] = grup[d] || []).push(Store.sinifAdi(a.sinifId));
      });
      kap.appendChild(kart('⚠️ Öğretmeni belli olmayan dersler (' + bosta.length + ' kayıt)',
        tablo(['Ders', 'Şubeler', { ad: 'Toplam Saat', sinif: 'orta', genislik: '100px' }],
          Object.keys(grup).sort(karsilastir).map(d => {
            const saat = bosta.filter(a => Store.dersAdi(a.dersId) === d)
              .reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
            return el('tr', {},
              el('td', {}, d),
              el('td', {}, grup[d].sort(karsilastir).join(', ')),
              el('td', { class: 'orta' }, el('b', {}, String(saat))));
          })), null, true));
    } else {
      kap.appendChild(el('div', { class: 'uyari iyi' },
        '✔ Bütün derslerin öğretmeni belli. Program oluşturmaya hazırsınız.'));
    }

    /* ---------------- Tüm kadronun özeti ---------------- */
    const kadroSatir = s.ogretmenler.map(x => {
      const kendisi = s.dagitim.filter(a => a.ogretmenId === x.id);
      const saat = kendisi.reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      const subeAdlari = Array.from(new Set(kendisi.map(a => Store.sinifAdi(a.sinifId)))).sort(karsilastir);
      const mk = x.maasKarsiligi || 0;
      return el('tr', { style: x.id === o.id ? { background: '#f0f7ff' } : null },
        el('td', {}, el('a', {
          style: { cursor: 'pointer', fontWeight: '600', color: 'var(--brand)' },
          onclick: () => { seciliOgr = x.id; kap.scrollTop = 0; yenile(); },
        }, x.ad)),
        el('td', {}, x.brans || ''),
        el('td', { class: 'orta' }, el('b', {}, String(saat))),
        el('td', { class: 'orta' }, mk ? String(Math.max(0, saat - mk)) : '—'),
        el('td', {}, subeAdlari.length
          ? el('span', { style: { fontSize: '12px' } }, subeAdlari.join(', '))
          : el('span', { class: 'etiket kirmizi' }, 'şube yok')));
    });

    kap.appendChild(kart('Kadro Özeti — kim hangi şubelere giriyor',
      tablo(['Öğretmen', { ad: 'Branş', genislik: '150px' }, { ad: 'Saat', sinif: 'orta', genislik: '60px' },
        { ad: 'Ek Ders', sinif: 'orta', genislik: '70px' }, 'Şubeler'], kadroSatir), null, true));
  };

  /** Türkçe ve sayı duyarlı sıralama: "9-A" < "10-A" */
  function karsilastir(a, b) {
    const sa = String(a), sb = String(b);
    const na = parseInt(sa, 10), nb = parseInt(sb, 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return sa.localeCompare(sb, 'tr');
  }

  V._ogrDagitimSec = (id) => { seciliOgr = id; };

  function kutu(deger, etiket, renk) {
    return el('div', { class: 'kutu' },
      el('b', { style: renk ? { color: renk } : null }, String(deger)),
      el('span', {}, etiket));
  }

})(window);
