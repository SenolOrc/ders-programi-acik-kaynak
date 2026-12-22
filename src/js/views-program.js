'use strict';
/* Program oluşturma, görüntüleme ve elle düzenleme */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let sonRapor = null, raporProje;
  V.subeAc=id=>{gorunum={tip:'sinif',id,gun:0};App.goster('program');};
  let gorunum = { tip: 'sinif', id: null, gun: 0 };

  /* ============================ PROGRAM OLUŞTUR ============================ */
  function dengeOzeti(s){
    let fazlaGun=0,bosluk=0;
    for(const o of s.ogretmenler){
      const gunler=global.Nobet.gunIstatistik(s,o.id);
      if(o.rol!=='idareci')fazlaGun+=Math.max(0,gunler.filter(g=>!g.adet).length-1);
      for(const g of gunler)bosluk+=g.bosluk;
    }
    return {fazlaGun,bosluk};
  }

  V.olustur = function (kap) {
    const s = Store.get();
    const yenile = UI.yenileyici(kap, V.olustur);
    if(raporProje!==s)sonRapor=null;
    const OA = Solver.onerilenAyar(s);   // okul büyüklüğüne göre önerilen ayarlar

    const kontrol = Solver.dogrula(s);

    if (kontrol.hatalar.length) {
      kap.appendChild(el('div', { class: 'uyari hata' },
        el('b', {}, 'Program oluşturulamaz — önce şu sorunları giderin:'),
        el('ul', {}, kontrol.hatalar.map(h => el('li', { html: UI.esc(h) })))));
    } else {
      kap.appendChild(el('div', { class: 'uyari iyi' }, '✔ Veriler tutarlı. Program oluşturmaya hazır.'));
    }
    if (kontrol.uyarilar.length) {
      kap.appendChild(el('div', { class: 'uyari dikkat' },
        el('b', {}, 'Uyarılar:'),
        el('ul', {}, kontrol.uyarilar.map(h => el('li', { html: UI.esc(h) })))));
    }

    const az = s.ogretmenler.filter(o=>o.rol!=='idareci' && Store.ogretmenYuku(o.id)<15);
    kap.appendChild(el('div',{class:'uyari bilgi'},'Öğretmenlerde en fazla bir boş gün ve en az ara boşluk hedeflenir. İdarecilerin ders günleri serbesttir. Ders yükleri dağıtımdan alınır.'));
    if(az.length)kap.appendChild(el('details',{class:'uyari dikkat'},
      el('summary',{},az.length+' öğretmenin haftalık yükü 15 saatin altında. Dağıtımı inceleyin.'),
      ...az.map(o=>el('div',{},o.ad+' · '+Store.ogretmenYuku(o.id)+' saat'))));
    const ayarKutu = el('div', { class: 'satir' },
      alan('Tam tur sayısı', girdi('number', s.solverAyar?.turSayisi || 3,
        v => Store.guncelle(d => { d.solverAyar = Object.assign({}, d.solverAyar, { turSayisi: Math.max(1, Math.min(5, Math.round(v || 3))) }); }),
        { min: 1, max: 5 }), 'Toplam süre turlar arasında paylaşılır. Her turdaki kurulumlar ayrı ayrı denenir.', 'g1'),
      alan('Tur içi kurulum sayısı', girdi('number', s.solverAyar?.deneme ?? OA.deneme,
        v => Store.guncelle(d => { d.solverAyar = Object.assign({}, d.solverAyar, { deneme: Math.max(1, Math.min(30, Math.round(v || OA.deneme))) }); }),
        { min: 1, max: 30 }), 'Her tam turda kaç kurulum deneneceğini belirler.', 'g1'),
      alan('Tur içi kurulum süresi (sn)', girdi('number', (s.solverAyar?.kurmaMs || OA.kurmaMs) / 1000,
        v => Store.guncelle(d => { d.solverAyar = Object.assign({}, d.solverAyar, { kurmaMs: (v || 2.5) * 1000 }); }),
        { min: 1, max: 30,step:0.001 }), null, 'g1'),
      alan('Azami toplam süre (sn)', girdi('number', s.solverAyar?.toplamSure || OA.toplamSure,
        v => Store.guncelle(d => { d.solverAyar = Object.assign({}, d.solverAyar, { toplamSure: v || null }); }),
        { min: 20, max: 1800 }),
        'Okul büyüdükçe artmalı. Bu süre dolarsa "en az kaç istekten feragat edilmeli" sorusu ' +
        'yarıda kalır ve gereğinden çok istek feda edilmiş görünür. ' +
        'Bu okul için önerilen: ' + OA.toplamSure + ' sn.', 'g2'),
      alan('İyileştirme süresi (sn)', girdi('number', (s.solverAyar?.iyilestirmeMs ?? OA.iyilestirmeMs) / 1000,
        v => Store.guncelle(d => { d.solverAyar = Object.assign({}, d.solverAyar, { iyilestirmeMs: (v ?? 1.8) * 1000 }); }),
        { min: 0, max: 60,step:0.001 }), 'Boşlukları ve sarkmaları azaltmak için.', 'g1'),
    );
    kap.appendChild(el('div', {class:'uyari bilgi'}, 'Sonuçlar geçerlilik, fazla boş gün sayısı, istek karşılama oranı, tam karşılanan istek sayısı ve ara boşluk sırasıyla değerlendirilir.'));

    const gunluk = el('div', { class: 'gunluk', style: { display: 'none' } });
    const ilerleme = el('div', { class: 'ilerleme', style: { display: 'none' } }, el('i'));
    const raporKutu = el('div');

    const btn = el('button', { class: 'btn ana', disabled: kontrol.hatalar.length > 0 }, '⚡ Programı Oluştur');
    let running=false, discard=false;
    const cancel=()=>{if(running){discard=true;global.api?.hesap?.durdur();}};
    const stop=el('button',{class:'btn kirmizi',disabled:true,onclick:cancel},'İptal');
    global.App?.temizleEkle(cancel);
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = '⏳ Hesaplanıyor...';
      gunluk.style.display = 'block'; ilerleme.style.display = 'block';
      UI.temizle(gunluk); UI.temizle(raporKutu);
      const t0 = Date.now();
      const yaz = (t, sinif) => {
        gunluk.appendChild(el('div', { class: sinif || 'info', text: t }));
        gunluk.scrollTop = gunluk.scrollHeight;
      };
      yaz('Program hesaplaması başladı...');

      const oto = Solver.onerilenAyar(s);
      const opt = Object.assign({ turSayisi: 3, deneme: oto.deneme, kurmaMs: oto.kurmaMs,
        iyilestirmeMs: oto.iyilestirmeMs }, s.solverAyar || {});
      // Süreler okul büyüklüğüne göre ölçeklenir; kullanıcı elle de girebilir.
      opt.toplamMs = ((s.solverAyar && s.solverAyar.toplamSure) || oto.toplamSure) * 1000;
      yaz('Ayarlar — tam tur ' + opt.turSayisi + ' · tur içi kurulum ' + opt.deneme + ' · kurma ' + (opt.kurmaMs / 1000) + ' sn · azami toplam ' +
        Math.round(opt.toplamMs / 1000) + ' sn' +
        ((s.solverAyar && Object.keys(s.solverAyar).length) ? '' : ' (okul büyüklüğüne göre otomatik)'));
      opt.onProgress = (p) => {
        if (p.asama === 'kurma') yaz('▶ ' + p.mesaj, 'warn');
        else if (p.asama === 'deneme') {
          const oran = Math.round(100 * p.yerlesen / Math.max(1, p.hedef));
          yaz('   kurulum ' + p.deneme + '/' + p.toplam + ' — yerleşen ders parçası: ' + p.yerlesen + '/' + p.hedef +
            ' (%' + oran + ')' + (p.maliyet != null ? ' · tercih puanı: ' + p.maliyet : ''));
          ilerleme.firstChild.style.width = Math.round(100 * p.deneme / p.toplam) + '%';
        }
      };

      const before=JSON.stringify(s);
      let unsub;
      running=true;discard=false;stop.disabled=false;
      try {
        let result;
        if(global.api?.hesap){
          unsub=api.on('hesap:durum',opt.onProgress);
          delete opt.onProgress;
          result=await api.hesap.baslat(s,opt);
        }else result=await Solver.cozAsync(s,opt);
        if(discard||result.iptal){yaz('İptal edildi. Önceki program korundu.','warn');return;}
        if(s!==Store.get()||JSON.stringify(s)!==before){yaz('Veriler değişti. Yeni sonuç uygulanmadı.','error');return;}
        const errors=result.ok?Yayin.denetle({...s,program:result.program},s.program):result.hatalar||[];
        if(result.secim){
          const kazanan=result.secim.kazanan;
          yaz('Seçilen: ' + (kazanan == null ? 'Geçerli sonuç yok' : kazanan === 0 ? 'Mevcut program' : kazanan + '. tur'), 'info');
          for(const a of result.secim.adaylar){
            const ad=a.tur === 0 ? 'Mevcut program' : a.tur + '. tur';
            if(!a.gecerli){yaz(ad+' · Geçersiz'+(a.hatalar?.length ? ' · '+a.hatalar.join(' / ') : ''),'warn');continue;}
            yaz(ad+' · Geçerli · '+(a.istek ? a.tam+'/'+a.istek+' istek tam karşılandı · Uyum %'+Number(a.oran).toFixed(1) : 'İstek yok')+
              ' · Ara boşluk '+a.bosluk+' · Fazla derssiz gün '+a.fazlaGun);
          }
        }else if(!result.ok){yaz('Geçerli sonuç yok.','warn');}
        if(result.ok&&!errors.length){
          if(result.mevcut){yaz('Mevcut geçerli program en iyi sonucu verdi. Korundu.', 'ok');sonRapor=null;return;}
          Store.guncelle(d=>{d.program=result.program;});
          global.Nobet?.otomatikAta(false);
          yaz('Program doğrulandı. Süre '+((Date.now()-t0)/1000).toFixed(1)+' sn. Kontrol ve Onay ekranını açın.','ok');
        }else {
          yaz('Eksik veya geçersiz sonuç. Önceki program korundu.','warn');
          errors.slice(0,15).forEach(h=>yaz(h,'error'));
        }
        sonRapor=result.rapor?{...result.rapor,tamam:result.ok&&!errors.length}:null;raporProje=s;
        if(sonRapor)raporKutu.appendChild(raporGoster({...sonRapor,tamam:result.ok&&!errors.length}));
      }catch(e){yaz(e.message,'error');}
      finally{
        running=false;stop.disabled=true;btn.disabled=false;btn.textContent='Yeniden oluştur';
        if(typeof unsub==='function')unsub();
      }
    });

    kap.appendChild(kart('Hesaplama Ayarları', el('div', {}, ayarKutu,
      el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, btn, stop, el('button',{class:'btn',onclick:()=>App.goster('yayin')},'Kontrol ve Onay'),
        el('span', { style: { color: 'var(--muted)', fontSize: '12px' } },
          'Kesin kurallar asla çiğnenmez; sığmayan istekler öncelik sırasına göre feda edilip raporlanır.')),
      ilerleme, gunluk)));

    kap.appendChild(raporKutu);
    if (sonRapor) raporKutu.appendChild(raporGoster(sonRapor));
  };

  function raporGoster(r) {
    const kut = el('div');

    kut.appendChild(el('div', { class: 'ozetKutu' },
      kutu(r.tamam ? 'Tamam' : 'Eksik', 'Durum', r.tamam ? 'var(--ok)' : 'var(--err)'),
      kutu(r.feragatler.length, 'Feda edilen istek'),
      kutu(r.ogretmenOzet.reduce((t, o) => t + o.bosluk, 0), 'Toplam boşluk'),
      kutu(r.ogretmenOzet.reduce((t, o) => t + o.sarkma, 0), 'Öğleye sarkma'),
      kutu(r.yerlesemeyen.length, 'Yerleşemeyen ders')));

    if (r.yerlesemeyen.length) {
      kut.appendChild(kart('❌ Yerleştirilemeyen Dersler',
        tablo(['Sınıf', 'Ders', 'Öğretmen', { ad: 'Saat', sinif: 'orta' }],
          r.yerlesemeyen.map(y => el('tr', {}, el('td', {}, y.sinif), el('td', {}, y.ders),
            el('td', {}, y.ogretmen), el('td', { class: 'orta' }, String(y.saat))))), null, true));
    }

    if (r.feragatler.length) {
      kut.appendChild(kart('⚖️ Feda Edilen İstekler ve Telafi Önerileri',
        el('div', {},
          el('div', { class: 'uyari dikkat' },
            'Aşağıdaki istekler aynı anda karşılanamadı. Öncelik puanı düşük olandan başlanarak feda edildi. ' +
            'Her satırda o öğretmene sunulabilecek alternatif kolaylık yazıyor.'),
          tablo(['Öğretmen', 'İstek Türü', 'İstek', { ad: 'Öncelik', sinif: 'orta', genislik: '70px' }, 'Telafi / Alternatif'],
            r.feragatler.map(f => el('tr', {},
              el('td', {}, el('b', {}, f.ogretmen)),
              el('td', {}, f.tip),
              el('td', {}, f.detay),
              el('td', { class: 'orta' }, String(f.oncelik)),
              el('td', { style: { color: '#166534' } }, f.telafi))))), null, false));
    }

    const sorunlu = r.ogretmenOzet.filter(o => o.bosluk > 0 || o.sarkma > 0);
    kut.appendChild(kart('👩‍🏫 Öğretmen Özeti' + (sorunlu.length ? ' — ' + sorunlu.length + ' öğretmende iyileştirilebilir durum' : ' — boşluk veya sarkma yok'),
      tablo(['Öğretmen', { ad: 'Haftalık Saat', sinif: 'orta' }, { ad: 'Boşluk', sinif: 'orta' },
        { ad: 'Öğleye Sarkma', sinif: 'orta' }, 'Gün Dağılımı'],
        r.ogretmenOzet.map(o => el('tr', {},
          el('td', {}, o.ad),
          el('td', { class: 'orta' }, String(o.toplam)),
          el('td', { class: 'orta' }, o.bosluk ? el('span', { class: 'etiket kirmizi' }, String(o.bosluk)) : el('span', { class: 'etiket yesil' }, '0')),
          el('td', { class: 'orta' }, o.sarkma ? el('span', { class: 'etiket sari' }, String(o.sarkma) + ' gün') : '—'),
          el('td', {}, el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
            o.gunDetay.map(g => el('span', { class: 'etiket ' + (g.adet === 0 ? 'yesil' : (g.bosluk ? 'kirmizi' : 'gri')) },
              g.gun.slice(0, 3) + ': ' + g.adet + (g.nobet ? ' ⛨' : '') + (g.bosluk ? ' (+' + g.bosluk + ' boşluk)' : ''))))),
        ))), null, true));

    return kut;
  }

  function kutu(deger, etiket, renk) {
    return el('div', { class: 'kutu' }, el('b', { style: renk ? { color: renk } : null }, String(deger)), el('span', {}, etiket));
  }

  /* ============================ PROGRAM GÖRÜNTÜLEME ============================ */
  V.program = function (kap) {
    const s = Store.get();
    if (!s.program) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html: 'Henüz program oluşturulmadı. <b>Program Oluştur</b> sayfasından başlayın.' }));
      return;
    }
    const yenile = UI.yenileyici(kap, V.program);
    if (!s.siniflar.length || !s.ogretmenler.length) {kap.appendChild(el('p',{},'Öğretmen ve sınıf tanımlarını tamamlayın.'));return;}
    const secilebilir=gorunum.tip==='ogretmen'?s.ogretmenler:s.siniflar;
    if(!secilebilir.some(c=>c.id===gorunum.id))gorunum.id=secilebilir[0].id;

    const tipSec = secim([{ deger: 'sinif', ad: 'Sınıf Programı' }, { deger: 'ogretmen', ad: 'Öğretmen Programı' },
      { deger: 'genel', ad: 'Genel Görünüm (gün bazlı)' }], gorunum.tip, v => {
        gorunum.tip = v;
        gorunum.id = v === 'sinif' ? (s.siniflar[0] || {}).id : (v === 'ogretmen' ? (s.ogretmenler[0] || {}).id : null);
        yenile();
      });

    const ust = el('div', { class: 'gorunumSec' }, el('b', {}, 'Görünüm:'), tipSec);

    if (gorunum.tip === 'sinif') {
      ust.appendChild(secim(s.siniflar.map(c => ({ deger: c.id, ad: c.ad })), gorunum.id, v => { gorunum.id = v; yenile(); }));
    } else if (gorunum.tip === 'ogretmen') {
      ust.appendChild(secim(s.ogretmenler.map(o => ({ deger: o.id, ad: o.ad+(o.gorev?' · '+o.gorev:'') })), gorunum.id, v => { gorunum.id = v; yenile(); }));
    } else {
      ust.appendChild(secim(s.ayarlar.gunler.map((g, i) => ({ deger: String(i), ad: g })), String(gorunum.gun), v => { gorunum.gun = Number(v); yenile(); }));
    }
    ust.appendChild(el('span', { style: { marginLeft: 'auto', color: 'var(--muted)', fontSize: '12px' } },
      gorunum.tip === 'sinif' ? 'Sürükleyin veya iki hücreyi Enter ile seçin. Esc iptal eder. Çift tık ya da K kilidi değiştirir.' : ''));
    kap.appendChild(ust);

    const kadro=s.ogretmenler.map(o=>{
      const gun=global.Nobet.gunIstatistik(s,o.id);
      return {o,yuk:gun.reduce((a,b)=>a+b.adet,0),bos:gun.filter(d=>!d.adet).length,
        ara:gun.reduce((a,b)=>a+b.bosluk,0)};
    });
    const og=kadro.filter(t=>t.o.rol!=='idareci');
    const incele=kadro.filter(t=>t.o.rol==='idareci'||t.ara||t.yuk<15||t.bos>1);
    kap.appendChild(el('details',{class:'uyari bilgi'},
      el('summary',{style:'cursor:pointer'},og.length+' öğretmen · '+(kadro.length-og.length)+' idareci · '+
        kadro.reduce((a,t)=>a+t.ara,0)+' saat ara boşluk · 15 saatin altında '+og.filter(t=>t.yuk<15).length+
        ' öğretmen · En az iki boş günü olan '+og.filter(t=>t.bos>1).length+' öğretmen'),
      el('p',{},'İdareciler ve inceleme gerektiren kayıtlar'),
      ...incele.map(t=>el('div',{},el('button',{class:'btn kucuk',onclick:()=>{
        gorunum={tip:'ogretmen',id:t.o.id,gun:0};yenile();
      }},t.o.ad), ' · '+(t.o.gorev||'Öğretmen')+' · '+t.yuk+' saat · '+t.bos+' derssiz gün · '+t.ara+' saat ara boşluk'))));
    if(global.Secici?.degerlendir){
      const ozet=global.Secici.degerlendir(s,s.program);
      kap.appendChild(el('details',{class:'uyari bilgi'},
        el('summary',{},'Öğretmen istekleri özeti'),
        el('div',{},!ozet.gecerli ? 'Program doğrulanamadı.' :
          (ozet.istek ? ozet.tam+' / '+ozet.istek+' istek tam karşılandı · Uyum %'+Number(ozet.oran).toFixed(1) : 'İstek yok')+
          ' · Ara boşluk '+ozet.bosluk+' saat · Fazla derssiz gün '+ozet.fazlaGun)));
    }
    const cakisma = Yayin.denetle(s);
    kap.appendChild(el('div',{class:'uyari bilgi'},Yayin.izin()?'Onaylı program':'Taslak • Çıktı için Kontrol ve Onay ekranına gidin.'));
    if (cakisma.length) {
      kap.appendChild(el('div', { class: 'uyari hata' }, el('b', {}, 'Kontrol gereken kayıtlar'),
        el('ul', {}, cakisma.slice(0, 12).map(c => el('li', { text: c })))));
    }

    if (gorunum.tip === 'sinif') kap.appendChild(sinifIzgara(s, gorunum.id, yenile));
    else if (gorunum.tip === 'ogretmen') kap.appendChild(ogretmenIzgara(s, gorunum.id));
    else kap.appendChild(genelIzgara(s, gorunum.gun));
  };

  function maxSaat(s) {
    let m = 1;
    s.siniflar.forEach(c => {
      Solver.sinifGunUzunluklari(s, c).forEach(n => { if (n > m) m = n; });
    });
    return m;
  }

  /* ---- Sınıf ızgarası (sürükle-bırak) ---- */
  function sinifIzgara(s, sinifId, yenile) {
    const G = s.ayarlar.gunler;
    const prog = s.program[sinifId] || [];
    let selected=null;
    function clear(){
      selected=null;
      t.querySelectorAll('td[data-gun]').forEach(q=>{q.classList.remove('uygun','kaynak');q.removeAttribute('aria-selected');});
    }
    function choose(pos,td){
      clear();selected=pos;td.classList.add('kaynak');td.setAttribute('aria-selected','true');
      t.querySelectorAll('td[data-gun]').forEach(q=>{
        if(q!==td&&!takasHatalari(s,pos,{sinifId,gun:+q.dataset.gun,saat:+q.dataset.saat}).length)q.classList.add('uygun');
      });
    }
    const sinif = Store.sinif(sinifId);
    const gu = Solver.sinifGunUzunluklari(s, sinif);
    const H = Math.max(...gu);
    const cetvel = Store.saatCetveli(sinif.grup);

    const t = el('table', { class: 'prog' });
    const thead = el('tr', {}, el('th', { class: 'saatBas' }, 'Saat'));
    G.forEach(g => thead.appendChild(el('th', {}, g)));
    t.appendChild(thead);

    for (let h = 0; h < H; h++) {
      const c = cetvel[h] || { bas: '', bit: '' };
      const tr = el('tr', {},
        el('td', { class: 'saatBas' + (s.ayarlar.ogleArasiSonrasi === h + 1 ? ' ogleCizgi' : '') },
          el('div', {}, (h + 1) + '.'), el('div', { style: { fontSize: '9px' } }, c.bas)));
      G.forEach((g, d) => {
        const td = el('td', { class: (s.ayarlar.ogleArasiSonrasi === h + 1 ? 'ogleCizgi ' : '') });
        if (h >= gu[d]) { td.classList.add('bos-h'); tr.appendChild(td); return; }
        const hucre = prog[d] && prog[d][h];
        const kilitAnahtar = sinifId + '|' + d + '|' + h;
        const kilitli = (s.kilitler || []).indexOf(kilitAnahtar) >= 0;
        if (kilitli) td.classList.add('kilitli');

        td.dataset.gun = d; td.dataset.saat = h;
        td.draggable = !!hucre&&!kilitli;
        td.tabIndex=0;
        const pos={sinifId,gun:d,saat:h};
        td.addEventListener('keydown',e=>{
          if(e.key==='Escape'){clear();return;}
          if(!hucre)return;
          if(e.key.toLowerCase()==='k'){e.preventDefault();td.dispatchEvent(new Event('dblclick'));return;}
          if(e.key==='Enter'||e.key===' '){
            e.preventDefault();
            if(kilitli)return bildir('Önce kilidi açın.','hata');
            if(selected){const from=selected;clear();tasi(from,pos,yenile);}
            else choose(pos,td);
          }
        });
        td.addEventListener('dragend',clear);

        if (hucre) {
          const ders = Store.ders(hucre.dersId);
          const renk = (ders && ders.renk) || '#94a3b8';
          td.appendChild(el('div', {
            class: 'hucre',
            style: { background: renk + '22', borderLeft: '3px solid ' + renk },
          },
            el('div', { class: 'd', text: ders ? (ders.kisa || ders.ad) : '?' }),
            el('div', { class: 'o', text: Store.ogretmenAdi(hucre.ogretmenId) }),
            hucre.derslikId ? el('div', { class: 'r', text: Store.derslik(hucre.derslikId)?.ad || '' }) : null));
          if (kilitli) td.appendChild(el('span', { class: 'kilit-ikon', 'aria-label': 'Kilitli' }, '🔒'));
          td.title = (ders ? ders.ad : '') + ' — ' + Store.ogretmenAdi(hucre.ogretmenId) +
            (kilitli ? '\n🔒 Kilitli' : '\nSürükleyerek taşıyın, çift tıklayarak kilitleyin');
        } else {
          td.appendChild(el('div', { class: 'hucre', style: { color: '#cbd5e1' } }, '—'));
        }

        td.addEventListener('dragstart', ev => {
          if (kilitli) { ev.preventDefault(); return bildir('Bu ders kilitli. Kilidi açmak için çift tıklayın.', 'hata'); }
          choose(pos,td);
          ev.dataTransfer.setData('text/plain', JSON.stringify({ sinifId, gun: d, saat: h }));
        });
        td.addEventListener('dragover', ev => { ev.preventDefault(); td.classList.add('surukle-uzeri'); });
        td.addEventListener('dragleave', () => td.classList.remove('surukle-uzeri'));
        td.addEventListener('drop', ev => {
          ev.preventDefault(); td.classList.remove('surukle-uzeri');
          let kaynak;
          try { kaynak = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch (_) { return; }
          if (!kaynak||!selected||kaynak.sinifId!==sinifId||selected.gun!==kaynak.gun||selected.saat!==kaynak.saat) return;
          clear();
          if (kilitli) return bildir('Hedef hücre kilitli.', 'hata');
          tasi(kaynak, { sinifId, gun: d, saat: h }, yenile);
        });
        td.addEventListener('dblclick', () => {
          if(!hucre&&!kilitli)return;
          Store.guncelle(st => {
            st.kilitler = st.kilitler || [];
            const i = st.kilitler.indexOf(kilitAnahtar);
            if (i >= 0) st.kilitler.splice(i, 1); else st.kilitler.push(kilitAnahtar);
          });
          yenile();
        });
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }

    const dersOzet = el('div', { style: { marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '5px' } },
      s.dagitim.filter(a => a.sinifId === sinifId).map(a => {
        const d = Store.ders(a.dersId);
        return el('span', { class: 'etiket', style: { background: ((d && d.renk) || '#999') + '22', color: '#334155' } },
          (d ? d.ad : '?') + ' · ' + Store.ogretmenAdi(a.ogretmenId) + ' · ' + a.haftalikSaat + ' saat');
      }));

    const sinifKilitSay = (s.kilitler || []).filter(k => k.startsWith(sinifId + '|')).length;
    const toplamKilitSay = (s.kilitler || []).length;
    return kart(sinif.ad + ' — Ders Programı', el('div', {}, t, dersOzet),
      [el('button', { class: 'btn kucuk', disabled: !sinifKilitSay, onclick: () => onay('<b>' + UI.esc(sinif.ad) + '</b> sınıfındaki ' + sinifKilitSay + ' kilit açılacak. Devam edilsin mi?', () => { Store.guncelle(st => { st.kilitler = (st.kilitler || []).filter(k => !k.startsWith(sinifId + '|')); }); bildir(sinif.ad + ' kilitleri açıldı.', 'iyi'); yenile(); }, 'Sınıf Kilitlerini Aç') }, '🔓 Bu Sınıfın Kilitlerini Aç' + (sinifKilitSay ? ' (' + sinifKilitSay + ')' : '')),
       el('button', { class: 'btn kirmizi kucuk', disabled: !toplamKilitSay, onclick: () => onay('Tüm okuldaki <b>' + toplamKilitSay + '</b> kilit açılacak. Devam edilsin mi?', () => { Store.guncelle(st => { st.kilitler = []; }); bildir('Tüm okul kilitleri açıldı.', 'iyi'); yenile(); }, 'Tüm Kilitleri Aç') }, '🔓 Tüm Okulu Aç' + (toplamKilitSay ? ' (' + toplamKilitSay + ')' : ''))]);
  }

  function takasHatalari(s,k,h){
    const errors=Solver.tasimaKontrol(s,s.program,k,h);
    if(errors.length)return errors;
    const p=s.program[k.sinifId].map(row=>row.slice());
    [p[k.gun][k.saat],p[h.gun][h.saat]]=[p[h.gun][h.saat],p[k.gun][k.saat]];
    return Yayin.denetle({...s,program:{...s.program,[k.sinifId]:p}},s.program);
  }
  function tasi(kaynak, hedef, yenile) {
    const s = Store.get();
    if (kaynak.sinifId === hedef.sinifId && kaynak.gun === hedef.gun && kaynak.saat === hedef.saat) return;
    const hatalar = takasHatalari(s,kaynak,hedef);
    const yap = () => {
      Store.guncelle(st => {
        const a = st.program[kaynak.sinifId][kaynak.gun][kaynak.saat];
        const b = st.program[hedef.sinifId][hedef.gun][hedef.saat];
        st.program[hedef.sinifId][hedef.gun][hedef.saat] = a;
        st.program[kaynak.sinifId][kaynak.gun][kaynak.saat] = b;
      });
      yenile();
    };
    if(hatalar.length)return bildir(hatalar[0],'hata',6000);
    yap();
  }

  /* ---- Öğretmen ızgarası ---- */
  function ogretmenIzgara(s, ogretmenId) {
    const G = s.ayarlar.gunler;
    const o = Store.ogretmen(ogretmenId);
    const cetvel = Store.ogretmenSaatleri(s,ogretmenId);
    const H=cetvel.length;
    const nobet = s.nobet.atama[ogretmenId];

    const t = el('table', { class: 'prog' });
    const thead = el('tr', {}, el('th', { class: 'saatBas' }, 'Saat'));
    G.forEach(g => thead.appendChild(el('th', {}, g)));
    t.appendChild(thead);

    const dolu=G.map((_,d)=>cetvel.map(x=>x.gunler[d]));

    for (let h = 0; h < H; h++) {
      const c = cetvel[h] || { bas: '' };
      const tr = el('tr', {}, el('td', { class: 'saatBas' + (s.ayarlar.ogleArasiSonrasi === h + 1 ? ' ogleCizgi' : '') },
        el('div', {}, c.no + '.'), el('div', { style: { fontSize: '10px' } }, c.bas+'–'+c.bit)));
      G.forEach((g, d) => {
        const td = el('td', {});
        const v = dolu[d][h];
        if (v) {
          const ders = Store.ders(v.dersId);
          const renk = (ders && ders.renk) || '#94a3b8';
          td.appendChild(el('div', { class: 'hucre', style: { background: renk + '22', borderLeft: '3px solid ' + renk } },
            el('div', { class: 'd', text: Store.sinifAdi(v.sinifId) }),
            el('div', { class: 'o', text: ders ? (ders.kisa || ders.ad) : '' })));
        } else if (nobet && nobet.gun === d) {
          td.classList.add('nobet-h');
          if (h === 0) td.appendChild(el('div', { class: 'hucre' }, 'NÖBET'));
        } else {
          td.appendChild(el('div', { class: 'hucre', style: { color: '#cbd5e1' } }, '—'));
        }
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }

    const toplam = dolu.flat().filter(Boolean).length;
    const bilgi = el('div', { style: { marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      el('span', { class: 'etiket mavi' }, 'Haftalık ' + toplam + ' saat'),
      o.brans ? el('span', { class: 'etiket gri' }, o.brans) : null,
      nobet ? el('span', { class: 'etiket sari' }, 'Nöbet: ' + G[nobet.gun] +
        (nobet.yerId ? ' — ' + (s.nobet.yerler.find(y => y.id === nobet.yerId) || {}).ad : '')) : null,
      o.nobetTutmaz ? el('span', { class: 'etiket kirmizi' }, 'Nöbet tutmaz') : null);

    return kart(o.ad + ' — Ders Programı', el('div', {}, t, bilgi));
  }

  function ogretmenTablosu(s, ogretmenId, H) {
    const G = s.ayarlar.gunler.length;
    const out = Array.from({ length: G }, () => new Array(H).fill(null));
    for (const sinifId in s.program) {
      const p = s.program[sinifId];
      for (let d = 0; d < G; d++) {
        if (!p[d]) continue;
        for (let h = 0; h < p[d].length && h < H; h++) {
          const c = p[d][h];
          if (c && c.ogretmenId === ogretmenId) out[d][h] = { sinifId, dersId: c.dersId, derslikId: c.derslikId };
        }
      }
    }
    return out;
  }

  /* ---- Genel görünüm ---- */
  function genelIzgara(s, gun) {
    const H = maxSaat(s);
    const t = el('table', { class: 'prog' });
    const thead = el('tr', {}, el('th', { class: 'saatBas' }, 'Sınıf'));
    for (let h = 0; h < H; h++) thead.appendChild(el('th', {}, (h + 1) + '. ders'));
    t.appendChild(thead);

    s.siniflar.forEach(c => {
      const gu = Solver.sinifGunUzunluklari(s, c);
      const tr = el('tr', {}, el('td', { class: 'saatBas', style: { fontWeight: '700' } }, c.ad));
      for (let h = 0; h < H; h++) {
        const td = el('td');
        if (h >= gu[gun]) { td.classList.add('bos-h'); tr.appendChild(td); continue; }
        const hucre = s.program[c.id] && s.program[c.id][gun] && s.program[c.id][gun][h];
        if (hucre) {
          const ders = Store.ders(hucre.dersId);
          const renk = (ders && ders.renk) || '#94a3b8';
          td.appendChild(el('div', { class: 'hucre', style: { background: renk + '22', borderLeft: '3px solid ' + renk } },
            el('div', { class: 'd', text: ders ? (ders.kisa || ders.ad) : '?' }),
            el('div', { class: 'o', text: Store.ogretmenAdi(hucre.ogretmenId) })));
        } else td.appendChild(el('div', { class: 'hucre', style: { color: '#cbd5e1' } }, '—'));
        tr.appendChild(td);
      }
      t.appendChild(tr);
    });

    return kart(s.ayarlar.gunler[gun] + ' — Tüm Sınıflar', t);
  }

  /* ---- Çakışma denetimi ---- */
  function cakismaKontrol(s){return Yayin.denetle(s);}

  V._ogretmenTablosu = ogretmenTablosu;
  V._maxSaat = maxSaat;
  V._sonRapor = () => sonRapor;

})(window);
