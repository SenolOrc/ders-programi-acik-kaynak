'use strict';
/* Esnek Google Form Oluşturucu & Yanıt İçe Aktarıcı
 * — Zümre şube bölüşümü, sınıf rehberliği, boş gün/saat, sabah çocuk bırakma,
 *   nöbet profili, yasal mazeret, idareye not ve serbest özel sorular. */

(function (global) {
  const bos = 'Boş gün istemiyorum';
  const yok = 'İstek yok';
  const ilk = 'Sabah ilk dersler dolu';
  const son = 'Son dersler dolu';
  const sabahDolu = 'Sabahları dolu (öğleden sonra boş)';
  const rehYok = 'Sınıf rehberliğim yok';
  const kod = 'Öğretmen kodu';
  const ad = 'Ad soyad';
  const gun = 'Boş gün tercihi';
  const saat = 'Saat tercihi';
  const tek = 'Tek tercih';
  const gunSinir = 'Günlük azami ders';
  const nobetTercih = 'Nöbet günü tercihi';
  const yasal = 'Yasal mazeret (MEB Md. 12 / 657 SK)';
  const subelerAd = 'Gireceğiniz Sınıflar / Şubeler (Zümre Bölüşümü)';
  const rehberlikAd = 'Sınıf Rehber Öğretmenliği';
  const sabahKapaliAd = 'Sabah ilk dersler kapalı (çocuk bırakma / mazeret)';
  const notlarAd = 'İdareye ek not / özel durum';

  const SINIR_SEC = ['Sınır yok', '5', '6', '7', '8'];
  const SABAH_KAP_SEC = ['Yok', 'İlk 1 saat kapalı', 'İlk 2 saat kapalı', 'İlk 3 saat kapalı'];
  const NOBET_SEC = [
    'Program dağıtsın',
    'En az dersli gün',
    'En çok dersli gün',
    'Boşluklu nöbet (dinlenme aralıklı)',
    'Nöbet muafiyeti (MEB Md. 91)',
  ];
  const YASAL_SEC = [
    'Yok',
    'Engelli öğretmen',
    'Engelli yakını',
    'Süt izni',
    'Başka okul / BTR',
    'Koordinatörlük',
    'Yüksek lisans / Doktora',
  ];

  const norm = s => String(s ?? '').trim().normalize('NFC').toLocaleLowerCase('tr').replace(/\s+/g, ' ');
  const normKod = s => norm(s).replace(/[^a-z0-9çğıöşü]/g, '');
  const bransUyar = (dersAd, brans) => {
    const d = norm(dersAd).replace(/[^a-zçğıöşü ]/g, '').trim();
    const b = norm(brans).replace(/[^a-zçğıöşü ]/g, '').trim();
    if (!d || !b) return false;
    return d === b || d.indexOf(b) >= 0 || b.indexOf(d) >= 0;
  };

  /* ---------------- Varsayılan Soru Kataloğu & Şablonlar ---------------- */

  function varsayilanSorular() {
    return [
      { id: 'subeler', aktif: true, zorunlu: false, tip: 'checkbox', baslik: subelerAd,
        aciklama: 'Zümrenizle bölüştüğünüz şubeleri işaretleyin. Branşınıza ait dersler bu şubelere otomatik eşleştirilir.' },
      { id: 'rehberlik', aktif: true, zorunlu: false, tip: 'list', baslik: rehberlikAd,
        aciklama: 'Sınıf rehber öğretmeni olacağınız şubeyi seçin (haftalık 1 saat Rehberlik dersi otomatik bağlanır).' },
      { id: 'bosGun', aktif: true, zorunlu: true, tip: 'radio', baslik: gun, aciklama: '' },
      { id: 'saatTercihi', aktif: true, zorunlu: true, tip: 'radio', baslik: saat, aciklama: '' },
      { id: 'sabahKapali', aktif: false, zorunlu: false, tip: 'radio', baslik: sabahKapaliAd,
        aciklama: 'Sabah çocuğunu okula bırakan veya mazeretli öğretmenler için tüm günlerde ilk saatleri kapatır.' },
      { id: 'gunSinir', aktif: true, zorunlu: false, tip: 'radio', baslik: gunSinir, aciklama: '' },
      { id: 'nobetTercih', aktif: true, zorunlu: false, tip: 'radio', baslik: nobetTercih, aciklama: '' },
      { id: 'yasal', aktif: true, zorunlu: false, tip: 'radio', baslik: yasal, aciklama: '' },
      { id: 'notlar', aktif: true, zorunlu: false, tip: 'paragraph', baslik: notlarAd,
        aciklama: 'Seçmeli ders, kulüp, ortak derslik veya idareye iletmek istediğiniz özel notlar.' },
    ];
  }

  function sablonAyar(sablon, s) {
    const vars = varsayilanSorular();
    const ac = (ids, zorunlular) => vars.map(q => ({
      ...q,
      aktif: ids.includes(q.id),
      zorunlu: zorunlular ? zorunlular.includes(q.id) : q.zorunlu,
    }));
    const tekli = sablon === 'tek';
    const temel = {
      sablon: sablon || 'tam',
      baslik: '',
      aciklama: tekli
        ? 'İdarenin verdiği öğretmen kodunu girin. Tercihler programın uygunluğuna bağlıdır. Tek bir seçenek işaretleyin.'
        : 'İdarenin verdiği öğretmen kodunu girin. Zümrenizle anlaştığınız şubeleri, sınıf rehberliğinizi ve program tercihlerinizi işaretleyin.',
      onayMesaji: 'Yanıtınız alındı. Değişiklik için okul idaresine başvurun.',
      tekSecimModu: tekli,
      ekSorular: [],
    };
    if (sablon === 'tek') {
      temel.sorular = ac([], []);
    } else if (sablon === 'birlikte') {
      temel.sorular = ac(['bosGun', 'saatTercihi'], ['bosGun', 'saatTercihi']);
    } else if (sablon === 'genis') {
      temel.sorular = ac(['bosGun', 'saatTercihi', 'gunSinir', 'nobetTercih', 'yasal'], ['bosGun', 'saatTercihi', 'gunSinir', 'nobetTercih', 'yasal']);
    } else if (sablon === 'zumre') {
      temel.sorular = ac(['subeler', 'rehberlik', 'notlar'], []);
      temel.aciklama = 'İdarenin verdiği öğretmen kodunu girin. Zümrenizde bölüştüğünüz şubeleri ve varsa sınıf rehberliğinizi seçin.';
    } else {
      // 'tam' — Zümre Şube Bölüşümü + Rehberlik + Tüm Lise Tercihleri
      temel.sorular = ac(['subeler', 'rehberlik', 'bosGun', 'saatTercihi', 'sabahKapali', 'gunSinir', 'nobetTercih', 'yasal', 'notlar'], ['bosGun', 'saatTercihi']);
    }
    return temel;
  }

  function ayarAl(s) {
    if (s && s.formAyar && Array.isArray(s.formAyar.sorular)) {
      const mevcutIds = new Set(s.formAyar.sorular.map(q => q.id));
      const eksikler = varsayilanSorular().filter(q => !mevcutIds.has(q.id)).map(q => ({ ...q, aktif: false }));
      return {
        ...sablonAyar(s.formAyar.sablon || 'tam', s),
        ...s.formAyar,
        sorular: [...s.formAyar.sorular, ...eksikler],
        ekSorular: Array.isArray(s.formAyar.ekSorular) ? s.formAyar.ekSorular : [],
      };
    }
    const eskiMod = ['tek', 'birlikte', 'genis'].includes(s?.formTuru) ? s.formTuru : 'tam';
    return sablonAyar(eskiMod, s);
  }

  function gunSinirSecenekleri(s) {
    const mx = Math.max(6, Math.min(10, Number(s?.ayarlar?.maxGunlukSaat) || 8));
    const arr = ['Sınır yok'];
    for (let i = 5; i <= mx; i++) arr.push(String(i));
    return arr;
  }

  /** Bir standart soru bloğunun Google Form seçeneklerini üretir */
  function soruSecenekleri(qId, s, gunler) {
    const G = gunler || (s?.ayarlar?.gunler) || ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
    const sinifAdlar = (s?.siniflar || []).map(c => c.ad);
    if (qId === 'subeler') return sinifAdlar.length ? sinifAdlar : ['9/A', '9/B', '10/A'];
    if (qId === 'rehberlik') return [rehYok, ...(sinifAdlar.length ? sinifAdlar : ['9/A', '9/B', '10/A'])];
    if (qId === 'bosGun') return [bos, ...G];
    if (qId === 'saatTercihi') return [yok, ilk, son, sabahDolu];
    if (qId === 'sabahKapali') return SABAH_KAP_SEC;
    if (qId === 'gunSinir') return s ? gunSinirSecenekleri(s) : SINIR_SEC;
    if (qId === 'nobetTercih') return NOBET_SEC;
    if (qId === 'yasal') return YASAL_SEC;
    return [];
  }

  /* Geriye dönük uyumlu sorular(gunler, mod) */
  function sorular(gunler, mod) {
    if (mod === 'genis') return [
      [gun, [bos, ...gunler]],
      [saat, [yok, ilk, son]],
      [gunSinir, SINIR_SEC],
      [nobetTercih, NOBET_SEC],
      [yasal, YASAL_SEC],
    ];
    if (mod === 'birlikte') return [[gun, [bos, ...gunler]], [saat, [yok, ilk, son]]];
    if (mod === 'tek') return [[tek, [yok, ilk, son, ...gunler.map(g => 'Boş gün — ' + g)]]];
    throw Error('Form türü geçersiz.');
  }

  /** Aktif form yapılandırmasını Google Form öğe listesine çevirir */
  function formOgeleri(s, ayarVeyaMod) {
    const gunler = s?.ayarlar?.gunler || ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'];
    if (typeof ayarVeyaMod === 'string' && ['tek', 'birlikte', 'genis'].includes(ayarVeyaMod)) {
      return sorular(gunler, ayarVeyaMod).map(([baslik, secenekler], i) => ({
        id: 'legacy_' + i, baslik, tip: 'radio', zorunlu: true, aciklama: '', secenekler,
      }));
    }
    const ay = (ayarVeyaMod && typeof ayarVeyaMod === 'object') ? ayarVeyaMod : ayarAl(s);
    const ogeler = [];
    if (ay.tekSecimModu) {
      ogeler.push({
        id: 'tek', baslik: tek, tip: 'radio', zorunlu: true, aciklama: '',
        secenekler: [yok, ilk, son, ...gunler.map(g => 'Boş gün — ' + g)],
      });
    }
    (ay.sorular || []).forEach(q => {
      if (!q.aktif) return;
      if (ay.tekSecimModu && (q.id === 'bosGun' || q.id === 'saatTercihi')) return;
      const sec = q.tip === 'text' || q.tip === 'paragraph' ? [] : soruSecenekleri(q.id, s, gunler);
      ogeler.push({
        id: q.id,
        baslik: (q.baslik || '').trim() || q.id,
        tip: q.tip || 'radio',
        zorunlu: !!q.zorunlu,
        aciklama: q.aciklama || '',
        secenekler: sec,
      });
    });
    (ay.ekSorular || []).forEach(q => {
      if (q.aktif === false || !(q.baslik || '').trim()) return;
      const sec = Array.isArray(q.secenekler)
        ? q.secenekler.map(x => String(x).trim()).filter(Boolean)
        : String(q.secenekler || '').split(',').map(x => x.trim()).filter(Boolean);
      const tip = q.tip || 'text';
      ogeler.push({
        id: q.id,
        baslik: q.baslik.trim(),
        tip: ((tip === 'radio' || tip === 'checkbox' || tip === 'list') && !sec.length) ? 'text' : tip,
        zorunlu: !!q.zorunlu,
        aciklama: q.aciklama || '',
        secenekler: sec,
        ozel: true,
      });
    });
    return ogeler;
  }

  /* ---------------- Google Apps Script Üretimi ---------------- */

  function betik(s, ayarVeyaMod) {
    const ay = (ayarVeyaMod && typeof ayarVeyaMod === 'object')
      ? ayarVeyaMod
      : (typeof ayarVeyaMod === 'string' && ['tek', 'birlikte', 'genis'].includes(ayarVeyaMod)
          ? sablonAyar(ayarVeyaMod, s)
          : ayarAl(s));
    const varsBaslik = [s.meta.okulAdi, s.meta.egitimYili, s.meta.donem, 'Ders Programı ve Şube Bölüşümü'].filter(Boolean).join(' • ');
    const baslik = (ay.baslik || '').trim() || varsBaslik;
    const aciklama = (ay.aciklama || '').trim() || 'İdarenin verdiği öğretmen kodunu girin.';
    const onayMesaji = (ay.onayMesaji || '').trim() || 'Yanıtınız alındı. Değişiklik için okul idaresine başvurun.';
    const ogeler = formOgeleri(s, typeof ayarVeyaMod === 'string' ? ayarVeyaMod : ay);

    return `// Google Apps Script • script.google.com/create adresine yapıştırıp formOlustur işlevini bir kez çalıştırın.
function formOlustur() {
  const baslik = ${JSON.stringify(baslik)};
  const form = FormApp.create(baslik, false);
  form.setDescription(${JSON.stringify(aciklama)});
  form.setConfirmationMessage(${JSON.stringify(onayMesaji)});
  form.addTextItem().setTitle(${JSON.stringify(kod)}).setRequired(true);
  form.addTextItem().setTitle(${JSON.stringify(ad)}).setRequired(true);

  const ogeler = ${JSON.stringify(ogeler, null, 2)};
  ogeler.forEach(function (q) {
    let item;
    if (q.tip === 'checkbox') {
      item = form.addCheckboxItem().setTitle(q.baslik).setChoiceValues(q.secenekler);
    } else if (q.tip === 'list') {
      item = form.addListItem().setTitle(q.baslik).setChoiceValues(q.secenekler);
    } else if (q.tip === 'paragraph') {
      item = form.addParagraphTextItem().setTitle(q.baslik);
    } else if (q.tip === 'text') {
      item = form.addTextItem().setTitle(q.baslik);
    } else {
      item = form.addMultipleChoiceItem().setTitle(q.baslik).setChoiceValues(q.secenekler);
    }
    if (q.aciklama) item.setHelpText(q.aciklama);
    item.setRequired(!!q.zorunlu);
  });

  const tablo = SpreadsheetApp.create(baslik + ' • Yanıtlar');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, tablo.getId());
  console.log('Düzenle ve yayınla • ' + form.getEditUrl());
  if (typeof form.getPublishedUrl === 'function') console.log('Öğretmen paylaşım bağlantısı • ' + form.getPublishedUrl());
  console.log('Yanıt tablosu • ' + tablo.getUrl());
  return form.getEditUrl();
}`;
  }

  /* ---------------- CSV Okuma, Esnek Eşleştirme & Çakışma Tespiti ---------------- */

  function sinifBul(s, metin) {
    const k = normKod(metin);
    if (!k) return null;
    return (s.siniflar || []).find(c => normKod(c.ad) === k || norm(c.ad) === norm(metin)) || null;
  }

  function sutunIndeksi(headers, adayBasliklar) {
    for (const b of adayBasliklar) {
      const n = norm(b);
      if (!n) continue;
      const idx = headers.indexOf(n);
      if (idx >= 0) return idx;
    }
    return -1;
  }

  function oku(s, text, modVeyaAyar) {
    const rows = Store.csvParse(String(text || '').replace(/^\uFEFF/, ''));
    const rawHeaders = rows.shift() || [];
    const h = rawHeaders.map(norm);

    // Geriye dönük katı kip (eski çağrılar: Formlar.oku(s, csv, 'tek'|'birlikte'|'genis'))
    const katiMod = typeof modVeyaAyar === 'string' && ['tek', 'birlikte', 'genis'].includes(modVeyaAyar);
    const ay = (modVeyaAyar && typeof modVeyaAyar === 'object') ? modVeyaAyar : ayarAl(s);
    const soruMap = new Map((ay.sorular || []).map(q => [q.id, q]));
    const baslikAday = (id, vars) => {
      const q = soruMap.get(id);
      return [q && q.baslik, ...vars].filter(Boolean);
    };

    const idxKod = sutunIndeksi(h, [kod, 'kod', 'ogretmen kodu']);
    const idxAd = sutunIndeksi(h, [ad, 'ad', 'öğretmen adı', 'ogretmen adi']);
    if (idxKod < 0 || idxAd < 0) {
      throw Error('Başlıklar hatalı: "Öğretmen kodu" ve "Ad soyad" sütunları bulunamadı.');
    }

    if (katiMod) {
      const qs = sorular(s.ayarlar.gunler, modVeyaAyar);
      const needed = [kod, ad, ...qs.map(q => q[0])];
      if (needed.some(n => h.filter(x => x === norm(n)).length !== 1) ||
        (modVeyaAyar === 'tek' ? [gun, saat] : [tek]).some(n => h.includes(norm(n)))) {
        throw Error('Başlıklar hatalı. Doğru form türünü seçin. Özgün soru başlıklarını koruyun.');
      }
    }

    const idxTek = sutunIndeksi(h, [tek]);
    const idxGun = sutunIndeksi(h, baslikAday('bosGun', [gun]));
    const idxSaat = sutunIndeksi(h, baslikAday('saatTercihi', [saat]));
    const idxSabahKap = sutunIndeksi(h, baslikAday('sabahKapali', [sabahKapaliAd]));
    const idxSinir = sutunIndeksi(h, baslikAday('gunSinir', [gunSinir]));
    const idxNobet = sutunIndeksi(h, baslikAday('nobetTercih', [nobetTercih]));
    const idxYasal = sutunIndeksi(h, baslikAday('yasal', [yasal]));
    const idxSubeler = sutunIndeksi(h, baslikAday('subeler', [subelerAd, 'gireceğiniz sınıflar', 'şubeler', 'sınıflar']));
    const idxRehber = sutunIndeksi(h, baslikAday('rehberlik', [rehberlikAd, 'sınıf rehberliği', 'rehber sınıf']));
    const idxNot = sutunIndeksi(h, baslikAday('notlar', [notlarAd, 'not', 'ek not']));

    const bilinenIdx = new Set([idxKod, idxAd, idxTek, idxGun, idxSaat, idxSabahKap, idxSinir, idxNobet, idxYasal, idxSubeler, idxRehber, idxNot].filter(x => x >= 0));
    const atlaBaslik = new Set(['zaman damgası', 'zaman damgasi', 'timestamp', 'e-posta adresi', 'eposta', 'email address']);
    const ozelSutunlar = rawHeaders
      .map((bas, i) => ({ bas: String(bas || '').trim(), i }))
      .filter(x => x.bas && !bilinenIdx.has(x.i) && !atlaBaslik.has(norm(x.bas)));

    const doluSatirlar = rows.filter(r => r && r.some(c => String(c ?? '').trim() !== ''));
    if (!doluSatirlar.length) throw Error('Yanıt yok.');

    const gunler = s.ayarlar.gunler || [];
    const G = gunler.length;
    const ids = new Set();
    const dagTalep = new Map(); // dagId -> [{ ogrId, ogrAd }]
    const rehTalep = new Map(); // sinifId -> [{ ogrId, ogrAd }]
    const uyarilar = [];

    const sonuc = doluSatirlar.map((r, i) => {
      const getIdx = idx => (idx >= 0 ? String(r[idx] ?? '').trim() : '');
      const fail = msg => { throw Error((i + 2) + '. satır • ' + msg); };
      const kodVal = getIdx(idxKod);
      const adVal = getIdx(idxAd);
      const matches = s.ogretmenler.filter(t => t.id === kodVal || (t.personelKod && t.personelKod === kodVal));
      const o = matches.length === 1 ? matches[0] : null;
      const id = o?.id;
      if (!o || !id || !kodVal || !adVal || norm(o.ad) !== norm(adVal)) fail('Öğretmen kodu ve adı eşleşmedi.');
      if (ids.has(id)) fail('Aynı öğretmen için iki yanıt var. Geçerli satırı seçip diğerini kaldırın.');
      ids.add(id);

      if (katiMod) {
        const katiQs = sorular(s.ayarlar.gunler, modVeyaAyar);
        if (katiQs.some(([n, opts]) => !opts.includes(getIdx(sutunIndeksi(h, [n]))))) fail('Geçersiz veya birden fazla tercih.');
      }

      const k = o.kisitlar || {};
      const yeni = {};
      const ek = {};
      const ozetParca = [];
      let kisitDegisti = false;

      // 1) Boş gün & Saat tercihi
      if (idxTek >= 0 && getIdx(idxTek)) {
        const choice = getIdx(idxTek);
        const g = choice.replace(/^Boş gün — /, '');
        const d = gunler.indexOf(g);
        const sabit = k.bosGunIstegi != null && k.bosGunKesin !== false;
        if (sabit && d >= 0 && d !== k.bosGunIstegi) fail('Kesin boş günle çelişiyor. Öğretmen kartını inceleyin.');
        yeni.bosGunIstegi = sabit ? k.bosGunIstegi : (d < 0 ? null : d);
        yeni.bosGunKesin = sabit;
        yeni.tercih = choice === ilk ? 'sabah' : choice === son ? 'ogleden_sonra' : 'yok';
        yeni.yogunluk = choice === ilk ? 'ilk' : choice === son ? 'son' : null;
        kisitDegisti = true;
        ozetParca.push((gunler[yeni.bosGunIstegi] || '—') + (sabit ? ' (kesin)' : '') + ' / ' + (choice === ilk || choice === son ? choice : '—'));
      } else {
        if (idxGun >= 0 && getIdx(idxGun)) {
          const gVal = getIdx(idxGun);
          const d = gunler.indexOf(gVal);
          if (katiMod && gVal !== bos && d < 0) fail('Geçersiz boş gün tercihi.');
          const sabit = k.bosGunIstegi != null && k.bosGunKesin !== false;
          if (sabit && d >= 0 && d !== k.bosGunIstegi) fail('Kesin boş günle çelişiyor. Öğretmen kartını inceleyin.');
          yeni.bosGunIstegi = sabit ? k.bosGunIstegi : (d < 0 ? null : d);
          yeni.bosGunKesin = sabit;
          kisitDegisti = true;
          ozetParca.push((gunler[yeni.bosGunIstegi] || 'Boş gün yok') + (sabit ? ' (kesin)' : ''));
        }
        if (idxSaat >= 0 && getIdx(idxSaat)) {
          const tVal = getIdx(idxSaat);
          if (katiMod && ![yok, ilk, son, sabahDolu].includes(tVal)) fail('Geçersiz saat tercihi.');
          if (tVal === ilk) { yeni.tercih = 'sabah'; yeni.yogunluk = 'ilk'; ozetParca.push(ilk); }
          else if (tVal === son) { yeni.tercih = 'ogleden_sonra'; yeni.yogunluk = 'son'; ozetParca.push(son); }
          else if (tVal === sabahDolu) { yeni.tercih = 'sabah'; yeni.yogunluk = 'ilk'; ozetParca.push(sabahDolu); }
          else { yeni.tercih = 'yok'; yeni.yogunluk = null; ozetParca.push('Saat: Yok'); }
          kisitDegisti = true;
        }
      }

      // 2) Sabah ilk X saat kapalı (çocuk bırakma)
      let sabahKapaliSaat = 0;
      if (idxSabahKap >= 0 && getIdx(idxSabahKap)) {
        const skVal = getIdx(idxSabahKap);
        const m = skVal.match(/(\d+)/);
        if (m) {
          sabahKapaliSaat = Math.max(0, Math.min(4, Number(m[1])));
          if (sabahKapaliSaat > 0) {
            const mevcutKap = (k.kapaliSaatler || []).slice();
            const set = new Set(mevcutKap.map(([gd, gh]) => gd + ':' + gh));
            for (let d = 0; d < G; d++) {
              for (let hh = 0; hh < sabahKapaliSaat; hh++) {
                const key = d + ':' + hh;
                if (!set.has(key)) { set.add(key); mevcutKap.push([d, hh]); }
              }
            }
            yeni.kapaliSaatler = mevcutKap;
            kisitDegisti = true;
            ozetParca.push('İlk ' + sabahKapaliSaat + 's kapalı');
          }
        }
      }

      // 3) Günlük azami ders
      if (idxSinir >= 0 && getIdx(idxSinir)) {
        const sVal = getIdx(idxSinir);
        if (katiMod && !gunSinirSecenekleri(s).includes(sVal) && !SINIR_SEC.includes(sVal)) fail('Geçersiz günlük azami ders.');
        const sn = Number(sVal);
        yeni.maxGunlukSaat = Number.isInteger(sn) && sn >= 1 ? sn : null;
        kisitDegisti = true;
        if (yeni.maxGunlukSaat) ozetParca.push('Max ' + yeni.maxGunlukSaat + 's/gün');
      }

      // 4) Yasal mazeret
      let ym = '';
      if (idxYasal >= 0 && getIdx(idxYasal)) {
        ym = getIdx(idxYasal);
        if (katiMod && !YASAL_SEC.includes(ym)) fail('Geçersiz yasal mazeret.');
        if (ym && ym !== 'Yok') {
          yeni.yasalKoruma = true;
          yeni.yasalGerekce = ym;
          kisitDegisti = true;
          ozetParca.push('🛡️ ' + ym);
        }
      }

      // 5) Nöbet tercihi
      if (idxNobet >= 0 && getIdx(idxNobet)) {
        const nb = getIdx(idxNobet);
        if (katiMod && !NOBET_SEC.includes(nb)) fail('Geçersiz nöbet tercihi.');
        if (nb === 'En az dersli gün') ek.nobetGunSecimi = 'enAzDersGunu';
        else if (nb === 'En çok dersli gün') ek.nobetGunSecimi = 'enCokDersGunu';
        else if (nb.startsWith('Boşluklu')) ek.nobetGunSecimi = 'bosluklu';
        else if (nb.startsWith('Nöbet muafiyeti')) {
          ek.nobetTutmaz = true;
          const mNeden = ym === 'Engelli öğretmen' ? 'engelli' : ym === 'Engelli yakını' ? 'engelli_yakini' : ym === 'Süt izni' ? 'hamile' : 'diger';
          ek.nobetMuafiyet = { neden: mNeden, bitisTarihi: '' };
        } else {
          ek.nobetGunSecimi = 'otomatik';
        }
        ozetParca.push('Nöbet: ' + nb);
      }

      // 6) Zümre Şube Bölüşümü (Gireceği Sınıflar)
      let subeSecimiVar = false;
      const seciliSiniflar = [];
      const eslesenDagitimIds = [];
      let yeniYukSaat = 0;
      if (idxSubeler >= 0) {
        const hamSubeler = getIdx(idxSubeler);
        if (hamSubeler) {
          subeSecimiVar = true;
          const parcalar = hamSubeler.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
          const gorulenSinif = new Set();
          parcalar.forEach(p => {
            const c = sinifBul(s, p);
            if (!c) {
              uyarilar.push(o.ad + ': "' + p + '" adında bir sınıf projede bulunamadı (atlandı).');
              return;
            }
            if (gorulenSinif.has(c.id)) return;
            gorulenSinif.add(c.id);
            seciliSiniflar.push(c);
            // Bu sınıfta öğretmenin branşına uyan (Rehberlik hariç) ders dağıtım satırlarını bul
            const satirlar = (s.dagitim || []).filter(a => {
              if (a.sinifId !== c.id) return false;
              const dObj = Store.ders(a.dersId);
              if (!dObj || Store.rehberlikDersiMi(dObj)) return false;
              return o.brans ? bransUyar(dObj.ad, o.brans) : false;
            });
            if (!satirlar.length) {
              uyarilar.push(o.ad + ' (' + (o.brans || 'branşsız') + '): ' + c.ad + ' sınıfında branşıyla eşleşen ders bulunamadı.');
            }
            satirlar.forEach(a => {
              eslesenDagitimIds.push(a.id);
              yeniYukSaat += Number(a.haftalikSaat) || 0;
              if (!dagTalep.has(a.id)) dagTalep.set(a.id, []);
              dagTalep.get(a.id).push({ ogrId: o.id, ogrAd: o.ad });
            });
          });
        }
      }

      // 7) Sınıf Rehber Öğretmenliği
      let rehberSecimiVar = false;
      let yeniRehberSinifId = null;
      let yeniRehberSinifAd = null;
      if (idxRehber >= 0) {
        const hamReh = getIdx(idxRehber);
        if (hamReh) {
          rehberSecimiVar = true;
          if (norm(hamReh) !== norm(rehYok) && norm(hamReh) !== 'yok' && hamReh !== '-') {
            const rc = sinifBul(s, hamReh);
            if (!rc) {
              uyarilar.push(o.ad + ': Rehberlik için seçilen "' + hamReh + '" sınıfı projede bulunamadı.');
            } else {
              yeniRehberSinifId = rc.id;
              yeniRehberSinifAd = rc.ad;
              if (!rehTalep.has(rc.id)) rehTalep.set(rc.id, []);
              rehTalep.get(rc.id).push({ ogrId: o.id, ogrAd: o.ad });
            }
          }
        }
      }

      // 8) İdareye not & özel sorular
      const notParca = [];
      const hamNot = getIdx(idxNot);
      if (hamNot) notParca.push(hamNot);
      const ozelYanitlar = {};
      ozelSutunlar.forEach(oz => {
        const val = getIdx(oz.i);
        if (val) {
          ozelYanitlar[oz.bas] = val;
          notParca.push(oz.bas + ': ' + val);
        }
      });
      if (notParca.length) ek.formNotu = notParca.join(' | ');

      // Önceki özetler (karşılaştırma için)
      const eskiSubeler = Array.from(new Set(
        (s.dagitim || [])
          .filter(a => a.ogretmenId === o.id && !Store.rehberlikDersiMi(Store.ders(a.dersId)))
          .map(a => Store.sinifAdi(a.sinifId))
      ));
      const eskiReh = (s.siniflar || []).find(c => c.rehberOgretmenId === o.id);
      const eski = [
        gunler[k.bosGunIstegi] || '—',
        k.tercih === 'sabah' ? 'Sabah' : k.tercih === 'ogleden_sonra' ? 'Son' : '—',
      ].join(' / ');

      return {
        id,
        ad: o.ad,
        brans: o.brans || '',
        eski,
        yeni: kisitDegisti ? yeni : {},
        ek,
        ozet: ozetParca.join(' · ') || 'Değişiklik yok',
        subeSecimiVar,
        eskiSubeler,
        yeniSubeler: seciliSiniflar.map(c => c.ad),
        eslesenDagitimIds,
        yeniYukSaat,
        rehberSecimiVar,
        eskiRehberAd: eskiReh ? eskiReh.ad : '—',
        yeniRehberSinifId,
        yeniRehberSinifAd: yeniRehberSinifAd || 'Yok',
        notMetni: notParca.join(' · '),
        ozelYanitlar,
      };
    });

    // Çakışmaları topla (aynı sınıf-dersi veya aynı rehberliği seçen 2+ öğretmen)
    const cakismalar = [];
    dagTalep.forEach((adaylar, dagId) => {
      if (adaylar.length > 1) {
        const a = (s.dagitim || []).find(x => x.id === dagId);
        cakismalar.push({
          anahtar: 'dag:' + dagId,
          tur: 'dagitim',
          dagId,
          sinifAd: a ? Store.sinifAdi(a.sinifId) : dagId,
          dersAd: a ? Store.dersAdi(a.dersId) : '',
          saat: a ? Number(a.haftalikSaat) || 0 : 0,
          adaylar,
        });
      }
    });
    rehTalep.forEach((adaylar, sinifId) => {
      if (adaylar.length > 1) {
        cakismalar.push({
          anahtar: 'reh:' + sinifId,
          tur: 'rehberlik',
          sinifId,
          sinifAd: Store.sinifAdi(sinifId),
          dersAd: 'Sınıf Rehber Öğretmenliği',
          saat: 1,
          adaylar,
        });
      }
    });

    sonuc.cakismalar = cakismalar;
    sonuc.uyarilar = uyarilar;
    sonuc.ozelBasliklar = ozelSutunlar.map(x => x.bas);
    return sonuc;
  }

  /** Onaylanan form yanıtlarını projeye uygular (kısıtlar + zümre şube dağıtımı + sınıf rehberliği) */
  function uygula(st, rows, opt) {
    const ayar = Object.assign({ eskiSubeleriBosalt: true, cakismaKarar: {} }, opt || {});
    const cakisanDag = new Set((rows.cakismalar || []).filter(c => c.tur === 'dagitim').map(c => c.dagId));
    const cakisanReh = new Set((rows.cakismalar || []).filter(c => c.tur === 'rehberlik').map(c => c.sinifId));
    let dagitimDegisti = false;

    for (const r of rows) {
      const o = st.ogretmenler.find(x => x.id === r.id);
      if (!o) continue;
      if (r.yeni && Object.keys(r.yeni).length) Object.assign(o.kisitlar, r.yeni);
      if (r.ek && Object.keys(r.ek).length) Object.assign(o, r.ek);

      // Zümre şube bölüşümü uygulaması
      if (r.subeSecimiVar) {
        const yeniSet = new Set(r.eslesenDagitimIds || []);
        if (ayar.eskiSubeleriBosalt) {
          (st.dagitim || []).forEach(a => {
            if (a.ogretmenId === o.id && !yeniSet.has(a.id)) {
              const dObj = st.dersler.find(d => d.id === a.dersId);
              if (dObj && !Store.rehberlikDersiMi(dObj) && (!o.brans || bransUyar(dObj.ad, o.brans))) {
                a.ogretmenId = null;
                dagitimDegisti = true;
              }
            }
          });
        }
        (r.eslesenDagitimIds || []).forEach(dagId => {
          if (cakisanDag.has(dagId)) return; // Çakışmalı satırlar karar tablosundan uygulanır
          const a = (st.dagitim || []).find(x => x.id === dagId);
          if (a && a.ogretmenId !== o.id) {
            a.ogretmenId = o.id;
            dagitimDegisti = true;
          }
        });
      }

      // Sınıf rehberliği uygulaması
      if (r.rehberSecimiVar) {
        (st.siniflar || []).forEach(c => {
          if (c.rehberOgretmenId === o.id && c.id !== r.yeniRehberSinifId) {
            c.rehberOgretmenId = null;
            dagitimDegisti = true;
          }
        });
        if (r.yeniRehberSinifId && !cakisanReh.has(r.yeniRehberSinifId)) {
          const c = (st.siniflar || []).find(x => x.id === r.yeniRehberSinifId);
          if (c) {
            c.rehberOgretmenId = o.id;
            if (Store.rehberOgretmenEsitle) Store.rehberOgretmenEsitle(st, c.id, true);
            dagitimDegisti = true;
          }
        }
      }
    }

    // İdarecinin çakışma kararlarını uygula
    (rows.cakismalar || []).forEach(ck => {
      const secilenOgrId = ayar.cakismaKarar[ck.anahtar];
      if (!secilenOgrId) return; // "Dokunma" seçildiyse mevcut hali kalır
      if (ck.tur === 'dagitim') {
        const a = (st.dagitim || []).find(x => x.id === ck.dagId);
        if (a) { a.ogretmenId = secilenOgrId; dagitimDegisti = true; }
      } else if (ck.tur === 'rehberlik') {
        const c = (st.siniflar || []).find(x => x.id === ck.sinifId);
        if (c) {
          (st.siniflar || []).forEach(sc => { if (sc.rehberOgretmenId === secilenOgrId && sc.id !== c.id) sc.rehberOgretmenId = null; });
          c.rehberOgretmenId = secilenOgrId;
          if (Store.rehberOgretmenEsitle) Store.rehberOgretmenEsitle(st, c.id, true);
          dagitimDegisti = true;
        }
      }
    });

    if (dagitimDegisti && st.program) {
      // Dağıtım değiştiyse eski kilitli/kurulu program taslak uyarısı için güncel kalabilir; kullanıcı isterse yeniden oluşturur
    }
  }

  /** İdarecinin test etmesi için mevcut form yapısına uygun örnek CSV üretir */
  function ornekCsv(s, ay) {
    const ogeler = formOgeleri(s, ay);
    const basliklar = [kod, ad, ...ogeler.map(o => o.baslik)];
    const ilkOgr = (s.ogretmenler || []).slice(0, 3);
    const satirlar = [basliklar];
    ilkOgr.forEach((o, idx) => {
      const ogrSiniflar = Array.from(new Set(
        (s.dagitim || [])
          .filter(a => a.ogretmenId === o.id && !Store.rehberlikDersiMi(Store.ders(a.dersId)))
          .map(a => Store.sinifAdi(a.sinifId))
      ));
      const rehSinif = (s.siniflar || []).find(c => c.rehberOgretmenId === o.id);
      const degerler = [o.id, o.ad];
      ogeler.forEach(q => {
        if (q.id === 'subeler') degerler.push(ogrSiniflar.join(', '));
        else if (q.id === 'rehberlik') degerler.push(rehSinif ? rehSinif.ad : rehYok);
        else if (q.id === 'bosGun') degerler.push(idx === 0 ? bos : (s.ayarlar.gunler[idx % s.ayarlar.gunler.length] || bos));
        else if (q.id === 'saatTercihi') degerler.push(idx === 0 ? ilk : yok);
        else if (q.id === 'sabahKapali') degerler.push('Yok');
        else if (q.id === 'gunSinir') degerler.push('Sınır yok');
        else if (q.id === 'nobetTercih') degerler.push(idx === 0 ? 'En çok dersli gün' : 'Program dağıtsın');
        else if (q.id === 'yasal') degerler.push('Yok');
        else if (q.id === 'notlar') degerler.push('');
        else if (q.secenekler && q.secenekler.length) degerler.push(q.secenekler[0]);
        else degerler.push('');
      });
      satirlar.push(degerler);
    });
    return Store.csvUret(satirlar);
  }

  global.Formlar = { sorular, betik, oku, uygula, ayarAl, sablonAyar, formOgeleri, ornekCsv };

  /* ============================ ARAYÜZ ============================ */

  const TIP_AD = {
    radio: 'Çoktan seçmeli',
    checkbox: 'Çoklu seçim (Onay kutusu)',
    list: 'Açılır liste',
    text: 'Kısa yanıt',
    paragraph: 'Uzun metin',
  };

  global.Views.formlar = function (kap) {
    const { el, kart, secim, girdi, onayKutu, tablo, bildir, modal } = UI;
    const s = Store.get();
    const yenile = UI.yenileyici(kap, global.Views.formlar);
    let ay = ayarAl(s);

    const kaydet = (degistir, yenidenCiz = false) => {
      Store.guncelle(st => {
        const mevcut = ayarAl(st);
        degistir(mevcut);
        st.formAyar = mevcut;
        st.formTuru = mevcut.sablon || 'tam';
      });
      ay = ayarAl(Store.get());
      if (yenidenCiz) yenile();
      else onizlemeGuncelle();
    };

    const btn = (label, fn, cls = '') => el('button', { class: 'btn ' + cls, onclick: fn }, label);
    const save = async (v, n, e) => {
      const r = await api.file.saveText(v, n, e);
      if (!r.canceled) bildir(r.ok ? 'Kaydedildi.' : r.error, r.ok ? 'iyi' : 'hata');
    };

    const code = el('textarea', { rows: 12, readonly: true, style: { width: '100%', fontFamily: 'monospace', fontSize: '11.5px' }, 'aria-label': 'Apps Script kodu' });
    const canliOzet = el('div');

    const onizlemeGuncelle = () => {
      const st = Store.get();
      code.value = betik(st, ay);
      UI.temizle(canliOzet);
      const ogeler = formOgeleri(st, ay);
      canliOzet.appendChild(el('div', { style: { fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' } },
        'Formda toplam ' + (ogeler.length + 2) + ' soru yer alacak (2 kimlik + ' + ogeler.length + ' seçili soru):'));
      ogeler.forEach((q, idx) => {
        const gosterSec = q.secenekler.length > 10
          ? [...q.secenekler.slice(0, 8), '... (+' + (q.secenekler.length - 8) + ' seçenek daha)']
          : q.secenekler;
        canliOzet.appendChild(el('div', {
          style: { border: '1px solid #e2e8f0', borderRadius: '6px', padding: '7px 10px', marginBottom: '6px', background: '#f8fafc' },
        },
          el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
            el('b', {}, (idx + 3) + '. ' + q.baslik),
            el('span', { class: 'etiket gri' }, TIP_AD[q.tip] || q.tip),
            q.zorunlu ? el('span', { class: 'etiket kirmizi' }, 'Zorunlu') : el('span', { class: 'etiket gri' }, 'İsteğe bağlı')),
          gosterSec.length ? el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '5px' } },
            gosterSec.map(x => el('span', { class: 'etiket mavi', style: { fontSize: '11px' } }, x))) : null));
      });
    };

    /* ---- 1) Hızlı Şablon Seç + Form Başlık / Açıklama ---- */
    const sablonBar = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' } },
      btn('📋 Tam Form (Zümre + Rehberlik + İstekler)', () => kaydet(a => Object.assign(a, sablonAyar('tam', s)), true), ay.sablon === 'tam' ? 'ana kucuk' : 'kucuk'),
      btn('🏫 Yalnız Zümre Şube & Rehberlik', () => kaydet(a => Object.assign(a, sablonAyar('zumre', s)), true), ay.sablon === 'zumre' ? 'ana kucuk' : 'kucuk'),
      btn('⚖️ Geniş İstekler (Yasal + Nöbet)', () => kaydet(a => Object.assign(a, sablonAyar('genis', s)), true), ay.sablon === 'genis' ? 'ana kucuk' : 'kucuk'),
      btn('🗓️ Boş Gün + Saat', () => kaydet(a => Object.assign(a, sablonAyar('birlikte', s)), true), ay.sablon === 'birlikte' ? 'ana kucuk' : 'kucuk'),
      btn('1️⃣ Tek Tercih', () => kaydet(a => Object.assign(a, sablonAyar('tek', s)), true), ay.sablon === 'tek' ? 'ana kucuk' : 'kucuk'));

    const metaAlanlar = el('div', { class: 'satir', style: { marginBottom: '10px' } },
      UI.alan('Form başlığı (boş bırakılırsa okul adından oluşur)',
        girdi('text', ay.baslik || '', v => kaydet(a => { a.baslik = v; }), { placeholder: (s.meta.okulAdi || 'Okul') + ' • Ders Programı ve Şube Bölüşümü' }), null, 'g2'),
      UI.alan('Form üst açıklaması / öğretmenlere yönerge',
        girdi('text', ay.aciklama || '', v => kaydet(a => { a.aciklama = v; })), null, 'g2'),
      UI.alan('Gönderim sonrası onay mesajı',
        girdi('text', ay.onayMesaji || '', v => kaydet(a => { a.onayMesaji = v; })), null, 'g2'));

    /* ---- 2) Esnek Soru Düzenleyici (Aç/Kapat, Başlık Düzenle, Sırala, + Özel Soru) ---- */
    const soruSatirlari = [];
    ay.sorular.forEach((q, idx) => {
      const devreDisi = ay.tekSecimModu && (q.id === 'bosGun' || q.id === 'saatTercihi');
      const sec = q.tip === 'paragraph' || q.tip === 'text' ? [] : soruSecenekleri(q.id, s);
      const tasi = (yon) => kaydet(a => {
        const j = idx + yon;
        if (j < 0 || j >= a.sorular.length) return;
        [a.sorular[idx], a.sorular[j]] = [a.sorular[j], a.sorular[idx]];
        a.sablon = 'ozel';
      }, true);
      soruSatirlari.push(el('tr', { style: devreDisi ? { opacity: '0.45' } : (!q.aktif ? { background: '#f8fafc', opacity: '0.68' } : null) },
        el('td', { class: 'orta' },
          onayKutu('', q.aktif && !devreDisi, v => kaydet(a => {
            a.sorular[idx].aktif = v;
            if (v && (q.id === 'bosGun' || q.id === 'saatTercihi')) a.tekSecimModu = false;
            a.sablon = 'ozel';
          }, true))),
        el('td', {},
          girdi('text', q.baslik, v => kaydet(a => { a.sorular[idx].baslik = v; a.sablon = 'ozel'; }), { style: 'width:100%' }),
          el('div', { style: { fontSize: '11px', color: 'var(--muted)', marginTop: '2px' } },
            (TIP_AD[q.tip] || q.tip) + (sec.length ? ' · ' + sec.slice(0, 6).join(', ') + (sec.length > 6 ? ' … (' + sec.length + ' seçenek)' : '') : ''))),
        el('td', { class: 'orta' },
          onayKutu('Zorunlu', q.zorunlu, v => kaydet(a => { a.sorular[idx].zorunlu = v; }))),
        el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } },
          el('button', { class: 'btn kucuk', disabled: idx === 0, title: 'Yukarı taşı', onclick: () => tasi(-1) }, '↑'), ' ',
          el('button', { class: 'btn kucuk', disabled: idx === ay.sorular.length - 1, title: 'Aşağı taşı', onclick: () => tasi(1) }, '↓'))));
    });

    // Özel Ek Sorular bölümü
    const ozelSatirlar = (ay.ekSorular || []).map((q, idx) => el('tr', {},
      el('td', { class: 'orta' },
        onayKutu('', q.aktif !== false, v => kaydet(a => { a.ekSorular[idx].aktif = v; }))),
      el('td', {},
        girdi('text', q.baslik || '', v => kaydet(a => { a.ekSorular[idx].baslik = v; }), { placeholder: 'Örn. Kulüp / DYK gününüz', style: 'width:100%' })),
      el('td', {},
        secim([
          { deger: 'text', ad: 'Kısa yanıt' },
          { deger: 'paragraph', ad: 'Uzun metin' },
          { deger: 'radio', ad: 'Çoktan seçmeli' },
          { deger: 'checkbox', ad: 'Çoklu seçim' },
          { deger: 'list', ad: 'Açılır liste' },
        ], q.tip || 'text', v => kaydet(a => { a.ekSorular[idx].tip = v; }, true))),
      el('td', {},
        ['radio', 'checkbox', 'list'].includes(q.tip)
          ? girdi('text', Array.isArray(q.secenekler) ? q.secenekler.join(', ') : (q.secenekler || ''),
              v => kaydet(a => { a.ekSorular[idx].secenekler = v.split(',').map(x => x.trim()).filter(Boolean); }),
              { placeholder: 'Seçenek 1, Seçenek 2, Seçenek 3', style: 'width:100%' })
          : el('span', { style: { fontSize: '11.5px', color: 'var(--muted)' } }, 'Serbest metin')),
      el('td', { class: 'orta' },
        onayKutu('Zorunlu', !!q.zorunlu, v => kaydet(a => { a.ekSorular[idx].zorunlu = v; }))),
      el('td', { class: 'sag' },
        el('button', { class: 'btn kirmizi kucuk', onclick: () => kaydet(a => { a.ekSorular.splice(idx, 1); }, true) }, 'Sil'))));

    const ozelKutu = el('div', { style: { marginTop: '12px' } },
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' } },
        el('b', {}, '➕ İdareye Özel Ek Sorular (İsteğe Bağlı)'),
        btn('+ Özel Soru Ekle', () => kaydet(a => {
          a.ekSorular.push({ id: 'ozel_' + Date.now().toString(36), aktif: true, zorunlu: false, tip: 'text', baslik: '', secenekler: [] });
          a.sablon = 'ozel';
        }, true), 'kucuk ana')),
      ozelSatirlar.length
        ? tablo([
            { ad: 'Aktif', sinif: 'orta', genislik: '55px' },
            'Soru Başlığı',
            { ad: 'Yanıt Türü', genislik: '150px' },
            'Seçenekler (virgülle ayırın)',
            { ad: 'Zorunlu', sinif: 'orta', genislik: '80px' },
            { ad: '', genislik: '60px' },
          ], ozelSatirlar)
        : el('div', { style: { fontSize: '12px', color: 'var(--muted)' } },
            'İsterseniz "DYK / Kulüp gününüz", "Seçmeli ders isteğiniz" gibi istediğiniz kadar özel soru ekleyebilirsiniz; yanıtları içe aktarımda öğretmenin not alanında görünür.'));

    kap.appendChild(kart('1 • Formu Özelleştirin (İstediğiniz Soruları Açıp Kapatın / Düzenleyin)', el('div', {},
      el('div', { class: 'uyari bilgi' },
        'Hazır şablonlardan biriyle başlayıp dilediğiniz soruyu açıp kapatabilir, başlığını değiştirebilir, sırasını kaydırabilir veya kendi özel sorularınızı ekleyebilirsiniz. ' +
        'İlk iki soru (Öğretmen kodu ve Ad soyad) eşleştirme için sabittir.'),
      el('div', { style: { fontWeight: '600', fontSize: '12.5px', marginBottom: '5px' } }, 'Hızlı şablonlar:'),
      sablonBar,
      metaAlanlar,
      tablo([
        { ad: 'Ekle', sinif: 'orta', genislik: '50px' },
        'Soru Başlığı ve Seçenekler (Düzenlenebilir)',
        { ad: 'Zorunlu', sinif: 'orta', genislik: '90px' },
        { ad: 'Sıra', sinif: 'sag', genislik: '82px' },
      ], soruSatirlari),
      ozelKutu,
      el('div', { style: { marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' } },
        btn('📋 Öğretmen Kodlarını İndir (.csv)', () => save(Store.csvUret([[kod, ad, 'Branş'], ...s.ogretmenler.map(o => [o.id, o.ad, o.brans])]), 'Ogretmen-kodlari', 'csv')),
        btn('📥 Örnek Yanıt CSV İndir (Test için)', () => save(ornekCsv(Store.get(), ay), 'Ornek-Form-Yanitlari', 'csv'))))));

    onizlemeGuncelle();

    /* ---- 2) Google Form Apps Script Kodu & Canlı Önizleme ---- */
    kap.appendChild(kart('2 • Google Form Oluşturun (Apps Script)', el('div', {},
      el('p', {}, 'Okul hesabınızla script.google.com/create adresini açın, aşağıdaki kodu yapıştırıp formOlustur işlevini bir kez çalıştırın. Oluşan paylaşım bağlantısını öğretmenlerle (WhatsApp veya Google Classroom üzerinden) paylaşın.'),
      el('div', { class: 'satir', style: { marginBottom: '10px' } },
        btn('📋 Kodu Kopyala', async () => {
          try { await navigator.clipboard.writeText(code.value); bildir('Apps Script kodu kopyalandı.', 'iyi'); }
          catch { code.focus(); code.select(); bildir('Kodu Ctrl+C / ⌘C ile kopyalayın.'); }
        }, 'ana'),
        btn('💾 Betik Olarak Kaydet (.gs)', () => save(code.value, 'FormOlustur', 'gs'))),
      el('details', { open: true, style: { marginBottom: '10px' } },
        el('summary', { style: { cursor: 'pointer', fontWeight: '600', marginBottom: '6px' } }, '👁️ Form Önizlemesi (Öğretmenlerin göreceği sorular)'),
        canliOzet),
      el('details', {}, el('summary', { style: { cursor: 'pointer' } }, 'Google Apps Script kodunu göster'), code))));

    /* ---- 3) Yanıt CSV İçe Aktarım + Zümre Çakışma Kontrolü + Önce/Sonra Önizleme ---- */
    kap.appendChild(kart('3 • Yanıtları İçeri Alın ve Çakışmaları Denetleyin', el('div', {},
      el('p', {}, 'Google E-Tablolar’da yanıt sekmesini açın → Dosya → İndir → CSV seçin. Aşağıdaki düğmeyle yükleyin: önce şube bölüşümü, rehberlik ve çakışmalar kontrol edilir; onaylamadan hiçbir şey değişmez.'),
      el('div', { class: 'uyari bilgi' },
        'Esnek içe aktarım: Yalnızca CSV dosyanızda bulunan sütunlar güncellenir. Kesin boş günler ve mevcut kapalı saatler korunur. Aynı branştan iki öğretmen aynı şubeyi veya aynı sınıf rehberliğini seçtiyse önce size sorulur.'),
      btn('📂 Yanıt CSV Dosyasını İncele (Önce / Sonra)', async () => {
        try {
          const f = await api.file.openText('Yanıtlar', ['csv', 'tsv', 'txt']);
          if (!f.ok) { if (!f.canceled) throw Error(f.error); return; }
          const guncel = Store.get();
          const rows = oku(guncel, f.text, ayarAl(guncel));
          const onceSnap = JSON.stringify({ o: guncel.ogretmenler, d: guncel.dagitim, c: guncel.siniflar });
          const cakismaKarar = {};
          let eskiSubeleriBosalt = true;

          const icerik = el('div');

          // Çakışma çözüm kutusu
          if (rows.cakismalar.length) {
            const ckSatir = rows.cakismalar.map(ck => {
              cakismaKarar[ck.anahtar] = ''; // Varsayılan: dokunma, idareci seçsin
              const secOpts = [
                { deger: '', ad: '— Dokunma (mevcut kalsın) —' },
                ...ck.adaylar.map(a => ({ deger: a.ogrId, ad: a.ogrAd })),
              ];
              return el('tr', {},
                el('td', {}, el('b', {}, ck.sinifAd), ' · ', ck.dersAd, ck.saat ? ' (' + ck.saat + 's)' : ''),
                el('td', {}, ck.adaylar.map(a => a.ogrAd).join('  ↔  ')),
                el('td', {}, secim(secOpts, '', v => { cakismaKarar[ck.anahtar] = v; })));
            });
            icerik.appendChild(el('div', { class: 'uyari hata', style: { marginBottom: '12px' } },
              el('b', {}, '🚨 ' + rows.cakismalar.length + ' Çakışma Tespit Edildi (Aynı sınıfı/rehberliği birden fazla öğretmen seçmiş):'),
              el('div', { style: { fontSize: '12px', margin: '4px 0 8px' } }, 'Aşağıdan hangisine verileceğini seçin; seçilmeyen çakışmalarda mevcut atama korunur.'),
              tablo(['Sınıf · Ders', 'İsteyen Öğretmenler', 'Kime Verilsin?'], ckSatir)));
          }

          if (rows.uyarilar.length) {
            icerik.appendChild(el('div', { class: 'uyari dikkat', style: { marginBottom: '10px' } },
              el('b', {}, '⚠️ Notlar (' + rows.uyarilar.length + '):'),
              el('ul', {}, rows.uyarilar.slice(0, 8).map(u => el('li', { text: u })))));
          }

          const subeVar = rows.some(r => r.subeSecimiVar);
          const rehVar = rows.some(r => r.rehberSecimiVar);
          if (subeVar) {
            icerik.appendChild(el('div', { style: { marginBottom: '10px' } },
              onayKutu('Formda şube işaretleyen öğretmenin listede seçmediği eski şubelerini boşalt (zümre yeni bölüşümünü temiz uygula)', eskiSubeleriBosalt, v => { eskiSubeleriBosalt = v; })));
          }

          const basliklar = ['Öğretmen'];
          if (subeVar) basliklar.push('Şubeler (Önce → Sonra)');
          if (rehVar) basliklar.push('Rehberlik (Önce → Sonra)');
          basliklar.push('İstekler & Nöbet (Sonra)');
          if (rows.some(r => r.notMetni)) basliklar.push('Not / Özel Yanıt');

          const tabloSatir = rows.map(r => {
            const hucreler = [
              el('td', {}, el('b', {}, r.ad), r.brans ? el('div', { style: { fontSize: '11px', color: 'var(--muted)' } }, r.brans) : null),
            ];
            if (subeVar) {
              hucreler.push(el('td', {},
                r.subeSecimiVar
                  ? el('div', {},
                      el('div', { style: { fontSize: '11px', color: 'var(--muted)' } }, 'Önce: ' + (r.eskiSubeler.join(', ') || '—')),
                      el('div', { style: { fontWeight: '600', color: '#0369a1' } }, 'Sonra: ' + (r.yeniSubeler.join(', ') || '—') + ' (' + r.yeniYukSaat + 's)'))
                  : el('span', { style: { color: 'var(--muted)' } }, 'Değişmez')));
            }
            if (rehVar) {
              hucreler.push(el('td', {},
                r.rehberSecimiVar
                  ? el('span', {}, r.eskiRehberAd + ' → ', el('b', { style: { color: '#0d9488' } }, r.yeniRehberSinifAd))
                  : el('span', { style: { color: 'var(--muted)' } }, 'Değişmez')));
            }
            hucreler.push(el('td', {}, r.ozet));
            if (rows.some(x => x.notMetni)) hucreler.push(el('td', { style: { fontSize: '11.5px' } }, r.notMetni || '—'));
            return el('tr', {}, hucreler);
          });

          icerik.appendChild(tablo(basliklar, tabloSatir));

          modal('🔍 Form Yanıtlarını Karşılaştırın • ' + rows.length + ' öğretmen (Henüz Uygulanmadı)', icerik, [
            { text: 'Vazgeç' },
            {
              text: '✅ Onayla ve Dağıtım + Tercihleri Uygula',
              sinif: 'ana',
              onclick: () => {
                const simdi = Store.get();
                if (JSON.stringify({ o: simdi.ogretmenler, d: simdi.dagitim, c: simdi.siniflar }) !== onceSnap) {
                  return bildir('Proje verileri değişti. Lütfen CSV dosyasını yeniden açın.', 'hata');
                }
                Store.guncelle(st => uygula(st, rows, { eskiSubeleriBosalt, cakismaKarar }));
                bildir(rows.length + ' öğretmenin yanıtı uygulandı' + (subeVar ? ' (şube dağıtımı ve rehberlik güncellendi).' : '.'), 'iyi', 5000);
                App.goster(subeVar ? 'ogrDagitim' : 'istekler');
              },
            },
          ], '92vw');
        } catch (e) {
          bildir(e.message || String(e), 'hata', 8500);
        }
      }, 'ana'))));
  };
})(window);
