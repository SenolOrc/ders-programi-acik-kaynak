'use strict';
/* Ders Çizelgeleri — sınıf türüne göre ders/saat şablonları
   (kademe, alan: sözel / sayısal / eşit ağırlık, hazırlık, meslek dalı …) */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let secili = null;

  V.cizelgeler = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.cizelgeler);

    if (!s.dersler.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Çizelge oluşturmak için önce <b>Dersler</b> sayfasından ders listesini girin.' }));
      return;
    }
    if (secili && !s.cizelgeler.some(c => c.id === secili)) secili = null;
    if (!secili && s.cizelgeler.length) secili = s.cizelgeler[0].id;

    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      'Her sınıf türünün ders listesi ve haftalık saatleri farklıdır: 9. sınıf ile 11. sınıf, ' +
      'sözel ile eşit ağırlık, hazırlık ile normal sınıf… Burada her tür için <b>bir kez</b> çizelge ' +
      'hazırlar, sonra Sınıflar sayfasından ilgili şubelere uygularsınız. Öğretmen ataması çizelgede değil, ' +
      'Ders Dağıtımı sayfasında yapılır — böylece aynı çizelgeyi kullanan şubelere farklı öğretmenler girebilir.' }));

    /* ---------------- Çizelge listesi ---------------- */
    const listeSatir = s.cizelgeler.map(c => {
      const toplam = Store.cizelgeToplam(c);
      const kullanan = s.siniflar.filter(x => x.cizelgeId === c.id).length;
      return el('tr', {
        style: c.id === secili ? { background: 'var(--panel-2)' } : null,
      },
        el('td', {}, el('a', {
          style: { cursor: 'pointer', fontWeight: c.id === secili ? '700' : '600', color: 'var(--brand)' },
          onclick: () => { secili = c.id; yenile(); },
        }, c.ad)),
        el('td', { class: 'orta' }, String((c.dersler || []).length)),
        el('td', { class: 'orta' }, el('b', {}, String(toplam))),
        el('td', { class: 'orta' }, kullanan
          ? el('span', { class: 'etiket mavi' }, kullanan + ' şube')
          : el('span', { class: 'etiket gri' }, 'kullanılmıyor')),
        el('td', { class: 'sag' },
          el('button', {
            class: 'btn kucuk', title: 'Bu çizelgenin kopyasını oluştur',
            onclick: () => {
              Store.guncelle(st => {
                st.cizelgeler.push({
                  id: Store.uid('ciz'), ad: c.ad + ' (kopya)',
                  dersler: JSON.parse(JSON.stringify(c.dersler || [])),
                });
                secili = st.cizelgeler[st.cizelgeler.length - 1].id;
              });
              yenile();
            }
          }, 'Kopyala'),
          ' ',
          el('button', {
            class: 'btn kirmizi kucuk', onclick: () => {
              onay('<b>' + UI.esc(c.ad) + '</b> çizelgesi silinsin mi? Bu çizelgeyi kullanan sınıfların ' +
                'ders dağıtımı olduğu gibi kalır, sadece bağlantı kopar.', () => {
                Store.guncelle(st => {
                  st.cizelgeler = st.cizelgeler.filter(x => x.id !== c.id);
                  st.siniflar.forEach(x => { if (x.cizelgeId === c.id) x.cizelgeId = null; });
                });
                secili = null; yenile();
              });
            }
          }, 'Sil')),
      );
    });

    kap.appendChild(kart('Ders Çizelgeleri (' + s.cizelgeler.length + ')',
      s.cizelgeler.length
        ? tablo(['Çizelge Adı', { ad: 'Ders', sinif: 'orta', genislik: '60px' },
            { ad: 'Haftalık Saat', sinif: 'orta', genislik: '100px' },
            { ad: 'Kullanım', sinif: 'orta', genislik: '120px' }, { ad: '', genislik: '140px' }], listeSatir)
        : bosDurum('Henüz çizelge yok. "Yeni Çizelge" ile başlayın — örneğin "9. Sınıf", "11. Sözel", "Hazırlık".'),
      [el('button', { class: 'btn', onclick: () => hizliKur(yenile) }, '⚡ Hızlı Kurulum'),
       el('button', {
         class: 'btn ana', onclick: () => {
           UI.metinSor('Yeni Çizelge', 'Çizelge adı', '', (ad) => {
             if (!ad.trim()) return;
             Store.guncelle(st => {
               st.cizelgeler.push({ id: Store.uid('ciz'), ad: ad.trim(), dersler: [] });
               secili = st.cizelgeler[st.cizelgeler.length - 1].id;
             });
             yenile();
           });
         }
       }, '+ Yeni Çizelge')], true));

    /* ---------------- Seçili çizelgenin düzenlenmesi ---------------- */
    if (!secili) return;
    const c = Store.cizelge(secili);
    const ci = s.cizelgeler.findIndex(x => x.id === secili);
    const toplam = Store.cizelgeToplam(c);
    const G = s.ayarlar.gunler.length;
    const min = s.ayarlar.minGunlukSaat, max = s.ayarlar.maxGunlukSaat;

    const satirlar = (c.dersler || []).map((r, ri) => {
      const parcalar = Solver.parcala(Number(r.saat) || 0, r.bolunme, G);
      return el('tr', {},
        el('td', {}, secim(
          [{ deger: '', ad: '— ders seçin —' }].concat(s.dersler.map(d => ({ deger: d.id, ad: d.ad }))),
          r.dersId || '', v => Store.guncelle(st => { st.cizelgeler[ci].dersler[ri].dersId = v; }))),
        el('td', { class: 'orta' }, girdi('number', r.saat,
          v => { Store.guncelle(st => { st.cizelgeler[ci].dersler[ri].saat = Math.max(0, v || 0); }); yenile(); },
          { min: 0, max: 20, style: 'width:62px;text-align:center' })),
        el('td', { class: 'orta' }, el('span', { class: 'etiket gri' }, parcalar.join(' + ') || '—')),
        el('td', {}, girdi('text', r.bolunme || '',
          v => { Store.guncelle(st => { st.cizelgeler[ci].dersler[ri].bolunme = v || null; }); yenile(); },
          { placeholder: 'otomatik', style: 'width:90px' })),
        el('td', {}, secim([{ deger: '', ad: '— yok —' }].concat(s.derslikler.map(d => ({ deger: d.id, ad: d.ad }))),
          r.derslikId || '', v => Store.guncelle(st => { st.cizelgeler[ci].dersler[ri].derslikId = v || null; }))),
        el('td', { class: 'sag' }, el('button', {
          class: 'btn kirmizi kucuk', onclick: () => {
            Store.guncelle(st => { st.cizelgeler[ci].dersler.splice(ri, 1); }); yenile();
          }
        }, 'Sil')),
      );
    });

    // haftalık toplamın gün planına uygunluğu
    let durumKutu;
    if (toplam === 0) {
      durumKutu = el('div', { class: 'uyari dikkat', html: 'Bu çizelgeye henüz ders eklenmedi.' });
    } else {
      const gunler = dagit(toplam, G, max);
      const uygunMu = gunler.every(n => n >= min && n <= max);
      durumKutu = el('div', { class: 'uyari ' + (uygunMu ? 'iyi' : 'dikkat'), html:
        'Haftalık toplam <b>' + toplam + '</b> saat → günlere dağılımı: <b>' + gunler.join(' + ') + '</b>. ' +
        (uygunMu
          ? 'Günlük en az ' + min + ' / en çok ' + max + ' saat sınırlarına uygun.'
          : 'Bu dağılım günlük ' + min + '–' + max + ' saat aralığının dışına çıkıyor. ' +
            'Ders saatlerini değiştirin ya da Okul Ayarları\'ndaki sınırları güncelleyin.') });
    }

    const basliklar = ['Ders', { ad: 'Haftalık Saat', sinif: 'orta', genislik: '110px' },
      { ad: 'Dağılım', sinif: 'orta', genislik: '95px' }, { ad: 'Özel Bölünme', genislik: '110px' },
      { ad: 'Özel Derslik', genislik: '160px' }, { ad: '', genislik: '55px' }];

    const govde = el('div', {},
      durumKutu,
      el('div', { class: 'satir', style: { marginBottom: '10px' } },
        alan('Çizelge adı', girdi('text', c.ad, v => { Store.guncelle(st => { st.cizelgeler[ci].ad = v; }); }), null, 'g2'),
        alan('Açıklama', girdi('text', c.aciklama || '',
          v => Store.guncelle(st => { st.cizelgeler[ci].aciklama = v; }),
          { placeholder: 'örn. 11. sınıf sözel alan' }), null, 'g3')),
      (c.dersler || []).length ? tablo(basliklar, satirlar)
        : bosDurum('Bu çizelgeye ders ekleyin.'));

    kap.appendChild(kart('“' + c.ad + '” çizelgesi — ' + toplam + ' saat',
      govde,
      [el('button', { class: 'btn', onclick: () => topluDersEkle(ci, yenile) }, '📋 Dersleri Seç'),
       el('button', {
         class: 'btn', onclick: () => {
           Store.guncelle(st => { st.cizelgeler[ci].dersler.push({ dersId: '', saat: 2, bolunme: null, derslikId: null }); });
           yenile();
         }
       }, '+ Satır Ekle'),
       el('button', { class: 'btn ana', onclick: () => sinifaUygula(c.id, yenile) }, '➜ Sınıflara Uygula')]));
  };

  /** Haftalık toplamı günlere dengeli dağıtır (bilgi amaçlı önizleme) */
  function dagit(toplam, G, max) {
    const arr = new Array(G).fill(Math.floor(toplam / G));
    let kalan = toplam - arr[0] * G, d = 0;
    while (kalan > 0) { if (arr[d] < max) { arr[d]++; kalan--; } d = (d + 1) % G; }
    return arr;
  }

  /* ---------------- Toplu ders ekleme ---------------- */
  function topluDersEkle(ci, yenile) {
    const s = Store.get();
    const mevcut = {};
    (s.cizelgeler[ci].dersler || []).forEach(r => { if (r.dersId) mevcut[r.dersId] = true; });
    const sec = {};
    const saatler = {};

    const t = el('table', { class: 'tbl' });
    t.appendChild(el('thead', {}, el('tr', {},
      el('th', { style: { width: '36px' } }, ''), el('th', {}, 'Ders'),
      el('th', { style: { width: '110px' }, class: 'orta' }, 'Haftalık Saat'))));
    const tb = el('tbody');
    s.dersler.forEach(d => {
      if (mevcut[d.id]) return;
      const cb = el('input', { type: 'checkbox' });
      cb.addEventListener('change', () => { sec[d.id] = cb.checked; });
      const inp = el('input', { type: 'number', min: 1, max: 20, style: { width: '80px', textAlign: 'center' } });
      inp.value = 2; saatler[d.id] = 2;
      inp.addEventListener('change', () => { saatler[d.id] = Number(inp.value) || 1; });
      tb.appendChild(el('tr', {}, el('td', {}, cb), el('td', {}, d.ad), el('td', { class: 'orta' }, inp)));
    });
    t.appendChild(tb);

    if (!tb.children.length) return bildir('Bu çizelgede zaten tüm dersler var.', 'hata');

    modal('Çizelgeye Ders Ekle', t, [
      { text: 'Vazgeç' },
      {
        text: 'Seçilenleri Ekle', sinif: 'ana', onclick: () => {
          let n = 0;
          Store.guncelle(st => {
            Object.keys(sec).forEach(id => {
              if (!sec[id]) return;
              st.cizelgeler[ci].dersler.push({ dersId: id, saat: saatler[id] || 2, bolunme: null, derslikId: null });
              n++;
            });
          });
          bildir(n + ' ders eklendi.', 'iyi');
          yenile();
        }
      },
    ], '640px');
  }

  /* ---------------- Sınıflara uygulama ---------------- */
  function sinifaUygula(cizelgeId, yenile) {
    const s = Store.get();
    if (!s.siniflar.length) return bildir('Önce sınıf tanımlayın.', 'hata');
    const c = Store.cizelge(cizelgeId);
    const sec = {};
    s.siniflar.forEach(x => { sec[x.id] = x.cizelgeId === cizelgeId; });

    const kutu = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px 18px' } },
      s.siniflar.map(x => {
        const baska = x.cizelgeId && x.cizelgeId !== cizelgeId ? Store.cizelge(x.cizelgeId) : null;
        return el('div', { style: { minWidth: '170px' } },
          onayKutu(x.ad, sec[x.id], v => { sec[x.id] = v; }),
          baska ? el('div', { style: { fontSize: '11px', color: 'var(--warn)', paddingLeft: '22px' } },
            'şu an: ' + baska.ad) : null);
      }));

    const g = el('div', {},
      el('div', { class: 'uyari bilgi', html:
        '<b>' + UI.esc(c.ad) + '</b> çizelgesindeki ' + (c.dersler || []).length + ' ders ve ' +
        Store.cizelgeToplam(c) + ' saat, seçtiğiniz sınıfların ders dağıtımına yazılacak. ' +
        'Daha önce atadığınız öğretmenler aynı ders için korunur.' }),
      el('div', { style: { marginBottom: '10px' } },
        el('button', {
          class: 'btn kucuk', onclick: () => {
            const cbs = kutu.querySelectorAll('input[type=checkbox]');
            const hepsi = Array.from(cbs).every(x => x.checked);
            cbs.forEach(x => { x.checked = !hepsi; x.dispatchEvent(new Event('change')); });
          }
        }, 'Tümünü seç / kaldır')),
      kutu);

    modal('Çizelgeyi Sınıflara Uygula', g, [
      { text: 'Vazgeç' },
      {
        text: 'Uygula', sinif: 'ana', onclick: () => {
          const hedef = Object.keys(sec).filter(k => sec[k]);
          if (!hedef.length) return bildir('Sınıf seçilmedi.', 'hata');
          let n = 0;
          Store.guncelle(st => { hedef.forEach(id => { n += Store.cizelgeUygula(st, id, cizelgeId); }); });
          bildir(hedef.length + ' sınıfa uygulandı (' + n + ' ders kaydı).', 'iyi', 4200);
          yenile();
        }
      },
    ], '720px');
  }

  /* ---------------- Hızlı kurulum ---------------- */
  function hizliKur(yenile) {
    const ta = el('textarea', { rows: 4, placeholder: '9. Sınıf, 10. Sayısal, 10. Sözel, 10. Eşit Ağırlık, Hazırlık' });
    const g = el('div', {},
      el('div', { class: 'uyari bilgi', html:
        'Okulunuzdaki sınıf türlerini virgülle yazın; her biri için boş bir çizelge oluşturulur. ' +
        'Sonra her birine dersleri ve saatlerini girersiniz.' }),
      alan('Sınıf türleri', ta,
        'Örnek: 5. Sınıf, 6. Sınıf, 7. Sınıf, 8. Sınıf  —  veya  9. Sınıf, 10. Sayısal, 10. Sözel, 11. Eşit Ağırlık, Hazırlık'));
    modal('Hızlı Çizelge Kurulumu', g, [
      { text: 'Vazgeç' },
      {
        text: 'Oluştur', sinif: 'ana', onclick: () => {
          const adlar = ta.value.split(/[,\n]/).map(x => x.trim()).filter(Boolean);
          if (!adlar.length) return bildir('İsim girilmedi.', 'hata');
          let n = 0;
          Store.guncelle(st => {
            adlar.forEach(ad => {
              if (st.cizelgeler.some(c => c.ad.toLocaleLowerCase('tr') === ad.toLocaleLowerCase('tr'))) return;
              st.cizelgeler.push({ id: Store.uid('ciz'), ad, dersler: [] });
              n++;
            });
            if (st.cizelgeler.length) secili = st.cizelgeler[0].id;
          });
          bildir(n + ' çizelge oluşturuldu.', 'iyi');
          yenile();
        }
      },
    ], '620px');
  }

  V._cizelgeSec = (id) => { secili = id; };

})(window);
