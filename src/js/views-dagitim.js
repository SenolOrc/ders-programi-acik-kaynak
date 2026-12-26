'use strict';
/* Ders dağıtımı: hangi sınıfa hangi dersi hangi öğretmen kaç saat giriyor */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let seciliSinif = null;

  V.dagitim = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.dagitim);

    if (!s.siniflar.length || !s.dersler.length || !s.ogretmenler.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Ders dağıtımı için önce <b>Dersler</b>, <b>Sınıflar</b> ve <b>Öğretmenler</b> tanımlanmalı.' }));
      return;
    }
    if (!seciliSinif || !s.siniflar.some(c => c.id === seciliSinif)) seciliSinif = s.siniflar[0].id;

    /* ---- üst çubuk ---- */
    const sinifSec = secim(s.siniflar.map(c => ({ deger: c.id, ad: c.ad })), seciliSinif, v => { seciliSinif = v; yenile(); });
    const ust = el('div', { class: 'gorunumSec' },
      el('b', {}, 'Sınıf:'), sinifSec,
      el('button', { class: 'btn', onclick: () => dersEkleModal(yenile) }, '+ Ders Ata'),
      el('button', { class: 'btn', onclick: () => kopyala(yenile) }, '📄 Başka Sınıfa Kopyala'),
      el('button', { class: 'btn', onclick: () => topluCsv(yenile) }, '📥 CSV ile Dağıtım Aktar'),
      el('button', { class: 'btn', onclick: () => otomatikOgretmen(yenile) }, '🎯 Branşa Göre Öğretmen Ata'),
      el('span', { style: { marginLeft: 'auto' } }, dagitimOzeti(s)));

    kap.appendChild(ust);

    const liste = s.dagitim.filter(a => a.sinifId === seciliSinif);
    const sinif = Store.sinif(seciliSinif);
    const gu = Solver.sinifGunUzunluklari(s, sinif);
    const kapasite = gu.reduce((a, b) => a + b, 0);
    const toplam = liste.reduce((t, a) => t + (+a.haftalikSaat || 0), 0);

    const satirlar = liste.map(a => {
      const idx = s.dagitim.findIndex(x => x.id === a.id);
      const parcalar = Solver.parcala(+a.haftalikSaat || 0, a.bolunme, s.ayarlar.gunler.length);
      return el('tr', {},
        el('td', {}, secim(s.dersler.map(d => ({ deger: d.id, ad: d.ad })), a.dersId,
          v => Store.guncelle(st => { st.dagitim[idx].dersId = v; }))),
        el('td', {}, el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } },
          secim(
            [{ deger: '', ad: '⚠ öğretmen atanmadı' }].concat(
              s.ogretmenler.map(o => ({ deger: o.id, ad: o.ad + (o.brans ? ' (' + o.brans + ')' : '') }))),
            a.ogretmenId || '',
            v => { Store.guncelle(st => { st.dagitim[idx].ogretmenId = v; }); yenile(); },
            a.ogretmenId ? null : { style: 'border-color:#dc2626;background:#fef2f2;color:#991b1b' }),
          el('button', {
            class: 'btn kucuk',
            title: 'Atölye / grup bölme için aynı derse ek öğretmen(ler) bağlayın',
            onclick: () => ekOgretmenModal(a, yenile),
          }, (a.ekOgretmenIds && a.ekOgretmenIds.length) ? ('+' + a.ekOgretmenIds.length + ' öğrt') : '+Grup'))),
        el('td', { class: 'orta' }, girdi('number', a.haftalikSaat,
          v => { Store.guncelle(st => { st.dagitim[idx].haftalikSaat = Math.max(0, v || 0); }); yenile(); },
          { min: 0, max: 20, style: 'width:62px;text-align:center' })),
        el('td', { class: 'orta' }, el('span', { class: 'etiket gri' }, parcalar.join(' + ') || '—')),
        el('td', {}, girdi('text', a.bolunme || '', v => { Store.guncelle(st => { st.dagitim[idx].bolunme = v || null; }); yenile(); },
          { placeholder: 'otomatik', style: 'width:90px' })),
        el('td', {}, secim([{ deger: '', ad: '— yok —' }].concat(s.derslikler.map(d => ({ deger: d.id, ad: d.ad }))),
          a.derslikId || '', v => Store.guncelle(st => { st.dagitim[idx].derslikId = v || null; }))),
        el('td', {}, secim(
          [{ deger: '', ad: '— yok —' }]
            .concat(havuzAdlari(s).map(h => ({ deger: h, ad: h })))
            .concat(a.havuzId && havuzAdlari(s).indexOf(a.havuzId) < 0 ? [{ deger: a.havuzId, ad: a.havuzId }] : [])
            .concat([{ deger: '__yeni__', ad: '+ Yeni havuz…' }]),
          a.havuzId || '',
          v => {
            if (v === '__yeni__') {
              UI.metinSor('Yeni Seçmeli Havuz', 'Havuz adı (örn. 9. Sınıf Seçmeli)', '', ad => {
                ad = String(ad || '').trim();
                if (!ad) return yenile();
                Store.guncelle(st => { st.dagitim[idx].havuzId = ad; }); yenile();
              });
              return;
            }
            Store.guncelle(st => { st.dagitim[idx].havuzId = v || null; }); yenile();
          },
          a.havuzId ? { style: 'border-color:#7c3aed;color:#5b21b6' } : null)),
        el('td', { class: 'sag' }, el('button', {
          class: 'btn kirmizi kucuk', onclick: () => {
            Store.guncelle(st => { st.dagitim = st.dagitim.filter(x => x.id !== a.id); }); yenile();
          }
        }, 'Sil')),
      );
    });

    const ogrsiz = s.dagitim.filter(a => !a.ogretmenId && (Number(a.haftalikSaat) || 0) > 0);
    if (ogrsiz.length) {
      const businif = ogrsiz.filter(a => a.sinifId === seciliSinif).length;
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Toplam <b>' + ogrsiz.length + '</b> derse öğretmen atanmamış' +
        (businif ? ' (bu sınıfta ' + businif + ' tane)' : '') + '. ' +
        'Tek tek seçebilir ya da <b>Branşa Göre Öğretmen Ata</b> ile öğretmen branşlarıyla ders adlarını ' +
        'eşleştirip yükü dengeli dağıtabilirsiniz.' }));
    }

    const durum = toplam === kapasite
      ? el('div', { class: 'uyari iyi' }, '✔ ' + sinif.ad + ': haftalık ' + toplam + ' saat — gün planıyla (' + gu.join('+') + ') tam uyumlu.')
      : el('div', { class: 'uyari hata', html:
          '✖ ' + UI.esc(sinif.ad) + ': ders toplamı <b>' + toplam + '</b> saat, gün planı <b>' + kapasite + '</b> saat (' + gu.join('+') + '). ' +
          'Fark: <b>' + (toplam - kapasite) + '</b> saat. Ders saatlerini veya Sınıflar sayfasındaki günlük ders sayılarını düzeltin.' });
    kap.appendChild(durum);

    kap.appendChild(kart(sinif.ad + ' — Ders Dağıtımı',
      liste.length ? tablo(['Ders', 'Öğretmen', { ad: 'Haftalık Saat', sinif: 'orta', genislik: '105px' },
        { ad: 'Dağılım', sinif: 'orta', genislik: '95px' }, { ad: 'Özel Bölünme', genislik: '110px' },
        { ad: 'Özel Derslik', genislik: '150px' }, { ad: 'Seçmeli Havuz', genislik: '160px' },
        { ad: '', genislik: '55px' }], satirlar)
        : bosDurum('Bu sınıfa henüz ders atanmadı.'), null, true));

    havuzKarti(kap, s, yenile);

    /* ---- öğretmen yük tablosu ---- */
    const yukSatir = s.ogretmenler.map(o => {
      const y = Store.ogretmenYuku(o.id);
      const kap2 = Store.ogretmenKapasitesi(s, o);
      const sorun = y > kap2;
      return el('tr', {},
        el('td', {}, o.ad),
        el('td', {}, o.brans || ''),
        el('td', { class: 'orta' }, el('b', { style: { color: sorun ? 'var(--err)' : 'inherit' } }, String(y))),
        el('td', { class: 'orta' }, String(kap2)),
        el('td', { class: 'orta' }, String(new Set(s.dagitim.filter(a => a.ogretmenId === o.id || (a.ekOgretmenIds || []).includes(o.id)).map(a => a.sinifId)).size)),
        el('td', {}, sorun ? el('span', { class: 'etiket kirmizi' }, 'Kapasite aşıldı') : el('span', { class: 'etiket yesil' }, 'Uygun')),
      );
    });
    kap.appendChild(kart('Öğretmen Yük Dengesi',
      tablo(['Öğretmen', 'Branş', { ad: 'Haftalık Ders', sinif: 'orta' }, { ad: 'Azami Kapasite', sinif: 'orta' },
        { ad: 'Girdiği Sınıf', sinif: 'orta' }, { ad: 'Durum', genislik: '130px' }], yukSatir), null, true));
  };

  function havuzAdlari(s) {
    const set = {};
    (s.dagitim || []).forEach(a => { if (a.havuzId) set[a.havuzId] = 1; });
    return Object.keys(set).sort();
  }

  /* Seçmeli havuz özeti — aynı havuzdaki dersler programda AYNI saate konur */
  function havuzKarti(kap, s, yenile) {
    const adlar = havuzAdlari(s);
    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      '<b>Seçmeli Havuz</b>: aynı havuza koyduğunuz dersler programda <b>aynı gün ve aynı saate</b> ' +
      'yerleştirilir. Böylece öğrenciler şubeler arası seçmeliye geçebilir. ' +
      'Bir havuzdaki bütün derslerin haftalık saati eşit olmalı ve aynı sınıftan iki ders aynı havuza konmamalıdır. ' +
      'Havuzdaki her dersin öğretmeni de farklı olmalıdır — aynı öğretmen aynı anda iki yerde olamaz.' }));

    if (!adlar.length) return;

    const satirlar = [];
    adlar.forEach(h => {
      const uyeler = s.dagitim.filter(a => a.havuzId === h);
      const saatler = Array.from(new Set(uyeler.map(a => +a.haftalikSaat || 0)));
      const sinifSet = uyeler.map(a => a.sinifId);
      const ogrSet = uyeler.map(a => a.ogretmenId).filter(Boolean);
      const sorunlar = [];
      if (saatler.length > 1) sorunlar.push('saatler eşit değil (' + saatler.join('/') + ')');
      if (new Set(sinifSet).size !== sinifSet.length) sorunlar.push('aynı sınıftan birden fazla ders var');
      if (new Set(ogrSet).size !== ogrSet.length) sorunlar.push('aynı öğretmen iki derste');
      if (uyeler.some(a => !a.ogretmenId)) sorunlar.push('öğretmeni boş ders var');
      satirlar.push(el('tr', {},
        el('td', {}, el('b', {}, h)),
        el('td', { class: 'orta' }, String(uyeler.length)),
        el('td', { class: 'orta' }, saatler.join(' / ') + ' saat'),
        el('td', {}, uyeler.map(a => Store.sinifAdi(a.sinifId) + ' · ' + Store.dersAdi(a.dersId)).join(' | ')),
        el('td', {}, sorunlar.length
          ? el('span', { class: 'etiket kirmizi' }, sorunlar.join('; '))
          : el('span', { class: 'etiket yesil' }, 'Uygun')),
        el('td', { class: 'sag' }, el('button', {
          class: 'btn kucuk', onclick: () => {
            onay('<b>' + UI.esc(h) + '</b> havuzu kaldırılsın mı? Dersler silinmez, sadece ' +
              'aynı saate gelme şartı kalkar.', () => {
              Store.guncelle(st => { st.dagitim.forEach(a => { if (a.havuzId === h) a.havuzId = null; }); });
              yenile();
            });
          }
        }, 'Havuzu Kaldır')),
      ));
    });

    kap.appendChild(kart('Seçmeli Ders Havuzları (' + adlar.length + ')',
      tablo([{ ad: 'Havuz', genislik: '170px' }, { ad: 'Ders Sayısı', sinif: 'orta', genislik: '90px' },
        { ad: 'Saat', sinif: 'orta', genislik: '90px' }, 'İçerik',
        { ad: 'Durum', genislik: '220px' }, { ad: '', genislik: '110px' }], satirlar), null, true));
  }

  function dagitimOzeti(s) {
    const uyumsuz = s.siniflar.filter(c => {
      const gu = Solver.sinifGunUzunluklari(s, c);
      return Store.sinifYuku(c.id) !== gu.reduce((a, b) => a + b, 0);
    });
    return uyumsuz.length
      ? el('span', { class: 'etiket kirmizi' }, uyumsuz.length + ' sınıfta saat uyuşmazlığı')
      : el('span', { class: 'etiket yesil' }, 'Tüm sınıflar uyumlu');
  }

  function dersEkleModal(yenile) {
    const s = Store.get();
    const secimler = s.dersler.map(d => ({ ders: d, sec: false, saat: 2, ogretmenId: s.ogretmenler[0].id }));
    const kutu = el('table', { class: 'tbl' });
    kutu.appendChild(el('thead', {}, el('tr', {},
      el('th', { style: { width: '36px' } }, ''), el('th', {}, 'Ders'),
      el('th', { style: { width: '90px' } }, 'Saat'), el('th', {}, 'Öğretmen'))));
    const tbody = el('tbody');
    secimler.forEach(r => {
      const cb = el('input', { type: 'checkbox' });
      cb.addEventListener('change', () => { r.sec = cb.checked; });
      const saat = el('input', { type: 'number', min: 1, max: 20, style: { width: '70px' } });
      saat.value = r.saat;
      saat.addEventListener('change', () => { r.saat = Number(saat.value) || 1; });
      const ogr = secim(s.ogretmenler.map(o => ({ deger: o.id, ad: o.ad })), r.ogretmenId, v => { r.ogretmenId = v; });
      tbody.appendChild(el('tr', {}, el('td', {}, cb), el('td', {}, r.ders.ad), el('td', {}, saat), el('td', {}, ogr)));
    });
    kutu.appendChild(tbody);

    modal('Derse Öğretmen Ata — ' + Store.sinifAdi(seciliSinif), kutu, [
      { text: 'Vazgeç' },
      {
        text: 'Seçilenleri Ekle', sinif: 'ana', onclick: () => {
          let n = 0;
          Store.guncelle(st => {
            secimler.filter(r => r.sec).forEach(r => {
              st.dagitim.push({
                id: Store.uid('dag'), sinifId: seciliSinif, dersId: r.ders.id,
                ogretmenId: r.ogretmenId, haftalikSaat: r.saat, derslikId: null, bolunme: null,
              });
              n++;
            });
          });
          bildir(n + ' ders atandı.', 'iyi');
          yenile();
        }
      },
    ], '760px');
  }

  function kopyala(yenile) {
    const s = Store.get();
    const hedefler = {};
    const g = el('div', {},
      el('div', { class: 'uyari bilgi', html: '<b>' + UI.esc(Store.sinifAdi(seciliSinif)) + '</b> sınıfının ders dağıtımı seçtiğiniz sınıflara kopyalanacak. ' +
        'Öğretmenler aynı kalır — gerekirse sonra değiştirirsiniz.' }),
      el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px 16px' } },
        s.siniflar.filter(c => c.id !== seciliSinif).map(c =>
          onayKutu(c.ad, false, v => { hedefler[c.id] = v; }))),
      el('div', { style: { marginTop: '10px' } },
        onayKutu('Hedef sınıfın mevcut dağıtımını sil', true, v => { g._sil = v; })));
    g._sil = true;
    modal('Ders Dağıtımını Kopyala', g, [
      { text: 'Vazgeç' },
      {
        text: 'Kopyala', sinif: 'ana', onclick: () => {
          const kaynak = s.dagitim.filter(a => a.sinifId === seciliSinif);
          let n = 0;
          Store.guncelle(st => {
            Object.keys(hedefler).filter(k => hedefler[k]).forEach(hid => {
              if (g._sil) st.dagitim = st.dagitim.filter(a => a.sinifId !== hid);
              kaynak.forEach(a => {
                st.dagitim.push(Object.assign({}, a, { id: Store.uid('dag'), sinifId: hid }));
                n++;
              });
            });
          });
          bildir(n + ' kayıt kopyalandı.', 'iyi');
          yenile();
        }
      },
    ], '620px');
  }

  function otomatikOgretmen(yenile) {
    const s = Store.get();
    if (!s.ogretmenler.some(o => o.brans)) {
      return bildir('Öğretmenlerin branş bilgisi boş. Önce Öğretmenler sayfasından branşları girin.', 'hata', 5500);
    }
    let sadeceBoslar = true;
    const g = el('div', {},
      el('div', { class: 'uyari bilgi', html:
        'Dersler ekranında yetkili branşı girin. Boşsa ders adı kullanılır. Tam branş eşleşmesi gerekir. birden fazla aday varsa <b>haftalık yükü ' +
        'en az olan</b> öğretmen seçilir. Eşleşme bulunamayan dersler boş bırakılır ve size bildirilir.' }),
      el('div', {}, onayKutu('Sadece öğretmeni boş olan dersleri doldur (mevcut atamalara dokunma)',
        true, v => { sadeceBoslar = v; })));
    modal('Branşa Göre Öğretmen Ata', g, [
      { text: 'Vazgeç' },
      {
        text: 'Ata', sinif: 'ana', onclick: () => {
          let r;
          Store.guncelle(st => { r = Store.ogretmenleriOtomatikAta(st, sadeceBoslar); });
          const notlar = [];
          if (r.atanamayan.length) notlar.push('Atanamayan dersler: ' + r.atanamayan.join(', '));
          if ((r.asiriYuk || []).length) notlar.push('Kapasite veya blok nedeniyle uygun olmayanlar: ' + r.asiriYuk.join(', '));
          if (notlar.length) bildir(r.atanan + ' ders atandı. ' + notlar.join(' | '), 'hata', 8000);
          else bildir(r.atanan + ' ders atandı, kimsenin kapasitesi aşılmadı.', 'iyi', 4500);
          yenile();
        }
      },
    ], '620px');
  }

  async function topluCsv(yenile) {
    const res = await window.api.file.openText('Ders dağıtımı CSV dosyası', ['csv', 'txt']);
    if (!res.ok) { if (!res.canceled) bildir(res.error || 'Okunamadı', 'hata'); return; }
    const rows = Store.csvParse(res.text);
    if (rows.length < 2) return bildir('Veri yok.', 'hata');
    const basliklar = rows[0].map(x => String(x).trim().toLocaleLowerCase('tr'));
    const bul = (...ip) => basliklar.findIndex(b => ip.some(x => b.includes(x)));
    const iSinif = bul('sınıf', 'sinif', 'şube');
    const iDers = bul('ders');
    const iOgr = bul('öğretmen', 'ogretmen');
    const iSaat = bul('saat', 'süre');
    if (iSinif < 0 || iDers < 0 || iOgr < 0 || iSaat < 0) {
      return bildir('CSV başlıkları bulunamadı. "Sınıf; Ders; Öğretmen; Saat" sütunları olmalı.', 'hata', 6000);
    }
    let n = 0, eksik = [];
    Store.guncelle(st => {
      rows.slice(1).forEach(r => {
        const sAd = String(r[iSinif] || '').trim();
        const dAd = String(r[iDers] || '').trim();
        const oAd = String(r[iOgr] || '').trim();
        const saat = parseInt(r[iSaat], 10);
        if (!sAd || !dAd || !oAd || !saat) return;
        let c = st.siniflar.find(x => x.ad.toLocaleLowerCase('tr') === sAd.toLocaleLowerCase('tr'));
        if (!c) { c = { id: Store.uid('sinif'), ad: sAd, rehberOgretmenId: null, grup: 'sabah', gunUzunluk: null }; st.siniflar.push(c); }
        let d = st.dersler.find(x => x.ad.toLocaleLowerCase('tr') === dAd.toLocaleLowerCase('tr'));
        if (!d) { d = { id: Store.uid('ders'), ad: dAd, kisa: '', renk: Store.RENKLER[st.dersler.length % Store.RENKLER.length] }; st.dersler.push(d); }
        let o = st.ogretmenler.find(x => x.ad.toLocaleLowerCase('tr') === oAd.toLocaleLowerCase('tr'));
        if (!o) {
          o = { id: Store.uid('ogr'), ad: oAd, brans: '', telefon: '', nobetTutmaz: false, nobetGunSecimi: 'otomatik',
            nobetGunu: null, nobetYeriId: null, oncelik: 3,
            kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok', bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null } };
          st.ogretmenler.push(o);
        }
        const varOlan = st.dagitim.find(a => a.sinifId === c.id && a.dersId === d.id);
        if (varOlan) { varOlan.ogretmenId = o.id; varOlan.haftalikSaat = saat; }
        else st.dagitim.push({ id: Store.uid('dag'), sinifId: c.id, dersId: d.id, ogretmenId: o.id, haftalikSaat: saat, derslikId: null, bolunme: null });
        n++;
      });
    });
    bildir(n + ' dağıtım kaydı aktarıldı.', 'iyi', 4500);
    yenile();
  }

  function ekOgretmenModal(a, yenile) {
    const s = Store.get();
    const secili = new Set(a.ekOgretmenIds || []);
    const liste = el('div', { style: { maxHeight: '320px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' } },
      s.ogretmenler.filter(o => o.id !== a.ogretmenId).map(o =>
        onayKutu(o.ad + (o.brans ? ' (' + o.brans + ')' : ''), secili.has(o.id), v => {
          if (v) secili.add(o.id); else secili.delete(o.id);
        })));
    modal('Ek Öğretmenler (MTAL Grup Bölme / Ortak Ders)',
      el('div', {},
        el('div', { class: 'uyari bilgi' }, 'Aynı şubeye aynı saatte birden fazla alan öğretmeni giriyorsa ek öğretmenleri işaretleyin.'),
        liste),
      [
        { text: 'Vazgeç' },
        {
          text: 'Kaydet', sinif: 'ana', onclick: () => {
            Store.guncelle(st => {
              const r = st.dagitim.find(x => x.id === a.id);
              if (r) r.ekOgretmenIds = [...secili];
            });
            yenile();
          },
        },
      ], '520px');
  }

})(window);
