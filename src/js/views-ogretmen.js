'use strict';
/* Öğretmenler, kısıtlar, istekler, CSV içe aktarma */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  const TERCIH = [
    { deger: 'yok', ad: 'Farketmez' },
    { deger: 'sabah', ad: 'Sabahları dolu olsun (baştan doldur)' },
    { deger: 'ogleden_sonra', ad: 'İlk dersleri boş olsun (sondan doldur)' },
  ];

  const NOBET_SECIM = [
    { deger: 'manuel', ad: 'Elle seçilen gün' },
    { deger: 'enAzDersGunu', ad: 'En az dersi olan gün' },
    { deger: 'enCokDersGunu', ad: 'En çok dersi olan gün' },
    { deger: 'bosluklu', ad: 'Boşluğu olan gün' },
    { deger: 'otomatik', ad: 'Program dağıtsın (adil)' },
  ];

  /* ============================ ÖĞRETMENLER ============================ */
  V.ogretmenler = function (kap, filtre = "") {
    const s = Store.get();
    const G = s.ayarlar.gunler;
    const yenile = UI.yenileyici(kap, k => V.ogretmenler(k, filtre));
    const idari = s.ogretmenler.filter(o => o.rol === 'idareci').length;
    const yeni = idareci => personelEkleModal(idareci, () => {
      if (filtre) filtre = idareci ? 'idareci' : 'ogretmen';
      yenile();
    });

    const satirlar = s.ogretmenler.map((o, i) => {
      if (filtre && (o.rol || 'ogretmen') !== filtre) return null;
      const k = o.kisitlar;
      const yuk = Store.ogretmenYuku(o.id);
      const kisitOzet = [];
      if ((k.kapaliGunler || []).length) kisitOzet.push('Kapalı: ' + k.kapaliGunler.map(d => G[d].slice(0, 3)).join(','));
      if (typeof k.bosGunIstegi === 'number') kisitOzet.push('Boş gün: ' + G[k.bosGunIstegi].slice(0, 3) + (k.bosGunKesin === false ? ' (tercih)' : ''));
      if (k.tercih && k.tercih !== 'yok') kisitOzet.push(k.yogunluk==='ilk'?'İlk dersler dolu':k.yogunluk==='son'?'Son dersler dolu':k.tercih === 'sabah' ? 'Sabahçı' : 'İlk dersleri boş');
      if (k.yasalKoruma) kisitOzet.unshift('🛡️ ' + (k.yasalGerekce || 'Yasal koruma'));
      if ((k.kapaliSaatler || []).length) kisitOzet.push(k.kapaliSaatler.length + ' kapalı saat');
      if (k.maxGunlukSaat) kisitOzet.push('Gün max ' + k.maxGunlukSaat);

      return el('tr', {},
        el('td', {}, o.rol === 'idareci' && el('span', {class:'etiket mavi'}, o.gorev || 'İdareci'), ' ', el('small', {}, o.id + (o.personelKod ? ' • ' + o.personelKod : '')), girdi('text', o.ad, v => Store.guncelle(st => { st.ogretmenler[i].ad = v; }), { style: 'font-weight:600', 'data-personel': o.id })),
        el('td', {}, girdi('text', o.brans || '', v => Store.guncelle(st => { st.ogretmenler[i].brans = v; }))),
        el('td', {}, girdi('text', o.telefon || '', v => Store.guncelle(st => { st.ogretmenler[i].telefon = v; }), { placeholder: '05XX XXX XX XX' })),
        el('td', { class: 'orta' }, el('b', {}, String(yuk))),
        el('td', {}, kisitOzet.length
          ? el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
              kisitOzet.map(t => el('span', { class: 'etiket gri' }, t)))
          : el('span', { style: { color: 'var(--muted)' } }, '—')),
        el('td', { class: 'orta' }, o.nobetTutmaz
          ? el('span', { class: 'etiket kirmizi' }, 'Tutmaz')
          : el('span', { class: 'etiket mavi' }, typeof o.nobetGunu === 'number' ? G[o.nobetGunu] : (nobetSecimAdi(o.nobetGunSecimi) || 'Atanmadı'))),
        el('td', { class: 'orta' }, String(o.oncelik || 3)),
        el('td', { class: 'sag' },
          el('button', { class: 'btn kucuk', onclick: () => kisitDuzenle(o.id, yenile) }, 'Görev / Kısıtlar'),
          ' ',
          el('button', {
            class: 'btn kirmizi kucuk', onclick: () => {
              if (s.program && yuk > 0 && typeof V.kadroDegisiklikModal === 'function') {
                modal('⚠️ ' + o.ad + ' — Kurulu Programda ' + yuk + ' Saat Dersi Var',
                  el('div', { style: { lineHeight: '1.6', fontSize: '13.5px' } },
                    el('p', {}, 'Bu öğretmeni doğrudan silerseniz tüm okulun kurulu programı sıfırlanır.'),
                    el('p', {}, 'Bunun yerine programı bozmadan derslerini yeni gelen öğretmene devredebilir veya zümrelere dağıtabilirsiniz:')), [
                    { text: 'Vazgeç' },
                    { text: '🔄 Gelen Öğretmene Devret', sinif: 'ana', onclick: () => V.kadroDegisiklikModal('devir', o.id, yenile) },
                    { text: '🤝 Zümrelere Dağıt & Çıkar', onclick: () => V.kadroDegisiklikModal('ayrilanDagit', o.id, yenile) },
                    {
                      text: 'Yine de Sil (Program Sıfırlanır)', sinif: 'kirmizi', onclick: () => {
                        Store.guncelle(st => {
                          st.ogretmenler.splice(i, 1);
                          st.dagitim = st.dagitim.filter(a => a.ogretmenId !== o.id);
                          st.siniflar.forEach(c => { if (c.rehberOgretmenId === o.id) c.rehberOgretmenId = null; });
                          delete st.nobet.atama[o.id];
                          st.program = null; st.kilitler = [];
                        });
                        yenile();
                      }
                    },
                  ], '620px');
                return;
              }
              onay('<b>' + UI.esc(o.ad) + '</b> silinsin mi? Bu öğretmene ait dağıtım, mevcut program ve kilitler kaldırılacak.', () => {
                Store.guncelle(st => {
                  st.ogretmenler.splice(i, 1);
                  st.dagitim = st.dagitim.filter(a => a.ogretmenId !== o.id);
                  st.siniflar.forEach(c => { if (c.rehberOgretmenId === o.id) c.rehberOgretmenId = null; });
                  delete st.nobet.atama[o.id];
                  st.program = null; st.kilitler = [];
                });
                yenile();
              });
            }
          }, 'Sil')),
      );
    }).filter(Boolean);

    kap.appendChild(alan('Kadro filtresi', secim([
      {deger:'', ad:'Tüm kadro (' + s.ogretmenler.length + ')'},
      {deger:'ogretmen', ad:'Öğretmenler (' + (s.ogretmenler.length-idari) + ')'},
      {deger:'idareci', ad:'İdareciler (' + idari + ')'}
    ], filtre, v => { filtre = v; yenile(); }), 'Görev / Kısıtlar bölümünden personel görevini seçin. İdarecilere 15 saat hedefi uygulanmaz.'));
    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      '<b>Öncelik</b> sütunu, program sıkıştığında kimin isteğinden önce feragat edileceğini belirler ' +
      '(1 = en önce feda edilir, 5 = en son). Telefon alanı yalnızca WhatsApp gönderimi için gereklidir.' }));

    kap.appendChild(kart('Kadro (' + satirlar.length + ')',
      satirlar.length
        ? tablo(['Ad Soyad', { ad: 'Branş', genislik: '150px' }, { ad: 'Telefon', genislik: '140px' },
            { ad: 'Ders', sinif: 'orta', genislik: '55px' }, 'Kısıtlar / İstekler',
            { ad: 'Nöbet', sinif: 'orta', genislik: '110px' }, { ad: 'Öncelik', sinif: 'orta', genislik: '62px' },
            { ad: '', genislik: '150px' }], satirlar)
        : bosDurum(filtre ? 'Bu görevde kayıt yok.' : 'Henüz öğretmen eklenmedi. CSV ile toplu aktarabilir veya tek tek ekleyebilirsiniz.'),
      [el('button', { class: 'btn ana', onclick: () => V.kadroDegisiklikModal && V.kadroDegisiklikModal('devir', null, yenile) }, '🔄 Dönem İçi Devir / Yeni Gelen'),
       el('button', { class: 'btn', onclick: () => kulupRehberlikModal(yenile) }, '🎭 Sınıf Rehberliği & Kulüpler'),
       el('button', { class: 'btn', onclick: () => csvIceAktar(yenile) }, '📥 CSV / Google Form Aktar'),
       el('button', { class: 'btn', onclick: () => topluOgretmenEkle(yenile) }, '⚡ Toplu Ad Gir'),
       el('button', {class:'btn', onclick: () => yeni(true)}, '+ İdareci Ekle'),
       el('button', {class:'btn ana', onclick: () => yeni(false)}, '+ Öğretmen Ekle')], true));
  };

  const HAZIR_KULUPLER = [
    '',
    'Kültür ve Edebiyat Kulübü',
    'Bilişim ve İnternet Kulübü',
    'Spor ve Satranç Kulübü',
    'Çevre Koruma Kulübü',
    'Sosyal Yardımlaşma ve Kızılay Kulübü',
    'Sivil Savunma Kulübü',
    'Gezi ve Tanıtım Kulübü',
    'Bilim, Fen ve Teknoloji Kulübü',
    'Kütüphanecilik Kulübü',
    'İzcilik Kulübü',
    'Müzik ve Sanat Kulübü',
    'Proje ve Değerler Kulübü',
    'Sağlık, Temizlik ve Beslenme Kulübü',
  ];

  function kulupRehberlikModal(yenile) {
    const kaps = el('div');
    const ciz = () => {
      UI.temizle(kaps);
      const s = Store.get();
      const rehMap = new Map();
      (s.siniflar || []).forEach(c => { if (c.rehberOgretmenId) rehMap.set(c.rehberOgretmenId, c.id); });
      const sinifSec = [{ deger: '', ad: '— Yok —' }, ...(s.siniflar || []).map(c => ({ deger: c.id, ad: c.ad }))];
      const datalistId = 'kulupOneriListesi';
      const dl = el('datalist', { id: datalistId }, HAZIR_KULUPLER.filter(Boolean).map(k => el('option', { value: k })));

      const rows = (s.ogretmenler || []).map(o => {
        const mevcutSinifId = rehMap.get(o.id) || '';
        return el('tr', {},
          el('td', {}, el('b', {}, o.ad)),
          el('td', {}, o.brans || '—'),
          el('td', {}, secim(sinifSec, mevcutSinifId, v => {
            Store.guncelle(st => {
              (st.siniflar || []).forEach(c => { if (c.rehberOgretmenId === o.id) c.rehberOgretmenId = null; });
              if (v) {
                const hedef = (st.siniflar || []).find(c => c.id === v);
                if (hedef) {
                  hedef.rehberOgretmenId = o.id;
                  if (Store.rehberOgretmenEsitle) Store.rehberOgretmenEsitle(st, hedef.id, true);
                }
              }
            });
            ciz();
          })),
          el('td', {}, girdi('text', o.kulup || '', v => {
            Store.guncelle(st => {
              const target = st.ogretmenler.find(x => x.id === o.id);
              if (target) target.kulup = v.trim();
            });
          }, { list: datalistId, placeholder: 'Kulüp seçin veya yazın...' })));
      });

      const ustBar = el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px', alignItems: 'center' } },
        el('span', { class: 'etiket yesil' }, 'Sınıf Rehberi: ' + rehMap.size + ' / ' + (s.siniflar || []).length + ' sınıf'),
        el('span', { class: 'etiket mavi' }, 'Kulüp Danışmanı: ' + (s.ogretmenler || []).filter(o => (o.kulup || '').trim()).length + ' öğretmen'),
        el('button', {
          class: 'btn kucuk', style: { marginLeft: 'auto' },
          onclick: () => {
            const html = Rapor.sinifRehberlikListesiPdf();
            if (window.api?.print?.html) window.api.print.html(html, true);
          },
        }, '🖨️ Sınıf Rehberliği Listesi'),
        el('button', {
          class: 'btn kucuk',
          onclick: () => {
            const html = Rapor.ogrenciKulubuListesiPdf();
            if (window.api?.print?.html) window.api.print.html(html, true);
          },
        }, '🖨️ Öğrenci Kulübü Listesi'));

      kaps.appendChild(dl);
      kaps.appendChild(ustBar);
      kaps.appendChild(el('div', { style: { maxHeight: '58vh', overflowY: 'auto' } },
        tablo(['Öğretmen', { ad: 'Branş', genislik: '140px' }, { ad: 'Sınıf Rehberliği', genislik: '150px' }, 'Öğrenci Kulübü'], rows)));
    };
    ciz();
    modal('🎭 Sınıf Rehberliği & Öğrenci Kulübü Yönetimi', kaps, [
      { text: 'Kapat', sinif: 'ana', onclick: () => { if (yenile) yenile(); } },
    ], '900px');
  }

  function nobetSecimAdi(v) {
    const x = NOBET_SECIM.find(n => n.deger === v);
    return x ? x.ad : null;
  }

  function personelEkleModal(idareciVarsayilan, yenile) {
    const s = Store.get();
    const G = s.ayarlar.gunler || [];
    const branslar = Array.from(new Set(
      (s.ogretmenler || []).map(o => (o.brans || '').trim()).filter(Boolean)
        .concat((s.dersler || []).map(d => (d.brans || d.ad || '').trim()).filter(Boolean))
    )).sort((a, b) => a.localeCompare(b, 'tr'));

    const form = {
      ad: '',
      brans: '',
      telefon: '',
      gorev: idareciVarsayilan ? (Store.IDARI_GOREVLER[2] || 'Müdür Yardımcısı') : '',
      bosGun: '',
      saatTercihi: 'yok',
      nobetTutmaz: !!idareciVarsayilan,
      kulup: '',
      rehberSinifId: '',
    };

    const bransDlId = 'yeniPersonelBransListesi';
    const kulupDlId = 'yeniPersonelKulupListesi';
    const bosSiniflar = (s.siniflar || []).filter(c => !c.rehberOgretmenId);
    const adGirdi = girdi('text', form.ad, v => { form.ad = v; }, { placeholder: 'Örn. Ayşe Demir' });
    const bransGirdi = girdi('text', form.brans, v => { form.brans = v; }, { list: bransDlId, placeholder: 'Örn. Matematik' });
    const telGirdi = girdi('text', form.telefon, v => { form.telefon = v; }, { placeholder: '05XX XXX XX XX' });
    const kulupGirdi = girdi('text', form.kulup, v => { form.kulup = v; }, { list: kulupDlId, placeholder: 'İsteğe bağlı' });

    const govde = el('div', {},
      el('datalist', { id: bransDlId }, branslar.map(b => el('option', { value: b }))),
      el('datalist', { id: kulupDlId }, HAZIR_KULUPLER.filter(Boolean).map(k => el('option', { value: k }))),
      el('div', { class: 'form-grid-2' },
        alan('Ad Soyad *', adGirdi),
        alan('Branş', bransGirdi),
        alan('Görev / Rol', secim([{ deger: '', ad: 'Öğretmen' }, ...Store.IDARI_GOREVLER.map(ad => ({ deger: ad, ad }))],
          form.gorev, v => { form.gorev = v; })),
        alan('Telefon (WhatsApp için isteğe bağlı)', telGirdi),
        alan('Boş Gün İsteği (isteğe bağlı)', secim([{ deger: '', ad: '— İstemiyor —' }, ...G.map((g, i) => ({ deger: String(i), ad: g }))],
          form.bosGun, v => { form.bosGun = v; })),
        alan('Ders Saati Tercihi', secim([...TERCIH, { deger: 'ilk', ad: 'İlk dersler dolu (1. ders)' }, { deger: 'son', ad: 'Son dersler dolu' }],
          form.saatTercihi, v => { form.saatTercihi = v; })),
        alan('Sınıf Rehberliği (isteğe bağlı)', secim([{ deger: '', ad: '— Yok —' }, ...bosSiniflar.map(c => ({ deger: c.id, ad: c.ad }))],
          form.rehberSinifId, v => { form.rehberSinifId = v; })),
        alan('Öğrenci Kulübü (isteğe bağlı)', kulupGirdi),
      ),
      el('div', { style: { marginTop: '4px' } },
        onayKutu('Bu personel nöbet tutmaz (muaf / idareci)', form.nobetTutmaz, v => { form.nobetTutmaz = v; })),
    );

    const kaydet = (tekrarAc) => {
      const ad = String(adGirdi.value || form.ad || '').trim();
      if (!ad) {
        bildir('Ad Soyad alanı boş bırakılamaz.', 'hata');
        adGirdi.focus();
        return false;
      }
      const yeniId = Store.uid('ogr');
      const yogunluk = ['ilk', 'son'].includes(form.saatTercihi) ? form.saatTercihi : null;
      const tercih = form.saatTercihi === 'ilk' ? 'sabah' : form.saatTercihi === 'son' ? 'ogleden_sonra' : (form.saatTercihi || 'yok');
      Store.guncelle(st => {
        st.ogretmenler.push({
          id: yeniId,
          rol: form.gorev ? 'idareci' : 'ogretmen',
          gorev: form.gorev || '',
          ad,
          brans: String(bransGirdi.value || form.brans || '').trim(),
          telefon: String(telGirdi.value || form.telefon || '').trim(),
          kulup: String(kulupGirdi.value || form.kulup || '').trim(),
          nobetTutmaz: !!form.nobetTutmaz,
          nobetGunSecimi: 'otomatik',
          nobetGunu: null,
          nobetYeriId: null,
          oncelik: 3,
          kisitlar: {
            kapaliGunler: [],
            kapaliSaatler: [],
            tercih,
            yogunluk,
            bosGunIstegi: form.bosGun === '' ? null : Number(form.bosGun),
            bosGunKesin: true,
            maxGunlukSaat: null,
            yasalKoruma: false,
            yasalGerekce: '',
            sutIzni: null,
          },
        });
        if (form.rehberSinifId) {
          const c = (st.siniflar || []).find(x => x.id === form.rehberSinifId);
          if (c) {
            c.rehberOgretmenId = yeniId;
            if (Store.rehberOgretmenEsitle) Store.rehberOgretmenEsitle(st, c.id, true);
          }
        }
      });
      bildir(ad + ' kadroya eklendi.', 'iyi');
      if (yenile) yenile();
      if (tekrarAc) {
        setTimeout(() => personelEkleModal(idareciVarsayilan, yenile), 0);
      }
      return true;
    };

    modal(idareciVarsayilan ? '➕ Yeni İdareci Ekle' : '➕ Yeni Öğretmen Ekle', govde, [
      { text: 'Vazgeç' },
      { text: 'Kaydet ve Yeni Ekle', onclick: () => kaydet(true) },
      { text: 'Kaydet', sinif: 'ana', onclick: () => kaydet(false) },
    ], '680px');
    setTimeout(() => adGirdi.focus(), 30);
  }

  function topluOgretmenEkle(yenile) {
    const ta = el('textarea', { rows: 12, placeholder: 'Ahmet Yılmaz;Matematik;05321112233\nAyşe Demir;Türkçe\nMehmet Kaya;Fizik' });
    const g = el('div', {}, alan('Her satıra bir öğretmen', ta,
      'Biçim: Ad Soyad;Branş;Telefon  — branş ve telefon isteğe bağlıdır.'));
    modal('Toplu Öğretmen Ekle', g, [
      { text: 'Vazgeç' },
      {
        text: 'Ekle', sinif: 'ana', onclick: () => {
          const satirlar = ta.value.split('\n').map(x => x.trim()).filter(Boolean);
          let n = 0;
          Store.guncelle(st => {
            satirlar.forEach(sat => {
              const p = sat.split(/[;\t]/).map(x => x.trim());
              if (!p[0]) return;
              if (st.ogretmenler.some(o => o.ad.toLowerCase() === p[0].toLowerCase())) return;
              st.ogretmenler.push({
                id: Store.uid('ogr'), rol:'ogretmen', gorev:'', ad: p[0], brans: p[1] || '', telefon: p[2] || '',
                nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null, nobetYeriId: null, oncelik: 3,
                kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok', bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null },
              });
              n++;
            });
          });
          bildir(n + ' öğretmen eklendi.', 'iyi');
          yenile();
        }
      },
    ], '600px');
  }

  /* ============================ KISIT DÜZENLEME ============================ */
  function kisitDuzenle(ogretmenId, yenile) {
    const s = Store.get();
    const o = Store.ogretmen(ogretmenId);
    if (!o) return;
    const G = s.ayarlar.gunler;
    const maxH = s.ayarlar.ogretimSekli === 'ikili'
      ? Math.max(s.ayarlar.ikili.sabahDers, s.ayarlar.ikili.ogleDers)
      : s.ayarlar.maxGunlukSaat;

    const yerel = JSON.parse(JSON.stringify(o.kisitlar));
    let gorev = o.rol === 'idareci' ? (o.gorev || 'İdareci') : '';
    let nobetTutmaz = !!o.nobetTutmaz;
    let nobetGunSecimi = o.nobetGunSecimi || 'otomatik';
    let nobetGunu = o.nobetGunu;
    let oncelik = o.oncelik || 3;

    /* Kapalı saat ızgarası */
    const cetvel = Store.saatCetveli('sabah', s);
    const izgara = el('table', { class: 'kisitIzgara' });
    const thead = el('tr', {}, el('th', {}, ''));
    for (let h = 0; h < maxH; h++) {
      const z = cetvel[h];
      thead.appendChild(el('th', { title: z ? (z.bas + '–' + z.bit) : '' }, (h + 1) + '.'));
    }
    izgara.appendChild(thead);
    const hucreler = [];
    G.forEach((gun, d) => {
      const tr = el('tr', {}, el('th', {}, gun));
      for (let h = 0; h < maxH; h++) {
        const z = cetvel[h];
        const kapali = (yerel.kapaliSaatler || []).some(k => k[0] === d && k[1] === h);
        const td = el('td', { class: kapali ? 'kapali' : 'acik', title: gun + ' ' + (h + 1) + '. ders' + (z ? ' (' + z.bas + '–' + z.bit + ')' : '') });
        td.addEventListener('click', () => {
          const idx = yerel.kapaliSaatler.findIndex(k => k[0] === d && k[1] === h);
          if (idx >= 0) { yerel.kapaliSaatler.splice(idx, 1); td.className = 'acik'; }
          else { yerel.kapaliSaatler.push([d, h]); td.className = 'kapali'; }
        });
        hucreler.push(td);
        tr.appendChild(td);
      }
      izgara.appendChild(tr);
    });

    const YASAL_GEREKCELER = [
      { deger: '', ad: '— gerekçe seçin —' },
      { deger: 'Engelli öğretmen', ad: 'Engelli öğretmen (MEB Md. 12)' },
      { deger: 'Engelli yakını', ad: 'Engelli yakını bakım hakkı (MEB Md. 12)' },
      { deger: 'Süt izni', ad: 'Süt izni (657 SK Md. 104)' },
      { deger: 'Başka okul / BTR', ad: 'Başka okul / BTR görevlendirmesi' },
      { deger: 'Koordinatörlük', ad: 'İşletme koordinatörlüğü / İBE' },
      { deger: 'Yüksek lisans / Doktora', ad: 'Yüksek lisans / Doktora izni' },
      { deger: 'Diğer resmi mazeret', ad: 'Diğer resmi mazeret' },
    ];

    let kisaAdet = Math.min(2, maxH);
    const izgarayiYenile = () => {
      hucreler.forEach((td, i) => {
        const d = Math.floor(i / maxH), h = i % maxH;
        td.className = yerel.kapaliSaatler.some(k => k[0] === d && k[1] === h) ? 'kapali' : 'acik';
      });
    };
    const aralikKapat = (bas, bit) => {
      G.forEach((g, d) => {
        for (let h = Math.max(0, bas); h < Math.min(maxH, bit); h++) {
          if (!yerel.kapaliSaatler.some(k => k[0] === d && k[1] === h)) yerel.kapaliSaatler.push([d, h]);
        }
      });
      izgarayiYenile();
    };

    /* ---- 657 DMK Md. 104/D Gerçek Dakika Bazlı Süt İzni Hesaplayıcı ---- */
    const siSt = Object.assign({
      aktif: false,
      donem: 'ilk6ay',      // 'ilk6ay' (180 dk) | 'ikinci6ay' (90 dk) | 'ozel'
      sureDk: 180,
      kullanim: 'sabah',    // 'sabah' | 'son' | 'bolunmus' | 'ozelSaat'
      sabahDk: 90,
      sonDk: 90,
      basSaat: cetvel[0]?.bas || '08:30',
      bitSaat: '11:30',
      nobetMuaf: true,
      sonUygulanan: [],
    }, yerel.sutIzni || {});

    let yasalCbEl = null, yasalSelEl = null, nobetCbEl = null;
    const altFormSenkronize = () => {
      if (yasalCbEl) yasalCbEl.checked = !!yerel.yasalKoruma;
      if (yasalSelEl) {
        const g = yerel.yasalGerekce || '';
        yasalSelEl.value = g.startsWith('Süt izni') ? 'Süt izni' : (YASAL_GEREKCELER.some(x => x.deger === g) ? g : (g ? 'Diğer resmi mazeret' : ''));
      }
      if (nobetCbEl) nobetCbEl.checked = !!nobetTutmaz;
    };

    const sutIzniUygula = (bildirimGoster) => {
      const eskiSet = new Set((siSt.sonUygulanan || []).map(([d, h]) => d + ':' + h));
      yerel.kapaliSaatler = (yerel.kapaliSaatler || []).filter(([d, h]) => !eskiSet.has(d + ':' + h));
      if (!siSt.aktif) {
        siSt.sonUygulanan = [];
        yerel.sutIzni = null;
        if (String(yerel.yasalGerekce || '').startsWith('Süt izni')) {
          yerel.yasalGerekce = '';
          yerel.yasalKoruma = false;
        }
        izgarayiYenile();
        altFormSenkronize();
        return;
      }
      const hesap = Store.sutIzniSaatleri(siSt, 'sabah', s);
      hesap.kapaliSaatler.forEach(([d, h]) => {
        if (!yerel.kapaliSaatler.some(k => k[0] === d && k[1] === h)) yerel.kapaliSaatler.push([d, h]);
      });
      siSt.sonUygulanan = hesap.kapaliSaatler;
      yerel.sutIzni = JSON.parse(JSON.stringify(siSt));
      yerel.yasalKoruma = true;
      yerel.yasalGerekce = hesap.gerekce;
      if (siSt.nobetMuaf) nobetTutmaz = true;
      izgarayiYenile();
      altFormSenkronize();
      if (bildirimGoster) {
        bildir('🍼 ' + hesap.gerekce + ' → ' + hesap.kapaliDersEtiket + ' kapatıldı (Katman 1 Yasal Koruma).', 'iyi', 5000);
      }
    };

    const sutKutu = el('div', { style: { background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px' } });
    const cizSutKutu = () => {
      UI.temizle(sutKutu);
      const hesap = Store.sutIzniSaatleri(siSt, 'sabah', s);
      sutKutu.appendChild(el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' } },
        el('div', { style: { fontWeight: '700', fontSize: '13px', color: '#1e3a8a' } }, '🍼 Süt İzni (657 DMK Md. 104/D — Gerçek Dakika Hesabı)'),
        secim([
          { deger: 'yok', ad: 'Süt izni yok' },
          { deger: 'ilk6ay', ad: 'İlk 6 Ay — Günde 3 saat (180 dk)' },
          { deger: 'ikinci6ay', ad: 'Sonraki 6 Ay — Günde 1,5 saat (90 dk)' },
          { deger: 'ozel', ad: 'Özel süre / saat aralığı' },
        ], siSt.aktif ? siSt.donem : 'yok', v => {
          if (v === 'yok') {
            siSt.aktif = false;
            sutIzniUygula(false);
          } else {
            siSt.aktif = true;
            siSt.donem = v;
            siSt.sureDk = v === 'ikinci6ay' ? 90 : (v === 'ilk6ay' ? 180 : (siSt.sureDk || 180));
            siSt.sabahDk = Math.round(siSt.sureDk / 2);
            siSt.sonDk = siSt.sureDk - siSt.sabahDk;
            sutIzniUygula(true);
          }
          cizSutKutu();
        }, { style: 'min-width:250px' })));

      if (!siSt.aktif) {
        sutKutu.appendChild(el('div', { class: 'ipucu', style: { marginTop: '4px' } },
          'Annelik izninden dönen öğretmen için dönem seçin: okulun gerçek zil saatlerine (ve özel teneffüslere) göre 180 dk veya 90 dk’ya denk gelen tüm dersler otomatik kapanır ve Katman 1 Yasal Koruma altına alınır.'));
        return;
      }

      const kullanimSec = [
        { deger: 'sabah', ad: '🌅 Gün başından (sabah geç gelme)' },
        { deger: 'son', ad: '🌇 Gün sonundan (erken çıkma)' },
        { deger: 'bolunmus', ad: '⚖️ Bölünmüş (sabah + gün sonu)' },
        { deger: 'ozelSaat', ad: '🕒 Annenin seçtiği özel saat aralığı' },
      ];
      const ekstra = el('div', { class: 'satir', style: { marginTop: '8px', marginBottom: '6px' } },
        alan('Annenin Kullanım Tercihi', secim(kullanimSec, siSt.kullanim, v => {
          siSt.kullanim = v;
          sutIzniUygula(false);
          cizSutKutu();
        }), null, 'g2'),
        siSt.donem === 'ozel' && siSt.kullanim !== 'ozelSaat'
          ? alan('Toplam Süt İzni (dk)', girdi('number', siSt.sureDk, v => {
              siSt.sureDk = Math.max(15, Math.min(360, v || 180));
              sutIzniUygula(false); cizSutKutu();
            }, { min: 15, max: 360 }), null, 'g1')
          : null,
        siSt.kullanim === 'bolunmus'
          ? alan('Sabah (dk)', girdi('number', siSt.sabahDk, v => {
              siSt.sabahDk = Math.max(0, Math.min(siSt.sureDk, v ?? 90));
              siSt.sonDk = Math.max(0, siSt.sureDk - siSt.sabahDk);
              sutIzniUygula(false); cizSutKutu();
            }, { min: 0, max: 360 }), null, 'g1')
          : null,
        siSt.kullanim === 'bolunmus'
          ? alan('Gün Sonu (dk)', girdi('number', siSt.sonDk, v => {
              siSt.sonDk = Math.max(0, Math.min(siSt.sureDk, v ?? 90));
              siSt.sabahDk = Math.max(0, siSt.sureDk - siSt.sonDk);
              sutIzniUygula(false); cizSutKutu();
            }, { min: 0, max: 360 }), null, 'g1')
          : null,
        siSt.kullanim === 'ozelSaat'
          ? alan('İzin Başlangıcı', girdi('time', siSt.basSaat, v => {
              siSt.basSaat = v; sutIzniUygula(false); cizSutKutu();
            }), null, 'g1')
          : null,
        siSt.kullanim === 'ozelSaat'
          ? alan('İzin Bitişi', girdi('time', siSt.bitSaat, v => {
              siSt.bitSaat = v; sutIzniUygula(false); cizSutKutu();
            }), null, 'g1')
          : null);

      sutKutu.appendChild(ekstra);
      sutKutu.appendChild(el('div', { style: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', marginTop: '4px' } },
        onayKutu('Nöbetten muaf tut (MEB Yön. Md. 91 — doğum sonrası 2 yıl)', !!siSt.nobetMuaf, v => {
          siSt.nobetMuaf = v;
          nobetTutmaz = v;
          yerel.sutIzni = JSON.parse(JSON.stringify(siSt));
          altFormSenkronize();
        }),
        el('span', { class: 'etiket mavi', style: { marginLeft: 'auto', fontSize: '12px' } },
          '🕒 ' + hesap.araliklarMetin + ' (' + hesap.toplamDk + ' dk) → ' + hesap.kapaliDersEtiket)));
    };
    cizSutKutu();

    const yasalOnayLabel = onayKutu('🛡️ Yasal koruma altında (otomatik gevşetilmez)', !!yerel.yasalKoruma, v => { yerel.yasalKoruma = v; });
    yasalCbEl = yasalOnayLabel.querySelector('input');
    const seciliGerekce = String(yerel.yasalGerekce || '').startsWith('Süt izni')
      ? 'Süt izni'
      : (YASAL_GEREKCELER.some(x => x.deger === yerel.yasalGerekce) ? yerel.yasalGerekce : (yerel.yasalGerekce ? 'Diğer resmi mazeret' : ''));
    yasalSelEl = secim(YASAL_GEREKCELER, seciliGerekce, v => {
      yerel.yasalGerekce = (v === 'Süt izni' && siSt.aktif) ? Store.sutIzniSaatleri(siSt, 'sabah', s).gerekce : v;
      if (v) { yerel.yasalKoruma = true; altFormSenkronize(); }
    });
    const nobetOnayLabel = onayKutu('Bu öğretmen nöbet tutamaz (özel durum)', nobetTutmaz, v => { nobetTutmaz = v; });
    nobetCbEl = nobetOnayLabel.querySelector('input');

    const govde = el('div', {},
      sutKutu,
      el('div', { class: 'form-grid-2' },
        alan('Görev', secim([{deger:'',ad:'Öğretmen'}, ...Store.IDARI_GOREVLER.map(ad => ({deger:ad,ad}))],
          gorev, v => { gorev = v; }), 'İdareciye haftalık ders yükünü dağıtım ekranından verin. 2, 4, 6 veya daha fazla saat seçebilirsiniz.'),
        alan('Katman 1 — Yasal Koruma (Dokunulmaz)',
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '2px' } },
            yasalOnayLabel,
            yasalSelEl),
          'Engelli, süt izni ve resmi görevlendirme kısıtları hiçbir gevşetme adımında bozulmaz.'),
      ),
      alan('Okula hiç gelmediği gün(ler)',
        el('div', { style: { display: 'flex', gap: '14px', flexWrap: 'wrap', paddingTop: '4px' } },
          G.map((g, d) => onayKutu(g, (yerel.kapaliGunler || []).indexOf(d) >= 0, v => {
            const i = yerel.kapaliGunler.indexOf(d);
            if (v && i < 0) yerel.kapaliGunler.push(d);
            if (!v && i >= 0) yerel.kapaliGunler.splice(i, 1);
          }))),
        'Başka okulda görevli / görevlendirme günleri. Bu günler kesinlikle kullanılmaz.'),
      el('div', { class: 'form-grid-2' },
        alan('Haftada bir gün tamamen boş olsun',
          secim([{ deger: '', ad: '— istemiyor —' }].concat(G.map((g, d) => ({ deger: String(d), ad: g }))),
            yerel.bosGunIstegi == null ? '' : String(yerel.bosGunIstegi),
            v => { yerel.bosGunIstegi = v === '' ? null : Number(v); })),
        alan('Boş gün isteğinin türü',
          secim([{ deger: 'kesin', ad: 'Kesin (mutlaka olsun)' }, { deger: 'tercih', ad: 'Tercih (olursa iyi olur)' }],
            yerel.bosGunKesin === false ? 'tercih' : 'kesin',
            v => { yerel.bosGunKesin = v === 'kesin'; })),
        alan('Ders saati tercihi',
          secim([...TERCIH,{deger:'ilk',ad:'Sabah ilk dersler dolu (1. ders)'},{deger:'son',ad:'Son dersler dolu olsun'}], yerel.yogunluk || yerel.tercih || 'yok', v => {
            yerel.yogunluk = ['ilk','son'].includes(v)?v:null;
            yerel.tercih = v==='ilk'?'sabah':v==='son'?'ogleden_sonra':v;
          })),
        alan('Günlük en fazla ders',
          girdi('number', yerel.maxGunlukSaat, v => { yerel.maxGunlukSaat = v; }, { min: 1, max: 12, placeholder: 'sınır yok' })),
        alan('İstek önceliği (1 en düşük — 5 en yüksek)',
          girdi('number', oncelik, v => { oncelik = v || 3; }, { min: 1, max: 5 }),
          'Program sıkışırsa düşük öncelikli istekler önce feda edilir ve size raporlanır.'),
        alan('Nöbet durumu',
          el('div', { style: { paddingTop: '7px' } }, nobetOnayLabel)),
        alan('Nöbet günü nasıl belirlensin?',
          secim(NOBET_SECIM, nobetGunSecimi, v => { nobetGunSecimi = v; })),
        alan('Nöbet günü (elle seçim için)',
          secim([{ deger: '', ad: '— yok —' }].concat(G.map((g, d) => ({ deger: String(d), ad: g }))),
            nobetGunu == null ? '' : String(nobetGunu), v => { nobetGunu = v === '' ? null : Number(v); })),
      ),
      el('div', { class: 'alan' },
        el('label', {}, 'Kapalı saatler (kırmızı = o saatte ders verilemez)'),
        el('div', { style: { display: 'flex', gap: '10px', alignItems: 'flex-start' } },
          izgara,
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '5px', minWidth: '185px' } },
            el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' } },
              el('span', {}, 'Kapatılacak saat:'),
              secim(Array.from({ length: Math.min(5, maxH) }, (_, idx) => ({ deger: String(idx + 1), ad: (idx + 1) + ' saat' })),
                String(kisaAdet), v => { kisaAdet = Number(v) || 2; }, { style: 'width:82px;padding:3px 6px' })),
            el('button', {
              class: 'btn kucuk', onclick: () => aralikKapat(0, kisaAdet),
            }, '🌅 İlk saatleri kapat (çocuk bırakma vb.)'),
            el('button', {
              class: 'btn kucuk', onclick: () => aralikKapat(maxH - kisaAdet, maxH),
            }, '🌇 Son saatleri kapat'),
            el('button', {
              class: 'btn kucuk', onclick: () => {
                const sinir = s.ayarlar.ogleArasiSonrasi || Math.ceil(maxH / 2);
                aralikKapat(sinir, maxH);
              }
            }, '☀️ Sabahları dolu (öğleden sonrayı kapat)'),
            el('button', {
              class: 'btn kucuk', onclick: () => {
                yerel.kapaliSaatler = []; izgarayiYenile();
              }
            }, '🔓 Hepsini aç'))),
        el('div', { class: 'ipucu' }, 'Kısa yollar mevcut seçiminizi silmez; hücrelere tıklayarak istediğiniz ekstra saatleri tek tek açıp kapatabilirsiniz.')),
    );

    modal('Görev ve Kısıtlar — ' + o.ad, govde, [
      { text: 'Vazgeç' },
      {
        text: 'Kaydet', sinif: 'ana', onclick: () => {
          Store.guncelle(st => {
            const t = st.ogretmenler.find(x => x.id === ogretmenId);
            t.rol = gorev ? 'idareci' : 'ogretmen';
            t.gorev = gorev;
            t.kisitlar = yerel;
            t.nobetTutmaz = nobetTutmaz;
            t.nobetGunSecimi = nobetGunSecimi;
            t.nobetGunu = nobetGunu;
            t.oncelik = oncelik;
          });
          bildir('Kısıtlar kaydedildi.', 'iyi');
          yenile();
        }
      },
    ], '900px');
  }

  /* ============================ CSV İÇE AKTARMA ============================ */

  const ALANLAR = [
    { k: 'kod', ad: 'Öğretmen kodu', ipuclari: ['öğretmen kodu', 'personel kodu'] },
    { k: 'ad', ad: 'Ad Soyad *', ipuclari: ['ad soyad', 'adı soyadı', 'isim', 'ad-soyad', 'öğretmen adı'] },
    { k: 'brans', ad: 'Branş', ipuclari: ['branş', 'brans', 'alanı'] },
    { k: 'telefon', ad: 'Cep Telefonu', ipuclari: ['telefon', 'cep', 'gsm', 'numara'] },
    { k: 'kapaliGunler', ad: 'Okulda olmadığı gün(ler)', ipuclari: ['bulunmad', 'okulda olma', 'görevlendir', 'gelemed', 'izinli'] },
    { k: 'bosGun', ad: 'Boş gün isteği', ipuclari: ['boş gün', 'bos gun', 'tamamen boş'] },
    { k: 'bosGunKesin', ad: 'Boş gün zorunlu mu?', ipuclari: ['zorunlu', 'kesin mi', 'mutlaka'] },
    { k: 'tercih', ad: 'Sabah / Öğleden sonra tercihi', ipuclari: ['ders saati tercihi', 'sabah', 'öğleden sonra', 'saat tercih'] },
    { k: 'nobetGunu', ad: 'Nöbet günü tercihi', ipuclari: ['nöbet gün', 'nobet gun'] },
    { k: 'nobetTutmaz', ad: 'Nöbet tutamaz mı?', ipuclari: ['nöbet tut', 'nobet tut', 'nöbetten muaf'] },
    { k: 'maxGunlukSaat', ad: 'Günlük en fazla ders', ipuclari: ['en fazla', 'azami', 'max'] },
    { k: 'oncelik', ad: 'Öncelik (1-5)', ipuclari: ['öncelik', 'oncelik'] },
  ];

  async function csvIceAktar(yenile) {
    const res = await window.api.file.openText('Google Form / CSV dosyası seçin', ['csv', 'txt', 'tsv']);
    if (!res.ok) { if (!res.canceled) bildir(res.error || 'Dosya okunamadı', 'hata'); return; }
    const rows = Store.csvParse(res.text);
    if (rows.length < 2) return bildir('Dosyada veri bulunamadı.', 'hata');

    const basliklar = rows[0].map(x => String(x).trim());
    if (basliklar.some(x => ['Tek tercih','Saat tercihi'].includes(x)) && basliklar.includes('Öğretmen kodu')) {
      bildir('Form yanıtlarını Google Formlar ekranından içe aktarın.', 'hata');
      global.App.goster('formlar'); return;
    }
    const veri = rows.slice(1);
    const eslesme = {};
    ALANLAR.forEach(a => {
      const idx = basliklar.findIndex(b => a.ipuclari.some(ip => b.toLocaleLowerCase('tr').includes(ip)));
      eslesme[a.k] = idx >= 0 ? idx : -1;
    });

    const secenekler = [{ deger: '-1', ad: '— kullanma —' }]
      .concat(basliklar.map((b, i) => ({ deger: String(i), ad: (i + 1) + '. ' + (b.length > 60 ? b.slice(0, 60) + '…' : b) })));

    const eslemeKutu = el('div', { class: 'satir' },
      ALANLAR.map(a => alan(a.ad,
        secim(secenekler, String(eslesme[a.k]), v => { eslesme[a.k] = Number(v); }), null, 'g2')));

    const govde = el('div', {},
      el('div', { class: 'uyari bilgi', html:
        '<b>' + veri.length + '</b> satır bulundu. Aşağıda hangi sütunun hangi bilgiye karşılık geldiğini kontrol edin. ' +
        'Adaşlar için farklı öğretmen kodları kullanın. Boş sütun eski değeri korur. Değişiklikleri onaydan önce inceleyin.' }),
      eslemeKutu,
      el('div', { class: 'alan' },
        onayKutu('Mevcut öğretmen listesini temizle ve baştan oluştur', false, v => { eslemeKutu._temizle = v; })));

    modal('CSV İçe Aktarma — Sütun Eşleştirme', govde, [
      { text: 'Vazgeç' },
      {
        text: 'Önizle', sinif: 'ana', onclick: (kapat) => {
          try {
            const plan = uygula(veri, eslesme, !!eslemeKutu._temizle);
            const once = JSON.stringify(Store.get());
            const bilgi = el('div', {},
              el('div', {class: 'uyari dikkat'}, plan.eklenen + ' yeni, ' + plan.guncellenen + ' güncelleme, ' +
                plan.silinen + ' silme. ' + plan.kayip + ' dağıtım satırı silinecek.' +
                (plan.temizle ? ' Mevcut program, kilitler, nöbet atamaları ve vekâlet kayıtları temizlenecek.' : '')),
              el('pre', {style:{whiteSpace:'pre-wrap'}}, plan.ozet.join('\n')));
            modal('Değişiklikleri doğrulayın', bilgi, [{text:'Vazgeç'}, {text:'İçe Aktar',sinif:'ana', onclick:()=>{
              if (once !== JSON.stringify(Store.get())) return bildir('Proje değişti. Önizlemeyi yeniden açın.', 'hata');
              Store.guncelle(st => {
                st.ogretmenler = plan.liste;
                if (plan.temizle) {
                  st.dagitim = []; st.program = null; st.kilitler = [];
                  st.nobet.atama = {}; st.vekalet = [];
                  st.siniflar.forEach(c => { c.rehberOgretmenId = null; });
                }
              });
              kapat(); yenile(); bildir('Öğretmen listesi güncellendi.', 'iyi');
            }}], '800px');
          } catch (err) { bildir(err.message, 'hata', 6500); }
          return false;
        }
      },
    ], '900px');
  }

  function uygula(veri, esle, temizle) {
    const s = Store.get();
    const G = s.ayarlar.gunler;
    let eklenen = 0, guncellenen = 0;

    const gunBul = (metin) => {
      const out = [];
      const t = String(metin || '').toLocaleLowerCase('tr');
      const words = t.split(/[,;|/]+/).map(w=>w.trim());
      G.forEach((g, d) => { if (words.includes(g.toLocaleLowerCase('tr'))) out.push(d); });
      return out;
    };
    const evetMi = (metin) => /evet|var|olsun|zorunlu|kesin|true|1/i.test(String(metin || ''));


    if (!(esle.ad >= 0) || !veri.length) throw Error('Ad Soyad sütunu ve en az bir veri satırı gereklidir.');
    const cols = Object.values(esle).filter(i=>i >= 0);
    if (new Set(cols).size !== cols.length) throw Error('Aynı sütun iki alan için seçilemez.');
    const st = {ogretmenler: temizle ? [] : JSON.parse(JSON.stringify(s.ogretmenler))};
    const ozet = [], seen = new Set(), norm = x => String(x || '').trim().toLocaleLowerCase('tr');
    veri.forEach((r, row) => {
        const hata = msg => { throw Error('Satır ' + (row+2) + ' • ' + msg); };
        const al = (k) => esle[k] >= 0 ? String(r[esle[k]] == null ? '' : r[esle[k]]).trim() : '';
        const ad = al('ad'), kod = al('kod');
        if (!ad) hata('Ad Soyad eksik.');
        if (esle.kod >= 0 && !kod) hata('Öğretmen kodu eksik.');
        const kimlik = kod || norm(ad);
        if (seen.has(kimlik)) hata('Aynı kişi iki kez geçiyor. Adaşlara farklı öğretmen kodları verin.');
        seen.add(kimlik);
        const aday = st.ogretmenler.filter(x=>kod ? (x.id === kod || x.personelKod === kod) : norm(x.ad) === norm(ad));
        if (aday.length > 1) hata('Adaşlar için kod gerekli.');
        let o = aday[0];
        if (o && norm(o.ad) !== norm(ad)) hata('Ad ve öğretmen kodu uyuşmuyor.');
        if (!kod && o && al('telefon') && o.telefon &&
            al('telefon').replace(/\D/g,'').slice(-10) !== o.telefon.replace(/\D/g,'').slice(-10))
          hata('Telefon farklı. Öğretmen kodunu eşleştirin.');
        if (!kod && o && al('brans') && o.brans && norm(o.brans) !== norm(al('brans')))
          hata('Branş farklı. Öğretmen kodunu eşleştirin.');
        if (kod && !o && st.ogretmenler.some(x=>!x.personelKod && norm(x.ad)===norm(ad)))
          hata('Aynı adlı kayıt var. Mevcut öğretmen kodunu kullanın.');
        const reset = x => /^(yok|istemiyorum|fark\s*etmez|hayır|hayir|sıfırla)$/.test(norm(x));
        for (const key of ['kapaliGunler','bosGun','nobetGunu']) {
          const v=al(key);
          if (v && !reset(v) && (!gunBul(v).length || gunBul(v).length !== v.split(/[,;|/]+/).length || (key!=='kapaliGunler' && gunBul(v).length!==1))) hata('Gün adı geçersiz.');
        }
        for (const [key,limit] of [['oncelik',5],['maxGunlukSaat',12]]) {
          const v=al(key);
          if (v && !reset(v) && (!Number.isInteger(+v) || +v<1 || +v>limit)) hata('Sayı 1–'+limit+' aralığında olmalıdır.');
        }
        ozet.push((o ? 'Güncelle ' : 'Ekle ') + ad + ' • ' + (kod || 'kodsuz') + ' • ' +
          ALANLAR.filter(a=>a.k!=='ad' && a.k!=='kod' && al(a.k)).map(a=>a.ad+' = '+al(a.k)).join(', '));
        if (!o) {
          o = {
            id: Store.uid('ogr'), rol:'ogretmen', gorev:'', ad, brans: '', telefon: '',
            nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null, nobetYeriId: null, oncelik: 3,
            kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok', bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null },
          };
          st.ogretmenler.push(o); eklenen++;
        } else guncellenen++;

        if (kod && !o.personelKod && kod !== o.id) o.personelKod = kod;
        if (al('brans')) o.brans = al('brans');
        if (al('telefon')) o.telefon = al('telefon');

        const kg = gunBul(al('kapaliGunler'));
        if (kg.length || reset(al('kapaliGunler'))) o.kisitlar.kapaliGunler = kg;

        const bg = gunBul(al('bosGun'));
        if (bg.length) o.kisitlar.bosGunIstegi = bg[0];
        else if (reset(al('bosGun'))) o.kisitlar.bosGunIstegi = null;

        if (al('bosGunKesin')) o.kisitlar.bosGunKesin = evetMi(norm(al('bosGunKesin'))) && !/değil/.test(norm(al('bosGunKesin')));

        const tr = String(al('tercih')).toLocaleLowerCase('tr');
        if (tr) o.kisitlar.yogunluk = null;
        if (tr.includes('sabah')) o.kisitlar.tercih = 'sabah';
        else if (tr.includes('öğle') || tr.includes('ogle') || tr.includes('ilk dersleri boş') || tr.includes('ilk dersler boş') || tr.includes('sondan')) o.kisitlar.tercih = 'ogleden_sonra';
        else if (reset(tr)) o.kisitlar.tercih = 'yok';
        else if (tr) hata('Saat tercihi geçersiz.');

        const ng = gunBul(al('nobetGunu'));
        if (reset(al('nobetGunu'))) { o.nobetGunu = null; o.nobetGunSecimi = 'otomatik'; }
        if (ng.length) { o.nobetGunu = ng[0]; o.nobetGunSecimi = 'manuel'; }

        if (esle.nobetTutmaz >= 0) {
          const v = al('nobetTutmaz');
          if (v) o.nobetTutmaz = evetMi(v) && !/tutabilir|tutarım|tutar/i.test(v) ? true : /tutamam|tutamaz|muaf/i.test(v);
        }
        if (reset(al('maxGunlukSaat'))) o.kisitlar.maxGunlukSaat = null;
        if (reset(al('oncelik'))) o.oncelik = 3;
        const mx = Number(al('maxGunlukSaat'));
        if (!isNaN(mx) && mx > 0) o.kisitlar.maxGunlukSaat = mx;
        const on = Number(al('oncelik'));
        if (!isNaN(on) && on >= 1 && on <= 5) o.oncelik = on;
    });
    if (temizle) s.ogretmenler.forEach(o=>ozet.push('Sil ' + o.ad + ' • ' + o.id));
    return { eklenen, guncellenen, temizle, liste: st.ogretmenler, ozet,
      silinen: temizle ? s.ogretmenler.length : 0, kayip: temizle ? s.dagitim.length : 0 };
  }

  /* ============================ İSTEK ÖZETİ ============================ */
  V.istekler = function (kap) {
    const s = Store.get();
    const G = s.ayarlar.gunler;
    const yenile = UI.yenileyici(kap, V.istekler);

    const istekli = s.ogretmenler.filter(o => {
      const k = o.kisitlar;
      return (k.kapaliGunler || []).length || k.bosGunIstegi != null ||
        (k.tercih && k.tercih !== 'yok') || (k.kapaliSaatler || []).length || k.maxGunlukSaat || o.nobetTutmaz;
    });

    const satirlar = istekli.map(o => {
      const k = o.kisitlar;
      const istekler = [];
      (k.kapaliGunler || []).forEach(d => istekler.push({ t: 'Okulda değil', v: G[d], s: 'kirmizi' }));
      if (k.bosGunIstegi != null) istekler.push({ t: 'Boş gün', v: G[k.bosGunIstegi] + (k.bosGunKesin === false ? ' (tercih)' : ' (kesin)'), s: 'mavi' });
      if (k.tercih === 'sabah') istekler.push({ t: 'Tercih', v: k.yogunluk==='ilk'?'Sabah ilk dersler dolu':'Sabah saatleri', s: 'sari' });
      if (k.tercih === 'ogleden_sonra') istekler.push({ t: 'Tercih', v: k.yogunluk==='son'?'Son dersler dolu':'İlk dersleri boş (sondan)', s: 'sari' });
      if (k.sutIzni && k.sutIzni.aktif) {
        const sh = Store.sutIzniSaatleri(k.sutIzni, 'sabah', s);
        istekler.push({ t: '🍼 Süt izni', v: sh.toplamDk + ' dk (' + sh.araliklarMetin + ' · ' + sh.kapaliDersEtiket + ')', s: 'mavi' });
      }
      if ((k.kapaliSaatler || []).length) istekler.push({ t: 'Kapalı saat', v: k.kapaliSaatler.length + ' saat', s: 'gri' });
      if (k.maxGunlukSaat) istekler.push({ t: 'Günlük üst sınır', v: k.maxGunlukSaat + ' saat', s: 'gri' });
      if (o.nobetTutmaz) istekler.push({ t: 'Nöbet', v: 'Tutamaz', s: 'kirmizi' });
      return el('tr', {},
        el('td', {}, el('b', {}, o.ad), el('div', { style: { color: 'var(--muted)', fontSize: '11.5px' } }, o.brans || '')),
        el('td', {}, el('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap' } },
          istekler.map(i => el('span', { class: 'etiket ' + i.s }, i.t + ': ' + i.v)))),
        el('td', { class: 'orta' }, String(o.oncelik || 3)),
        el('td', { class: 'sag' }, el('button', { class: 'btn kucuk', onclick: () => kisitDuzenle(o.id, yenile) }, 'Düzenle')),
      );
    });

    // Bir öğretmene kaç ayrı istek girilmiş
    const istekSay = (o) => {
      const k = o.kisitlar || {}; let n = 0;
      if ((k.kapaliGunler || []).length) n++;
      if (typeof k.bosGunIstegi === 'number') n++;
      if (k.tercih && k.tercih !== 'yok') n++;
      if (k.maxGunlukSaat) n++;
      if ((k.kapaliSaatler || []).length) n++;
      return n;
    };
    const coklu = s.ogretmenler.filter(o => istekSay(o) > 1);

    kap.appendChild(el('div', { class: 'ozetKutu' },
      kutu(s.ogretmenler.length, 'Toplam personel'),
      kutu(istekli.length, 'İsteği olan'),
      kutu(s.ogretmenler.filter(o => o.kisitlar.bosGunIstegi != null).length, 'Boş gün isteyen'),
      kutu(s.ogretmenler.filter(o => o.kisitlar.tercih === 'sabah').length, 'Sabah isteyen'),
      kutu(s.ogretmenler.filter(o => o.kisitlar.tercih === 'ogleden_sonra').length, 'İlk dersleri boş isteyen'),
      kutu(coklu.length, 'Birden çok isteği olan')));

    if (coklu.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        '<b>' + coklu.length + ' öğretmene birden fazla istek girilmiş.</b> ' +
        'Boş gün ve saat tercihlerini birlikte kullanabilirsiniz. Kesin kurallar korunur.<br>' +
        coklu.slice(0, 12).map(o => {
          const k = o.kisitlar, t = [];
          if ((k.kapaliGunler || []).length)
            t.push('okulda yok: ' + k.kapaliGunler.map(d => s.ayarlar.gunler[d]).join('/'));
          if (typeof k.bosGunIstegi === 'number')
            t.push((k.bosGunKesin !== false ? 'kesin' : 'tercihli') + ' boş gün: ' + s.ayarlar.gunler[k.bosGunIstegi]);
          if (k.tercih === 'sabah') t.push('sabah tercihi');
          if (k.tercih === 'ogleden_sonra') t.push('ilk dersleri boş tercihi');
          if (k.maxGunlukSaat) t.push('günlük azami ' + k.maxGunlukSaat + ' saat');
          if ((k.kapaliSaatler || []).length) t.push(k.kapaliSaatler.length + ' kapalı saat');
          return '• <b>' + UI.esc(o.ad) + '</b> — ' + UI.esc(t.join(' + '));
        }).join('<br>') +
        (coklu.length > 12 ? '<br>• ve ' + (coklu.length - 12) + ' öğretmen daha' : '') }));
    }

    kap.appendChild(kart('Öğretmen İstekleri',
      istekli.length ? tablo(['Öğretmen', 'İstekler', { ad: 'Öncelik', sinif: 'orta', genislik: '70px' }, { ad: '', genislik: '90px' }], satirlar)
        : bosDurum('Henüz istek girilmemiş. Öğretmenler sayfasından "Kısıtlar" ile girebilir ya da Google Form CSV\'si aktarabilirsiniz.'),
      [el('button', { class: 'btn', onclick: () => global.App.goster('formlar') }, 'Google Formlar'),
       el('button', { class: 'btn ana', onclick: () => csvIceAktar(yenile) }, '📥 CSV Aktar')], true));
  };

  function kutu(sayi, etiket) {
    return el('div', { class: 'kutu' }, el('b', {}, String(sayi)), el('span', {}, etiket));
  }

  V._kisitDuzenle = kisitDuzenle;

})(window);
