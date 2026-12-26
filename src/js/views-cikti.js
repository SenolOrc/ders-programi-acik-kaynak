'use strict';
/* PDF çıktıları ve WhatsApp toplu gönderim */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  /* ============================ PDF ÇIKTILARI ============================ */
  V.cikti = function (kap) {
    const s = Store.get();
    if (!global.Yayin?.izin()) {
      kap.appendChild(el('div', {class:'uyari dikkat'}, 'Dağıtım için programı doğrulayın ve onaylayın. ',
        el('button',{class:'btn',onclick:()=>global.App.goster('yayin')}, 'Kontrol ve Onay')));
      return;
    }
    if (!s.program) {
      kap.appendChild(el('div', { class: 'uyari dikkat' }, 'Önce program oluşturmalısınız.'));
      return;
    }

    const durum = el('div');
    const ilerleme = el('div', { class: 'ilerleme', style: { display: 'none' } }, el('i'));

    const unsubPdf = window.api.on('pdf:progress', p => {
      ilerleme.style.display = 'block';
      ilerleme.firstChild.style.width = Math.round(100 * p.current / p.total) + '%';
      durum.textContent = p.current + '/' + p.total + ' — ' + p.name;
    });
    if (global.App && global.App.temizleEkle) global.App.temizleEkle(unsubPdf);

    const sar = async (fn) => {
      if (!global.Yayin.izin()) return bildir('Programı yeniden onaylayın.', 'hata');
      durum.textContent = 'PDF hazırlanıyor...';
      ilerleme.style.display = 'block'; ilerleme.firstChild.style.width = '10%';
      try {
        const r = await fn();
        if (r && r.ok) {
          durum.textContent = 'Tamamlandı.';
          bildir('PDF oluşturuldu.', 'iyi');
          if (r.folder) window.api.shellOpen(r.folder);
          else if (r.path) window.api.shellShow(r.path);
        } else if (r && !r.canceled) {
          bildir(r.error || 'İşlem başarısız.', 'hata', 5000);
          durum.textContent = 'Hata: ' + (r.error || '');
        } else durum.textContent = '';
      } catch (err) {
        bildir(String(err.message || err), 'hata');
      } finally {
        setTimeout(() => { ilerleme.style.display = 'none'; ilerleme.firstChild.style.width = '0'; }, 800);
      }
    };

    const btn = (metin, fn, sinif) => el('button', { class: 'btn ' + (sinif || ''), onclick: () => sar(fn) }, metin);

    /* --- Öğretmen --- */
    kap.appendChild(kart('👩‍🏫 Öğretmen Programları',
      el('div', {},
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          btn('📄 Hepsi Tek PDF (toplu yazdırma)', () =>
            window.api.pdf.saveSingle(Rapor.topluOgretmenPdf(), 'Ogretmen-Programlari', true), 'ana'),
          btn('⚠️ En Kötü 10 Öğretmen PDF', () =>
            window.api.pdf.saveSingle(Rapor.enKotuPdf(10), 'En-Kotu-10-Ogretmen', true)),
          btn('🗂️ Her Öğretmen Ayrı Dosya', () =>
            window.api.pdf.saveMany(Store.get().ogretmenler.map(o => ({
              key:o.id, name: o.ad, html: Rapor.ogretmenPdf(o.id),
            })), 'Ogretmen-Programlari-' + Rapor.bugun().replace(/\./g, '-'), true)),
          el('button', { class: 'btn', onclick: () => seciliOgretmen(sar) }, '✔️ Seçerek Al'),
          el('button', { class: 'btn', onclick: () => window.api.print.html(Rapor.topluOgretmenPdf(), true) }, '🖨️ Yazıcıya Gönder'),
        ),
        el('div', { class: 'ipucu', style: { marginTop: '6px' } },
          'Her öğretmenin programı ayrı sayfada, sayfanın altında adı soyadı ve haftalık ders saati yazar. ' +
          'Nöbet günü ve yeri (ayarlıysa) program üzerinde gösterilir.'))));

    /* --- Sınıf --- */
    kap.appendChild(kart('🎓 Sınıf Programları',
      el('div', {},
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          btn('📄 Hepsi Tek PDF', () =>
            window.api.pdf.saveSingle(Rapor.topluSinifPdf(), 'Sinif-Programlari', true), 'ana'),
          btn('🗂️ Her Sınıf Ayrı Dosya', () =>
            window.api.pdf.saveMany(Store.get().siniflar.map(c => ({
              key:c.id, name: c.ad, html: Rapor.sinifPdf(c.id),
            })), 'Sinif-Programlari-' + Rapor.bugun().replace(/\./g, '-'), true)),
          el('button', { class: 'btn', onclick: () => window.api.print.html(Rapor.topluSinifPdf(), true) }, '🖨️ Yazıcıya Gönder'),
        ),
        el('div', { class: 'ipucu', style: { marginTop: '6px' } },
          'Sınıf programlarının üstünde sınıf adı, rehber öğretmen ve oluşturma tarihi; altında dersler ve o derslere giren öğretmenler listelenir.'))));

    /* --- Nöbet, Adalet, Excel ve e-Okul --- */
    kap.appendChild(kart('🛡️ Nöbet, Adalet Raporu, Excel ve e-Okul',
      el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        btn('📄 Nöbet Çizelgesi PDF', () => window.api.pdf.saveSingle(Rapor.nobetPdf(), 'Nobet-Cizelgesi', true), 'ana'),
        btn('⚖️ Adalet ve Kalite Raporu PDF', () => window.api.pdf.saveSingle(Rapor.adaletPdf(), 'Adalet-ve-Kalite-Raporu', true)),
        btn('📄 Genel Program (gün bazlı tüm sınıflar)', () => window.api.pdf.saveSingle(Rapor.genelPdf(), 'Genel-Program', true)),
        el('button', {
          class: 'btn', onclick: async () => {
            const xml = Rapor.excelXml(Store.get(), puantajSecenek);
            const r = await window.api.file.saveText(xml, 'Ders-Programi-Excel', 'xls');
            if (r && r.ok) { bildir('Excel çalışma kitabı kaydedildi.', 'iyi'); window.api.shellShow(r.path); }
          }
        }, '📊 Excel Çalışma Kitabı (.xls)'),
        el('button', {
          class: 'btn', onclick: async () => {
            const csv = Rapor.eOkulCsv(Store.get());
            const r = await window.api.file.saveText(csv, 'eOkul-Ders-Programi', 'csv');
            if (r && r.ok) { bildir('e-Okul uyumlu CSV kaydedildi.', 'iyi'); window.api.shellShow(r.path); }
          }
        }, '🏛️ e-Okul CSV Aktar'),
        btn('📚 HER ŞEY Tek PDF', () => window.api.pdf.saveSingle(Rapor.hepsiPdf(), 'Ders-Programi-Tamami', true), 'yesil'))));

    /* --- Ek ders puantajı --- */
    puantajKarti(kap, sar);

    kap.appendChild(kart('Durum', el('div', {}, ilerleme, durum)));
  };

  /* ---------------- Ek ders puantajı ---------------- */
  let puantajSecenek = { nobetSaati: 3, hazirlikDahil: true, hafta: 4 };

  function puantajKarti(kap, sar) {
    const s = Store.get();
    const p = Store.puantaj(s, puantajSecenek);
    const ozet = el('div', { class: 'ipucu', style: { marginTop: '6px' } });
    const yaz = () => {
      const q = Store.puantaj(Store.get(), puantajSecenek);
      ozet.textContent = 'Tahmin. Gerçekleşen dersleri ayrıca doğrulayın. ' + q.satirlar.length + ' öğretmen · haftalık toplam ' + q.toplam.haftalikEk +
        ' saat ek ders · aylık ' + q.toplam.aylikEk + ' saat. ' +
        'Maaş karşılığı ders saatini her öğretmenin kartından ayrı ayrı girebilirsiniz.';
    };
    yaz();

    const ayarSatiri = el('div', { style: { display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '8px' } },
      alan('Nöbet karşılığı (saat/hafta)', girdi('number', puantajSecenek.nobetSaati,
        v => { puantajSecenek.nobetSaati = v == null ? 0 : v; yaz(); }, { min: 0, max: 10, style: 'width:90px' }), null, 'g1'),
      alan('Aylık katsayı (hafta)', girdi('number', puantajSecenek.hafta,
        v => { puantajSecenek.hafta = v || 4; yaz(); }, { min: 1, max: 5, style: 'width:90px' }), null, 'g1'),
      el('div', { style: { paddingBottom: '6px' } },
        UI.onayKutu('Hazırlık-planlama ek dersi dâhil', puantajSecenek.hazirlikDahil,
          v => { puantajSecenek.hazirlikDahil = v; yaz(); })));

    kap.appendChild(kart('💰 Tahmini Ek Ders Puantajı',
      el('div', {}, ayarSatiri,
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          el('button', { class: 'btn ana', onclick: () => sar(() =>
            window.api.pdf.saveSingle(Rapor.puantajPdf(puantajSecenek), 'Tahmini-Ek-Ders-Puantaji', true)) }, '📄 Puantaj PDF'),
          el('button', { class: 'btn', onclick: () =>
            window.api.print.html(Rapor.puantajPdf(puantajSecenek), true) }, '🖨️ Yazıcıya Gönder'),
          el('button', { class: 'btn', onclick: () => puantajOnizle() }, '👁️ Ekranda Gör'),
          el('button', { class: 'btn', onclick: () => puantajCsv() }, '📤 CSV Olarak Kaydet')),
        ozet)));
  }

  function puantajOnizle() {
    const q = Store.puantaj(Store.get(), puantajSecenek);
    const satirlar = q.satirlar.map((r, i) => el('tr', {},
      el('td', { class: 'orta' }, String(i + 1)), el('td', {}, r.ad), el('td', {}, r.brans),
      el('td', { class: 'orta' }, String(r.yuk)), el('td', { class: 'orta' }, String(r.aylikKarsiligi)),
      el('td', { class: 'orta' }, String(r.ders)), el('td', { class: 'orta' }, String(r.nobet || '—')),
      el('td', { class: 'orta' }, String(r.hazirlik || '—')),
      el('td', { class: 'orta' }, el('b', {}, String(r.haftalikEk))),
      el('td', { class: 'orta' }, el('b', {}, String(r.aylikEk)))));
    satirlar.push(el('tr', { style: { background: '#f1f5f9', fontWeight: '700' } },
      el('td', {}, ''), el('td', { colspan: '2' }, 'TOPLAM'),
      el('td', { class: 'orta' }, String(q.toplam.yuk)), el('td', { class: 'orta' }, String(q.toplam.aylikKarsiligi)),
      el('td', { class: 'orta' }, String(q.toplam.ders)), el('td', { class: 'orta' }, String(q.toplam.nobet)),
      el('td', { class: 'orta' }, String(q.toplam.hazirlik)),
      el('td', { class: 'orta' }, String(q.toplam.haftalikEk)), el('td', { class: 'orta' }, String(q.toplam.aylikEk))));
    UI.modal('Tahmini Ek Ders Puantajı — Önizleme',
      UI.tablo([{ ad: '#', genislik: '36px', sinif: 'orta' }, 'Adı Soyadı', 'Branş',
        { ad: 'Ders', sinif: 'orta', genislik: '58px' }, { ad: 'Maaş Krş.', sinif: 'orta', genislik: '70px' },
        { ad: 'Ek Ders', sinif: 'orta', genislik: '62px' }, { ad: 'Nöbet', sinif: 'orta', genislik: '56px' },
        { ad: 'Hazırlık', sinif: 'orta', genislik: '66px' },
        { ad: 'Haftalık', sinif: 'orta', genislik: '66px' }, { ad: 'Aylık', sinif: 'orta', genislik: '60px' }],
        satirlar), [{ text: 'Kapat' }], '940px');
  }

  async function puantajCsv() {
    const q = Store.puantaj(Store.get(), puantajSecenek);
    const rows = [['Tahmini ek ders. Gerçekleşen dersler ayrıca doğrulanmalıdır.'], ['Sıra', 'Adı Soyadı', 'Branş', 'Haftalık Ders', 'Maaş Karşılığı', 'Ek Ders',
      'Nöbet', 'Hazırlık-Planlama', 'Haftalık Toplam', 'Aylık Toplam']];
    q.satirlar.forEach((r, i) => rows.push([i + 1, r.ad, r.brans, r.yuk, r.aylikKarsiligi,
      r.ders, r.nobet, r.hazirlik, r.haftalikEk, r.aylikEk]));
    rows.push(['', 'TOPLAM', '', q.toplam.yuk, q.toplam.aylikKarsiligi, q.toplam.ders,
      q.toplam.nobet, q.toplam.hazirlik, q.toplam.haftalikEk, q.toplam.aylikEk]);
    const r = await window.api.file.saveText(Store.csvUret(rows), 'Tahmini-Ek-Ders-Puantaji', 'csv');
    if (r && r.ok) bildir('CSV kaydedildi.', 'iyi');
    else if (r && !r.canceled) bildir(r.error || 'Kaydedilemedi', 'hata');
  }

  function seciliOgretmen(sar) {
    const s = Store.get();
    const sec = {};
    const kutu = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px 16px' } },
      s.ogretmenler.map(o => onayKutu(o.ad, false, v => { sec[o.id] = v; })));
    modal('Öğretmen Seç', el('div', {},
      el('div', { style: { marginBottom: '8px' } },
        el('button', {
          class: 'btn kucuk', onclick: (e) => {
            const cbs = kutu.querySelectorAll('input');
            const hepsi = Array.from(cbs).every(c => c.checked);
            cbs.forEach(c => { c.checked = !hepsi; c.dispatchEvent(new Event('change')); });
          }
        }, 'Tümünü seç / kaldır')),
      kutu), [
      { text: 'Vazgeç' },
      {
        text: 'Tek PDF Olarak Al', sinif: 'ana', onclick: () => {
          const idler = Object.keys(sec).filter(k => sec[k]);
          if (!idler.length) return bildir('Öğretmen seçilmedi.', 'hata');
          sar(() => window.api.pdf.saveSingle(Rapor.topluOgretmenPdf(idler), 'Secili-Ogretmenler', true));
        }
      },
    ], '700px');
  }

  /* ============================ WHATSAPP ============================ */
  let waLog = null;
  let waSonuc = [];

  V.whatsapp = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.whatsapp);

    if (!global.Yayin?.izin()) {
      kap.appendChild(el('div', {class:'uyari dikkat'}, 'Dağıtım için programı doğrulayın ve onaylayın. ',
        el('button',{class:'btn',onclick:()=>global.App.goster('yayin')}, 'Kontrol ve Onay')));
      return;
    }
    if (!s.program) {
      kap.appendChild(el('div', { class: 'uyari dikkat' }, 'Önce program oluşturmalısınız.'));
      return;
    }

    /* --- Oturum --- */
    const durumEtiket = el('span', { class: 'etiket gri' }, 'Durum bilinmiyor');
    const durumGuncelle = async () => {
      const st = await window.api.wa.status();
      durumEtiket.className = 'etiket ' + (st.loggedIn ? 'yesil' : (st.open ? 'sari' : 'gri'));
      durumEtiket.textContent = st.loggedIn ? 'Oturum açık ✓' : (st.open ? 'Pencere açık — QR bekleniyor' : 'Kapalı');
    };
    durumGuncelle();

    kap.appendChild(kart('1) WhatsApp Oturumu', el('div', {},
      el('div', { class: 'uyari bilgi', html:
        '<b>Nasıl çalışır?</b> "WhatsApp Web\'i Aç" düğmesine basın, açılan pencerede telefonunuzdan QR kodu okutun. ' +
        'Oturum bilgisayarınızda saklanır, bir daha okutmanız gerekmez. Gönderim sizin numaranızdan yapılır.' }),
      el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
        el('button', {
          class: 'btn ana', onclick: async () => {
            await window.api.wa.open();
            setTimeout(durumGuncelle, 2500);
          }
        }, '💬 WhatsApp Web\'i Aç'),
        el('button', { class: 'btn', onclick: durumGuncelle }, '🔄 Durumu Yenile'),
        el('button', {
          class: 'btn kirmizi', onclick: () => onay('WhatsApp oturumu kapatılacak ve QR kodu yeniden okutmanız gerekecek. Onaylıyor musunuz?',
            async () => { await window.api.wa.logout(); durumGuncelle(); })
        }, 'Oturumu Kapat'),
        durumEtiket))));

    /* --- Mesaj şablonu --- */
    const sablonAlan = el('textarea', { rows: 7 });
    sablonAlan.value = s.wa.sablon;
    sablonAlan.addEventListener('change', () => Store.guncelle(d => { d.wa.sablon = sablonAlan.value; }));

    const onizleme = el('div', {
      style: {
        background: '#dcf8c6', padding: '10px 12px', borderRadius: '8px', whiteSpace: 'pre-wrap',
        fontSize: '13px', minHeight: '80px', border: '1px solid #bbf7d0',
      }
    });
    const onizlemeGuncelle = () => {
      const o = Store.get().ogretmenler[0];
      onizleme.textContent = o ? mesajUret(sablonAlan.value, o) : '(öğretmen yok)';
    };
    sablonAlan.addEventListener('input', onizlemeGuncelle);
    onizlemeGuncelle();

    kap.appendChild(kart('2) Mesaj Şablonu', el('div', { class: 'satir' },
      el('div', { class: 'g2' },
        alan('Gönderilecek mesaj', sablonAlan,
          'Kullanabileceğiniz alanlar: {ad} {brans} {okul} {yil} {donem} {nobet} {nobetyeri} {saat} {tarih}'),
        el('div', { class: 'satir' },
          alan('Mesajlar arası bekleme (sn)',
            girdi('number', Math.round(s.wa.delayMs / 1000), v => Store.guncelle(d => { d.wa.delayMs = (v || 7) * 1000; }), { min: 3, max: 120 }),
            'Çok hızlı gönderim WhatsApp tarafından engellenmeye yol açabilir. 6-10 sn önerilir.', 'g1'),
          alan('Ülke kodu', girdi('text', s.wa.countryCode, v => Store.guncelle(d => { d.wa.countryCode = v || '90'; })), null, 'g1'),
          alan('PDF eki',
            el('div', { style: { paddingTop: '5px' } },
              onayKutu('Ders programı PDF olarak eklensin', s.wa.dosyaGonder !== false,
                v => Store.guncelle(d => { d.wa.dosyaGonder = v; }))), null, 'g1'))),
      el('div', { class: 'g1' }, alan('Önizleme', onizleme)))));

    /* --- Alıcılar --- */
    const secim2 = {};
    s.ogretmenler.forEach(o => { secim2[o.id] = !!(o.telefon && o.telefon.trim()); });

    const satirlar = s.ogretmenler.map((o, i) => {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = secim2[o.id];
      cb.addEventListener('change', () => { secim2[o.id] = cb.checked; });
      const gecerli = !!o.telefon;
      return el('tr', {},
        el('td', { class: 'orta' }, cb),
        el('td', {}, o.ad, el('small',{}, ' • '+(o.personelKod || o.id))),
        el('td', {}, o.brans || ''),
        el('td', {}, girdi('text', o.telefon || '', v => {
          Store.guncelle(st => { st.ogretmenler[i].telefon = v; });
          bildir('Telefon değişti. Gönderimden önce programı yeniden onaylayın.', 'hata');
        },
          { placeholder: '05XX XXX XX XX', style: 'width:150px' })),
        el('td', { class: 'orta' }, gecerli
          ? el('span', { class: 'etiket yesil' }, 'Girildi')
          : el('span', { class: 'etiket kirmizi' }, 'Telefon yok')),
        el('td', { class: 'sag' }, el('button', {
          class: 'btn kucuk', onclick: () => {
            modal('Mesaj Önizleme — ' + o.ad,
              el('div', { style: { background: '#dcf8c6', padding: '12px', borderRadius: '8px', whiteSpace: 'pre-wrap' } },
                mesajUret(Store.get().wa.sablon, o)), [{ text: 'Kapat' }], '520px');
          }
        }, 'Önizle')),
      );
    });

    const eksik = s.ogretmenler.filter(o => !(o.telefon && o.telefon.replace(/\D/g, '').length >= 10)).length;
    if (eksik) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        '<b>' + eksik + '</b> öğretmenin telefon numarası eksik. Numarası olmayanlara gönderim yapılamaz — ' +
        'aşağıdaki tablodan doğrudan girebilir veya Google Form / CSV ile toplu aktarabilirsiniz.' }));
    }

    kap.appendChild(kart('3) Alıcılar (' + s.ogretmenler.length + ' öğretmen)',
      tablo([{ ad: '', genislik: '36px', sinif: 'orta' }, 'Öğretmen', { ad: 'Branş', genislik: '150px' },
        { ad: 'Telefon', genislik: '170px' }, { ad: 'Durum', sinif: 'orta', genislik: '90px' },
        { ad: '', genislik: '80px' }], satirlar),
      [el('button', {
        class:'btn kucuk', onclick: e => {
          const degisen = new Set(global.Yayin.degisenler());
          const cbs = e.target.closest('.kart').querySelectorAll('tbody input[type=checkbox]');
          cbs.forEach((c,i) => { c.checked = degisen.has(s.ogretmenler[i].id); c.dispatchEvent(new Event('change')); });
          bildir(degisen.size + ' öğretmenin programı değişti.', 'iyi');
        }
      }, 'Yalnız değişenleri seç'), el('button', {
        class: 'btn kucuk', onclick: (e) => {
          const cbs = e.target.closest('.kart').querySelectorAll('tbody input[type=checkbox]');
          const hepsi = Array.from(cbs).every(c => c.checked);
          cbs.forEach(c => { c.checked = !hepsi; c.dispatchEvent(new Event('change')); });
        }
      }, 'Tümünü seç / kaldır')], true));

    /* --- Gönderim --- */
    waLog = el('div', { class: 'gunluk', style: { display: 'none' } });
    const ilerleme = el('div', { class: 'ilerleme', style: { display: 'none' } }, el('i'));
    const sonucKutu = el('div');

    const gonderBtn = el('button', { class: 'btn yesil' }, '📤 Seçilenlere Gönder');
    const durdurBtn = el('button', { class: 'btn kirmizi', disabled: true }, '⏹ Durdur');

    let iptal=false;
    durdurBtn.addEventListener('click', () => { iptal=true; window.api.wa.cancel(); });

    gonderBtn.addEventListener('click', async () => {
      if (!global.Yayin.izin()) return bildir('Programı yeniden onaylayın.', 'hata');
      const snapshot = JSON.stringify(Store.get());
      const st = JSON.parse(snapshot);
      const alicilar = st.ogretmenler.filter(o => secim2[o.id]);
      if (!alicilar.length) return bildir('Gönderilecek alıcı yok.', 'hata');
      const phones = await window.api.wa.phones(st.ogretmenler.map(o=>o.telefon), st.wa.countryCode);
      const byId = new Map(st.ogretmenler.map((o,i)=>[o.id, phones[i]]));
      const hatali = alicilar.filter(o=>!byId.get(o.id) || phones.filter(p=>p===byId.get(o.id)).length!==1);
      if (hatali.length) return bildir('Geçersiz veya ortak telefon. Gönderim durdu. '+hatali.map(o=>o.ad).join(', '),'hata',8000);
      const liste = alicilar.map(o=>UI.esc(o.ad+' • '+(o.personelKod||o.id)+' • ***'+byId.get(o.id).slice(-4))).join('<br>');
      const guncel = ()=>snapshot === JSON.stringify(Store.get()) && global.Yayin.izin();
      const waStat = await window.api.wa.status();
      if (!waStat.loggedIn) return bildir('Önce WhatsApp Web oturumunu açıp QR kodu okutun.', 'hata', 5000);

      onay('<b>' + alicilar.length + '</b> öğretmene ders programı gönderilecek.<br><br>' +
        UI.esc(st.meta.egitimYili + ' • ' + st.meta.donem + ' • Sürüm ' + st.yayin.no) +
        '<br>' + liste + '<br><br>Tahmini süre: <b>' + Math.ceil(alicilar.length * (st.wa.delayMs / 1000 + 8) / 60) + ' dakika</b>.<br>' +
        'Gönderim sırasında WhatsApp penceresini kapatmayın.', async () => {
        if (gonderBtn.disabled) return;
        iptal=false;
        if (!guncel()) return bildir('Veriler değişti. Gönderim durdu.', 'hata');
        gonderBtn.disabled = true; durdurBtn.disabled = false;
        waLog.style.display = 'block'; ilerleme.style.display = 'block';
        UI.temizle(waLog); UI.temizle(sonucKutu);
        const dosyaHarita = new Map();
        try {
          if (st.wa.dosyaGonder !== false) {
            yaz('PDF dosyaları hazırlanıyor...', 'info');
            const pdfSonuc = await window.api.pdf.toTemp(alicilar.map(o => ({
              key: o.id, name: temizAd(o.ad), html: Rapor.ogretmenPdf(o.id),
            })), true);
            if (!pdfSonuc.ok) throw Error(pdfSonuc.error || 'PDF hazırlanamadı.');
            pdfSonuc.files.forEach(f=>dosyaHarita.set(f.key, f.path));
            if (pdfSonuc.files.length!==alicilar.length ||
                new Set(dosyaHarita.values()).size!==alicilar.length ||
                alicilar.some(o=>!dosyaHarita.get(o.id))) throw Error('Alıcı ve PDF uyuşmuyor.');
          }
          if (iptal) throw Error('İptal edildi.');
          if (!guncel()) throw Error('Veriler değişti. Gönderim durdu.');
          const payload = {
            recipients: alicilar.map(o => ({
              key: o.id, name: o.ad, phone: o.telefon,
              message: mesajUret(st.wa.sablon, o),
              filePath: dosyaHarita.get(o.id),
            })),
            delayMs: st.wa.delayMs,
            countryCode: st.wa.countryCode,
            sendFile: st.wa.dosyaGonder !== false,
          };

          const r = await window.api.wa.send(payload);
          gonderBtn.disabled = false; durdurBtn.disabled = true;
          if (!r.ok) { yaz('HATA: ' + r.error, 'error'); return; }
          waSonuc = r.results;
          sonucKutu.appendChild(sonucTablosu(r));
        } catch(err) { yaz('Gönderim durdu. '+err.message, 'error'); }
        finally {
          gonderBtn.disabled=false;
          durdurBtn.disabled=true;
          if (dosyaHarita.size) await window.api.pdf.discard([...dosyaHarita.values()]);
        }
      }, 'Gönderim Onayı');
    });

    function yaz(t, sinif) {
      waLog.appendChild(el('div', { class: sinif || 'info', text: t }));
      waLog.scrollTop = waLog.scrollHeight;
    }

    const unsubWa = window.api.on('wa:progress', p => {
      if (!waLog) return;
      yaz(p.text, p.type);
      if (p.index && p.total) ilerleme.firstChild.style.width = Math.round(100 * p.index / p.total) + '%';
    });
    if (global.App && global.App.temizleEkle) global.App.temizleEkle(unsubWa);

    kap.appendChild(kart('4) Gönderim', el('div', {},
      el('div', { style: { display: 'flex', gap: '8px' } }, gonderBtn, durdurBtn),
      ilerleme, waLog, sonucKutu)));

    if (waSonuc.length) sonucKutu.appendChild(sonucTablosu({ results: waSonuc }));
  };

  function sonucTablosu(r) {
    const basarili = r.results.filter(x => x.ok).length;
    return el('div', { style: { marginTop: '12px' } },
      el('div', { class: 'uyari ' + (basarili === r.results.length ? 'iyi' : 'dikkat'), html:
        'Gönderilen: <b>' + basarili + '</b> / ' + r.results.length +
        (basarili < r.results.length ? ' — başarısız olanları tabloda görebilirsiniz.' : '') }),
      tablo(['#', 'Öğretmen', 'Telefon', 'Sonuç'],
        r.results.map(x => el('tr', {},
          el('td', {}, String(x.index)),
          el('td', {}, x.name),
          el('td', {}, x.phone || '—'),
          el('td', {}, x.ok ? el('span', { class: 'etiket yesil' }, 'Gönderildi')
            : el('span', { class: 'etiket kirmizi' }, x.error || 'Hata'))))));
  }

  function mesajUret(sablon, o) {
    const s = Store.get();
    const nobet = (s.nobet.atama || {})[o.id];
    const yer = nobet && nobet.yerId ? ((s.nobet.yerler || []).find(y => y.id === nobet.yerId) || {}).ad : '';
    const saat = s.dagitim.filter(a => a.ogretmenId === o.id).reduce((t, a) => t + (+a.haftalikSaat || 0), 0);
    return String(sablon || '')
      .replace(/\{ad\}/g, o.ad)
      .replace(/\{brans\}/g, o.brans || '')
      .replace(/\{okul\}/g, s.meta.okulAdi || '')
      .replace(/\{yil\}/g, s.meta.egitimYili || '')
      .replace(/\{donem\}/g, s.meta.donem || '')
      .replace(/\{nobet\}/g, nobet ? s.ayarlar.gunler[nobet.gun] : 'Yok')
      .replace(/\{nobetyeri\}/g, yer || '-')
      .replace(/\{saat\}/g, String(saat))
      .replace(/\{tarih\}/g, Rapor.bugun());
  }

  function temizAd(s) { return String(s).replace(/[\\/:*?"<>|]/g, '-').trim(); }

})(window);
