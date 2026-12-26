'use strict';
/* Danışman ekranı — darboğazlar ve "şunu yaparsan düzelir" önerileri */

(function (global) {
  const { el, kart, tablo, bildir, onay, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let sonAnaliz = null,onceki;

  V.oneri = function (kap) {
    const s = Store.get();
    if(onceki!==JSON.stringify(s))sonAnaliz=null;
    const yenile = UI.yenileyici(kap, V.oneri);

    if (!s.dagitim.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Danışman için önce ders dağıtımı yapılmalı. <b>Ders Çizelgeleri → Sınıflar → ' +
        'Öğretmen Bazlı Dağıtım</b> adımlarını tamamlayın.' }));
      return;
    }

    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      'Bu ekran iki şey yapar. <b>Üstte</b>: hesap yapmadan, verinize bakarak tıkanıklıkları söyler — ' +
      'hangi gün doldu, hangi branş yetmiyor, hangi derslik taştı. <b>Altta</b>: her isteği ve her ' +
      'kadro değişikliğini tek tek deneyip <b>hangisinin programı en çok düzelttiğini ölçer</b>, ' +
      'sonra en iyisini uygulayıp ikinci adımı arar.' }));

    /* ================= DARBOĞAZ (anında) ================= */
    const db = Oneri.darbogaz(s);

    if (db.notlar.length) {
      const kritik = db.notlar.filter(n => n.seviye === 'kritik');
      const dikkat = db.notlar.filter(n => n.seviye !== 'kritik');
      if (kritik.length) {
        kap.appendChild(el('div', { class: 'uyari hata' },
          el('b', {}, '🚨 Programı imkânsız kılan tıkanıklıklar'),
          el('ul', {}, kritik.map(n => el('li', { text: n.metin })))));
      }
      if (dikkat.length) {
        kap.appendChild(el('div', { class: 'uyari dikkat' },
          el('b', {}, '⚠️ Zorlayacak noktalar'),
          el('ul', {}, dikkat.map(n => el('li', { text: n.metin })))));
      }
    } else {
      kap.appendChild(el('div', { class: 'uyari iyi' },
        '✔ Gözle görülür bir tıkanıklık yok: günler, branşlar ve derslikler rahat.'));
    }

    /* --- Gün doluluğu --- */
    kap.appendChild(kart('Gün Doluluğu — o gün kaç saat ders var, kaç saat öğretmen var',
      tablo(['Gün', { ad: 'Gereken Ders', sinif: 'orta', genislik: '110px' },
        { ad: 'Öğretmen Kapasitesi', sinif: 'orta', genislik: '140px' },
        { ad: 'Doluluk', sinif: 'orta', genislik: '150px' },
        'O gün okulda olmayanlar'],
        db.gunler.map(g => el('tr', {},
          el('td', {}, el('b', {}, g.gun)),
          el('td', { class: 'orta' }, String(g.gerekli)),
          el('td', { class: 'orta' }, String(g.mevcut)),
          el('td', { class: 'orta' }, cubuk(g.doluluk)),
          el('td', {}, g.yokSayisi
            ? el('span', { style: { fontSize: '12px' } },
                g.yokOlanlar.join(', ') + (g.yokSayisi > g.yokOlanlar.length ? ' …' : ''))
            : el('span', { style: { color: 'var(--muted)' } }, '—'))))), null, true));

    /* --- Branş doluluğu --- */
    if (db.branslar.length) {
      kap.appendChild(kart('Branş Doluluğu — ders yükü / öğretmen kapasitesi',
        tablo(['Branş', { ad: 'Öğretmen', sinif: 'orta', genislik: '80px' },
          { ad: 'Ders Saati', sinif: 'orta', genislik: '90px' },
          { ad: 'Kapasite', sinif: 'orta', genislik: '90px' },
          { ad: 'Doluluk', sinif: 'orta', genislik: '150px' }],
          db.branslar.map(b => el('tr', {},
            el('td', {}, b.ad),
            el('td', { class: 'orta' }, String(b.ogretmenler.length)),
            el('td', { class: 'orta' }, String(b.yuk)),
            el('td', { class: 'orta' }, String(b.kapasite)),
            el('td', { class: 'orta' }, cubuk(b.doluluk))))), null, true));
    }

    /* --- Derslik doluluğu --- */
    if (db.derslikler.length) {
      kap.appendChild(kart('Derslik Doluluğu',
        tablo(['Derslik', { ad: 'Kullanım', sinif: 'orta', genislik: '110px' },
          { ad: 'Doluluk', sinif: 'orta', genislik: '150px' }],
          db.derslikler.map(d => el('tr', {},
            el('td', {}, d.ad),
            el('td', { class: 'orta' }, d.yuk + ' / ' + d.kapasite + ' saat'),
            el('td', { class: 'orta' }, cubuk(d.doluluk))))), null, true));
    }

    /* ================= DERİN ANALİZ ================= */
    const gunluk = el('div', { class: 'gunluk', style: { display: 'none' } });
    const ilerleme = el('div', { class: 'ilerleme', style: { display: 'none' } }, el('i'));
    const sonucKutu = el('div');

    const btn = el('button', { class: 'btn ana' }, '🔍 Öneri Analizi Başlat');
    let calisiyor=false,iptal=false;
    const durdur=()=>{if(calisiyor){iptal=true;global.api?.hesap?.durdur();}};
    global.App?.temizleEkle(durdur);
    const stop=el('button',{class:'btn',onclick:durdur,disabled:true},'İptal');
    btn.addEventListener('click', async () => {
      calisiyor=true;iptal=false;stop.disabled=false;
      const kaynak=JSON.stringify(s);
      btn.disabled = true; btn.textContent = '⏳ Analiz ediliyor...';
      gunluk.style.display = 'block'; ilerleme.style.display = 'block';
      UI.temizle(gunluk); UI.temizle(sonucKutu);
      const yaz = (t, c) => {
        gunluk.appendChild(el('div', { class: c || 'info', text: t }));
        gunluk.scrollTop = gunluk.scrollHeight;
      };
      const t0 = Date.now();
      try {
        const r = await Oneri.analiz(JSON.parse(kaynak), (p) => {
          if(iptal)throw Error('Analiz iptal edildi.');
          if (p.asama === 'taban') yaz('▶ ' + p.metin, 'warn');
          else if (p.asama === 'aday') {
            yaz('   [' + p.adim + '/' + p.toplam + '] ' + p.metin);
            ilerleme.firstChild.style.width = Math.round(80 * p.adim / p.toplam) + '%';
          } else if (p.asama === 'zincir') {
            yaz('▶ ' + p.metin, 'warn');
            ilerleme.firstChild.style.width = (80 + p.adim * 6) + '%';
          }
        });
        if(iptal||kaynak!==JSON.stringify(Store.get()))throw Error('Analiz durdu. Değişiklik uygulanmadı.');
        onceki=kaynak;sonAnaliz = r;
        yaz('✔ Analiz bitti (' + ((Date.now() - t0) / 1000).toFixed(0) + ' sn).', 'ok');
        ilerleme.firstChild.style.width = '100%';
        sonucKutu.appendChild(sonucGoster(r, yenile));
      } catch (err) {
        yaz('HATA: ' + (err.message || err), 'error');
      }
      calisiyor=false;stop.disabled=true;btn.disabled = false; btn.textContent = '🔍 Yeniden Analiz Et';
    });

    kap.appendChild(kart('Öneri Analizi',
      el('div', {},
        el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
          btn,stop,
          el('span', { style: { color: 'var(--muted)', fontSize: '12.5px' } },
            'Her aday için ayrı program kurulur; okul büyüklüğüne göre 1-3 dakika sürebilir.')),
        ilerleme, gunluk)));

    kap.appendChild(sonucKutu);
    if (sonAnaliz) sonucKutu.appendChild(sonucGoster(sonAnaliz, yenile));
  };

  /* ---------------- Sonuç gösterimi ---------------- */
  function adayUygula(adayState, adaylarList, yenile) {
    Store.guncelle(st => {
      if (adayState && adayState.program) {
        st.ogretmenler = JSON.parse(JSON.stringify(adayState.ogretmenler));
        st.nobet = JSON.parse(JSON.stringify(adayState.nobet));
        st.dagitim = JSON.parse(JSON.stringify(adayState.dagitim));
        st.derslikler = JSON.parse(JSON.stringify(adayState.derslikler));
        st.program = JSON.parse(JSON.stringify(adayState.program));
      } else {
        (adaylarList || []).forEach(a => a.uygula(st));
      }
    });
    bildir('Yeni program ve öneri uygulandı. İsterseniz Ctrl+Z ile geri alabilirsiniz.', 'iyi', 5000);
    yenile();
  }

  async function karsilastirAc(adayState, ogretmenId, baslik, adaylarList, yenile, btnRef) {
    const s = Store.get();
    let hedefState = adayState;
    if (!hedefState || !hedefState.program) {
      // Önizleme henüz hesaplanmadıysa canlı veriye dokunmadan anlık kopyada çöz
      const onceMetin = btnRef ? btnRef.textContent : '';
      if (btnRef) { btnRef.disabled = true; btnRef.textContent = '⏳ Önizleniyor...'; }
      try {
        const birlesik = {
          baslik,
          uygula: (st) => { (adaylarList || []).forEach(a => a.uygula(st)); },
        };
        const res = await Oneri.oneriDeneAsync(s, birlesik, { toplamMs: 12000, iyilestirmeMs: 5000 });
        if (!res.ok || !res.adayState || !res.adayState.program) {
          return bildir((res.hatalar && res.hatalar[0]) || 'Bu öneri için karşılaştırılabilir yeni program kurulamadı.', 'hata', 5000);
        }
        hedefState = res.adayState;
      } catch (err) {
        return bildir(String(err.message || err), 'hata', 5000);
      } finally {
        if (btnRef) { btnRef.disabled = false; btnRef.textContent = onceMetin; }
      }
    }
    if (typeof V.ogretmenKarsilastirModal === 'function') {
      V.ogretmenKarsilastirModal(s, hedefState, ogretmenId || null, yenile, {
        baslik: '🔍 Önce / Sonra Karşılaştırma — ' + baslik,
        onUygula: () => adayUygula(hedefState, adaylarList, yenile),
        onReddet: () => bildir('Eski program korundu.', 'bilgi'),
      });
    }
  }

  function sonucGoster(r, yenile) {
    const kut = el('div');
    const t = r.taban;

    if (t.onHatalar && t.onHatalar.length) {
      kut.appendChild(el('div', { class: 'uyari hata' },
        el('b', {}, 'Program şu an hiç kurulamıyor — veriler tutarsız:'),
        el('ul', {}, t.onHatalar.map(h => el('li', { text: h }))),
        el('div', { style: { marginTop: '6px' } },
          'Aşağıdaki öneriler bu tutarsızlığı gidermeyi de hedefliyor.')));
      kut.appendChild(el('div', { class: 'ozetKutu' },
        kutu('Kurulamıyor', 'Mevcut durum', 'var(--err)'),
        kutu(t.onHatalar.length, 'Tutarsızlık')));
    } else {
      kut.appendChild(el('div', { class: 'ozetKutu' },
        kutu(t.tamam ? 'Tam' : t.yerlesemeyen + ' eksik', 'Mevcut durum',
          t.tamam ? 'var(--ok)' : 'var(--err)'),
        kutu(t.feragat, 'Karşılanmayan istek'),
        kutu(t.bosluk, 'Öğretmen boşluğu'),
        kutu(t.sarkma, 'Öğleye sarkma')));
    }

    kut.appendChild(el('div', { class: 'uyari ' + (r.zincir.length ? 'bilgi' : 'iyi'), text: r.mesaj }));
    if (r.zincir.length || r.sonuclar.some(x => x.kazanc > 0)) {
      kut.appendChild(el('div', {
        style: { fontSize: '12px', color: '#166534', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '8px 11px', marginBottom: '10px' },
      }, '🛡️ Hiçbir öneri siz görmeden uygulanmaz: herhangi bir öneri adına, "Önce / Sonra Gör"e veya "Önizle & Uygula"ya tıkladığınızda önce şimdiki ve değiştikten sonraki öğretmen programını yan yana görür, sonra karar verirsiniz.'));
    }

    /* --- Zincir: adım adım plan --- */
    if (r.zincir.length) {
      const satirlar = [];
      r.zincir.forEach((z, i) => {
        const kBtn = el('button', {
          class: 'btn kucuk ana',
          onclick: () => karsilastirAc(z.adayState, z.aday.ogretmenId, z.aday.baslik, [z.aday], yenile, kBtn),
        }, '🔍 Önce / Sonra Gör');
        satirlar.push(el('tr', {},
          el('td', { class: 'orta' }, el('b', { style: { color: 'var(--brand)' } }, String(i + 1))),
          el('td', {},
            el('a', {
              href: '#', style: { fontWeight: '700', color: '#0369a1', textDecoration: 'underline' },
              onclick: (ev) => { ev.preventDefault(); karsilastirAc(z.adayState, z.aday.ogretmenId, z.aday.baslik, [z.aday], yenile, kBtn); },
            }, z.aday.baslik),
            el('div', { style: { fontSize: '12px', color: 'var(--muted)' } }, z.aday.eylem)),
          el('td', { class: 'orta' }, zorlukEtiket(z.aday.zorluk)),
          el('td', {}, farkMetni(z.oncesi, z.sonrasi)),
          el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } },
            kBtn, ' ',
            el('button', {
              class: 'btn kucuk',
              onclick: () => karsilastirAc(z.adayState, z.aday.ogretmenId, z.aday.baslik, [z.aday], yenile, kBtn),
            }, 'Önizle & Uygula'))));
      });
      const sonAdim = r.zincir[r.zincir.length - 1];
      const son = sonAdim.sonrasi;
      const tumKBtn = el('button', {
        class: 'btn yesil kucuk',
        onclick: () => karsilastirAc(sonAdim.adayState, r.zincir[0].aday.ogretmenId, 'Tüm Plan (' + r.zincir.length + ' adım)', r.zincir.map(z => z.aday), yenile, tumKBtn),
      }, '🔍 Tümünü Önce / Sonra Gör & Uygula');
      satirlar.push(el('tr', { style: { background: '#f0fdf4' } },
        el('td', { class: 'orta' }, '✔'),
        el('td', { colspan: '3' }, el('b', {},
          'Hepsi uygulanırsa: ' + (son.tamam ? 'program tam kurulur' : son.yerlesemeyen + ' ders yerleşemez') +
          ' · ' + son.feragat + ' karşılanmayan istek · ' + son.bosluk + ' boşluk · ' + son.sarkma + ' sarkma')),
        el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } }, tumKBtn)));

      kut.appendChild(kart('🎯 Önerilen Plan — sırayla yapılacaklar (Değiştirmeden Önce Karşılaştırın)',
        tablo([{ ad: '#', sinif: 'orta', genislik: '40px' }, 'Değişiklik',
          { ad: 'Zorluk', sinif: 'orta', genislik: '110px' }, 'Kazanç',
          { ad: '', genislik: '285px' }], satirlar), null, true));
    }

    /* --- Bütün adayların tablosu --- */
    const faydali = r.sonuclar.filter(x => x.kazanc > 0);
    const faydasiz = r.sonuclar.filter(x => x.kazanc <= 0);

    if (faydali.length) {
      kut.appendChild(kart('Tek tek denendiğinde işe yarayanlar (' + faydali.length + ')',
        tablo(['Değişiklik', { ad: 'Tür', sinif: 'orta', genislik: '90px' },
          { ad: 'Zorluk', sinif: 'orta', genislik: '110px' }, 'Tek başına etkisi',
          { ad: '', genislik: '285px' }],
          faydali.map(x => {
            const kBtn = el('button', {
              class: 'btn kucuk ana',
              onclick: () => karsilastirAc(x.adayState, x.aday.ogretmenId, x.aday.baslik, [x.aday], yenile, kBtn),
            }, '🔍 Önce / Sonra Gör');
            return el('tr', {},
              el('td', {},
                el('a', {
                  href: '#', style: { fontWeight: '700', color: '#0369a1', textDecoration: 'underline' },
                  onclick: (ev) => { ev.preventDefault(); karsilastirAc(x.adayState, x.aday.ogretmenId, x.aday.baslik, [x.aday], yenile, kBtn); },
                }, x.aday.baslik),
                el('div', { style: { fontSize: '12px', color: 'var(--muted)' } }, x.aday.eylem)),
              el('td', { class: 'orta' }, turEtiket(x.aday.tip)),
              el('td', { class: 'orta' }, zorlukEtiket(x.aday.zorluk)),
              el('td', {}, farkEtiketleri(x.fark, x.olcum, r.taban)),
              el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } },
                kBtn, ' ',
                el('button', {
                  class: 'btn kucuk',
                  onclick: () => karsilastirAc(x.adayState, x.aday.ogretmenId, x.aday.baslik, [x.aday], yenile, kBtn),
                }, 'Önizle & Uygula')));
          })), null, true));
    }

    if (faydasiz.length) {
      kut.appendChild(kart('Denendi, fark etmedi (' + faydasiz.length + ')',
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } },
          faydasiz.map(x => el('span', { class: 'etiket gri', title: x.aday.eylem }, x.aday.baslik))),
        null, false));
    }

    return kut;
  }

  /* ---------------- Küçük parçalar ---------------- */

  function cubuk(oran) {
    const y = Math.min(100, Math.round(oran * 100));
    const renk = oran > 1 ? '#dc2626' : oran > 0.9 ? '#d97706' : oran > 0.7 ? '#854d0e' : '#16a34a';
    return el('div', { style: { display: 'flex', alignItems: 'center', gap: '7px' } },
      el('div', { style: { flex: '1', height: '7px', background: '#e2e8f0', borderRadius: '20px', overflow: 'hidden' } },
        el('div', { style: { width: y + '%', height: '100%', background: renk } })),
      el('span', { style: { fontSize: '11.5px', fontWeight: '600', color: renk, minWidth: '38px' } },
        '%' + Math.round(oran * 100)));
  }

  function zorlukEtiket(z) {
    if (z <= 1) return el('span', { class: 'etiket yesil' }, 'kolay');
    if (z === 2) return el('span', { class: 'etiket sari' }, 'ikna gerek');
    return el('span', { class: 'etiket kirmizi' }, 'idari karar');
  }

  function turEtiket(t) {
    const m = { istek: ['mavi', 'istek'], kapaliGun: ['kirmizi', 'kapalı gün'],
      kadro: ['sari', 'kadro'], derslik: ['sari', 'derslik'], duzen: ['gri', 'düzen'] };
    const x = m[t] || ['gri', t];
    return el('span', { class: 'etiket ' + x[0] }, x[1]);
  }

  function farkEtiketleri(f, olcum, taban) {
    const p = [];
    if (taban && taban.kurulamaz && olcum && !olcum.kurulamaz) {
      p.push(['yesil', 'tutarsızlığı giderir']);
    }
    if (f.yerlesemeyen > 0) p.push(['yesil', f.yerlesemeyen + ' ders yerleşir']);
    if (f.feragat > 0) p.push(['yesil', f.feragat + ' istek kurtulur']);
    if (f.bosluk > 0) p.push(['yesil', f.bosluk + ' boşluk kapanır']);
    if (f.sarkma > 0) p.push(['yesil', f.sarkma + ' sarkma biter']);
    if (f.bosluk < 0) p.push(['kirmizi', (-f.bosluk) + ' boşluk artar']);
    if (f.feragat < 0) p.push(['kirmizi', (-f.feragat) + ' istek daha gider']);
    if (olcum && olcum.tamam && f.yerlesemeyen > 0) p.push(['mavi', 'program tam kurulur']);
    if (!p.length) p.push(['gri', 'belirgin değişiklik yok']);
    return el('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap' } },
      p.map(x => el('span', { class: 'etiket ' + x[0] }, x[1])));
  }

  function farkMetni(once, sonra) {
    const par = [];
    // Önceki durum hiç kurulamıyorsa sayısal karşılaştırma yanıltıcı olur:
    // sıfırlar "program yok" demek, "kusursuz" demek değil.
    if (once.kurulamaz) {
      if (sonra.kurulamaz) {
        return el('span', { style: { fontSize: '13px' } },
          'hâlâ kurulamıyor (tutarsızlık ' + (once.onHatalar || []).length +
          ' → ' + (sonra.onHatalar || []).length + ')');
      }
      return el('span', { style: { fontSize: '13px' } },
        el('b', { style: { color: 'var(--ok)' } }, 'program kurulabilir hâle gelir'),
        ' · ' + (sonra.tamam ? 'tam çözüm' : sonra.yerlesemeyen + ' ders eksik') +
        ' · ' + sonra.feragat + ' feragat · ' + sonra.bosluk + ' boşluk');
    }
    if (once.yerlesemeyen !== sonra.yerlesemeyen)
      par.push('yerleşemeyen ' + once.yerlesemeyen + ' → ' + sonra.yerlesemeyen);
    if (once.feragat !== sonra.feragat)
      par.push('feragat ' + once.feragat + ' → ' + sonra.feragat);
    if (once.bosluk !== sonra.bosluk)
      par.push('boşluk ' + once.bosluk + ' → ' + sonra.bosluk);
    if (once.sarkma !== sonra.sarkma)
      par.push('sarkma ' + once.sarkma + ' → ' + sonra.sarkma);
    return el('span', { style: { fontSize: '13px' } }, par.join(' · ') || '—');
  }

  function kutu(deger, etiket, renk) {
    return el('div', { class: 'kutu' },
      el('b', { style: renk ? { color: renk } : null }, String(deger)),
      el('span', {}, etiket));
  }

})(window);
