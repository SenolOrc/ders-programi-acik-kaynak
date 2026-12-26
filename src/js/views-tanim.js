'use strict';
/* Okul ayarları, dersler, derslikler, sınıflar */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  /* ============================ OKUL AYARLARI ============================ */
  V.ayarlar = function (kap) {
    const s = Store.get(), a = s.ayarlar;
    const yenile = UI.yenileyici(kap, V.ayarlar);

    const genel = el('div', {},
      el('div', { class: 'satir' },
        alan('Okul Adı', girdi('text', s.meta.okulAdi, v => Store.guncelle(d => { d.meta.okulAdi = v; })), null, 'g3'),
        alan('Eğitim-Öğretim Yılı', girdi('text', s.meta.egitimYili, v => Store.guncelle(d => { d.meta.egitimYili = v; })), null, 'g1'),
        alan('Dönem', secim([{ deger: '1. Dönem', ad: '1. Dönem' }, { deger: '2. Dönem', ad: '2. Dönem' }],
          s.meta.donem, v => Store.guncelle(d => { d.meta.donem = v; })), null, 'g1'),
      ),
      el('div', { class: 'satir', style: { alignItems: 'flex-end' } },
        alan('Lise / Okul Türü', secim(Store.OKUL_TURLERI.map(t => ({ deger: t.id, ad: t.ad })),
          a.okulTuru || 'anadolu', v => { Store.guncelle(d => { d.ayarlar.okulTuru = v; }); yenile(); }),
          'MEB haftalık ders çizelgeleri, MTAL grup bölme ve blok kuralları bu türe göre uyarlanır.', 'g3'),
        el('div', { class: 'alan g2' },
          el('button', {
            class: 'btn ana', onclick: () => {
              let n = 0;
              Store.guncelle(st => { n = Store.mebSablonuYukle(st, st.ayarlar.okulTuru || 'anadolu'); });
              bildir(n ? (n + ' MEB çizelge şablonu, ders ve derslik yüklendi.') : 'Okul türü ayarları güncellendi (şablonlar zaten yüklü).', 'iyi');
              yenile();
            }
          }, '📋 Seçili Türün MEB Şablonunu Yükle')),
      ));

    const zaman = el('div', {},
      el('div', { class: 'satir' },
        alan('Ders Süresi (dk)', girdi('number', a.dersSuresi, v => Store.guncelle(d => { d.ayarlar.dersSuresi = v || 40; }), { min: 20, max: 60 }), null, 'g1'),
        alan('Teneffüs (dk)', girdi('number', a.teneffus, v => Store.guncelle(d => { d.ayarlar.teneffus = v ?? 10; }), { min: 0, max: 30 }), null, 'g1'),
        alan('Öğretim Şekli', secim([{ deger: 'normal', ad: 'Normal (tek grup)' }, { deger: 'ikili', ad: 'İkili öğretim (sabah + öğle)' }],
          a.ogretimSekli, v => { Store.guncelle(d => { d.ayarlar.ogretimSekli = v; }); yenile(); }), null, 'g2'),
      ),
      a.ogretimSekli === 'normal'
        ? el('div', { class: 'satir' },
            alan('İlk Ders Saati', girdi('time', a.ilkDersSaati, v => Store.guncelle(d => { d.ayarlar.ilkDersSaati = v; })), null, 'g1'),
            alan('Öğle arası kaçıncı dersten sonra?', girdi('number', a.ogleArasiSonrasi,
              v => Store.guncelle(d => { d.ayarlar.ogleArasiSonrasi = v || 0; }), { min: 0, max: 10 }),
              '0 yazarsanız öğle arası olmaz. Sabah/öğleden sonra ayrımı bu saate göre yapılır.', 'g2'),
            alan('Öğle Arası (dk)', girdi('number', a.ogleArasiDakika, v => Store.guncelle(d => { d.ayarlar.ogleArasiDakika = v || 0; }), { min: 0, max: 120 }), null, 'g1'),
          )
        : el('div', { class: 'satir' },
            alan('Sabah Grubu Ders Sayısı', girdi('number', a.ikili.sabahDers, v => Store.guncelle(d => { d.ayarlar.ikili.sabahDers = v ?? 7; }), {min:1,max:12}), null, 'g1'),
            alan('Sabah Başlangıç', girdi('time', a.ikili.sabahBaslangic, v => Store.guncelle(d => { d.ayarlar.ikili.sabahBaslangic = v; })), null, 'g1'),
            alan('Öğle Grubu Ders Sayısı', girdi('number', a.ikili.ogleDers, v => Store.guncelle(d => { d.ayarlar.ikili.ogleDers = v ?? 7; }), {min:1,max:12}), null, 'g1'),
            alan('Öğle Başlangıç', girdi('time', a.ikili.ogleBaslangic, v => Store.guncelle(d => { d.ayarlar.ikili.ogleBaslangic = v; })), null, 'g1'),
          ),
      el('div', { class: 'satir' },
        alan('Günlük EN AZ ders saati', girdi('number', a.minGunlukSaat, v => { if ((v??6)>a.maxGunlukSaat){bildir('Alt sınır üst sınırı aşamaz.','hata');return false;} Store.guncelle(d => { d.ayarlar.minGunlukSaat = v ?? 6; }); }, { min: 1, max: 12 }), null, 'g1'),
        alan('Günlük EN ÇOK ders saati', girdi('number', a.maxGunlukSaat, v => { if ((v??10)<a.minGunlukSaat){bildir('Üst sınır alt sınırdan küçük olamaz.','hata');return false;} Store.guncelle(d => { d.ayarlar.maxGunlukSaat = v ?? 10; }); }, { min: 1, max: 12 }), null, 'g1'),
        alan('Blok Sınır Korumaları',
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px' } },
            onayKutu('Blok dersler öğle arasını bölmesin', !!a.ogleBlokKilidi,
              v => Store.guncelle(d => { d.ayarlar.ogleBlokKilidi = v; })),
            onayKutu('Cuma namazı saatinde blok kırılmasın (Cuma ' + ((a.cumaNamazi?.saat || 4)) + '. dersten sonra)',
              !!(a.cumaNamazi && a.cumaNamazi.aktif),
              v => Store.guncelle(d => { d.ayarlar.cumaNamazi = Object.assign({ aktif: false, gun: 4, saat: 4 }, d.ayarlar.cumaNamazi, { aktif: v }); }))),
          '2–4 saatlik blokların öğle veya cuma arasına bölünmesini engeller.', 'g2'),
      ),
    );

    zaman.appendChild(alan('Gruplar arası öğretmen geçiş süresi (dk)',girdi('number',a.gecisDakika??0,v=>Store.guncelle(st=>{st.ayarlar.gecisDakika=v??0;}),{min:0,max:120}),'İkili öğretimde iki grup arasında bırakılacak en kısa süre.'));
    zaman.addEventListener('change',()=>{if(kap.isConnected) yenile();});
    // Saat cetveli önizleme
    const cetvel = Store.saatCetveli('sabah');
    if(a.ogretimSekli==='ikili') cetvel.push(...Store.saatCetveli('ogle').map(c=>({...c,no:'Öğle '+c.no})));
    const cetvelTablo = tablo(['Ders', 'Başlangıç', 'Bitiş'],
      cetvel.map(c => el('tr', {},
        el('td', {}, c.no + '. ders'), el('td', {}, c.bas), el('td', {}, c.bit))));

    /* ---- İmza / onay bloğu ---- */
    const ck = s.cikti || {};
    const imzalar = ck.imzalar || [];
    const imzaSatir = el('div', { class: 'satir' },
      imzalar.map((x, i) => el('div', { class: 'alan g2' },
        el('label', { text: (i + 1) + '. İmza' }),
        el('div', { style: { display: 'flex', gap: '6px' } },
          girdi('text', x.unvan || '', v => Store.guncelle(d => { d.cikti.imzalar[i].unvan = v; }),
            { placeholder: 'Unvan (örn. Okul Müdürü)', style: 'flex:1' }),
          girdi('text', x.ad || '', v => Store.guncelle(d => { d.cikti.imzalar[i].ad = v; }),
            { placeholder: 'Adı Soyadı', style: 'flex:1' }),
          el('button', {
            class: 'btn kirmizi kucuk', onclick: () => {
              if (imzalar.length <= 1) return bildir('En az bir imza alanı kalmalı.', 'hata');
              Store.guncelle(d => { d.cikti.imzalar.splice(i, 1); }); yenile();
            }
          }, '✕')))));

    const imzaKutu = el('div', {},
      el('div', { style: { marginBottom: '8px' } },
        onayKutu('Bütün PDF çıktılarının altına imza bloğu eklensin',
          ck.imzaGoster !== false, v => { Store.guncelle(d => { d.cikti.imzaGoster = v; }); yenile(); })),
      ck.imzaGoster !== false ? imzaSatir : null,
      ck.imzaGoster !== false
        ? el('div', { class: 'ipucu', style: { marginTop: '4px' } },
            'İmza bloğu öğretmen programı, sınıf programı, nöbet çizelgesi, vekâlet çizelgesi ve ' +
            'puantaj sayfalarının altına eklenir. Ad soyad boş bırakılırsa sadece unvan ve imza çizgisi basılır.')
        : null);

    kap.appendChild(kart('Okul Bilgileri', genel));
    kap.appendChild(kart('Zaman Düzeni', zaman));
    kap.appendChild(kart('Çıktı İmza / Onay Bloğu', imzaKutu,
      ck.imzaGoster !== false ? [el('button', {
        class: 'btn kucuk', onclick: () => {
          Store.guncelle(d => { d.cikti.imzalar.push({ unvan: '', ad: '' }); }); yenile();
        }
      }, '+ İmza Alanı Ekle')] : null));
    kap.appendChild(kart('Ders Saatleri (önizleme)', cetvelTablo, null, true));
  };

  /* ============================ DERSLER ============================ */
  V.dersler = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.dersler);

    const satirlar = s.dersler.map((d, i) => el('tr', {},
      el('td', {}, String(i + 1)),
      el('td', {}, girdi('text', d.ad, v => Store.guncelle(st => { st.dersler[i].ad = v; }))),
      el('td', {}, girdi('text', d.brans||'',v=>Store.guncelle(st=>{st.dersler[i].brans=v.trim();}),{placeholder:'Ders adı'})),
      el('td', {}, girdi('text', d.kisa, v => Store.guncelle(st => { st.dersler[i].kisa = v; }), { placeholder: 'kısaltma' })),
      el('td', { class: 'orta' }, (() => {
        const c = el('input', { type: 'color', style: { width: '42px', height: '26px', padding: '0', border: 'none', background: 'none' } });
        c.value = d.renk || '#3b82f6';
        c.addEventListener('change', () => Store.guncelle(st => { st.dersler[i].renk = c.value; }));
        return c;
      })()),
      el('td', { class: 'orta' }, String(s.dagitim.filter(x => x.dersId === d.id).reduce((t, x) => t + (+x.haftalikSaat || 0), 0))),
      el('td', { class: 'orta' }, girdi('number', d.enErkenSaat || '',
        v => Store.guncelle(st => { st.dersler[i].enErkenSaat = v && v > 1 ? v : null; }),
        { min: 1, max: 12, placeholder: '—', style: { width: '58px', textAlign: 'center' }, title: 'Bu ders günün kaçıncı saatinden ÖNCE konulmasın' })),
      el('td', { class: 'orta' }, girdi('number', d.enGecSaat || '',
        v => Store.guncelle(st => { st.dersler[i].enGecSaat = v && v > 0 ? v : null; }),
        { min: 1, max: 12, placeholder: '—', style: { width: '58px', textAlign: 'center' }, title: 'Bu ders günün kaçıncı saatinden SONRA konulmasın' })),
      el('td', { class: 'sag' }, el('button', {
        class: 'btn kirmizi kucuk', onclick: () => {
          if (s.dagitim.some(x => x.dersId === d.id)) return bildir('Bu ders dağıtımda kullanılıyor, önce oradan kaldırın.', 'hata');
          Store.guncelle(st => {
            st.dersler.splice(i, 1);
            (st.cizelgeler || []).forEach(z => { z.dersler = (z.dersler || []).filter(x => x.dersId !== d.id); });
          }); yenile();
        }
      }, 'Sil')),
    ));

    const ekle = () => {
      Store.guncelle(st => {
        st.dersler.push({ id: Store.uid('ders'), ad: 'Yeni Ders', kisa: '', renk: Store.RENKLER[st.dersler.length % Store.RENKLER.length] });
      });
      yenile();
    };

    const hazirEkle = () => {
      const kutu = el('div', {});
      Object.keys(Store.HAZIR_DERSLER).forEach(grup => {
        const liste = Store.HAZIR_DERSLER[grup];
        const secimler = {};
        const g = el('div', { style: { marginBottom: '14px' } },
          el('div', { style: { fontWeight: '650', marginBottom: '6px' } }, grup,
            el('button', {
              class: 'btn kucuk', style: { marginLeft: '10px' }, onclick: (e) => {
                const kutular = e.target.closest('div').parentElement.querySelectorAll('input[type=checkbox]');
                const hepsi = Array.from(kutular).every(c => c.checked);
                kutular.forEach(c => { c.checked = !hepsi; c.dispatchEvent(new Event('change')); });
              }
            }, 'Tümünü seç')),
          el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px 14px' } },
            liste.map(ad => onayKutu(ad, false, v => { secimler[ad] = v; }))));
        g.dataset.grup = grup;
        g._secimler = secimler;
        kutu.appendChild(g);
      });
      modal('Hazır Ders Listesinden Ekle', kutu, [
        { text: 'Vazgeç' },
        {
          text: 'Seçilenleri Ekle', sinif: 'ana', onclick: () => {
            let n = 0;
            Store.guncelle(st => {
              Array.from(kutu.children).forEach(g => {
                Object.keys(g._secimler).forEach(ad => {
                  if (g._secimler[ad] && !st.dersler.some(d => d.ad === ad)) {
                    st.dersler.push({ id: Store.uid('ders'), ad, kisa: kisaltma(ad), renk: Store.RENKLER[st.dersler.length % Store.RENKLER.length] });
                    n++;
                  }
                });
              });
            });
            bildir(n + ' ders eklendi.', 'iyi');
            yenile();
          }
        },
      ], '780px');
    };

    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      '<b>En Erken / En Geç</b> sütunları o dersin günün hangi saat aralığına konulabileceğini sınırlar. ' +
      'Örnek: Beden Eğitimi için <b>En Erken = 3</b> yazarsanız ders ilk 2 saate hiç konulmaz; ' +
      'Matematik için <b>En Geç = 5</b> yazarsanız 5. saatten sonraya düşmez. ' +
      'Boş bırakırsanız sınır yoktur. Çok fazla ders sınırlanırsa program kurulamayabilir — ' +
      'Danışman ekranı bu durumu size bildirir.' }));

    kap.appendChild(kart('Dersler (' + s.dersler.length + ')',
      s.dersler.length
        ? tablo([{ ad: '#', genislik: '40px' }, 'Ders Adı', 'Yetkili branş', { ad: 'Kısaltma', genislik: '130px' },
            { ad: 'Renk', genislik: '70px', sinif: 'orta' }, { ad: 'Toplam Saat', genislik: '90px', sinif: 'orta' },
            { ad: 'En Erken', genislik: '80px', sinif: 'orta' }, { ad: 'En Geç', genislik: '80px', sinif: 'orta' },
            { ad: '', genislik: '60px' }], satirlar)
        : bosDurum('Henüz ders eklenmedi. "Hazır Listeden Ekle" ile hızlıca başlayabilirsiniz.'),
      [el('button', { class: 'btn', onclick: hazirEkle }, '📋 Hazır Listeden Ekle'),
       el('button', { class: 'btn ana', onclick: ekle }, '+ Ders Ekle')], true));
  };

  function kisaltma(ad) {
    const kelimeler = String(ad).split(/[\s,.\-]+/).filter(Boolean);
    if (kelimeler.length === 1) return kelimeler[0].slice(0, 4).toUpperCase();
    return kelimeler.slice(0, 3).map(k => k[0]).join('').toUpperCase();
  }

  /* ============================ DERSLİKLER ============================ */
  V.derslikler = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.derslikler);

    const satirlar = s.derslikler.map((d, i) => el('tr', {},
      el('td', {}, girdi('text', d.ad, v => Store.guncelle(st => { st.derslikler[i].ad = v; }))),
      el('td', {}, secim(Store.DERSLIK_TURLERI.map(t => ({ deger: t.id, ad: t.ad })), d.tur || 'normal',
        v => Store.guncelle(st => { st.derslikler[i].tur = v; }))),
      el('td', { class: 'orta' }, girdi('number', d.kapasite || '',
        v => Store.guncelle(st => { st.derslikler[i].kapasite = v || null; }), { min: 1, max: 200, placeholder: '—', style: 'width:68px;text-align:center' })),
      el('td', {}, girdi('text', d.aciklama || '', v => Store.guncelle(st => { st.derslikler[i].aciklama = v; }), { placeholder: 'örn. 2. kat' })),
      el('td', { class: 'orta' }, String(s.dagitim.filter(x => x.derslikId === d.id).length) + ' derste'),
      el('td', { class: 'sag' }, el('button', {
        class: 'btn kirmizi kucuk', onclick: () => {
          Store.guncelle(st => {
            st.derslikler.splice(i, 1);
            st.dagitim.forEach(a => { if (a.derslikId === d.id) a.derslikId = null; });
            (st.cizelgeler || []).forEach(z => { (z.dersler || []).forEach(x => { if (x.derslikId === d.id) x.derslikId = null; }); });
          });
          yenile();
        }
      }, 'Sil')),
    ));

    kap.appendChild(el('div', { class: 'uyari bilgi' },
      'Buraya sadece PAYLAŞILAN özel mekânları girin: atölye, laboratuvar, spor salonu, bilişim sınıfı, müzik odası… ' +
      'Program bu mekânlara aynı saatte iki sınıf yerleştirmez. Normal şube dersliklerini girmenize gerek yok.'));

    kap.appendChild(kart('Özel Derslikler (' + s.derslikler.length + ')',
      s.derslikler.length
        ? tablo(['Derslik Adı', { ad: 'Mekân Türü', genislik: '175px' }, { ad: 'Kapasite', sinif: 'orta', genislik: '85px' }, 'Açıklama', { ad: 'Kullanım', sinif: 'orta', genislik: '100px' }, { ad: '', genislik: '60px' }], satirlar)
        : bosDurum('Özel derslik tanımlanmadı.'),
      [el('button', {
        class: 'btn ana', onclick: () => {
          Store.guncelle(st => { st.derslikler.push({ id: Store.uid('drs'), ad: 'Yeni Derslik', tur: 'normal', kapasite: 30, aciklama: '' }); });
          yenile();
        }
      }, '+ Derslik Ekle')], true));
  };

  /* ============================ SINIFLAR ============================ */
  V.siniflar = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.siniflar);
    const G = s.ayarlar.gunler;

    const satirlar = s.siniflar.map((c, i) => {
      const yuk = Store.sinifYuku(c.id);
      const gu = Solver.sinifGunUzunluklari(s, c);
      const kapasite = gu.reduce((a, b) => a + b, 0);
      const uygun = yuk === kapasite;
      return el('tr', {},
        el('td', {}, girdi('text', c.ad, v => Store.guncelle(st => { st.siniflar[i].ad = v; }), { style: 'font-weight:600' })),
        el('td', {}, secim([{ deger: '', ad: '— çizelge yok —' }].concat(s.cizelgeler.map(z => ({ deger: z.id, ad: z.ad }))),
          c.cizelgeId || '', v => {
            if (!v) { Store.guncelle(st => { st.siniflar[i].cizelgeId = null; }); return; }
            const uygula = () => {
              let n = 0;
              Store.guncelle(st => { n = Store.cizelgeUygula(st, c.id, v); });
              bildir(c.ad + ': ' + n + ' ders yazıldı.', 'iyi');
              yenile();
            };
            if (yuk > 0) {
              onay('<b>' + UI.esc(c.ad) + '</b> sınıfının mevcut ders dağıtımı, seçtiğiniz çizelgeyle ' +
                'değiştirilecek. Aynı derse daha önce atadığınız öğretmenler korunur. Devam edilsin mi?',
                uygula, 'Çizelgeyi Uygula');
              yenile();
            } else uygula();
          })),
        el('td', {}, secim([{ deger: '', ad: '— seçilmedi —' }].concat(s.ogretmenler.map(o => ({ deger: o.id, ad: o.ad }))),
          c.rehberOgretmenId || '', v => {
            let eslesti = 0;
            Store.guncelle(st => {
              st.siniflar[i].rehberOgretmenId = v || null;
              if (v) eslesti = Store.rehberOgretmenEsitle(st, c.id, false);
            });
            if (v && eslesti) bildir(c.ad + ': rehber öğretmen atandı ve Rehberlik dersi güncellendi.', 'iyi');
            yenile();
          })),
        s.ayarlar.ogretimSekli === 'ikili'
          ? el('td', {}, secim([{ deger: 'sabah', ad: 'Sabah' }, { deger: 'ogle', ad: 'Öğle' }],
              c.grup || 'sabah', v => Store.guncelle(st => { st.siniflar[i].grup = v; })))
          : null,
        el('td', { class: 'orta' }, el('b', { style: { color: uygun ? 'var(--ok)' : 'var(--err)' } }, String(yuk))),
        el('td', {}, el('div', { style: { display: 'flex', gap: '3px' } },
          G.map((g, d) => {
            const inp = el('input', { type: 'number', min: 0, max: 12, style: { width: '46px', textAlign: 'center' }, title: g });
            inp.value = gu[d];
            inp.addEventListener('change', () => {
              Store.guncelle(st => {
                const cur = Solver.sinifGunUzunluklari(st, st.siniflar[i]).slice();
                cur[d] = Number(inp.value) || 0;
                st.siniflar[i].gunUzunluk = cur;
              });
              yenile();
            });
            return inp;
          }))),
        el('td', { class: 'orta' }, el('span', { class: 'etiket ' + (uygun ? 'yesil' : 'kirmizi') },
          uygun ? 'Uyumlu' : (yuk > kapasite ? '+' : '') + (yuk - kapasite))),
        el('td', { class: 'sag' }, el('button', {
          class: 'btn kirmizi kucuk', onclick: () => {
            onay('<b>' + UI.esc(c.ad) + '</b> sınıfı ve bu sınıfa ait ders dağıtımı silinecek. Onaylıyor musunuz?', () => {
              Store.guncelle(st => {
                st.siniflar.splice(i, 1);
                st.dagitim = st.dagitim.filter(a => a.sinifId !== c.id);
              });
              yenile();
            });
          }
        }, 'Sil')),
      );
    });

    const basliklar = ['Sınıf/Şube', { ad: 'Ders Çizelgesi', genislik: '175px' }, 'Rehber Öğretmen'];
    if (s.ayarlar.ogretimSekli === 'ikili') basliklar.push({ ad: 'Grup', genislik: '100px' });
    basliklar.push({ ad: 'Haftalık Saat', sinif: 'orta', genislik: '90px' });
    basliklar.push({ ad: 'Günlük Ders Saati (' + G.map(g => g.slice(0, 2)).join(' · ') + ')', genislik: '290px' });
    basliklar.push({ ad: 'Durum', sinif: 'orta', genislik: '80px' });
    basliklar.push({ ad: '', genislik: '55px' });

    const topluEkle = () => {
      const seviyeInp = el('input', { type: 'text', placeholder: '9, 10, 11, 12' });
      const subeInp = el('input', { type: 'text', placeholder: 'A, B, C' });
      const onekInp = el('input', { type: 'text', placeholder: 'örn. boş bırakın' });
      const g = el('div', {},
        alan('Sınıf seviyeleri (virgülle)', seviyeInp, 'Örnek: 5,6,7,8  veya  9,10,11,12  veya  9-A gibi doğrudan isim de yazabilirsiniz.'),
        alan('Şubeler (virgülle)', subeInp, 'Örnek: A,B,C — boş bırakırsanız sadece seviye adı kullanılır.'),
        alan('Önek (isteğe bağlı)', onekInp, 'Örnek: "MTAL " yazarsanız "MTAL 9-A" olur.'));
      modal('Toplu Sınıf Ekle', g, [
        { text: 'Vazgeç' },
        {
          text: 'Ekle', sinif: 'ana', onclick: () => {
            const sev = seviyeInp.value.split(',').map(x => x.trim()).filter(Boolean);
            const sub = subeInp.value.split(',').map(x => x.trim()).filter(Boolean);
            const onek = onekInp.value || '';
            let n = 0;
            Store.guncelle(st => {
              sev.forEach(sv => {
                const hedef = sub.length ? sub.map(sb => onek + sv + '-' + sb) : [onek + sv];
                hedef.forEach(ad => {
                  if (!st.siniflar.some(c => c.ad === ad)) {
                    st.siniflar.push({ id: Store.uid('sinif'), ad, seviye: sv, rehberOgretmenId: null, grup: 'sabah', gunUzunluk: null });
                    n++;
                  }
                });
              });
            });
            bildir(n + ' sınıf eklendi.', 'iyi');
            yenile();
          }
        },
      ], '520px');
    };

    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      '<b>Ders Çizelgesi</b> sütunundan bir çizelge seçtiğinizde o sınıfın bütün dersleri ve saatleri ' +
      'tek hamlede yazılır — 9. sınıf, 11. sözel, hazırlık gibi her tür için ayrı çizelge kullanabilirsiniz. ' +
      'Çizelgeleri <b>Ders Çizelgeleri</b> sayfasında hazırlarsınız.<br><br>' +
      '<b>Günlük Ders Saati</b> alanı sınıfın hangi gün kaç saat okuyacağını gösterir. Boş bırakırsanız haftalık toplam derse göre ' +
      'otomatik dengelenir. <b>Durum</b> sütunu yeşil değilse ders dağıtımı ile gün planı uyuşmuyordur; program oluşturulamaz.' }));

    kap.appendChild(kart('Sınıflar (' + s.siniflar.length + ')',
      s.siniflar.length ? tablo(basliklar, satirlar) : bosDurum('Henüz sınıf eklenmedi.'),
      [el('button', {
        class: 'btn', onclick: () => {
          let n = 0;
          Store.guncelle(st => { n = Store.rehberOgretmenEsitle(st, null, true); });
          bildir(n ? (n + ' sınıfın 1 saatlik Rehberlik dersi rehber öğretmeniyle eşitlendi.') : 'Tüm rehber öğretmen atamaları zaten uyumlu.', 'iyi');
          yenile();
        }
      }, '🧭 Rehberlik Derslerini Eşitle'),
       el('button', { class: 'btn', onclick: topluEkle }, '⚡ Toplu Ekle'),
       el('button', {
         class: 'btn ana', onclick: () => {
           Store.guncelle(st => { st.siniflar.push({ id: Store.uid('sinif'), ad: 'Yeni Sınıf', rehberOgretmenId: null, grup: 'sabah', gunUzunluk: null }); });
           yenile();
         }
       }, '+ Sınıf Ekle')], true));
  };

})(window);
