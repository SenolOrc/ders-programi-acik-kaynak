'use strict';
/* Program oluşturma, görüntüleme ve elle düzenleme */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let sonRapor = null, raporProje;
  let onarimOnizleme = null; // { oncekiRef, yeniState, onceki, yeni, seciciOnce, seciciYeni, oneri }
  let onarimCalisiyor = false;
  V.subeAc=id=>{gorunum={tip:'sinif',id,gun:0,enKotuLimit:10};App.goster('program');};
  V.enKotuAc=()=>{gorunum={tip:'enKotu',id:null,gun:0,enKotuLimit:10};App.goster('program');};
  let gorunum = { tip: 'sinif', id: null, gun: 0, enKotuLimit: 10 };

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
            yaz(ad+' · Geçerli · '+(a.istek ? a.tam+'/'+a.istek+' istek tam · Uyum %'+Number(a.oran).toFixed(1)+
              (a.istekliOgr!=null ? ' · '+(a.eksikOgr ? a.eksikOgr+'/'+a.istekliOgr+' öğretmenin isteği karşılanamadı' : a.istekliOgr+'/'+a.istekliOgr+' öğretmen tam') : '') : 'İstek yok')+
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

    if (r.celiskiAnalizi?.kokNedenler?.length) {
      kut.appendChild(kart('🔍 Çelişki Kök Nedenleri (Darboğaz / MUS Analizi)',
        el('div', {},
          el('div', { class: 'uyari dikkat' },
            'Yerleşemeyen dersleri en çok engelleyen kısıtlar aşağıda sıralanmıştır. ' +
            'Yasal koruma altındaki kısıtlara dokunmadan düşük öncelikli engelleri esnetin.'),
          tablo(['Darboğaz / Kısıt', { ad: 'Engel', sinif: 'orta', genislik: '70px' }, 'Önerilen Düzeltme'],
            r.celiskiAnalizi.kokNedenler.map(k => el('tr', {},
              el('td', {}, el('b', {}, k.etiket), k.yasalKoruma ? el('span', { class: 'etiket mavi', style: { marginLeft: '6px' } }, '🛡️ Yasal') : null),
              el('td', { class: 'orta' }, String(k.adet)),
              el('td', {}, k.onerilenEylem))))), null, false));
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
        ))),
      [el('button', { class: 'btn ana kucuk', onclick: () => V.enKotuAc() }, '⚠️ En Kötü Programları Gör')], true));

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
    const secilebilir = (gorunum.tip === 'ogretmen' || gorunum.tip === 'aktar') ? s.ogretmenler : s.siniflar;
    if (!secilebilir.some(c => c.id === gorunum.id)) gorunum.id = secilebilir[0].id;

    const tipSec = secim([
      { deger: 'sinif', ad: 'Sınıf Programı' },
      { deger: 'ogretmen', ad: 'Öğretmen Programı' },
      { deger: 'aktar', ad: '🔄 Öğretmenler Arası Ders Aktarma' },
      { deger: 'yerAktar', ad: '🏫 Derslik / Yer Aktarma' },
      { deger: 'genel', ad: 'Genel Görünüm (gün bazlı)' },
      { deger: 'enKotu', ad: '⚠️ En Kötü Programlar' },
    ], gorunum.tip, v => {
      gorunum.tip = v;
      gorunum.id = (v === 'sinif' || v === 'yerAktar') ? (s.siniflar[0] || {}).id : ((v === 'ogretmen' || v === 'aktar') ? (s.ogretmenler[0] || {}).id : null);
      yenile();
    });

    const ust = el('div', { class: 'gorunumSec' }, el('b', {}, 'Görünüm:'), tipSec);

    if (gorunum.tip === 'sinif') {
      ust.appendChild(secim(s.siniflar.map(c => ({ deger: c.id, ad: c.ad })), gorunum.id, v => { gorunum.id = v; yenile(); }));
    } else if (gorunum.tip === 'ogretmen') {
      ust.appendChild(secim(s.ogretmenler.map(o => {
        const gun = global.Nobet?.gunIstatistik ? Nobet.gunIstatistik(s, o.id) : [];
        const yuk = gun.reduce((a, b) => a + b.adet, 0);
        const nbG = s.nobet?.atama?.[o.id]?.gun;
        const normBos = gun.reduce((a, b) => a + (b.gun === nbG ? 0 : b.bosluk), 0);
        return { deger: o.id, ad: o.ad + (o.brans ? ' · ' + o.brans : '') + ' (' + yuk + 's' + (normBos ? ' · ⚠️ ' + normBos + ' boş' : '') + ')' };
      }), gorunum.id, v => { gorunum.id = v; yenile(); }));
    } else if (gorunum.tip === 'aktar') {
      ust.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--muted)' } }, 'Kaynak öğretmenden ders seçin → müsait (yeşil) öğretmene tek tıkla aktarın.'));
    } else if (gorunum.tip === 'yerAktar') {
      ust.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--muted)' } }, 'Sınıftan ders seçin → o saatte boş (yeşil) olan derslik/atölyeye tek tıkla atayın.'));
    } else if (gorunum.tip === 'genel') {
      ust.appendChild(secim(s.ayarlar.gunler.map((g, i) => ({ deger: String(i), ad: g })), String(gorunum.gun), v => { gorunum.gun = Number(v); yenile(); }));
    } else {
      ust.appendChild(secim([
        { deger: '10', ad: 'En kötü 10 öğretmen' },
        { deger: '20', ad: 'En kötü 20 öğretmen' },
        { deger: '0', ad: 'Tüm öğretmenler (sıralı)' },
      ], String(gorunum.enKotuLimit ?? 10), v => { gorunum.enKotuLimit = Number(v); yenile(); }));
    }
    if (gorunum.tip !== 'aktar') {
      ust.appendChild(el('button', { class: 'btn kucuk', onclick: () => { gorunum.tip = 'aktar'; if (!s.ogretmenler.some(o => o.id === gorunum.id)) gorunum.id = s.ogretmenler[0].id; yenile(); } }, '🔄 Ders Aktar'));
    }
    if (gorunum.tip !== 'yerAktar' && (s.derslikler || []).length) {
      ust.appendChild(el('button', { class: 'btn kucuk', onclick: () => { gorunum.tip = 'yerAktar'; if (!s.siniflar.some(c => c.id === gorunum.id)) gorunum.id = s.siniflar[0].id; yenile(); } }, '🏫 Yer Aktar'));
    }
    if (gorunum.tip !== 'enKotu') {
      ust.appendChild(el('button', { class: 'btn kucuk', onclick: () => { gorunum.tip = 'enKotu'; yenile(); } }, '⚠️ En Kötüler'));
    }
    if (typeof V.kadroDegisiklikModal === 'function') {
      ust.appendChild(el('button', {
        class: 'btn kucuk',
        onclick: () => V.kadroDegisiklikModal(gorunum.tip === 'ogretmen' ? 'istekUyarla' : 'devir', gorunum.tip === 'ogretmen' ? gorunum.id : null, yenile),
      }, '🔄 Kadro / İstek Uyarla'));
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
      const ogrSayTxt = !ozet.gecerli ? 'Program doğrulanamadı.' :
        !ozet.istek ? 'Tanımlı öğretmen isteği yok' :
        'Uyum %' + Number(ozet.oran).toFixed(1) + ' · ' +
        (ozet.eksikOgr
          ? ozet.eksikOgr + ' / ' + ozet.istekliOgr + ' öğretmenin isteği karşılanamadı (' + ozet.tamOgr + ' tam)'
          : ozet.istekliOgr + ' / ' + ozet.istekliOgr + ' öğretmenin isteği tam karşılandı');
      kap.appendChild(el('details',{class:'uyari ' + (ozet.gecerli && ozet.eksikOgr ? 'dikkat' : 'bilgi')},
        el('summary',{style:'cursor:pointer'},'Öğretmen istekleri özeti — ' + ogrSayTxt +
          (ozet.gecerli ? ' · Ara boşluk ' + ozet.bosluk + ' saat · Fazla derssiz gün ' + ozet.fazlaGun : '')),
        ozet.gecerli && ozet.eksikListe && ozet.eksikListe.length
          ? el('div',{style:{marginTop:'6px',display:'flex',flexDirection:'column',gap:'4px'}},
              el('b',{},'İsteği tam karşılanamayan ' + ozet.eksikListe.length + ' öğretmen:'),
              ...ozet.eksikListe.map(x=>el('div',{},
                el('button',{class:'btn kucuk',onclick:()=>{gorunum={tip:'ogretmen',id:x.id,gun:0};yenile();}},x.ad),
                x.brans ? ' (' + x.brans + ')' : '', ' — ', x.nedenler.join(' · '))))
          : el('div',{style:{marginTop:'4px'}}, ozet.gecerli ? 'Tüm öğretmen istekleri tam olarak karşılandı.' : 'Program doğrulanamadı.')));
    }
    const cakisma = Yayin.denetle(s);
    kap.appendChild(el('div',{class:'uyari bilgi'},Yayin.izin()?'Onaylı program':'Taslak • Çıktı için Kontrol ve Onay ekranına gidin.'));
    if (cakisma.length) {
      kap.appendChild(el('div', { class: 'uyari hata' }, el('b', {}, 'Kontrol gereken kayıtlar'),
        el('ul', {}, cakisma.slice(0, 12).map(c => el('li', { text: c })))));
    }

    if (onarimOnizleme && onarimOnizleme.oncekiRef !== s) onarimOnizleme = null;
    const aktifState = (onarimOnizleme && (gorunum.tip === 'enKotu' || gorunum.tip === 'ogretmen'))
      ? onarimOnizleme.yeniState : s;

    if (onarimOnizleme && gorunum.tip === 'ogretmen') {
      kap.appendChild(el('div', { class: 'uyari bilgi', style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
        el('b', {}, '🔎 Önizleme Modu — ' + (onarimOnizleme.oneri?.baslik || 'Yeni program adayı')),
        el('button', { class: 'btn kucuk', onclick: () => { gorunum.tip = 'enKotu'; yenile(); } }, '← En Kötü Listesine Dön'),
        el('button', { class: 'btn ana kucuk', onclick: () => onizlemeyiUygula(yenile) }, '✅ Beğendim — Uygula'),
        el('button', { class: 'btn kirmizi kucuk', onclick: () => onizlemeyiReddet(yenile) }, '↩️ Beğenmedim — Eskisi Kalsın')));
    }

    if (gorunum.tip === 'sinif') kap.appendChild(sinifIzgara(s, gorunum.id, yenile));
    else if (gorunum.tip === 'ogretmen') kap.appendChild(ogretmenIzgara(aktifState, gorunum.id, yenile));
    else if (gorunum.tip === 'aktar') kap.appendChild(dersAktarIzgara(s, yenile));
    else if (gorunum.tip === 'yerAktar') kap.appendChild(derslikAktarIzgara(s, yenile));
    else if (gorunum.tip === 'enKotu') kap.appendChild(enKotuIzgara(s, yenile));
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
          const rehMi = !!(ders && Store.rehberlikDersiMi && Store.rehberlikDersiMi(ders));
          const renk = rehMi ? '#0d9488' : ((ders && ders.renk) || '#94a3b8');
          td.appendChild(el('div', {
            class: 'hucre',
            style: { background: renk + '22', borderLeft: '3px solid ' + renk },
          },
            el('div', { class: 'd', text: (rehMi ? '🧭 ' : '') + (ders ? (ders.kisa || ders.ad) : '?') }),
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
    const rehOgrAd = sinif.rehberOgretmenId ? Store.ogretmenAdi(sinif.rehberOgretmenId) : null;
    const rehBilgi = rehOgrAd ? el('div', { style: { marginBottom: '8px' } },
      el('span', { class: 'etiket yesil' }, '🧭 Sınıf Rehber Öğretmeni: ' + rehOgrAd)) : null;
    return kart(sinif.ad + ' — Ders Programı', el('div', {}, rehBilgi, t, dersOzet),
      [el('button', {
         class: 'btn ana kucuk',
         onclick: () => resmiPdfOnizle(sinif.ad + ' — Resmi Sınıf Ders Programı', Rapor.sayfaSar(Rapor.sinifSayfa(s, sinifId)))
       }, '📄 Resmi PDF Önizle'),
       el('button', { class: 'btn kucuk', disabled: !sinifKilitSay, onclick: () => onay('<b>' + UI.esc(sinif.ad) + '</b> sınıfındaki ' + sinifKilitSay + ' kilit açılacak. Devam edilsin mi?', () => { Store.guncelle(st => { st.kilitler = (st.kilitler || []).filter(k => !k.startsWith(sinifId + '|')); }); bildir(sinif.ad + ' kilitleri açıldı.', 'iyi'); yenile(); }, 'Sınıf Kilitlerini Aç') }, '🔓 Bu Sınıfın Kilitlerini Aç' + (sinifKilitSay ? ' (' + sinifKilitSay + ')' : '')),
       el('button', { class: 'btn kirmizi kucuk', disabled: !toplamKilitSay, onclick: () => onay('Tüm okuldaki <b>' + toplamKilitSay + '</b> kilit açılacak. Devam edilsin mi?', () => { Store.guncelle(st => { st.kilitler = []; }); bildir('Tüm okul kilitleri açıldı.', 'iyi'); yenile(); }, 'Tüm Kilitleri Aç') }, '🔓 Tüm Okulu Aç' + (toplamKilitSay ? ' (' + toplamKilitSay + ')' : ''))]);
  }

  function resmiPdfOnizle(baslik, html, ekButonlar) {
    const fr = el('iframe', {
      style: { width: '100%', height: '74vh', border: '1px solid #cbd5e1', borderRadius: '6px', background: '#fff' },
    });
    fr.srcdoc = html;
    modal('📄 ' + baslik, fr, [
      { text: 'Kapat' },
      ...(ekButonlar || []).map(b => ({
        text: b.text,
        sinif: b.sinif,
        onclick: () => { const yeniHtml = b.htmlFn(); if (yeniHtml) fr.srcdoc = yeniHtml; return false; },
      })),
      { text: '🖨️ Yazdır', sinif: 'ana', onclick: () => { window.api?.print?.html(fr.srcdoc, true); return false; } },
    ], '96vw');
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

  /* ---- Öğretmen ızgarası (birleştirilmiş bloklar + 4 özet kart + ders detayları) ---- */
  function ayniOgrBlok(a, b) {
    return !!(a && b && a.sinifId === b.sinifId && a.dersId === b.dersId && (a.derslikId || null) === (b.derslikId || null));
  }

  function ogretmenIzgara(s, ogretmenId, yenile) {
    const G = s.ayarlar.gunler;
    const o = (s.ogretmenler || []).find(x => x.id === ogretmenId) || Store.ogretmen(ogretmenId);
    const cetvel = Store.ogretmenSaatleri(s,ogretmenId);
    const H=cetvel.length;
    const nobet = s.nobet.atama[ogretmenId];
    const kapaliSaatler = (o.kisitlar && o.kisitlar.kapaliSaatler) || [];

    const dolu=G.map((_,d)=>cetvel.map(x=>x.gunler[d]));
    const span = G.map(() => new Int8Array(H));
    const sinifSet = new Set(), dersSet = new Set(), detaylar = [];
    let toplam = 0;

    for (let d = 0; d < G.length; d++) {
      let h = 0;
      while (h < H) {
        const v = dolu[d][h];
        if (!v) { span[d][h] = 1; h++; continue; }
        let len = 1;
        while (h + len < H && ayniOgrBlok(v, dolu[d][h + len]) && (cetvel[h + len]?.grup === cetvel[h]?.grup)) len++;
        span[d][h] = len;
        for (let k = 1; k < len; k++) span[d][h + k] = 0;
        sinifSet.add(v.sinifId); dersSet.add(v.dersId);
        toplam += len;
        const cBas = cetvel[h] || { bas: '' };
        const cSon = cetvel[h + len - 1] || { bit: '' };
        detaylar.push({
          gun: G[d],
          saat: (cBas.bas || '') + ' – ' + (cSon.bit || ''),
          mekan: v.derslikId ? ((Store.derslik(v.derslikId) || {}).ad || '') : '—',
          sinif: Store.sinifAdi(v.sinifId),
          ders: Store.dersAdi(v.dersId),
          sure: len + ' Saat',
        });
        h += len;
      }
    }

    const ozet = el('div', { class: 'ozetKutu', style: { marginBottom: '12px' } },
      kutu(toplam, 'Atanan Ders Saati', '#0284c7'),
      kutu(sinifSet.size, 'Sınıf Sayısı', '#16a34a'),
      kutu(dersSet.size, 'Ders Sayısı', '#d97706'),
      kutu(detaylar.length, 'Blok Sayısı', '#dc2626'));

    const t = el('table', { class: 'prog' });
    const thead = el('tr', {}, el('th', { class: 'saatBas' }, 'Saat'));
    G.forEach(g => thead.appendChild(el('th', {}, g)));
    t.appendChild(thead);

    for (let h = 0; h < H; h++) {
      const c = cetvel[h] || { bas: '', bit: '', no: h + 1, saat: h };
      const tr = el('tr', {}, el('td', { class: 'saatBas' + (s.ayarlar.ogleArasiSonrasi === h + 1 ? ' ogleCizgi' : '') },
        el('div', {}, c.no + '.'), el('div', { style: { fontSize: '10px' } }, c.bas+'–'+c.bit)));
      G.forEach((g, d) => {
        if (span[d][h] === 0) return;
        const td = el('td', span[d][h] > 1 ? { rowspan: String(span[d][h]) } : {});
        const v = dolu[d][h];
        const kapaliMi = kapaliSaatler.some(([gd, gh]) => gd === d && gh === c.saat);
        if (v) {
          const ders = Store.ders(v.dersId);
          const rehMi = !!(ders && Store.rehberlikDersiMi && Store.rehberlikDersiMi(ders));
          const renk = rehMi ? '#0d9488' : ((ders && ders.renk) || '#94a3b8');
          td.appendChild(el('div', { class: 'hucre', style: { background: renk + '22', borderLeft: '3px solid ' + renk, height: '100%' } },
            el('div', { class: 'd', text: Store.sinifAdi(v.sinifId) }),
            el('div', { class: 'o', text: (rehMi ? '🧭 ' : '') + (ders ? (ders.kisa || ders.ad) : '') }),
            v.derslikId ? el('div', { class: 'r', text: Store.derslik(v.derslikId)?.ad || '' }) : null));
        } else if (kapaliMi) {
          td.appendChild(el('div', { class: 'hucre', style: { color: '#64748b', fontSize: '11px', fontStyle: 'italic' } }, 'Kapalı / İzinli'));
        } else if (nobet && nobet.gun === d) {
          td.classList.add('nobet-h');
          td.appendChild(el('div', { class: 'hucre' }, 'NÖBET'));
        } else {
          td.appendChild(el('div', { class: 'hucre', style: { color: '#cbd5e1' } }, '—'));
        }
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }

    const yerAd = nobet && nobet.yerId ? ((s.nobet.yerler.find(y => y.id === nobet.yerId) || {}).ad || '') : '';
    const rehSinif = (s.siniflar || []).find(c => c.rehberOgretmenId === ogretmenId);
    const bilgi = el('div', { style: { marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      el('span', { class: 'etiket mavi' }, 'Haftalık ' + toplam + ' saat'),
      o.brans ? el('span', { class: 'etiket gri' }, o.brans) : null,
      rehSinif ? el('span', { class: 'etiket yesil' }, '🧭 Sınıf Rehberi: ' + rehSinif.ad) : null,
      nobet ? el('span', { class: 'etiket sari' }, 'Nöbet: ' + G[nobet.gun] + (yerAd ? ' — ' + yerAd : '')) : null,
      o.nobetTutmaz ? el('span', { class: 'etiket kirmizi' }, 'Nöbet tutmaz') : null);

    const detayTablo = detaylar.length ? el('div', { style: { marginTop: '14px' } },
      el('div', { style: { fontWeight: '700', marginBottom: '6px', fontSize: '13px' } }, 'Ders Detayları'),
      tablo(['Gün', 'Saat', 'Mekan', 'Sınıf', 'Ders', { ad: 'Süre', sinif: 'orta', genislik: '75px' }],
        detaylar.map(r => el('tr', {},
          el('td', {}, r.gun), el('td', {}, r.saat), el('td', {}, r.mekan),
          el('td', {}, el('b', {}, r.sinif)), el('td', {}, r.ders),
          el('td', { class: 'orta' }, r.sure))))) : null;

    // Bu öğretmenin kilitlenebilir/kilitli ders hücreleri ve boşluk sayısı
    const ogrHucreAnahtarlari = [];
    for (const c of (s.siniflar || [])) {
      (s.program?.[c.id] || []).forEach((gun, d) => (gun || []).forEach((x, h) => {
        if (x && (x.ogretmenId === ogretmenId || (x.ekOgretmenIds || []).includes(ogretmenId))) {
          ogrHucreAnahtarlari.push(c.id + '|' + d + '|' + h);
        }
      }));
    }
    const kilitSet = new Set(s.kilitler || []);
    const kilitliSay = ogrHucreAnahtarlari.filter(k => kilitSet.has(k)).length;
    const tumuKilitli = ogrHucreAnahtarlari.length > 0 && kilitliSay === ogrHucreAnahtarlari.length;
    const gunIst = global.Nobet?.gunIstatistik ? Nobet.gunIstatistik(s, ogretmenId) : [];
    const ogrBosluk = gunIst.reduce((t, g) => t + (nobet && nobet.gun === g.gun ? 0 : g.bosluk), 0);

    const sagButonlar = [
      el('button', {
        class: 'btn kucuk',
        disabled: !ogrHucreAnahtarlari.length || tumuKilitli,
        onclick: () => {
          Store.guncelle(st => {
            st.kilitler = st.kilitler || [];
            const set = new Set(st.kilitler);
            ogrHucreAnahtarlari.forEach(k => set.add(k));
            st.kilitler = Array.from(set);
          });
          bildir(o.ad + ' öğretmeninin tüm dersleri (' + ogrHucreAnahtarlari.length + ' saat) kilitlendi.', 'iyi');
          if (yenile) yenile();
        },
      }, '🔒 Öğretmeni Kilitle' + (kilitliSay ? ' (' + kilitliSay + '/' + ogrHucreAnahtarlari.length + ')' : '')),
      kilitliSay ? el('button', {
        class: 'btn kirmizi kucuk',
        onclick: () => {
          const kaldirSet = new Set(ogrHucreAnahtarlari);
          Store.guncelle(st => { st.kilitler = (st.kilitler || []).filter(k => !kaldirSet.has(k)); });
          bildir(o.ad + ' öğretmeninin ' + kilitliSay + ' kilidi açıldı.', 'iyi');
          if (yenile) yenile();
        },
      }, '🔓 Kilitleri Aç') : null,
      ogrBosluk > 0 ? el('button', {
        class: 'btn kucuk',
        onclick: async (ev) => {
          const b = ev.currentTarget;
          b.disabled = true; b.textContent = '⏳ Aranıyor...';
          try {
            const oneri = {
              ogretmenId,
              baslik: o.ad + ' — boşluğu (' + ogrBosluk + 's) azalt',
              uygula: () => {},
            };
            const res = await Oneri.oneriDeneAsync(Store.get(), oneri, { toplamMs: 14000, iyilestirmeMs: 8000 });
            if (!res.ok) return bildir((res.hatalar && res.hatalar[0]) || 'Daha iyi çözüm bulunamadı.', 'hata', 4500);
            ogretmenKarsilastirModal(Store.get(), res.adayState, ogretmenId, yenile, {
              baslik: '✨ ' + o.ad + ' — Boşluk Azaltma Önizlemesi',
              onUygula: () => {
                Store.guncelle(st => {
                  st.ogretmenler = JSON.parse(JSON.stringify(res.adayState.ogretmenler));
                  st.nobet = JSON.parse(JSON.stringify(res.adayState.nobet));
                  st.program = JSON.parse(JSON.stringify(res.adayState.program));
                });
                bildir('Yeni program uygulandı.', 'iyi');
                if (yenile) yenile();
              },
              onReddet: () => bildir('Eski program korundu.', 'bilgi'),
            });
          } finally { b.disabled = false; b.textContent = '✨ Boşluğu Azalt (' + ogrBosluk + 's)'; }
        },
      }, '✨ Boşluğu Azalt (' + ogrBosluk + 's)') : null,
      el('button', {
        class: 'btn kucuk',
        onclick: () => { gorunum = { ...gorunum, tip: 'aktar', id: ogretmenId }; if (yenile) yenile(); },
      }, '🔄 Ders Aktar'),
      el('button', {
        class: 'btn ana kucuk',
        onclick: () => resmiPdfOnizle(o.ad + ' — Resmi Öğretmen El Programı', Rapor.sayfaSar(Rapor.ogretmenSayfa(s, ogretmenId)), [
          { text: '↔️ Yatay (Günler Solda)', htmlFn: () => Rapor.sayfaSar(Rapor.ogretmenSayfa(s, ogretmenId, { ogretmenYon: 'yatay' })) },
          { text: '↕️ Dikey (Bloklu)', htmlFn: () => Rapor.sayfaSar(Rapor.ogretmenSayfa(s, ogretmenId, { ogretmenYon: 'dikey' })) },
        ])
      }, '📄 Resmi PDF Önizle'),
    ].filter(Boolean);

    return kart(o.ad + ' — Haftalık Ders Programı', el('div', {}, ozet, t, bilgi, detayTablo), sagButonlar);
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

  function onizlemeyiUygula(yenile) {
    if (!onarimOnizleme) return;
    const yeni = onarimOnizleme.yeniState;
    onarimOnizleme = null;
    Store.guncelle(st => {
      st.ogretmenler = JSON.parse(JSON.stringify(yeni.ogretmenler));
      st.nobet = JSON.parse(JSON.stringify(yeni.nobet));
      st.dagitim = JSON.parse(JSON.stringify(yeni.dagitim));
      st.program = JSON.parse(JSON.stringify(yeni.program));
    });
    bildir('Yeni program uygulandı. İsterseniz Ctrl+Z ile geri alabilirsiniz.', 'iyi', 4500);
    yenile();
  }

  function onizlemeyiReddet(yenile) {
    onarimOnizleme = null;
    bildir('Eski program korundu.', 'bilgi');
    yenile();
  }

  function ogretmenImza(st, oid) {
    const G = (st.ayarlar.gunler || []).length;
    const parcalar = [];
    for (let d = 0; d < G; d++) {
      for (const c of (st.siniflar || [])) {
        (st.program?.[c.id]?.[d] || []).forEach((x, h) => {
          if (x && (x.ogretmenId === oid || (x.ekOgretmenIds || []).includes(oid))) {
            parcalar.push(d + ':' + h + ':' + c.id + ':' + x.dersId);
          }
        });
      }
    }
    const nb = st.nobet?.atama?.[oid]?.gun;
    return (nb != null ? 'nb=' + nb : 'nb=-') + '|' + parcalar.sort().join(',');
  }

  function kompaktOgrTablo(st, ogretmenId, digerSt, mod) {
    const G = st.ayarlar.gunler || [];
    const o = (st.ogretmenler || []).find(x => x.id === ogretmenId) || Store.ogretmen(ogretmenId);
    if (!o) return el('div', {}, 'Öğretmen bulunamadı.');
    const cetvel = Store.ogretmenSaatleri(st, ogretmenId);
    const digerCetvel = digerSt ? Store.ogretmenSaatleri(digerSt, ogretmenId) : [];
    // İki programın saat sayısını hizala ki yan yana tam karşılaştırılsın
    const maxSaatSay = Math.max(cetvel.length, digerCetvel.length, st.ayarlar.ogretimSekli === 'ikili' ? 0 : (st.ayarlar.maxGunlukSaat || 8));
    const tamCetvel = cetvel.length >= maxSaatSay ? cetvel : (
      st.ayarlar.ogretimSekli === 'ikili' ? cetvel : Store.saatCetveli('sabah', st).slice(0, maxSaatSay).map((z, saat) => ({
        ...z, saat, grup: 'sabah', gunler: G.map((_, g) => (cetvel[saat] && cetvel[saat].gunler[g]) || null),
      }))
    );
    const H = tamCetvel.length;
    const nobet = st.nobet?.atama?.[ogretmenId];
    const kapaliSaatler = (o.kisitlar && o.kisitlar.kapaliSaatler) || [];
    const dolu = G.map((_, d) => tamCetvel.map(x => x.gunler[d]));

    const digerHucre = (d, saatNo, grup) => {
      if (!digerSt) return null;
      for (const c of (digerSt.siniflar || [])) {
        if (digerSt.ayarlar.ogretimSekli === 'ikili' && (c.grup || 'sabah') !== grup) continue;
        const x = digerSt.program?.[c.id]?.[d]?.[saatNo];
        if (x && (x.ogretmenId === ogretmenId || (x.ekOgretmenIds || []).includes(ogretmenId))) {
          return { sinifId: c.id, dersId: x.dersId };
        }
      }
      return null;
    };

    const span = G.map(() => new Int8Array(H));
    for (let d = 0; d < G.length; d++) {
      let h = 0;
      while (h < H) {
        const v = dolu[d][h];
        if (!v) { span[d][h] = 1; h++; continue; }
        let len = 1;
        while (h + len < H && ayniOgrBlok(v, dolu[d][h + len]) && (tamCetvel[h + len]?.grup === tamCetvel[h]?.grup)) len++;
        span[d][h] = len;
        for (let k = 1; k < len; k++) span[d][h + k] = 0;
        h += len;
      }
    }

    const t = el('table', { class: 'prog', style: { fontSize: '11px' } });
    const thead = el('tr', {}, el('th', { class: 'saatBas', style: { width: '54px' } }, 'Saat'));
    G.forEach(g => thead.appendChild(el('th', {}, g.slice(0, 3))));
    t.appendChild(thead);

    for (let h = 0; h < H; h++) {
      const c = tamCetvel[h] || { bas: '', no: h + 1, saat: h, grup: 'sabah' };
      const tr = el('tr', {}, el('td', { class: 'saatBas' + (st.ayarlar.ogleArasiSonrasi === h + 1 ? ' ogleCizgi' : '') },
        el('div', {}, (c.no || (h + 1)) + '.'), el('div', { style: { fontSize: '9px' } }, c.bas || '')));
      G.forEach((g, d) => {
        if (span[d][h] === 0) return;
        const rs = span[d][h];
        const td = el('td', rs > 1 ? { rowspan: String(rs) } : {});
        const v = dolu[d][h];
        const kapaliMi = kapaliSaatler.some(([gd, gh]) => gd === d && gh === c.saat);
        let farkli = false;
        if (digerSt) {
          for (let k = 0; k < rs; k++) {
            const dk = digerHucre(d, (tamCetvel[h + k]?.saat ?? (h + k)), tamCetvel[h + k]?.grup || 'sabah');
            const esles = (!v && !dk) || (v && dk && v.sinifId === dk.sinifId && v.dersId === dk.dersId);
            if (!esles) { farkli = true; break; }
          }
        }
        if (v) {
          const ders = Store.ders(v.dersId);
          const rehMi = !!(ders && Store.rehberlikDersiMi && Store.rehberlikDersiMi(ders));
          const renk = rehMi ? '#0d9488' : ((ders && ders.renk) || '#94a3b8');
          const vurgStyle = farkli
            ? (mod === 'yeni'
              ? { background: '#dcfce7', borderLeft: '3px solid #16a34a', outline: '1.5px solid #16a34a', height: '100%' }
              : { background: '#fee2e2', borderLeft: '3px solid #dc2626', outline: '1px dashed #dc2626', height: '100%' })
            : { background: renk + '22', borderLeft: '3px solid ' + renk, height: '100%' };
          td.appendChild(el('div', { class: 'hucre', style: vurgStyle },
            el('div', { class: 'd', text: Store.sinifAdi(v.sinifId) }),
            el('div', { class: 'o', text: (rehMi ? '🧭 ' : '') + (ders ? (ders.kisa || ders.ad) : '') })));
        } else if (kapaliMi) {
          td.appendChild(el('div', { class: 'hucre', style: { color: '#64748b', fontSize: '9.5px', fontStyle: 'italic' } }, 'Kapalı'));
        } else if (nobet && nobet.gun === d) {
          td.classList.add('nobet-h');
          td.appendChild(el('div', { class: 'hucre', style: { fontSize: '10px' } }, 'NÖBET'));
        } else {
          td.appendChild(el('div', { class: 'hucre', style: { color: '#cbd5e1' } }, '—'));
        }
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }
    return t;
  }

  function ogretmenKarsilastirModal(eskiSt, yeniSt, baslangicOid, yenile, opt) {
    const ayar = opt || {};
    const degisenSet = new Set();
    const tumOgrMap = new Map();
    (eskiSt.ogretmenler || []).forEach(o => tumOgrMap.set(o.id, o));
    (yeniSt.ogretmenler || []).forEach(o => { if (!tumOgrMap.has(o.id)) tumOgrMap.set(o.id, o); });
    const tumOgr = Array.from(tumOgrMap.values());
    tumOgr.forEach(o => {
      if (ogretmenImza(eskiSt, o.id) !== ogretmenImza(yeniSt, o.id)) degisenSet.add(o.id);
    });
    const eskiRapor = eskiSt.program ? Rapor.enKotuProgramlar(eskiSt, 0) : { satirlar: [], ozet: null };
    const yeniRapor = yeniSt.program ? Rapor.enKotuProgramlar(yeniSt, 0) : { satirlar: [], ozet: null };
    const eskiMap = new Map(eskiRapor.satirlar.map(r => [r.id, r]));
    const yeniMap = new Map(yeniRapor.satirlar.map(r => [r.id, r]));

    // Seçicide önce hedef öğretmen ve değişen öğretmenler, sonra diğerleri
    const siraliOgr = tumOgr.slice().sort((a, b) =>
      (a.id === baslangicOid ? -2 : b.id === baslangicOid ? 2 : 0) ||
      (degisenSet.has(b.id) ? 1 : 0) - (degisenSet.has(a.id) ? 1 : 0) ||
      a.ad.localeCompare(b.ad, 'tr'));
    const secenekler = siraliOgr.map(o => ({
      deger: o.id,
      ad: (degisenSet.has(o.id) ? '★ [Değişti] ' : '') + o.ad + (o.brans ? ' · ' + o.brans : ''),
    }));

    let aktifOid = (baslangicOid && tumOgrMap.has(baslangicOid))
      ? baslangicOid
      : (degisenSet.size ? Array.from(degisenSet)[0] : (tumOgr[0]?.id));
    const icerikKutu = el('div');
    const seciciEl = secim(secenekler, aktifOid, v => { aktifOid = v; ciz(); }, { style: 'min-width:300px' });
    const cipKutu = el('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '10px', alignItems: 'center' } });

    const okulOzeti = () => {
      if (!eskiRapor.ozet || !yeniRapor.ozet) return null;
      const oO = eskiRapor.ozet, yO = yeniRapor.ozet;
      const pill = (ad, a, b) => {
        const renk = b < a ? '#15803d' : (b > a ? '#b91c1c' : '#334155');
        return el('span', { class: 'etiket', style: { background: '#fff', border: '1px solid #cbd5e1', color: renk, fontWeight: '700' } },
          ad + ': ' + a + ' → ' + b);
      };
      return el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' } },
        pill('Normal Boşluklu', oO.normalBosluklu, yO.normalBosluklu),
        pill('Boş Günü Kaçan', oO.bosGunKacan, yO.bosGunKacan),
        pill('İlk/Son Kaçan', oO.tercihKacan, yO.tercihKacan),
        pill('Nöbet < 4 Ders', oO.nobetAzDers, yO.nobetAzDers));
    };

    const cipleriCiz = () => {
      UI.temizle(cipKutu);
      const degisenList = siraliOgr.filter(o => degisenSet.has(o.id));
      if (!degisenList.length) return;
      cipKutu.appendChild(el('span', { style: { fontSize: '11.5px', fontWeight: '700', color: '#475569' } },
        'Değişen öğretmenler (' + degisenList.length + '):'));
      degisenList.slice(0, 12).forEach(o => {
        const aktifMi = o.id === aktifOid;
        cipKutu.appendChild(el('button', {
          class: 'btn kucuk ' + (aktifMi ? 'ana' : ''),
          style: { padding: '2px 8px', fontSize: '11px' },
          onclick: () => { aktifOid = o.id; seciciEl.value = o.id; ciz(); },
        }, (aktifMi ? '● ' : '') + o.ad));
      });
      if (degisenList.length > 12) {
        cipKutu.appendChild(el('span', { style: { fontSize: '11px', color: 'var(--muted)' } },
          '+' + (degisenList.length - 12) + ' kişi daha (üstteki listeden seçin)'));
      }
    };

    const ciz = () => {
      cipleriCiz();
      UI.temizle(icerikKutu);
      const rE = eskiMap.get(aktifOid) || { normalBosluk: 0, nbGun: '—', nbDers: 0, nbBosSaat: 0, sorunlar: [] };
      const rY = yeniMap.get(aktifOid) || { normalBosluk: 0, nbGun: '—', nbDers: 0, nbBosSaat: 0, sorunlar: [] };
      const buOgrDegisti = degisenSet.has(aktifOid);
      const rozetler = (r) => el('div', { style: { display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '6px' } },
        el('span', { class: 'etiket ' + (r.normalBosluk ? 'kirmizi' : 'yesil') }, 'Normal Boşluk: ' + r.normalBosluk + 's'),
        el('span', { class: 'etiket gri' }, 'Nöbet: ' + r.nbGun + (r.nbGun !== 'Muaf' && r.nbGun !== '—' ? ' (' + r.nbDers + 'd/' + r.nbBosSaat + 'b)' : '')),
        ...(r.sorunlar.length ? r.sorunlar.map(t => el('span', { class: 'etiket sari' }, t)) : [el('span', { class: 'etiket yesil' }, 'Temiz')]));

      icerikKutu.appendChild(el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', alignItems: 'start' } },
        el('div', { style: { border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', background: '#fff' } },
          el('div', { style: { fontWeight: '700', fontSize: '13px', marginBottom: '6px', color: '#475569' } }, '📌 ŞİMDİKİ PROGRAM (Mevcut — Henüz Değişmedi)'),
          eskiSt.program ? rozetler(rE) : el('div', { class: 'uyari dikkat' }, 'Mevcut program yok.'),
          eskiSt.program ? kompaktOgrTablo(eskiSt, aktifOid, yeniSt, 'eski') : null),
        el('div', { style: { border: '2px solid #0284c7', borderRadius: '8px', padding: '10px', background: '#f8fafc' } },
          el('div', { style: { fontWeight: '700', fontSize: '13px', marginBottom: '6px', color: '#0369a1' } }, '✨ DEĞİŞTİKTEN SONRAKİ PROGRAM (Önizleme — Yeşil = Değişen)'),
          yeniSt.program ? rozetler(rY) : el('div', { class: 'uyari hata' }, 'Yeni program üretilemedi.'),
          (!buOgrDegisti && degisenSet.size > 0)
            ? el('div', { style: { fontSize: '11.5px', color: '#0369a1', background: '#e0f2fe', padding: '5px 8px', borderRadius: '6px', marginBottom: '6px' } },
                'ℹ️ Bu öğretmenin kendi ders saatleri aynı kalıyor; yukarıdaki "Değişen öğretmenler" etiketlerinden değişen kişilere geçebilirsiniz.')
            : null,
          yeniSt.program ? kompaktOgrTablo(yeniSt, aktifOid, eskiSt, 'yeni') : null)));
    };

    const guvenlikBar = el('div', {
      style: { background: '#f0f9ff', border: '1px solid #bae6fd', borderLeft: '4px solid #0284c7', borderRadius: '7px', padding: '8px 11px', marginBottom: '10px', fontSize: '12px', color: '#0c4a6e' },
    },
      el('div', { style: { fontWeight: '700' } },
        '🛡️ Mevcut programınız HENÜZ DEĞİŞMEDİ — aşağıda Şimdiki ve Değiştikten Sonraki programı yan yana karşılaştırın; ancak "Beğendim — Şimdi Uygula"ya basarsanız uygulanır.'),
      okulOzeti());

    const ustSecim = el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' } },
      el('b', {}, 'Öğretmen seç (' + degisenSet.size + ' öğretmende değişiklik var):'),
      seciciEl,
      el('span', { style: { fontSize: '11.5px', color: 'var(--muted)' } }, 'Kırmızı kesikli = eski yer · Yeşil çerçeveli = yeni yer'));

    ciz();
    const uygulaFn = ayar.onUygula || (() => onizlemeyiUygula(yenile));
    const reddetFn = ayar.onReddet || (() => onizlemeyiReddet(yenile));
    modal(ayar.baslik || '🔍 Önce / Sonra Öğretmen Programı Karşılaştırması', el('div', {}, guvenlikBar, ustSecim, cipKutu, icerikKutu), [
      { text: 'Kapat' },
      { text: '↩️ Vazgeç — Eskisi Kalsın', sinif: 'kirmizi', onclick: reddetFn },
      { text: '✅ Beğendim — Şimdi Uygula', sinif: 'ana', onclick: uygulaFn },
    ], '96vw');
  }

  /* ---- En kötü programlar toplu inceleme + Akıllı Düzeltme (Önizle / Uygula / Eskisi Kalsın) ---- */
  function enKotuIzgara(s, yenile) {
    const limit = gorunum.enKotuLimit ?? 10;
    const aktif = onarimOnizleme ? onarimOnizleme.yeniState : s;
    const { satirlar, ozet } = Rapor.enKotuProgramlar(aktif, limit);
    const kapsayici = el('div');
    const degisenSet = new Set();
    if (onarimOnizleme) {
      (s.ogretmenler || []).forEach(o => {
        if (ogretmenImza(s, o.id) !== ogretmenImza(onarimOnizleme.yeniState, o.id)) degisenSet.add(o.id);
      });
    }

    // 1) Eğer kullanıcı önizleme ürettiyse Önce → Sonra karşılaştırma + Onayla / Eskisi Kalsın çubuğu
    if (onarimOnizleme) {
      const oO = onarimOnizleme.onceki.ozet;
      const yO = onarimOnizleme.yeni.ozet;
      const degisim = (etiket, once, sonra) => {
        const renk = sonra < once ? 'var(--ok)' : (sonra > once ? 'var(--err)' : '#334155');
        return el('span', { class: 'etiket', style: { background: '#fff', border: '1px solid #cbd5e1', color: renk, fontWeight: '700' } },
          etiket + ': ' + once + ' → ' + sonra);
      };
      const uyumOnce = onarimOnizleme.seciciOnce ? Number(onarimOnizleme.seciciOnce.oran).toFixed(1) : '—';
      const uyumYeni = onarimOnizleme.seciciYeni ? Number(onarimOnizleme.seciciYeni.oran).toFixed(1) : '—';
      const eksikOnce = onarimOnizleme.seciciOnce && onarimOnizleme.seciciOnce.eksikOgr != null ? onarimOnizleme.seciciOnce.eksikOgr : null;
      const eksikYeni = onarimOnizleme.seciciYeni && onarimOnizleme.seciciYeni.eksikOgr != null ? onarimOnizleme.seciciYeni.eksikOgr : null;
      const istekliSay = onarimOnizleme.seciciYeni?.istekliOgr ?? onarimOnizleme.seciciOnce?.istekliOgr ?? 0;
      const ilkKarsilastirId = onarimOnizleme.oneri?.ogretmenId || Array.from(degisenSet)[0] || satirlar[0]?.id;
      kapsayici.appendChild(el('div', {
        class: 'uyari bilgi',
        style: { borderLeft: '4px solid #0284c7', background: '#f0f9ff', padding: '12px 14px', marginBottom: '12px' }
      },
        el('div', { style: { fontWeight: '700', fontSize: '14px', marginBottom: '6px' } },
          '🔎 Önizleme Hazır (Henüz Uygulanmadı) — ' + (onarimOnizleme.oneri?.baslik || '')),
        el('div', { style: { fontSize: '12px', color: '#334155', marginBottom: '8px' } },
          degisenSet.size + ' öğretmenin programı değişecek. Canlı programınız hâlâ güvende — herhangi bir öğretmenin adına veya "Önce / Sonra Karşılaştır"a tıklayıp şimdiki ve sonraki halini yan yana görün.'),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' } },
          degisim('Normal Boşluklu', oO.normalBosluklu, yO.normalBosluklu),
          degisim('Boş Günü Kaçan', oO.bosGunKacan, yO.bosGunKacan),
          degisim('İlk/Son Ders Kaçan', oO.tercihKacan, yO.tercihKacan),
          degisim('Nöbette < 4 Ders', oO.nobetAzDers, yO.nobetAzDers),
          el('span', { class: 'etiket', style: { background: '#fff', border: '1px solid #cbd5e1', color: '#0369a1', fontWeight: '700' } },
            'İstek Uyumu: %' + uyumOnce + ' → %' + uyumYeni +
            (eksikOnce != null && eksikYeni != null ? ' (Karşılanmayan: ' + eksikOnce + ' → ' + eksikYeni + ' / ' + istekliSay + ' öğretmen)' : ''))),
        el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          ilkKarsilastirId ? el('button', {
            class: 'btn', onclick: () => ogretmenKarsilastirModal(s, onarimOnizleme.yeniState, ilkKarsilastirId, yenile)
          }, '🔍 Önce / Sonra Karşılaştır (' + degisenSet.size + ' kişi değişecek)') : null,
          el('button', { class: 'btn ana', onclick: () => onizlemeyiUygula(yenile) }, '✅ Beğendim — Şimdi Uygula'),
          el('button', { class: 'btn kirmizi', onclick: () => onizlemeyiReddet(yenile) }, '↩️ Vazgeç — Eskisi Kalsın'))));
    }

    // 2) Akıllı Düzeltme Önerileri Kartı (Önce güvenle önizler, hiçbir şeyi değiştirmeden yan yana açar)
    const oneriler = global.Oneri?.enKotuOnarimOnerileri ? Oneri.enKotuOnarimOnerileri(aktif) : [];
    if (oneriler.length) {
      const guvenlikNotu = el('div', {
        style: { fontSize: '12px', color: '#166534', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '7px 10px', marginBottom: '8px' },
      }, '🛡️ "Önce / Sonra Gör" mevcut programınızı DEĞİŞTİRMEZ — önce şimdiki ve değiştikten sonraki öğretmen programını yan yana açar; beğenirseniz onaylarsınız.');
      const durumYaz = el('div', { style: { fontSize: '12px', color: '#0369a1', marginBottom: '8px', display: 'none' } });
      const oneriSatirlar = oneriler.map(on => {
        const onizleCalistir = async (btnRef) => {
          if (onarimCalisiyor) return;
          onarimCalisiyor = true;
          if (btnRef) { btnRef.disabled = true; btnRef.textContent = '⏳ Önizleme hazırlanıyor...'; }
          durumYaz.style.display = 'block';
          durumYaz.textContent = '▶ Değişiklik canlı programa dokunmadan kopyada deneniyor: ' + on.baslik;
          let acilacak = null;
          try {
            const temel = onarimOnizleme ? onarimOnizleme.yeniState : s;
            const sonuc = await Oneri.oneriDeneAsync(temel, on, {
              limit: limit || 10,
              toplamMs: 15000,
              iyilestirmeMs: 8000,
              onProgress: p => { if (p && p.mesaj) durumYaz.textContent = '▶ ' + p.mesaj; },
            });
            if (!sonuc.ok) {
              bildir((sonuc.hatalar && sonuc.hatalar[0]) || 'Aday program kurulamadı; mevcut program korundu.', 'hata', 5500);
              return;
            }
            onarimOnizleme = {
              oncekiRef: s,
              yeniState: sonuc.adayState,
              onceki: onarimOnizleme ? onarimOnizleme.onceki : sonuc.onceki,
              yeni: sonuc.yeni,
              seciciOnce: onarimOnizleme ? onarimOnizleme.seciciOnce : sonuc.seciciOnce,
              seciciYeni: sonuc.seciciYeni,
              oneri: on,
            };
            acilacak = on.ogretmenId || sonuc.yeni?.satirlar?.[0]?.id || null;
          } catch (err) {
            bildir(String(err.message || err), 'hata', 5000);
          } finally {
            onarimCalisiyor = false;
            yenile();
            if (acilacak !== null || onarimOnizleme) {
              ogretmenKarsilastirModal(s, onarimOnizleme.yeniState, acilacak, yenile, {
                baslik: '🔍 Önce / Sonra Karşılaştırma — ' + on.baslik,
              });
            }
          }
        };
        const dBtn = el('button', {
          class: 'btn ana kucuk',
          disabled: onarimCalisiyor,
          onclick: () => onizleCalistir(dBtn),
        }, '🔍 Önce / Sonra Gör (Değiştirmez)');
        const gorBtn = on.ogretmenId ? el('button', {
          class: 'btn kucuk',
          onclick: () => {
            if (onarimOnizleme) ogretmenKarsilastirModal(s, onarimOnizleme.yeniState, on.ogretmenId, yenile);
            else { gorunum = { ...gorunum, tip: 'ogretmen', id: on.ogretmenId }; yenile(); }
          },
        }, onarimOnizleme ? '🔍 Karşılaştır' : '👁️ Şimdiki Program') : null;
        return el('tr', {},
          el('td', {},
            el('a', {
              href: '#', style: { fontWeight: '700', color: '#0369a1', textDecoration: 'underline', cursor: 'pointer' },
              title: 'Canlı programı değiştirmeden Önce / Sonra karşılaştırmasını aç',
              onclick: (ev) => { ev.preventDefault(); onizleCalistir(dBtn); },
            }, on.baslik),
            el('div', { style: { fontSize: '11.5px', color: 'var(--muted)', marginTop: '2px' } }, on.neden)),
          el('td', { class: 'orta' }, el('span', { class: 'etiket mavi' }, on.etki)),
          el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } }, gorBtn, gorBtn ? ' ' : '', dBtn));
      });
      kapsayici.appendChild(kart('💡 Akıllı Düzeltme Önerileri (Değiştirmeden Önce Karşılaştırın)',
        el('div', {}, guvenlikNotu, durumYaz, tablo(['Önerilen Müdahale ve Gerekçe (Tıklayıp Önizleyin)', { ad: 'Beklenen Etki', sinif: 'orta', genislik: '155px' }, { ad: '', genislik: '330px' }], oneriSatirlar))));
    }

    // 3) En Kötü Programlar Tablosu (Önizleme varsa YENİ aday programın en kötülerini gösterir!)
    const ozetKart = el('div', { class: 'ozetKutu', style: { marginBottom: '12px' } },
      kutu(ozet.normalBosluklu, 'Normal Boşluklu', ozet.normalBosluklu ? 'var(--err)' : 'var(--ok)'),
      kutu(ozet.bosGunKacan, 'Boş Günü Kaçan', ozet.bosGunKacan ? 'var(--err)' : 'var(--ok)'),
      kutu(ozet.tercihKacan, 'İlk/Son Ders Kaçan', ozet.tercihKacan ? '#d97706' : 'var(--ok)'),
      kutu(ozet.nobetAzDers, 'Nöbette < 4 Ders', ozet.nobetAzDers ? '#d97706' : 'var(--ok)'));

    const rows = satirlar.map((r, idx) => {
      const nbTxt = (r.nbGun === 'Muaf' || r.nbGun === '—')
        ? r.nbGun
        : r.nbGun + ' (' + r.nbDers + 'd / ' + r.nbBosSaat + 'b)';
      const degisti = degisenSet.has(r.id);
      const acOgretmen = () => {
        if (onarimOnizleme) ogretmenKarsilastirModal(s, onarimOnizleme.yeniState, r.id, yenile);
        else { gorunum = { ...gorunum, tip: 'ogretmen', id: r.id }; yenile(); }
      };
      return el('tr', degisti ? { style: { background: '#f0fdf4' } } : {},
        el('td', { class: 'orta' }, String(idx + 1)),
        el('td', {},
          el('a', {
            href: '#', style: { fontWeight: '700', color: '#0369a1', textDecoration: 'underline', cursor: 'pointer' },
            title: onarimOnizleme ? 'Önce / Sonra karşılaştırmasını aç' : 'Öğretmen programını aç',
            onclick: (ev) => { ev.preventDefault(); acOgretmen(); },
          }, r.ad),
          degisti ? el('span', { class: 'etiket yesil', style: { marginLeft: '6px' } }, 'Değişti') : null,
          el('div', { style: { fontSize: '11px', color: 'var(--muted)' } }, r.brans || '')),
        el('td', { class: 'orta' }, r.yuk + 's'),
        el('td', { class: 'orta' }, r.normalBosluk
          ? el('span', { class: 'etiket kirmizi' }, r.normalBosluk + 's')
          : el('span', { class: 'etiket yesil' }, '0')),
        el('td', { class: 'orta' }, el('span', { class: 'etiket ' + (r.nbDers < 4 && r.nbGun !== 'Muaf' && r.nbGun !== '—' ? 'sari' : 'gri') }, nbTxt)),
        el('td', {}, r.sorunlar.length
          ? el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
              r.sorunlar.map(t => el('span', { class: 'etiket ' + (t.includes('Normal') || t.includes('kaçtı') || t.includes('0 ders') ? 'kirmizi' : 'sari') }, t)))
          : el('span', { class: 'etiket yesil' }, 'Temiz / Dengeli')),
        el('td', { class: 'sag', style: { whiteSpace: 'nowrap' } },
          el('button', {
            class: 'btn ' + (onarimOnizleme ? 'ana ' : '') + 'kucuk',
            onclick: acOgretmen,
          }, onarimOnizleme ? '🔍 Önce / Sonra' : 'Programı Aç')));
    });

    const aksiyonlar = [];
    if (global.api?.pdf?.saveSingle) {
      aksiyonlar.push(el('button', {
        class: 'btn ana kucuk', onclick: async () => {
          const html = onarimOnizleme
            ? Rapor.sayfaSar(Rapor.enKotuOzetSayfa(aktif, limit || 10) + satirlar.map(r => Rapor.ogretmenSayfa(aktif, r.id)).join(''))
            : Rapor.enKotuPdf(limit || 10);
          const r = await window.api.pdf.saveSingle(html, 'En-Kotu-Programlar', true);
          if (r && r.ok) { bildir('En kötü programlar PDF oluşturuldu.', 'iyi'); window.api.shellShow(r.path); }
        }
      }, '📄 En Kötüleri PDF İndir'));
    }

    kapsayici.appendChild(kart((onarimOnizleme ? '🔎 Aday Program — ' : '⚠️ ') + 'En Kötü Programlar (Öğretmen adına tıklayarak inceleyin)',
      el('div', {}, ozetKart,
        tablo([
          { ad: '#', sinif: 'orta', genislik: '36px' },
          'Öğretmen',
          { ad: 'Yük', sinif: 'orta', genislik: '55px' },
          { ad: 'Normal Boş', sinif: 'orta', genislik: '82px' },
          { ad: 'Nöbet (Ders/Boş)', sinif: 'orta', genislik: '140px' },
          'Tespit Edilen Durumlar',
          { ad: '', genislik: '130px' },
        ], rows)), aksiyonlar, true));

    return kapsayici;
  }

  /* ---- Öğretmenler Arası Canlı Ders Aktarma (Yeşil / Kırmızı Müsaitlik + Yan Yana Çizelge) ---- */
  let aktarDurum = {
    kaynakOgrId: null,
    seciliDagId: null,
    hedefOgrId: null,
    uygunGoster: true,
    uygunOlmayanGoster: true,
    sadeceAyniBrans: false,
    ayniBransUstte: true,
  };

  function atamaHucreleri(s, dag) {
    const hucreler = [];
    if (!s.program || !dag) return hucreler;
    const p = s.program[dag.sinifId] || [];
    p.forEach((gun, d) => (gun || []).forEach((x, h) => {
      if (!x) return;
      const esles = x.dagitimId
        ? x.dagitimId === dag.id
        : (x.dersId === dag.dersId && x.ogretmenId === dag.ogretmenId);
      if (esles) hucreler.push({ sinifId: dag.sinifId, gun: d, saat: h });
    }));
    return hucreler;
  }

  function dersAktarmaKontrol(s, dagId, hedefOgrId) {
    const dag = (s.dagitim || []).find(a => a.id === dagId);
    const hedef = (s.ogretmenler || []).find(o => o.id === hedefOgrId);
    if (!dag || !hedef) return { uygun: false, neden: 'Kayıt bulunamadı.' };
    if (dag.ogretmenId === hedefOgrId) return { uygun: false, neden: 'Zaten bu öğretmende.' };
    if ((dag.ekOgretmenIds || []).includes(hedefOgrId)) return { uygun: false, neden: 'Bu derste zaten ek öğretmen.' };
    const hucreler = atamaHucreleri(s, dag);
    if (!hucreler.length) return { uygun: false, neden: 'Programda yerleşmemiş.' };

    const GAd = s.ayarlar.gunler || [];
    const k = hedef.kisitlar || {};
    const cObj = Store.sinif(dag.sinifId);
    const grup = (cObj && cObj.grup) || 'sabah';

    // Hızlı insan-okunur kontroller
    for (const hcr of hucreler) {
      const gAd = GAd[hcr.gun] || ('Gün ' + (hcr.gun + 1));
      if ((k.kapaliGunler || []).includes(hcr.gun)) return { uygun: false, neden: gAd + ' kapalı gün' };
      if (k.bosGunIstegi === hcr.gun && k.bosGunKesin !== false) return { uygun: false, neden: gAd + ' kesin boş gün' };
      if ((k.kapaliSaatler || []).some(z => z[0] === hcr.gun && z[1] === hcr.saat)) return { uygun: false, neden: gAd + ' ' + (hcr.saat + 1) + '. saat kapalı' };
      // Aynı gün-saatte başka sınıfı var mı?
      for (const sc of (s.siniflar || [])) {
        if (s.ayarlar.ogretimSekli === 'ikili' && (sc.grup || 'sabah') !== grup) continue;
        const x = s.program?.[sc.id]?.[hcr.gun]?.[hcr.saat];
        if (x && (x.ogretmenId === hedefOgrId || (x.ekOgretmenIds || []).includes(hedefOgrId))) {
          return { uygun: false, neden: gAd + ' ' + (hcr.saat + 1) + '. derste ' + sc.ad + ' (' + Store.dersAdi(x.dersId) + ') var' };
        }
      }
    }

    // Kesin doğrulama: aday kopya üzerinde Yayin.denetle çalıştır
    const aday = JSON.parse(JSON.stringify(s));
    const aDag = aday.dagitim.find(a => a.id === dagId);
    aDag.ogretmenId = hedefOgrId;
    hucreler.forEach(hcr => {
      const x = aday.program[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
      if (x) x.ogretmenId = hedefOgrId;
    });
    const hatalar = Yayin.denetle(aday, s.program);
    if (hatalar.length) return { uygun: false, neden: hatalar[0] };
    return { uygun: true, neden: 'Müsait — 0 çakışma', hucreler };
  }

  function aktarMiniTablo(s, ogretmenId, vurguHucreler, vurguTip) {
    const G = s.ayarlar.gunler || [];
    const cetvel = Store.ogretmenSaatleri(s, ogretmenId);
    const maxS = s.ayarlar.ogretimSekli === 'ikili' ? Math.max(cetvel.length, 1) : Math.max(cetvel.length, s.ayarlar.maxGunlukSaat || 8);
    const tam = cetvel.length >= maxS ? cetvel : Store.saatCetveli('sabah', s).slice(0, maxS).map((z, saat) => ({
      ...z, saat, grup: 'sabah', gunler: G.map((_, g) => (cetvel[saat] && cetvel[saat].gunler[g]) || null),
    }));
    const o = (s.ogretmenler || []).find(x => x.id === ogretmenId);
    const kapSet = new Set(((o && o.kisitlar && o.kisitlar.kapaliSaatler) || []).map(([gd, gh]) => gd + ':' + gh));
    const kapGun = new Set((o && o.kisitlar && o.kisitlar.kapaliGunler) || []);
    if (o && o.kisitlar && typeof o.kisitlar.bosGunIstegi === 'number' && o.kisitlar.bosGunKesin !== false) kapGun.add(o.kisitlar.bosGunIstegi);
    const nb = s.nobet?.atama?.[ogretmenId];
    const vurguSet = new Set((vurguHucreler || []).map(x => x.gun + ':' + x.saat));

    const t = el('table', { class: 'prog', style: { fontSize: '10.5px' } });
    const head = el('tr', {}, el('th', { class: 'saatBas', style: { width: '36px' } }, '#'));
    G.forEach(g => head.appendChild(el('th', {}, g.slice(0, 3))));
    t.appendChild(head);

    tam.forEach((c, idx) => {
      const tr = el('tr', {}, el('td', { class: 'saatBas' }, String((c.saat ?? idx) + 1)));
      G.forEach((_, d) => {
        const key = d + ':' + (c.saat ?? idx);
        const v = c.gunler[d];
        const vurg = vurguSet.has(key);
        const td = el('td', { style: { height: '30px' } });
        if (vurg && vurguTip === 'kaynak') {
          td.style.background = '#fee2e2';
          td.style.outline = '2px solid #dc2626';
          td.style.outlineOffset = '-2px';
        } else if (vurg && vurguTip === 'hedef') {
          td.style.background = '#bbf7d0';
          td.style.outline = '2px solid #16a34a';
          td.style.outlineOffset = '-2px';
        }
        if (v) {
          const dr = Store.ders(v.dersId);
          td.appendChild(el('div', { style: { fontWeight: '700', lineHeight: '1.1' } }, Store.sinifAdi(v.sinifId)));
          td.appendChild(el('div', { style: { fontSize: '9.5px', color: '#475569' } }, dr ? (dr.kisa || dr.ad.slice(0, 5)) : ''));
        } else if (vurg && vurguTip === 'hedef') {
          td.appendChild(el('div', { style: { fontWeight: '700', color: '#15803d', fontSize: '10px' } }, '+ Buraya'));
        } else if (kapGun.has(d) || kapSet.has(key)) {
          td.style.background = td.style.background || '#e2e8f0';
          td.appendChild(el('div', { style: { fontSize: '9px', color: '#64748b' } }, 'Kapalı'));
        } else if (nb && nb.gun === d) {
          td.classList.add('nobet-h');
          td.appendChild(el('div', { style: { fontSize: '9.5px' } }, 'NB'));
        }
        tr.appendChild(td);
      });
      t.appendChild(tr);
    });
    return t;
  }

  function dersAktarIzgara(s, yenile) {
    const G = s.ayarlar.gunler || [];
    if (!aktarDurum.kaynakOgrId || !s.ogretmenler.some(o => o.id === aktarDurum.kaynakOgrId)) {
      aktarDurum.kaynakOgrId = (gorunum.id && s.ogretmenler.some(o => o.id === gorunum.id)) ? gorunum.id : s.ogretmenler[0].id;
    }
    const kaynakOgr = s.ogretmenler.find(o => o.id === aktarDurum.kaynakOgrId) || s.ogretmenler[0];
    const kaynakAtamalar = s.dagitim
      .filter(a => a.ogretmenId === kaynakOgr.id)
      .map(a => ({ dag: a, hucreler: atamaHucreleri(s, a) }))
      .filter(x => x.hucreler.length > 0);

    if (!aktarDurum.seciliDagId || !kaynakAtamalar.some(x => x.dag.id === aktarDurum.seciliDagId)) {
      aktarDurum.seciliDagId = kaynakAtamalar[0] ? kaynakAtamalar[0].dag.id : null;
    }
    const secili = kaynakAtamalar.find(x => x.dag.id === aktarDurum.seciliDagId) || null;

    // Tüm diğer öğretmenler için canlı uygunluk hesapla
    const adaylar = secili ? s.ogretmenler
      .filter(o => o.id !== kaynakOgr.id)
      .map(o => {
        const k = dersAktarmaKontrol(s, secili.dag.id, o.id);
        const ayniBrans = !!(kaynakOgr.brans && o.brans && kaynakOgr.brans.toLocaleLowerCase('tr') === o.brans.toLocaleLowerCase('tr'));
        return { o, uygun: k.uygun, neden: k.neden, ayniBrans, yuk: Store.ogretmenYuku(o.id) };
      }) : [];

    const uygunSay = adaylar.filter(x => x.uygun).length;
    const uygunDegilSay = adaylar.length - uygunSay;
    const filtreliAdaylar = adaylar
      .filter(x => (x.uygun ? aktarDurum.uygunGoster : aktarDurum.uygunOlmayanGoster))
      .filter(x => !aktarDurum.sadeceAyniBrans || x.ayniBrans)
      .sort((a, b) =>
        (b.uygun ? 1 : 0) - (a.uygun ? 1 : 0) ||
        (aktarDurum.ayniBransUstte ? ((b.ayniBrans ? 1 : 0) - (a.ayniBrans ? 1 : 0)) : 0) ||
        a.yuk - b.yuk || a.o.ad.localeCompare(b.o.ad, 'tr'));

    if (!aktarDurum.hedefOgrId || !filtreliAdaylar.some(x => x.o.id === aktarDurum.hedefOgrId)) {
      const ilkUygun = filtreliAdaylar.find(x => x.uygun);
      aktarDurum.hedefOgrId = ilkUygun ? ilkUygun.o.id : (filtreliAdaylar[0] ? filtreliAdaylar[0].o.id : null);
    }
    const seciliHedef = filtreliAdaylar.find(x => x.o.id === aktarDurum.hedefOgrId) || null;

    const hucreMetin = (hucreler) => {
      const byG = new Map();
      hucreler.forEach(x => { if (!byG.has(x.gun)) byG.set(x.gun, []); byG.get(x.gun).push(x.saat + 1); });
      return Array.from(byG.entries()).map(([g, hs]) => (G[g] || '').slice(0, 3) + ' ' + hs.sort((a, b) => a - b).join(',')).join(' · ');
    };

    const solPanel = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
        el('b', {}, '1) Kaynak Öğretmen:'),
        secim(s.ogretmenler.map(o => ({
          deger: o.id, ad: o.ad + (o.brans ? ' · ' + o.brans : '') + ' (' + Store.ogretmenYuku(o.id) + 's)',
        })), kaynakOgr.id, v => { aktarDurum.kaynakOgrId = v; aktarDurum.seciliDagId = null; aktarDurum.hedefOgrId = null; gorunum.id = v; yenile(); }, { style: 'min-width:260px' })),
      kaynakAtamalar.length
        ? el('div', { style: { maxHeight: '210px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px' } },
            tablo(['Sınıf', 'Ders', { ad: 'Saat', sinif: 'orta', genislik: '46px' }, 'Yerleştiği Saatler'],
              kaynakAtamalar.map(item => {
                const aktifMi = secili && secili.dag.id === item.dag.id;
                return el('tr', {
                  style: { cursor: 'pointer', background: aktifMi ? '#fee2e2' : '' },
                  onclick: () => { aktarDurum.seciliDagId = item.dag.id; aktarDurum.hedefOgrId = null; yenile(); },
                },
                  el('td', {}, el('b', {}, Store.sinifAdi(item.dag.sinifId))),
                  el('td', {}, Store.dersAdi(item.dag.dersId)),
                  el('td', { class: 'orta' }, String(item.dag.haftalikSaat)),
                  el('td', { style: { fontSize: '11px', color: 'var(--muted)' } }, hucreMetin(item.hucreler)));
              })))
        : bosDurum('Bu öğretmenin programda yerleşmiş dersi yok.'),
      el('div', {},
        el('div', { style: { fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: '#991b1b' } },
          '📌 ' + kaynakOgr.ad + ' — Mevcut Program (Kırmızı = aktarılacak ders)'),
        aktarMiniTablo(s, kaynakOgr.id, secili ? secili.hucreler : [], 'kaynak')));

    const filtreBar = el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', padding: '8px 10px', background: '#f8fafc', border: '1px solid var(--line)', borderRadius: '7px' } },
      onayKutu('🟢 Uygun Olanlar (' + uygunSay + ')', aktarDurum.uygunGoster, v => { aktarDurum.uygunGoster = v; yenile(); }),
      onayKutu('🔴 Uygun Olmayanlar (' + uygunDegilSay + ')', aktarDurum.uygunOlmayanGoster, v => { aktarDurum.uygunOlmayanGoster = v; yenile(); }),
      onayKutu('Sadece aynı branş (' + (kaynakOgr.brans || '—') + ')', aktarDurum.sadeceAyniBrans, v => { aktarDurum.sadeceAyniBrans = v; yenile(); }),
      onayKutu('Aynı branş ilk sırada', aktarDurum.ayniBransUstte, v => { aktarDurum.ayniBransUstte = v; yenile(); }));

    const aktarBtn = (secili && seciliHedef && seciliHedef.uygun)
      ? el('button', {
          class: 'btn ana',
          style: { width: '100%', justifyContent: 'center', padding: '9px 12px', fontSize: '13px' },
          onclick: () => {
            const kAd = kaynakOgr.ad, hAd = seciliHedef.o.ad;
            const dEtiket = Store.sinifAdi(secili.dag.sinifId) + ' · ' + Store.dersAdi(secili.dag.dersId) + ' (' + secili.dag.haftalikSaat + 's)';
            Store.guncelle(st => {
              const a = st.dagitim.find(x => x.id === secili.dag.id);
              if (a) a.ogretmenId = seciliHedef.o.id;
              secili.hucreler.forEach(hcr => {
                const cell = st.program?.[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
                if (cell) cell.ogretmenId = seciliHedef.o.id;
              });
            });
            bildir(dEtiket + ' dersi ' + kAd + ' → ' + hAd + ' öğretmene aktarıldı. (Ctrl+Z ile geri alabilirsiniz)', 'iyi', 5000);
            aktarDurum.seciliDagId = null;
            yenile();
          },
        }, '✅ ' + Store.sinifAdi(secili.dag.sinifId) + ' · ' + Store.dersAdi(secili.dag.dersId) + ' (' + secili.dag.haftalikSaat + 's) → ' + seciliHedef.o.ad + ' Öğretmene Aktar')
      : el('button', { class: 'btn', disabled: true, style: { width: '100%', justifyContent: 'center' } }, 'Aktarmak için yeşil (müsait) bir öğretmen seçin');

    const sagPanel = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      el('div', { style: { fontWeight: '700', fontSize: '13px' } },
        '2) Hedef Öğretmen Seçimi' + (secili ? ' — ' + Store.sinifAdi(secili.dag.sinifId) + ' · ' + Store.dersAdi(secili.dag.dersId) : '')),
      filtreBar,
      filtreliAdaylar.length
        ? el('div', { style: { maxHeight: '210px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px' } },
            tablo(['Öğretmen', 'Branş', { ad: 'Yük', sinif: 'orta', genislik: '62px' }, 'Durum / Müsaitlik'],
              filtreliAdaylar.map(item => {
                const seciliMi = seciliHedef && seciliHedef.o.id === item.o.id;
                const bg = item.uygun ? (seciliMi ? '#86efac' : '#dcfce7') : (seciliMi ? '#fca5a5' : '#fee2e2');
                return el('tr', {
                  style: { cursor: 'pointer', background: bg },
                  onclick: () => { aktarDurum.hedefOgrId = item.o.id; yenile(); },
                },
                  el('td', {}, el('b', {}, item.o.ad), item.ayniBrans ? el('span', { class: 'etiket mavi', style: { marginLeft: '5px' } }, 'Aynı branş') : null),
                  el('td', {}, item.o.brans || '—'),
                  el('td', { class: 'orta' }, item.uygun && secili ? (item.yuk + '→' + (item.yuk + Number(secili.dag.haftalikSaat))) : String(item.yuk)),
                  el('td', { style: { fontSize: '11px', color: item.uygun ? '#166534' : '#991b1b', fontWeight: item.uygun ? '600' : '400' } }, item.neden));
              })))
        : bosDurum('Bu filtreye uyan öğretmen bulunamadı.'),
      aktarBtn,
      seciliHedef ? el('div', {},
        el('div', { style: { fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: seciliHedef.uygun ? '#166534' : '#991b1b' } },
          (seciliHedef.uygun ? '✅ ' : '⚠️ ') + seciliHedef.o.ad + ' — Mevcut Program (Yeşil = dersin geleceği saat)'),
        aktarMiniTablo(s, seciliHedef.o.id, secili ? secili.hucreler : [], seciliHedef.uygun ? 'hedef' : 'kaynak')) : null);

    return kart('🔄 Öğretmenler Arası Canlı Ders Aktarma (Müsaitlik & Çakışma Kontrollü)',
      el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', alignItems: 'start' } }, solPanel, sagPanel));
  }

  /* ---- Derslik / Fiziki Yer Canlı Aktarma (Yeşil / Kırmızı Müsaitlik + Yan Yana Çizelge) ---- */
  let yerAktarDurum = { sinifId: null, seciliDagId: null, hedefYerId: null, uygunGoster: true, doluGoster: true };

  function derslikAktarmaKontrol(s, dagId, derslikId) {
    const dag = (s.dagitim || []).find(a => a.id === dagId);
    const yer = (s.derslikler || []).find(r => r.id === derslikId);
    if (!dag || !yer) return { uygun: false, neden: 'Kayıt bulunamadı.' };
    if (dag.derslikId === derslikId) return { uygun: false, neden: 'Zaten bu derslikte.' };
    const hucreler = atamaHucreleri(s, dag);
    if (!hucreler.length) return { uygun: false, neden: 'Programda yerleşmemiş.' };
    const GAd = s.ayarlar.gunler || [];
    const cObj = Store.sinif(dag.sinifId);
    const grup = (cObj && cObj.grup) || 'sabah';
    const havuz = (dag.havuzId || '').trim();

    for (const hcr of hucreler) {
      const gAd = GAd[hcr.gun] || ('Gün ' + (hcr.gun + 1));
      for (const sc of (s.siniflar || [])) {
        if (s.ayarlar.ogretimSekli === 'ikili' && (sc.grup || 'sabah') !== grup) continue;
        const x = s.program?.[sc.id]?.[hcr.gun]?.[hcr.saat];
        if (x && x.derslikId === derslikId) {
          const xDag = x.dagitimId ? s.dagitim.find(a => a.id === x.dagitimId) : null;
          if (havuz && xDag && (xDag.havuzId || '').trim() === havuz) continue; // Aynı karma seçmeli havuz paylaşabilir
          return { uygun: false, neden: gAd + ' ' + (hcr.saat + 1) + '. derste ' + sc.ad + ' (' + Store.dersAdi(x.dersId) + ') kullanıyor' };
        }
      }
    }

    const aday = JSON.parse(JSON.stringify(s));
    const aDag = aday.dagitim.find(a => a.id === dagId);
    aDag.derslikId = derslikId;
    hucreler.forEach(hcr => {
      const x = aday.program[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
      if (x) x.derslikId = derslikId;
    });
    const hatalar = Yayin.denetle(aday, s.program);
    if (hatalar.length) return { uygun: false, neden: hatalar[0] };
    return { uygun: true, neden: 'Boş / Uygun — 0 çakışma', hucreler };
  }

  function derslikMiniTablo(s, derslikId, vurguHucreler) {
    const G = s.ayarlar.gunler || [];
    const H = maxSaat(s);
    const vurguSet = new Set((vurguHucreler || []).map(x => x.gun + ':' + x.saat));
    const t = el('table', { class: 'prog', style: { fontSize: '10.5px' } });
    const head = el('tr', {}, el('th', { class: 'saatBas', style: { width: '36px' } }, '#'));
    G.forEach(g => head.appendChild(el('th', {}, g.slice(0, 3))));
    t.appendChild(head);
    for (let h = 0; h < H; h++) {
      const tr = el('tr', {}, el('td', { class: 'saatBas' }, String(h + 1)));
      G.forEach((_, d) => {
        const td = el('td', { style: { height: '30px' } });
        let bulunan = null;
        for (const c of (s.siniflar || [])) {
          const x = s.program?.[c.id]?.[d]?.[h];
          if (x && x.derslikId === derslikId) { bulunan = { sinif: c.ad, ders: Store.ders(x.dersId) }; break; }
        }
        const vurg = vurguSet.has(d + ':' + h);
        if (vurg) {
          td.style.background = bulunan ? '#fee2e2' : '#bbf7d0';
          td.style.outline = '2px solid ' + (bulunan ? '#dc2626' : '#16a34a');
          td.style.outlineOffset = '-2px';
        }
        if (bulunan) {
          td.appendChild(el('div', { style: { fontWeight: '700', lineHeight: '1.1' } }, bulunan.sinif));
          td.appendChild(el('div', { style: { fontSize: '9.5px', color: '#475569' } }, bulunan.ders ? (bulunan.ders.kisa || bulunan.ders.ad.slice(0, 5)) : ''));
        } else if (vurg) {
          td.appendChild(el('div', { style: { fontWeight: '700', color: '#15803d', fontSize: '10px' } }, '+ Buraya'));
        }
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }
    return t;
  }

  function sinifMiniTablo(s, sinifId, vurguHucreler) {
    const G = s.ayarlar.gunler || [];
    const c = Store.sinif(sinifId);
    const gu = Solver.sinifGunUzunluklari(s, c);
    const H = Math.max(...gu, 1);
    const vurguSet = new Set((vurguHucreler || []).map(x => x.gun + ':' + x.saat));
    const t = el('table', { class: 'prog', style: { fontSize: '10.5px' } });
    const head = el('tr', {}, el('th', { class: 'saatBas', style: { width: '36px' } }, '#'));
    G.forEach(g => head.appendChild(el('th', {}, g.slice(0, 3))));
    t.appendChild(head);
    for (let h = 0; h < H; h++) {
      const tr = el('tr', {}, el('td', { class: 'saatBas' }, String(h + 1)));
      G.forEach((_, d) => {
        const td = el('td', { style: { height: '30px' } });
        const v = s.program?.[sinifId]?.[d]?.[h];
        if (vurguSet.has(d + ':' + h)) {
          td.style.background = '#fee2e2';
          td.style.outline = '2px solid #dc2626';
          td.style.outlineOffset = '-2px';
        }
        if (v) {
          const dr = Store.ders(v.dersId);
          td.appendChild(el('div', { style: { fontWeight: '700', lineHeight: '1.1' } }, dr ? (dr.kisa || dr.ad.slice(0, 5)) : '?'));
          if (v.derslikId) td.appendChild(el('div', { style: { fontSize: '9px', color: '#0369a1' } }, Store.derslik(v.derslikId)?.ad || ''));
        }
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }
    return t;
  }

  function derslikAktarIzgara(s, yenile) {
    if (!(s.derslikler || []).length) {
      return kart('🏫 Derslik / Yer Aktarma', bosDurum('Önce "Derslikler" ekranından en az bir derslik/atölye tanımlayın.'));
    }
    const G = s.ayarlar.gunler || [];
    if (!yerAktarDurum.sinifId || !s.siniflar.some(c => c.id === yerAktarDurum.sinifId)) {
      yerAktarDurum.sinifId = (gorunum.id && s.siniflar.some(c => c.id === gorunum.id)) ? gorunum.id : s.siniflar[0].id;
    }
    const sinif = s.siniflar.find(c => c.id === yerAktarDurum.sinifId) || s.siniflar[0];
    const atamalar = s.dagitim
      .filter(a => a.sinifId === sinif.id)
      .map(a => ({ dag: a, hucreler: atamaHucreleri(s, a) }))
      .filter(x => x.hucreler.length > 0);

    if (!yerAktarDurum.seciliDagId || !atamalar.some(x => x.dag.id === yerAktarDurum.seciliDagId)) {
      yerAktarDurum.seciliDagId = atamalar[0] ? atamalar[0].dag.id : null;
    }
    const secili = atamalar.find(x => x.dag.id === yerAktarDurum.seciliDagId) || null;

    const adaylar = secili ? s.derslikler.map(r => {
      const k = derslikAktarmaKontrol(s, secili.dag.id, r.id);
      const kullanim = s.dagitim.filter(a => a.derslikId === r.id).reduce((t, a) => t + (Number(a.haftalikSaat) || 0), 0);
      return { r, uygun: k.uygun, neden: k.neden, kullanim };
    }) : [];
    const uygunSay = adaylar.filter(x => x.uygun).length;
    const doluSay = adaylar.length - uygunSay;
    const filtreli = adaylar
      .filter(x => (x.uygun ? yerAktarDurum.uygunGoster : yerAktarDurum.doluGoster))
      .sort((a, b) => (b.uygun ? 1 : 0) - (a.uygun ? 1 : 0) || a.kullanim - b.kullanim);

    if (!yerAktarDurum.hedefYerId || !filtreli.some(x => x.r.id === yerAktarDurum.hedefYerId)) {
      const ilk = filtreli.find(x => x.uygun) || filtreli[0];
      yerAktarDurum.hedefYerId = ilk ? ilk.r.id : null;
    }
    const seciliYer = filtreli.find(x => x.r.id === yerAktarDurum.hedefYerId) || null;

    const hucreMetin = (hucreler) => {
      const byG = new Map();
      hucreler.forEach(x => { if (!byG.has(x.gun)) byG.set(x.gun, []); byG.get(x.gun).push(x.saat + 1); });
      return Array.from(byG.entries()).map(([g, hs]) => (G[g] || '').slice(0, 3) + ' ' + hs.sort((a, b) => a - b).join(',')).join(' · ');
    };

    const sol = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
        el('b', {}, '1) Sınıf Seç:'),
        secim(s.siniflar.map(c => ({ deger: c.id, ad: c.ad })), sinif.id, v => { yerAktarDurum.sinifId = v; yerAktarDurum.seciliDagId = null; gorunum.id = v; yenile(); })),
      el('div', { style: { maxHeight: '210px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px' } },
        tablo(['Ders', 'Öğretmen', { ad: 'Saat', sinif: 'orta', genislik: '44px' }, 'Mevcut Yer', 'Saatler'],
          atamalar.map(item => {
            const act = secili && secili.dag.id === item.dag.id;
            return el('tr', {
              style: { cursor: 'pointer', background: act ? '#fee2e2' : '' },
              onclick: () => { yerAktarDurum.seciliDagId = item.dag.id; yerAktarDurum.hedefYerId = null; yenile(); },
            },
              el('td', {}, el('b', {}, Store.dersAdi(item.dag.dersId))),
              el('td', {}, Store.ogretmenAdi(item.dag.ogretmenId)),
              el('td', { class: 'orta' }, String(item.dag.haftalikSaat)),
              el('td', {}, item.dag.derslikId ? el('span', { class: 'etiket mavi' }, Store.derslik(item.dag.derslikId)?.ad || '') : '—'),
              el('td', { style: { fontSize: '11px', color: 'var(--muted)' } }, hucreMetin(item.hucreler)));
          }))),
      el('div', {},
        el('div', { style: { fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: '#991b1b' } }, '📌 ' + sinif.ad + ' — Sınıf Programı (Kırmızı = seçili ders)'),
        sinifMiniTablo(s, sinif.id, secili ? secili.hucreler : [])));

    const filtreBar = el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', padding: '8px 10px', background: '#f8fafc', border: '1px solid var(--line)', borderRadius: '7px' } },
      onayKutu('🟢 Uygun Yerler (' + uygunSay + ')', yerAktarDurum.uygunGoster, v => { yerAktarDurum.uygunGoster = v; yenile(); }),
      onayKutu('🔴 Dolu Yerler (' + doluSay + ')', yerAktarDurum.doluGoster, v => { yerAktarDurum.doluGoster = v; yenile(); }));

    const butonBar = el('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      (secili && seciliYer && seciliYer.uygun)
        ? el('button', {
            class: 'btn ana', style: { flex: '1', justifyContent: 'center' },
            onclick: () => {
              Store.guncelle(st => {
                const a = st.dagitim.find(x => x.id === secili.dag.id);
                if (a) a.derslikId = seciliYer.r.id;
                secili.hucreler.forEach(hcr => {
                  const x = st.program?.[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
                  if (x) x.derslikId = seciliYer.r.id;
                });
              });
              bildir(sinif.ad + ' · ' + Store.dersAdi(secili.dag.dersId) + ' → ' + seciliYer.r.ad + ' dersliğine atandı.', 'iyi');
              yenile();
            },
          }, '✅ ' + seciliYer.r.ad + ' Dersliğine Aktar')
        : el('button', { class: 'btn', disabled: true, style: { flex: '1', justifyContent: 'center' } }, 'Atamak için yeşil (boş) bir derslik seçin'),
      (secili && secili.dag.derslikId)
        ? el('button', {
            class: 'btn kirmizi',
            onclick: () => {
              Store.guncelle(st => {
                const a = st.dagitim.find(x => x.id === secili.dag.id);
                if (a) a.derslikId = null;
                secili.hucreler.forEach(hcr => {
                  const x = st.program?.[hcr.sinifId]?.[hcr.gun]?.[hcr.saat];
                  if (x) x.derslikId = null;
                });
              });
              bildir('Derslik ataması kaldırıldı.', 'bilgi');
              yenile();
            },
          }, '🧹 Dersliği Kaldır') : null);

    const sag = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      el('div', { style: { fontWeight: '700', fontSize: '13px' } }, '2) Uygun Fiziki Yerler / Derslikler'),
      filtreBar,
      el('div', { style: { maxHeight: '210px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px' } },
        tablo(['Derslik / Atölye', { ad: 'Yük', sinif: 'orta', genislik: '58px' }, 'Durum / Müsaitlik'],
          filtreli.map(item => {
            const act = seciliYer && seciliYer.r.id === item.r.id;
            const bg = item.uygun ? (act ? '#86efac' : '#dcfce7') : (act ? '#fca5a5' : '#fee2e2');
            return el('tr', {
              style: { cursor: 'pointer', background: bg },
              onclick: () => { yerAktarDurum.hedefYerId = item.r.id; yenile(); },
            },
              el('td', {}, el('b', {}, item.r.ad)),
              el('td', { class: 'orta' }, item.kullanim + 's'),
              el('td', { style: { fontSize: '11px', color: item.uygun ? '#166534' : '#991b1b', fontWeight: item.uygun ? '600' : '400' } }, item.neden));
          }))),
      butonBar,
      seciliYer ? el('div', {},
        el('div', { style: { fontSize: '12px', fontWeight: '700', marginBottom: '4px', color: seciliYer.uygun ? '#166534' : '#991b1b' } },
          (seciliYer.uygun ? '✅ ' : '⚠️ ') + seciliYer.r.ad + ' — Haftalık Doluluk Çizelgesi'),
        derslikMiniTablo(s, seciliYer.r.id, secili ? secili.hucreler : [])) : null);

    return kart('🏫 Derslik / Fiziki Yer Canlı Aktarma (Müsaitlik & Çakışma Kontrollü)',
      el('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', alignItems: 'start' } }, sol, sag));
  }

  /* ---- Çakışma denetimi ---- */
  function cakismaKontrol(s){return Yayin.denetle(s);}

  V.ogretmenKarsilastirModal = ogretmenKarsilastirModal;
  V.dersAktarmaKontrol = dersAktarmaKontrol;
  V.derslikAktarmaKontrol = derslikAktarmaKontrol;
  V._ogretmenTablosu = ogretmenTablosu;
  V._maxSaat = maxSaat;
  V._sonRapor = () => sonRapor;

})(window);
