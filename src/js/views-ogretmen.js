'use strict';
/* Öğretmenler, kısıtlar, istekler, CSV içe aktarma */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  const TERCIH = [
    { deger: 'yok', ad: 'Farketmez' },
    { deger: 'sabah', ad: 'Sabahları dolu olsun (öğleden önce)' },
    { deger: 'ogleden_sonra', ad: 'Öğleden sonra dolu olsun' },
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
    const yeni = idareci => {
      const id = Store.uid('ogr');
      Store.guncelle(st => st.ogretmenler.push({
        id, ad: idareci ? 'Yeni İdareci' : 'Yeni Öğretmen', brans: '', telefon: '',
        rol: idareci ? 'idareci' : 'ogretmen', gorev: idareci ? 'İdareci' : '',
        nobetTutmaz: false, nobetGunSecimi: 'otomatik', nobetGunu: null, nobetYeriId: null, oncelik: 3,
        kisitlar: { kapaliGunler: [], kapaliSaatler: [], tercih: 'yok', bosGunIstegi: null, bosGunKesin: true, maxGunlukSaat: null },
      }));
      if (filtre) filtre = idareci ? 'idareci' : 'ogretmen';
      yenile();
      const ad = kap.querySelector('[data-personel="' + id + '"]');
      if (ad) { ad.focus(); ad.select(); }
    };

    const satirlar = s.ogretmenler.map((o, i) => {
      if (filtre && (o.rol || 'ogretmen') !== filtre) return null;
      const k = o.kisitlar;
      const yuk = Store.ogretmenYuku(o.id);
      const kisitOzet = [];
      if ((k.kapaliGunler || []).length) kisitOzet.push('Kapalı: ' + k.kapaliGunler.map(d => G[d].slice(0, 3)).join(','));
      if (typeof k.bosGunIstegi === 'number') kisitOzet.push('Boş gün: ' + G[k.bosGunIstegi].slice(0, 3) + (k.bosGunKesin === false ? ' (tercih)' : ''));
      if (k.tercih && k.tercih !== 'yok') kisitOzet.push(k.yogunluk==='ilk'?'İlk dersler dolu':k.yogunluk==='son'?'Son dersler dolu':k.tercih === 'sabah' ? 'Sabahçı' : 'Öğleden sonracı');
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
      [el('button', { class: 'btn', onclick: () => csvIceAktar(yenile) }, '📥 CSV / Google Form Aktar'),
       el('button', { class: 'btn', onclick: () => topluOgretmenEkle(yenile) }, '⚡ Toplu Ad Gir'),
       el('button', {class:'btn', onclick: () => yeni(true)}, '+ İdareci Ekle'),
       el('button', {class:'btn ana', onclick: () => yeni(false)}, '+ Öğretmen Ekle')], true));
  };

  function nobetSecimAdi(v) {
    const x = NOBET_SECIM.find(n => n.deger === v);
    return x ? x.ad : null;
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
    const izgara = el('table', { class: 'kisitIzgara' });
    const thead = el('tr', {}, el('th', {}, ''));
    for (let h = 0; h < maxH; h++) thead.appendChild(el('th', {}, (h + 1) + '.'));
    izgara.appendChild(thead);
    const hucreler = [];
    G.forEach((gun, d) => {
      const tr = el('tr', {}, el('th', {}, gun));
      for (let h = 0; h < maxH; h++) {
        const kapali = (yerel.kapaliSaatler || []).some(k => k[0] === d && k[1] === h);
        const td = el('td', { class: kapali ? 'kapali' : 'acik', title: gun + ' ' + (h + 1) + '. ders' });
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

    const govde = el('div', {},
      el('div', { class: 'satir' },
        alan('Görev', secim([{deger:'',ad:'Öğretmen'}, ...Store.IDARI_GOREVLER.map(ad => ({deger:ad,ad}))],
          gorev, v => { gorev = v; }), 'İdareciye haftalık ders yükünü dağıtım ekranından verin. 2, 4, 6 veya daha fazla saat seçebilirsiniz.', 'g2'),
        alan('Katman 1 — Yasal Koruma (Dokunulmaz)',
          el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '4px' } },
            onayKutu('🛡️ Yasal koruma altında (otomatik gevşetilmez)', !!yerel.yasalKoruma, v => { yerel.yasalKoruma = v; }),
            secim(YASAL_GEREKCELER, yerel.yasalGerekce || '', v => { yerel.yasalGerekce = v; if (v) yerel.yasalKoruma = true; })),
          'Engelli, süt izni ve resmi görevlendirme kısıtları hiçbir gevşetme adımında bozulmaz.', 'g2'),
      ),
      el('div', { class: 'satir' },
        alan('Okula hiç gelmediği gün(ler)',
          el('div', { style: { display: 'flex', gap: '11px', flexWrap: 'wrap', paddingTop: '4px' } },
            G.map((g, d) => onayKutu(g, (yerel.kapaliGunler || []).indexOf(d) >= 0, v => {
              const i = yerel.kapaliGunler.indexOf(d);
              if (v && i < 0) yerel.kapaliGunler.push(d);
              if (!v && i >= 0) yerel.kapaliGunler.splice(i, 1);
            }))),
          'Başka okulda görevli / görevlendirme günleri. Bu günler kesinlikle kullanılmaz.', 'gfull'),
      ),
      el('div', { class: 'satir' },
        alan('Haftada bir gün tamamen boş olsun',
          secim([{ deger: '', ad: '— istemiyor —' }].concat(G.map((g, d) => ({ deger: String(d), ad: g }))),
            yerel.bosGunIstegi == null ? '' : String(yerel.bosGunIstegi),
            v => { yerel.bosGunIstegi = v === '' ? null : Number(v); }), null, 'g2'),
        alan('Bu istek',
          secim([{ deger: 'kesin', ad: 'Kesin (mutlaka olsun)' }, { deger: 'tercih', ad: 'Tercih (olursa iyi olur)' }],
            yerel.bosGunKesin === false ? 'tercih' : 'kesin',
            v => { yerel.bosGunKesin = v === 'kesin'; }), null, 'g1'),
        alan('Ders saati tercihi',
          secim([...TERCIH,{deger:'ilk',ad:'Sabah ilk dersler dolu (1. ders)'},{deger:'son',ad:'Son dersler dolu olsun'}], yerel.yogunluk || yerel.tercih || 'yok', v => {
            yerel.yogunluk = ['ilk','son'].includes(v)?v:null;
            yerel.tercih = v==='ilk'?'sabah':v==='son'?'ogleden_sonra':v;
          }), null, 'g2'),
        alan('Günlük en fazla ders',
          girdi('number', yerel.maxGunlukSaat, v => { yerel.maxGunlukSaat = v; }, { min: 1, max: 12, placeholder: 'sınır yok' }), null, 'g1'),
      ),
      el('div', { class: 'satir' },
        alan('İstek önceliği (1 en düşük — 5 en yüksek)',
          girdi('number', oncelik, v => { oncelik = v || 3; }, { min: 1, max: 5 }),
          'Program sıkışırsa düşük öncelikli istekler önce feda edilir ve size raporlanır.', 'g1'),
        alan('Nöbet durumu',
          el('div', { style: { paddingTop: '4px' } },
            onayKutu('Bu öğretmen nöbet tutamaz (özel durum)', nobetTutmaz, v => { nobetTutmaz = v; })), null, 'g2'),
      ),
      el('div', { class: 'satir' },
        alan('Nöbet günü nasıl belirlensin?',
          secim(NOBET_SECIM, nobetGunSecimi, v => { nobetGunSecimi = v; }), null, 'g2'),
        alan('Nöbet günü (elle seçim için)',
          secim([{ deger: '', ad: '— yok —' }].concat(G.map((g, d) => ({ deger: String(d), ad: g }))),
            nobetGunu == null ? '' : String(nobetGunu), v => { nobetGunu = v === '' ? null : Number(v); }), null, 'g2'),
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
            }, '🌅 İlk saatleri kapat (çocuk / süt izni)'),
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
        else if (tr.includes('öğle') || tr.includes('ogle')) o.kisitlar.tercih = 'ogleden_sonra';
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
      if (k.tercih === 'ogleden_sonra') istekler.push({ t: 'Tercih', v: k.yogunluk==='son'?'Son dersler dolu':'Öğleden sonra', s: 'sari' });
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
      kutu(s.ogretmenler.filter(o => o.kisitlar.tercih === 'ogleden_sonra').length, 'Öğleden sonra isteyen'),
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
          if (k.tercih === 'ogleden_sonra') t.push('öğleden sonra tercihi');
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
