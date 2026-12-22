'use strict';
/* Nöbet çizelgesi */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  /** Öğretmenin gün gün ders sayısı ve boşluk bilgisi */
  function gunIstatistik(s, ogretmenId) {
    const G = s.ayarlar.gunler.length;
    const saatler=Store.ogretmenSaatleri(s,ogretmenId), H=saatler.length;
    const out = [];
    if (!s.program) { for (let d = 0; d < G; d++) out.push({ gun: d, adet: 0, bosluk: 0 }); return out; }
    const tab = s.ayarlar.gunler.map((_,g)=>saatler.map(z=>z.gunler[g]));
    for (let d = 0; d < G; d++) {
      let ilk = -1, son = -1, adet = 0;
      for (let h = 0; h < H; h++) if (tab[d][h]) { if (ilk < 0) ilk = h; son = h; adet++; }
      out.push({ gun: d, adet, bosluk: adet ? (son - ilk + 1) - adet : 0 });
    }
    return out;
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

      st.ogretmenler.forEach(o => {
        if (o.nobetTutmaz) { delete atama[o.id]; return; }
        if (!force && atama[o.id] && Number.isInteger(atama[o.id].gun)) {
          const gun=atama[o.id].gun;
          if (gun>=0 && gun<G && !(o.kisitlar?.kapaliGunler||[]).includes(gun) &&
            !(o.kisitlar?.bosGunKesin!==false && o.kisitlar?.bosGunIstegi===gun)) return;
          if (gun>=0 && gun<G) gunSayac[gun]--;
          delete atama[o.id];
        }

        const ist = gunIstatistik(st, o.id);
        const kapali = new Set([].concat(o.kisitlar.kapaliGunler || [],
          (o.kisitlar.bosGunIstegi != null ? [o.kisitlar.bosGunIstegi] : [])));
        const uygunGunler = ist.filter(x => !kapali.has(x.gun) && x.adet > 0);
        const havuz = uygunGunler.length ? uygunGunler : ist.filter(x => !kapali.has(x.gun));
        if (!havuz.length) { delete atama[o.id]; return; }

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
          default: // otomatik / adil
            secilen = havuz.slice().sort((a, b) => gunSayac[a.gun] - gunSayac[b.gun] || b.adet - a.adet)[0].gun;
        }
        gunSayac[secilen]++;
        const mevcutYer = atama[o.id] && atama[o.id].yerId;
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
      alan('Öğretmen programında göster',
        el('div', { style: { paddingTop: '5px' } },
          onayKutu('Nöbet günü ve yeri öğretmenin PDF programında yazsın',
            s.nobet.programaYaz !== false, v => Store.guncelle(st => { st.nobet.programaYaz = v; }))), null, 'g2'))));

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
            class: 'etiket ' + (a && a.gun === x.gun ? 'sari' : (x.adet === 0 ? 'yesil' : 'gri')),
            title: G[x.gun] + ': ' + x.adet + ' ders' + (x.bosluk ? ', ' + x.bosluk + ' boşluk' : ''),
          }, G[x.gun].slice(0, 2) + ':' + x.adet + (x.bosluk ? '+' + x.bosluk : ''))))),
        el('td', { class: 'orta' }, onayKutu('', o.nobetTutmaz, v => {
          Store.guncelle(st => {
            st.ogretmenler[i].nobetTutmaz = v;
            if (v) delete st.nobet.atama[o.id];
          });
          yenile();
        })),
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
    kap.appendChild(kart('Günlük Nöbet Özeti',
      tablo(['Gün', { ad: 'Kişi', sinif: 'orta', genislik: '60px' }, 'Nöbetçiler'], gunTablo), null, true));
  };

  global.Nobet = { otomatikAta, gunIstatistik };

})(window);
