'use strict';
/* PDF / yazdırma için HTML üretimi */

(function (global) {

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function bugun() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear();
  }

  const STIL = `
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; margin: 0; color: #111; font-size: 11pt; }
  .sayfa { page-break-after: always; padding: 0; }
  .sayfa:last-child { page-break-after: auto; }
  .ust { text-align: center; margin-bottom: 7px; }
  .ust .okul { font-size: 13pt; font-weight: 700; letter-spacing: .3px; }
  .ust .yil { font-size: 10.5pt; color: #333; }
  .ust .baslik { font-size: 14pt; font-weight: 700; margin-top: 4px; }
  .ust .alt { font-size: 9.5pt; color: #555; margin-top: 2px; }
  table.p { width: 100%; border-collapse: collapse; table-layout: fixed; }
  table.p th, table.p td { border: 1px solid #333; padding: 2px 3px; text-align: center; vertical-align: middle; }
  table.p th { background: #e8edf5; font-size: 10pt; font-weight: 700; padding: 4px 3px; }
  table.p td { height: 52px; }
  table.p.r5 td { height: 82px; } table.p.r6 td { height: 70px; }
  table.p.r7 td { height: 62px; } table.p.r8 td { height: 55px; }
  table.p.r9 td { height: 49px; } table.p.r10 td { height: 44px; }
  table.p.r11 td { height: 40px; } table.p.r12 td { height: 37px; }
  table.p td.saat { background: #f2f5fa; width: 58px; font-size: 8.5pt; font-weight: 700; }
  table.p td .ders { font-weight: 700; font-size: 10.5pt; line-height: 1.15; }
  table.p td .kisi { font-size: 8.5pt; color: #333; line-height: 1.15; margin-top: 1px; }
  table.p td .yer { font-size: 7.5pt; color: #555; }
  table.p td.bosluk { background: repeating-linear-gradient(45deg,#fafafa,#fafafa 5px,#eee 5px,#eee 10px); }
  table.p td.nobet { background: #ffedd5; font-weight: 700; color: #9a3412; }
  table.p tr.ogle td { border-bottom: 3px double #333; }
  .imza { margin-top: 14px; text-align: center; }
  .imza .ad { font-size: 13pt; font-weight: 700; letter-spacing: .3px; }
  .imza .not { font-size: 9pt; color: #444; margin-top: 2px; }
  .liste { margin-top: 9px; font-size: 9pt; }
  .liste table { width: 100%; border-collapse: collapse; }
  .liste th, .liste td { border: 1px solid #999; padding: 2px 5px; text-align: left; }
  .liste th { background: #f0f3f8; font-size: 8.5pt; }
  .liste .col2 { column-count: 2; column-gap: 14px; }
  .nb { font-size: 9.5pt; margin-top: 6px; text-align: center; }
  .nb b { background: #ffedd5; padding: 2px 8px; border-radius: 3px; }
  table.nobetT { width: 100%; border-collapse: collapse; font-size: 10pt; }
  table.nobetT th, table.nobetT td { border: 1px solid #333; padding: 5px 7px; text-align: left; vertical-align: top; }
  table.nobetT th { background: #e8edf5; font-weight: 700; text-align: center; }
  table.nobetT td.gun { background: #f2f5fa; font-weight: 700; text-align: center; width: 90px; }
  .kucukNot { font-size: 8pt; color: #666; text-align: right; margin-top: 5px; }
  .onayBlok { margin-top: 16px; width: 100%; display: table; }
  .onayBlok .hucre { display: table-cell; text-align: center; font-size: 10pt; }
  .onayBlok .unvan { font-weight: 600; }
  .onayBlok .kisi { margin-top: 26px; font-weight: 700; border-top: 1px solid #333;
    display: inline-block; padding-top: 3px; min-width: 150px; }
  table.dz { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  table.dz th, table.dz td { border: 1px solid #333; padding: 4px 6px; text-align: left; }
  table.dz th { background: #e8edf5; font-weight: 700; text-align: center; font-size: 9pt; }
  table.dz td.orta, table.dz th.orta { text-align: center; }
  table.dz tr.toplam td { background: #f2f5fa; font-weight: 700; }
  table.dz tr:nth-child(even) td { background: #fbfcfe; }
  table.dz tr.toplam td { background: #eef2f8; }
  `;

  function sayfaSar(icerik) {
    return '<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>' + STIL + '</style></head><body>' +
      icerik + '</body></html>';
  }

  function ustBilgi(s, baslik, alt) {
    return '<div class="ust">' +
      (s.meta.okulAdi ? '<div class="okul">' + esc(s.meta.okulAdi) + '</div>' : '') +
      '<div class="yil">' + esc(s.meta.egitimYili) + ' Eğitim-Öğretim Yılı · ' + esc(s.meta.donem) + (s.yayin?.no ? ' · Sürüm '+esc(s.yayin.no) : '') + '</div>' +
      '<div class="baslik">' + esc(baslik) + '</div>' +
      (alt ? '<div class="alt">' + alt + '</div>' : '') +
      '</div>';
  }

  /** İmza / onay bloğu — Okul Ayarları'ndan girilen unvan ve isimlerle */
  function onayBloku(s) {
    const ck = s.cikti || {};
    if (ck.imzaGoster === false) return '';
    const liste = (ck.imzalar || []).filter(x => x && (x.unvan || x.ad));
    if (!liste.length) return '';
    return '<div class="onayBlok">' + liste.map(x =>
      '<div class="hucre"><div class="unvan">' + esc(x.unvan || '') + '</div>' +
      '<div class="kisi">' + esc(x.ad || '') + '</div></div>').join('') + '</div>';
  }

  /* ---------------- Öğretmen programı ---------------- */
  function ogretmenSayfa(s, ogretmenId) {
    const o = Store.ogretmen(ogretmenId);
    if (!o) return '';
    const G = s.ayarlar.gunler;
    const cetvel=Store.ogretmenSaatleri(s,ogretmenId), H=cetvel.length;
    const tab=G.map((_,g)=>cetvel.map(z=>z.gunler[g]));
    const nobet = (s.nobet.atama || {})[ogretmenId];
    const nobetYaz = s.nobet.programaYaz !== false;
    const yerAdi = nobet && nobet.yerId ? ((s.nobet.yerler || []).find(y => y.id === nobet.yerId) || {}).ad : null;

    let h = '<div class="sayfa">';
    h += ustBilgi(s, 'HAFTALIK DERS PROGRAMI',
      (o.brans ? esc(o.brans) + ' &nbsp;·&nbsp; ' : '') + 'Düzenleme Tarihi: ' + bugun());

    if (nobetYaz && nobet) {
      h += '<div class="nb"><b>NÖBET: ' + esc(G[nobet.gun]) + (yerAdi ? ' — ' + esc(yerAdi) : '') + '</b></div>';
    }

    h += '<table class="p r' + Math.min(12, Math.max(5, H)) + '"><tr><th class="saat">Saat</th>' +
      G.map(g => '<th>' + esc(g) + '</th>').join('') + '</tr>';

    for (let i = 0; i < H; i++) {
      const c = cetvel[i] || { bas: '', bit: '' };
      const ikili=s.ayarlar.ogretimSekli==='ikili';
      const grup=ikili ? (c.grup==='ogle'?'Öğle ':'Sabah ') : '';
      const ogle = !ikili && s.ayarlar.ogleArasiSonrasi === i + 1;
      h += '<tr' + (ogle ? ' class="ogle"' : '') + '><td class="saat">' + grup + (c.saat+1) + '.<br>' + c.bas + '<br>' + c.bit + '</td>';
      for (let d = 0; d < G.length; d++) {
        const v = tab[d][i];
        if (v) {
          const ders = Store.ders(v.dersId);
          h += '<td><div class="ders">' + esc(Store.sinifAdi(v.sinifId)) + '</div>' +
            '<div class="kisi">' + esc(ders ? ders.ad : '') + '</div>' +
            (v.derslikId ? '<div class="yer">' + esc((Store.derslik(v.derslikId) || {}).ad || '') + '</div>' : '') + '</td>';
        } else if (nobetYaz && nobet && nobet.gun === d) {
          h += '<td class="nobet">NÖBET' + (yerAdi ? '<div class="yer">' + esc(yerAdi) + '</div>' : '') + '</td>';
        } else h += '<td class="bosluk"></td>';
      }
      h += '</tr>';
    }
    h += '</table>';

    const toplam = tab.flat().filter(Boolean).length;
    h += '<div class="imza"><div class="ad">' + esc(o.ad) + ' · ' + esc(o.id) + '</div>' +
      '<div class="not">Haftalık ders saati: ' + toplam + '</div></div>';
    h += onayBloku(s);
    h += '</div>';
    return h;
  }

  /* ---------------- Sınıf programı ---------------- */
  function sinifSayfa(s, sinifId) {
    const c = Store.sinif(sinifId);
    if (!c || !s.program || !s.program[sinifId]) return '';
    const G = s.ayarlar.gunler;
    const gu = Solver.sinifGunUzunluklari(s, c);
    const H = Math.max.apply(null, gu);
    const cetvel = Store.saatCetveli(c.grup);
    const prog = s.program[sinifId];
    const rehber = c.rehberOgretmenId ? Store.ogretmenAdi(c.rehberOgretmenId) : null;

    let h = '<div class="sayfa">';
    h += ustBilgi(s, esc(c.ad) + ' SINIFI HAFTALIK DERS PROGRAMI',
      (rehber ? 'Rehber Öğretmen: <b>' + esc(rehber) + '</b> &nbsp;·&nbsp; ' : '') +
      'Oluşturma Tarihi: ' + bugun());

    h += '<table class="p r' + Math.min(12, Math.max(5, H + 2)) + '"><tr><th class="saat">Saat</th>' +
      G.map(g => '<th>' + esc(g) + '</th>').join('') + '</tr>';

    for (let i = 0; i < H; i++) {
      const ct = cetvel[i] || { bas: '', bit: '' };
      const ogle = s.ayarlar.ogleArasiSonrasi === i + 1;
      h += '<tr' + (ogle ? ' class="ogle"' : '') + '><td class="saat">' + (i + 1) + '.<br>' + ct.bas + '<br>' + ct.bit + '</td>';
      for (let d = 0; d < G.length; d++) {
        if (i >= gu[d]) { h += '<td class="bosluk"></td>'; continue; }
        const v = prog[d] && prog[d][i];
        if (v) {
          const ders = Store.ders(v.dersId);
          h += '<td><div class="ders">' + esc(ders ? ders.ad : '') + '</div>' +
            '<div class="kisi">' + esc(Store.ogretmenAdi(v.ogretmenId)) + '</div>' +
            (v.derslikId ? '<div class="yer">' + esc((Store.derslik(v.derslikId) || {}).ad || '') + '</div>' : '') + '</td>';
        } else h += '<td class="bosluk"></td>';
      }
      h += '</tr>';
    }
    h += '</table>';

    // Alt kısım: dersler ve öğretmenleri
    const liste = s.dagitim.filter(a => a.sinifId === sinifId)
      .map(a => ({ ders: Store.dersAdi(a.dersId), ogr: Store.ogretmenAdi(a.ogretmenId), saat: a.haftalikSaat }))
      .sort((a, b) => a.ders.localeCompare(b.ders, 'tr'));

    h += '<div class="liste"><table><tr><th style="width:34%">Ders</th><th>Öğretmen</th><th style="width:60px">Saat</th>' +
      '<th style="width:34%">Ders</th><th>Öğretmen</th><th style="width:60px">Saat</th></tr>';
    for (let i = 0; i < liste.length; i += 2) {
      const a = liste[i], b = liste[i + 1];
      h += '<tr><td>' + esc(a.ders) + '</td><td>' + esc(a.ogr) + '</td><td>' + a.saat + '</td>' +
        (b ? '<td>' + esc(b.ders) + '</td><td>' + esc(b.ogr) + '</td><td>' + b.saat + '</td>' : '<td></td><td></td><td></td>') + '</tr>';
    }
    h += '</table></div>';
    h += onayBloku(s);
    h += '</div>';
    return h;
  }

  /* ---------------- Nöbet çizelgesi ---------------- */
  function nobetSayfa(s) {
    const G = s.ayarlar.gunler;
    const yerler = s.nobet.yerler || [];
    const atama = s.nobet.atama || {};

    let h = '<div class="sayfa">';
    h += ustBilgi(s, 'ÖĞRETMEN NÖBET ÇİZELGESİ', 'Oluşturma Tarihi: ' + bugun());

    if (yerler.length) {
      h += '<table class="nobetT"><tr><th style="width:90px">Gün</th>' +
        yerler.map(y => '<th>' + esc(y.ad) + '</th>').join('') + '</tr>';
      G.forEach((g, d) => {
        h += '<tr><td class="gun">' + esc(g) + '</td>';
        yerler.forEach(y => {
          const kisiler = s.ogretmenler.filter(o => atama[o.id] && atama[o.id].gun === d && atama[o.id].yerId === y.id);
          h += '<td>' + (kisiler.length ? kisiler.map(k => esc(k.ad)).join('<br>') : '&nbsp;') + '</td>';
        });
        h += '</tr>';
      });
      h += '</table>';
      // yeri atanmamışlar
      const yersiz = s.ogretmenler.filter(o => atama[o.id] && !atama[o.id].yerId);
      if (yersiz.length) {
        h += '<div class="liste"><table><tr><th>Yeri belirlenmemiş nöbetçiler</th><th style="width:120px">Gün</th></tr>' +
          yersiz.map(o => '<tr><td>' + esc(o.ad) + '</td><td>' + esc(G[atama[o.id].gun]) + '</td></tr>').join('') +
          '</table></div>';
      }
    } else {
      h += '<table class="nobetT"><tr><th style="width:90px">Gün</th><th>Nöbetçi Öğretmenler</th></tr>';
      G.forEach((g, d) => {
        const kisiler = s.ogretmenler.filter(o => atama[o.id] && atama[o.id].gun === d);
        h += '<tr><td class="gun">' + esc(g) + '</td><td>' +
          (kisiler.length ? kisiler.map(k => esc(k.ad)).join(' &nbsp;·&nbsp; ') : '&nbsp;') + '</td></tr>';
      });
      h += '</table>';
    }

    const muaf = s.ogretmenler.filter(o => o.nobetTutmaz);
    if (muaf.length) {
      h += '<div class="kucukNot">Nöbetten muaf: ' + muaf.map(o => esc(o.ad)).join(', ') + '</div>';
    }
    h += onayBloku(s);
    h += '</div>';
    return h;
  }

  /* ---------------- Genel program (tüm sınıflar) ---------------- */
  function genelSayfa(s) {
    const G = s.ayarlar.gunler;
    const H = global.Views._maxSaat(s);
    let h = '';
    G.forEach((g, d) => {
      h += '<div class="sayfa">';
      h += ustBilgi(s, 'TOPLU DERS PROGRAMI — ' + esc(g).toLocaleUpperCase('tr'), 'Oluşturma Tarihi: ' + bugun());
      h += '<table class="p"><tr><th class="saat">Sınıf</th>';
      for (let i = 0; i < H; i++) h += '<th>' + (i + 1) + '. ders</th>';
      h += '</tr>';
      s.siniflar.forEach(c => {
        const gu = Solver.sinifGunUzunluklari(s, c);
        h += '<tr><td class="saat">' + esc(c.ad) + (s.ayarlar.ogretimSekli==='ikili' ? (c.grup==='ogle'?' Öğle':' Sabah'):'') + '</td>';
        for (let i = 0; i < H; i++) {
          if (i >= gu[d]) { h += '<td class="bosluk"></td>'; continue; }
          const v = s.program[c.id] && s.program[c.id][d] && s.program[c.id][d][i];
          if (v) {
            const ders = Store.ders(v.dersId);
            h += '<td><div class="ders" style="font-size:9pt">' + esc(ders ? (ders.kisa || ders.ad) : '') + '</div>' +
              '<div class="kisi" style="font-size:7.5pt">' + esc(Store.ogretmenAdi(v.ogretmenId)) + '</div></td>';
          } else h += '<td class="bosluk"></td>';
        }
        h += '</tr>';
      });
      h += '</table>' + onayBloku(s) + '</div>';
    });
    return h;
  }

  /* ---------------- Günlük vekâlet çizelgesi ---------------- */
  function vekaletSayfa(s, v) {

    let h = '<div class="sayfa">';
    h += ustBilgi(s, 'GÜNLÜK VEKÂLET ÇİZELGESİ',
      esc(v.tarihYazi || '') + ' ' + esc(v.gunAd ? '(' + v.gunAd + ')' : ''));

    h += '<div class="nb" style="text-align:left;margin-bottom:6px"><b>Görevde olmayan öğretmenler:</b> ' +
      ((v.yoklar || []).map(id => esc(Store.ogretmenAdi(id))).join(' · ') || '—') + '</div>';

    h += '<table class="dz"><tr><th class="orta" style="width:70px">Saat</th>' +
      '<th class="orta" style="width:80px">Sınıf</th><th style="width:22%">Ders</th>' +
      '<th style="width:20%">Asıl Öğretmen</th><th style="width:20%">Vekil Öğretmen</th>' +
      '<th>Açıklama</th><th class="orta" style="width:70px">İmza</th></tr>';

    (v.dersler || []).forEach(d => {
      const vekil = d.secili ? Store.ogretmenAdi(d.secili) : '— boş —';
      h += '<tr><td class="orta">' + (d.saat + 1) + '. <span style="font-size:8pt;color:#555">' +
        esc(d.bas || Store.saatCetveli(Store.sinif(d.sinifId)?.grup,s)[d.saat]?.bas || '') + '</span></td>' +
        '<td class="orta"><b>' + esc(d.sinifAd) + '</b></td>' +
        '<td>' + esc(d.dersAd) + '</td>' +
        '<td>' + esc(d.yokOgretmenAd) + '</td>' +
        '<td><b>' + esc(vekil) + '</b></td>' +
        '<td>' + esc((v.sebepler || {})[d.anahtar] || '') + '</td>' +
        '<td></td></tr>';
    });
    if (!(v.dersler || []).length) h += '<tr><td colspan="7" class="orta">Vekâlet gerektiren ders yok.</td></tr>';
    h += '</table>';

    const bos = (v.dersler || []).filter(d => !d.secili).length;
    if (bos) h += '<div class="kucukNot" style="text-align:left;color:#b91c1c">' + bos +
      ' derse vekil atanamadı — bu saatlerde sınıflar birleştirilmeli veya serbest etkinlik yapılmalıdır.</div>';

    h += onayBloku(s);
    h += '</div>';
    return h;
  }

  /* ---------------- Ek ders puantajı ---------------- */
  function puantajSayfa(s, secenek) {
    const p = Store.puantaj(s, secenek);
    let h = '<div class="sayfa">';
    h += ustBilgi(s, 'TAHMİNİ EK DERS • ÖDEME BELGESİ DEĞİLDİR',
      esc(s.meta.donem || '') + ' &nbsp;·&nbsp; Düzenleme Tarihi: ' + bugun() +
      ' &nbsp;·&nbsp; Aylık katsayı: ' + p.secenek.hafta + ' hafta');

    h += '<table class="dz"><tr>' +
      '<th class="orta" style="width:34px">#</th><th style="width:20%">Adı Soyadı</th>' +
      '<th style="width:15%">Branşı</th>' +
      '<th class="orta" style="width:62px">Haftalık Ders</th>' +
      '<th class="orta" style="width:70px">Maaş Karşılığı</th>' +
      '<th class="orta" style="width:62px">Ek Ders</th>' +
      '<th class="orta" style="width:56px">Nöbet</th>' +
      '<th class="orta" style="width:70px">Hazırlık-Planlama</th>' +
      '<th class="orta" style="width:70px">Haftalık Toplam</th>' +
      '<th class="orta" style="width:64px">Aylık Toplam</th>' +
      '<th class="orta" style="width:64px">İmza</th></tr>';

    p.satirlar.forEach((r, i) => {
      h += '<tr><td class="orta">' + (i + 1) + '</td>' +
        '<td>' + esc(r.ad) + '</td><td>' + esc(r.brans) + '</td>' +
        '<td class="orta">' + r.yuk + '</td>' +
        '<td class="orta">' + r.aylikKarsiligi + '</td>' +
        '<td class="orta">' + r.ders + '</td>' +
        '<td class="orta">' + (r.nobet || '—') + '</td>' +
        '<td class="orta">' + (r.hazirlik || '—') + '</td>' +
        '<td class="orta"><b>' + r.haftalikEk + '</b></td>' +
        '<td class="orta"><b>' + r.aylikEk + '</b></td>' +
        '<td></td></tr>';
    });
    const t = p.toplam;
    h += '<tr class="toplam"><td class="orta"></td><td colspan="2">TOPLAM (' + p.satirlar.length + ' öğretmen)</td>' +
      '<td class="orta">' + t.yuk + '</td><td class="orta">' + t.aylikKarsiligi + '</td>' +
      '<td class="orta">' + t.ders + '</td><td class="orta">' + t.nobet + '</td>' +
      '<td class="orta">' + t.hazirlik + '</td><td class="orta">' + t.haftalikEk + '</td>' +
      '<td class="orta">' + t.aylikEk + '</td><td></td></tr>';
    h += '</table>';

    h += '<div class="kucukNot" style="text-align:left">' +
      'Ek ders = haftalık ders − maaş karşılığı ders saati. ' +
      'Nöbet karşılığı haftada ' + p.secenek.nobetSaati + ' saat olarak hesaplanmıştır. ' +
      (p.secenek.hazirlikDahil
        ? 'Hazırlık-planlama, girilen ders saatinin üçte biri (azami 3 saat) olarak eklenmiştir. '
        : 'Hazırlık-planlama bu çizelgeye dâhil edilmemiştir. ') +
      'Fiilî ödeme, ilgili ayın gün sayısına ve izin/rapor durumlarına göre değişir; ' +
      'bu çizelge planlama amaçlıdır.</div>';

    h += onayBloku(s);
    h += '</div>';
    return h;
  }

  /* ---------------- Dışa açılan üretici fonksiyonlar ---------------- */

  function ogretmenPdf(ogretmenId) { return sayfaSar(ogretmenSayfa(Store.get(), ogretmenId)); }
  function sinifPdf(sinifId) { return sayfaSar(sinifSayfa(Store.get(), sinifId)); }
  function nobetPdf() { return sayfaSar(nobetSayfa(Store.get())); }
  function genelPdf() { return sayfaSar(genelSayfa(Store.get())); }

  function topluOgretmenPdf(idler) {
    const s = Store.get();
    return sayfaSar((idler || s.ogretmenler.map(o => o.id)).map(id => ogretmenSayfa(s, id)).join(''));
  }
  function topluSinifPdf(idler) {
    const s = Store.get();
    return sayfaSar((idler || s.siniflar.map(c => c.id)).map(id => sinifSayfa(s, id)).join(''));
  }
  function hepsiPdf() {
    const s = Store.get();
    return sayfaSar(
      s.siniflar.map(c => sinifSayfa(s, c.id)).join('') +
      s.ogretmenler.map(o => ogretmenSayfa(s, o.id)).join('') +
      nobetSayfa(s) + genelSayfa(s));
  }

  function puantajPdf(secenek) { return sayfaSar(puantajSayfa(Store.get(), secenek)); }
  function vekaletPdf(v) { return sayfaSar(vekaletSayfa(Store.get(), v)); }

  global.Rapor = {
    ogretmenPdf, sinifPdf, nobetPdf, genelPdf, puantajPdf, vekaletPdf,
    topluOgretmenPdf, topluSinifPdf, hepsiPdf,
    ogretmenSayfa, sinifSayfa, nobetSayfa, puantajSayfa, vekaletSayfa,
    onayBloku, sayfaSar, bugun,
  };

})(window);
