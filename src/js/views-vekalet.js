'use strict';
/* Günlük vekâlet: bugün kim yok, boşalan dersler kime verilecek */

(function (global) {
  const { el, kart, tablo, alan, girdi, secim, onayKutu, bildir, onay, modal, bosDurum } = UI;
  const V = global.Views = global.Views || {};

  let seciliTarih = null;   // 'YYYY-MM-DD'

  function bugun() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Takvim tarihinden hafta günü indeksi (Pazartesi = 0) */
  function gunIndexi(tarih) {
    const p = String(tarih || '').split('-');
    if (p.length !== 3) return -1;
    const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    if (isNaN(d.getTime())) return -1;
    return (d.getDay() + 6) % 7;      // Pazar=6, Pazartesi=0
  }

  function tarihYaz(tarih) {
    const p = String(tarih || '').split('-');
    if (p.length !== 3) return tarih || '';
    const aylar = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
      'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    return Number(p[2]) + ' ' + aylar[Number(p[1]) - 1] + ' ' + p[0];
  }

  function kaydiBul(st, tarih) {
    return (st.vekalet || []).find(v => v.tarih === tarih);
  }

  function kaydiAlVeyaAc(st, tarih) {
    let k = kaydiBul(st, tarih);
    if (!k) { k = { id: Store.uid('vek'), tarih, yoklar: [], sebepler: {}, atamalar: {} }; st.vekalet.push(k); }
    if (!Array.isArray(k.yoklar)) k.yoklar = [];
    if (!k.sebepler) k.sebepler = {};
    if (!k.atamalar) k.atamalar = {};
    return k;
  }

  function fiiliKart(s,gi,kayit,yenile) {
    const ay=seciliTarih.slice(0,7);

    const ayrinti=el('details',{},el('summary',{style:'cursor:pointer'},'Gerçekleşen dersler ve izinler • '+ay));
    const zaman=()=>Store.get().vekalet.filter(v=>v.tarih.slice(0,7)===ay && !v.tatil);
    const yaz=(id,alan,v)=>{
      Store.guncelle(st=>{
        const k=kaydiAlVeyaAc(st,seciliTarih);
        k.fiili=k.fiili||{};
        k.fiili[id]=Object.assign({},k.fiili[id],{[alan]:v});
      });
    };
    const rapor=el('div');
    const tazele=()=>{
      UI.temizle(rapor);
      const gunler=zaman();
      const satirlar=Store.get().ogretmenler.map(o=>{
        const bugun=kaydiBul(Store.get(),seciliTarih)?.fiili?.[o.id]||{};
        const ayListesi=gunler.map(g=>g.fiili?.[o.id]).filter(Boolean);
        const toplam=alan=>ayListesi.reduce((n,r)=>n+(r[alan]||0),0);
        const limit=s.ayarlar.ogretimSekli==='ikili'?s.ayarlar.ikili.sabahDers+s.ayarlar.ikili.ogleDers:s.ayarlar.maxGunlukSaat;
        const input=alan=>girdi('number',bugun[alan],v=>{
          const diger=alan==='ders'?'vekil':'ders';
          const son=kaydiBul(Store.get(),seciliTarih)?.fiili?.[o.id]||{};
          if ((v||0)+(son[diger]||0)>limit) { bildir('Toplam ders sayısı gün kapasitesini aşamaz.','hata'); return false; }
          yaz(o.id,alan,v);
        },{min:0,max:limit,placeholder:'Girilmedi','aria-label':o.ad+' '+alan});
        return el('tr',{},el('td',{},o.ad),el('td',{},String(gunlukDersSayisi(s,o.id,gi))),
          el('td',{},input('ders')),el('td',{},input('vekil')),
          el('td',{},onayKutu('İzin',!!bugun.izin,v=>yaz(o.id,'izin',v))),
          el('td',{},String(toplam('ders'))+' + '+toplam('vekil')+' vekâlet'),
          el('td',{},String(ayListesi.filter(t=>t.izin).length)));
      });
      rapor.appendChild(tablo(['Öğretmen','Plan','Fiilî ders','Fiilî vekâlet','Bugün','Ay toplamı','İzin günü'],satirlar));
    };
    ayrinti.appendChild(onayKutu('Bu tarih tatil',!!kayit.tatil,v=>{
      Store.guncelle(st=>{kaydiAlVeyaAc(st,seciliTarih).tatil=v;});yenile();
    }));
    if (!kayit.tatil) {
      ayrinti.appendChild(el('p',{class:'ipucu'},'Yalnızca gerçekleşen saatleri girin. Vekâleti ayrı yazın. Boş alanlar toplama girmez. Bu kayıt ödeme hesabını veya yoklamayı değiştirmez.'));
      ayrinti.appendChild(el('button',{class:'btn kucuk',onclick:tazele},'Ay toplamlarını güncelle'));
      ayrinti.appendChild(rapor);
      ayrinti.addEventListener('toggle',()=>{ if (ayrinti.open) tazele(); });
    }
    return kart('Gün sonu kaydı',ayrinti);
  }

  /* ============================== EKRAN ============================== */
  V.vekalet = function (kap) {
    const s = Store.get();
    // Yenilemede kaydırma konumu korunur; yoksa her tıklamada sayfa başa dönüyor
    const yenile = UI.yenileyici(kap, V.vekalet);
    if (!seciliTarih) seciliTarih = bugun();

    if (!s.program) {
      kap.appendChild(el('div', { class: 'uyari dikkat', html:
        'Vekâlet çizelgesi ders programı üzerinden çalışır. Önce <b>Program Oluştur</b> ekranından ' +
        'programı kurun.' }));
      return;
    }

    const gi = gunIndexi(seciliTarih);
    const gunAd = (gi >= 0 && gi < s.ayarlar.gunler.length) ? s.ayarlar.gunler[gi] : null;

    /* ---- üst çubuk ---- */
    const tarihGirdi = el('input', { type: 'date' });
    tarihGirdi.value = seciliTarih;
    tarihGirdi.addEventListener('change', () => { seciliTarih = tarihGirdi.value || bugun(); yenile(); });

    const gecmis = (s.vekalet || []).slice().sort((a, b) => b.tarih.localeCompare(a.tarih));

    kap.appendChild(el('div', { class: 'gorunumSec' },
      el('b', {}, 'Tarih:'), tarihGirdi,
      el('button', { class: 'btn', onclick: () => { seciliTarih = bugun(); yenile(); } }, 'Bugün'),
      gunAd ? el('span', { class: 'etiket mavi' }, tarihYaz(seciliTarih) + ' · ' + gunAd)
            : el('span', { class: 'etiket kirmizi' }, 'Bu tarih ders günü değil'),
      el('span', { style: { marginLeft: 'auto' } },
        el('button', { class: 'btn', onclick: () => yazdir(seciliTarih) }, '🖨️ Vekâlet Çizelgesini Yazdır'))));

    if (!gunAd) {
      kap.appendChild(el('div', { class: 'uyari bilgi', html:
        'Seçtiğiniz gün okul takviminde ders günü değil (<b>' + UI.esc(s.ayarlar.gunler.join(', ')) +
        '</b> günleri ders yapılıyor). Başka bir tarih seçin.' }));
      if (gecmis.length) kap.appendChild(gecmisKarti(gecmis, yenile));
      return;
    }

    const kayit = kaydiBul(s, seciliTarih) || { yoklar: [], sebepler: {}, atamalar: {} };

    kap.appendChild(fiiliKart(s,gi,kayit,yenile));
    if (kayit.tatil) {
      kap.appendChild(el('div',{class:'uyari bilgi'},'Tatil günü. Bu tarihteki plan ve vekâletler fiilî toplama girmez.'));
      if (gecmis.length) kap.appendChild(gecmisKarti(gecmis, yenile));
      return;
    }
    const atamalar=s.nobet.atama||{};
    const nobetciler=s.ogretmenler.filter(o=>atamalar[o.id]?.gun===gi);
    const yerler=s.nobet.yerler||[];
    const eksikler=yerler.map(y=>({
      ad:y.ad, eksik:(y.hedef||1)-nobetciler.filter(o=>atamalar[o.id].yerId===y.id&&!kayit.yoklar.includes(o.id)).length
    })).filter(y=>y.eksik>0);
    const acikNobet=nobetciler.filter(o=>kayit.yoklar.includes(o.id));
    const fark=(s.nobet.gunBasinaKisi||4)-nobetciler.length+acikNobet.length;
    kap.appendChild(kart('Bugünkü nöbetler', el('div',{},
      el('div',{class:'satir'},nobetciler.map(o=>el('span',{class:'etiket '+(kayit.yoklar.includes(o.id)?'kirmizi':'mavi')},
        o.ad+' · '+(yerler.find(y=>y.id===atamalar[o.id].yerId)?.ad||'Yer seçilmedi')+(kayit.yoklar.includes(o.id)?' · YOK':'')))),
      el('div',{class:'uyari '+(acikNobet.length||eksikler.length||fark>0?'dikkat':'iyi')},
        'Görevde '+(nobetciler.length-acikNobet.length)+' kişi. '+(fark>0?'Hedef için '+fark+' kişi daha gerekiyor. ':'')+
        eksikler.map(y=>y.ad+' için '+y.eksik+' kişi eksik.').join(' ')))));
    /* ---- 1) Bugün kim yok ---- */
    const kutu = el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))', gap: '4px 14px' } },
      s.ogretmenler.slice().sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map(o => {
        const isaretli = kayit.yoklar.indexOf(o.id) >= 0;
        const gunDersi = gunlukDersSayisi(s, o.id, gi);
        return el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
          onayKutu(o.ad + (gunDersi ? ' (' + gunDersi + ' ders)' : ' (bugün dersi yok)'), isaretli, v => {
            Store.guncelle(st => {
              const k = kaydiAlVeyaAc(st, seciliTarih);
              if (v) {
                if (k.yoklar.indexOf(o.id) < 0) k.yoklar.push(o.id);
                for (const [key,id] of Object.entries(k.atamalar)) if (id===o.id) delete k.atamalar[key];
              }
              else {
                k.yoklar = k.yoklar.filter(x => x !== o.id);
                // O öğretmenin derslerine verilmiş vekâletleri temizle
                Object.keys(k.atamalar).forEach(anahtar => {
                  const [cid, h] = anahtar.split('|');
                  const hucre = ((st.program[cid] || [])[gi] || [])[Number(h)];
                  if (hucre && hucre.ogretmenId === o.id) delete k.atamalar[anahtar];
                });
              }
            });
            yenile();
          }));
      }));

    kap.appendChild(kart('1 · Bugün Okulda Olmayan Öğretmenler', kutu, [
      el('button', {
        class: 'btn kucuk', disabled: !kayit.yoklar.length, onclick: () => onay('Bu gün için işaretlenen eksik öğretmenler ve vekâlet atamaları temizlenecek. Devam edilsin mi?', () => {
          Store.guncelle(st => { const k = kaydiAlVeyaAc(st, seciliTarih); k.yoklar = []; k.atamalar = {}; });
          yenile();
        }, 'Listeyi Temizle')
      }, 'Listeyi Temizle')], false));

    if (!kayit.yoklar.length) {
      kap.appendChild(el('div', { class: 'uyari iyi' },
        '✔ Bugün için işaretlenmiş eksik öğretmen yok — vekâlet gerekmiyor.'));
      if (gecmis.length) kap.appendChild(gecmisKarti(gecmis, yenile));
      return;
    }

    /* ---- 2) Boşalan dersler + vekil seçimi ---- */
    const sonuc = Store.vekaletGunu(s, gi, kayit.yoklar, kayit.atamalar);


    const satirlar = sonuc.dersler.map(d => {
      const secenekler = [{ deger: '', ad: '— vekil seçilmedi —' }].concat(
        d.adaylar.map(a => ({
          deger: a.id,
          ad: (a.bransUyar ? '★ ' : '') + a.ad + (a.brans ? ' · ' + a.brans : '') +
            ' · bugün ' + a.gunlukDers + ' ders' + (a.vekalet ? ' · ' + a.vekalet + ' vekâlet' : '') +
            (a.okuldaMi ? '' : ' · bugün okulda değil'),
        })));
      const sec = secim(secenekler, d.secili, v => {
        Store.guncelle(st => {
          const k = kaydiAlVeyaAc(st, seciliTarih);
          if (v) k.atamalar[d.anahtar] = v; else delete k.atamalar[d.anahtar];
        });
        yenile();
      }, d.secili ? { style: 'border-color:#16a34a;background:#f0fdf4' } : { style: 'border-color:#dc2626' });

      const sebep = (kayit.sebepler || {})[d.anahtar] || '';
      return el('tr', {},
        el('td', { class: 'orta' }, el('b', {}, (d.saat + 1) + '.'),
          el('div', { class: 'ipucu' }, d.bas + '–' + d.bit)),
        el('td', {}, el('b', {}, d.sinifAd)),
        el('td', {}, d.dersAd),
        el('td', {}, el('span', { class: 'etiket kirmizi' }, d.yokOgretmenAd)),
        el('td', {}, d.adaylar.length ? sec
          : el('span', { class: 'etiket kirmizi' }, 'Bu saatte müsait öğretmen yok')),
        el('td', {}, girdi('text', sebep, v => Store.guncelle(st => {
          const k = kaydiAlVeyaAc(st, seciliTarih);
          if (v) k.sebepler[d.anahtar] = v; else delete k.sebepler[d.anahtar];
        }), { placeholder: 'açıklama (isteğe bağlı)', style: 'width:100%' })),
      );
    });

    const acik = sonuc.dersler.filter(d => !d.secili).length;
    const vekilsiz = sonuc.dersler.filter(d => !d.adaylar.length).length;

    kap.appendChild(el('div', { class: acik ? 'uyari dikkat' : 'uyari iyi', html:
      'Toplam <b>' + sonuc.dersler.length + '</b> ders boşaldı, <b>' +
      (sonuc.dersler.length - acik) + '</b> tanesine vekil atandı' +
      (acik ? ', <b>' + acik + '</b> ders hâlâ açık' : '') +
      (vekilsiz ? ' — bunlardan <b>' + vekilsiz + '</b> tanesinde o saatte hiç müsait öğretmen yok, ' +
        'sınıfı birleştirmeniz veya dersi serbest etkinliğe çevirmeniz gerekebilir' : '') + '.' }));

    kap.appendChild(kart('2 · Boşalan Dersler ve Vekiller',
      satirlar.length
        ? tablo([{ ad: 'Saat', genislik: '70px', sinif: 'orta' }, { ad: 'Sınıf', genislik: '90px' },
            'Ders', { ad: 'Asıl Öğretmen', genislik: '160px' },
            { ad: 'Vekil Öğretmen', genislik: '340px' }, { ad: 'Açıklama', genislik: '180px' }], satirlar)
        : bosDurum('İşaretlediğiniz öğretmenlerin bugün dersi yok.'),
      [el('button', { class: 'btn ana', onclick: () => otomatikDoldur(gi, yenile) }, '🎯 Boşları Otomatik Doldur'),
       el('button', { class: 'btn kirmizi', disabled: !Object.keys(kayit.atamalar || {}).length, onclick: () => onay('Bu gün için yapılan tüm vekil öğretmen atamaları sıfırlanacak. Devam edilsin mi?', () => {
         Store.guncelle(st => { kaydiAlVeyaAc(st, seciliTarih).atamalar = {}; }); yenile();
       }, 'Atamaları Sıfırla') }, 'Atamaları Sıfırla')], true));

    kap.appendChild(el('div', { class: 'uyari bilgi', html:
      'Listede <b>★</b> işaretli öğretmenler dersin branşına uygundur. Sıralama; önce branşı tutan, ' +
      'sonra <b>o gün zaten okulda olan</b>, sonra o gün en az vekâlet almış ve en az dersi olan ' +
      'öğretmendir. Okulda olmayan bir öğretmeni seçerseniz onu okula çağırmış olursunuz — ' +
      'listede ayrıca belirtilir.' }));

    if (gecmis.length) kap.appendChild(gecmisKarti(gecmis, yenile));
  };

  function gunlukDersSayisi(s, ogretmenId, gi) {
    let n = 0;
    (s.siniflar || []).forEach(c => {
      ((s.program[c.id] || [])[gi] || []).forEach(x => { if (x && x.ogretmenId === ogretmenId) n++; });
    });
    return n;
  }

  /* Boş kalan bütün dersleri sıralamaya göre otomatik doldurur */
  function otomatikDoldur(gi, yenile) {
    const s = Store.get();
    const kayit = kaydiBul(s, seciliTarih);
    if (!kayit || !kayit.yoklar.length) return bildir('Önce eksik öğretmenleri işaretleyin.', 'hata');
    let n = 0, kalan = 0;
    Store.guncelle(st => {
      const k = kaydiAlVeyaAc(st, seciliTarih);
      const dersler=Store.vekaletGunu(st,gi,k.yoklar,k.atamalar).dersler;
      k.atamalar=Object.fromEntries(dersler.filter(d=>d.secili).map(d=>[d.anahtar,d.secili]));
      const ek=new Map();
      for (const d of dersler.filter(d=>!d.secili).sort((a,b)=>a.adaylar.length-b.adaylar.length)) {
        const aday=d.adaylar.find(a=>{
          const plan=ek.get(a.id)||[];
          const o=st.ogretmenler.find(o=>o.id===a.id);
          if (a.gunlukDers+a.vekalet+plan.length >= (o.kisitlar?.maxGunlukSaat||(st.ayarlar.ogretimSekli==='ikili'?Infinity:st.ayarlar.maxGunlukSaat))) return false;
          return plan.every(t=>{
            const ara=t.grup===d.aralik.grup?0:Number(st.ayarlar.gecisDakika||0);
            return t.bit+ara<=d.aralik.bas || d.aralik.bit+ara<=t.bas;
          });
        });
        if (!aday) continue;
        k.atamalar[d.anahtar]=aday.id;
        if (!ek.has(aday.id)) ek.set(aday.id,[]);
        ek.get(aday.id).push(d.aralik);
        n++;
      }
      kalan=Store.vekaletGunu(st,gi,k.yoklar,k.atamalar).dersler.filter(d=>!d.secili).length;
    });
    bildir(n + ' derse vekil atandı' + (kalan ? ', ' + kalan + ' ders açık kaldı.' : '.'),
      kalan ? 'hata' : 'iyi', 4500);
    yenile();
  }

  function gecmisKarti(gecmis, yenile) {
    const satirlar = gecmis.slice(0, 20).map(v => {
      const atanan = Object.keys(v.atamalar || {}).length;
      return el('tr', {},
        el('td', {}, tarihYaz(v.tarih)),
        el('td', { class: 'orta' }, String((v.yoklar || []).length) + ' öğretmen'),
        el('td', { class: 'orta' }, String(atanan) + ' vekâlet'),
        el('td', {}, (v.yoklar || []).map(id => Store.ogretmenAdi(id)).join(', ')),
        el('td', { class: 'sag' },
          el('button', { class: 'btn kucuk', onclick: () => { seciliTarih = v.tarih; yenile(); } }, 'Aç'),
          ' ',
          el('button', { class: 'btn kucuk', onclick: () => yazdir(v.tarih) }, 'Yazdır'),
          ' ',
          el('button', {
            class: 'btn kirmizi kucuk', onclick: () => onay(
              '<b>' + UI.esc(tarihYaz(v.tarih)) + '</b> vekâlet ve gün sonu kaydı silinsin mi?', () => {
                Store.guncelle(st => { st.vekalet = st.vekalet.filter(x => x.id !== v.id); }); yenile();
              })
          }, 'Sil')),
      );
    });
    return kart('Geçmiş Vekâlet Kayıtları (' + gecmis.length + ')',
      tablo([{ ad: 'Tarih', genislik: '150px' }, { ad: 'Yok', genislik: '110px', sinif: 'orta' },
        { ad: 'Atanan', genislik: '110px', sinif: 'orta' }, 'Olmayan Öğretmenler',
        { ad: '', genislik: '190px' }], satirlar), null, true);
  }

  async function yazdir(tarih) {
    const s = Store.get();
    const gi = gunIndexi(tarih);
    const kayit = kaydiBul(s, tarih);
    if (kayit?.tatil) return bildir('Tatil günü için vekâlet yazdırılamaz.', 'hata');
    if (!kayit || !(kayit.yoklar || []).length) return bildir('Bu tarih için vekâlet kaydı yok.', 'hata');
    const sonuc = Store.vekaletGunu(s, gi, kayit.yoklar, kayit.atamalar);
    if (global.Yayin && !global.Yayin.izin()) return bildir('Yazdırmadan önce programı onaylayın.', 'hata');
    if (sonuc.dersler.some(d=>!d.secili)) return bildir('Açık dersler var. Vekilleri tamamlayın.', 'hata');
    const html = Rapor.vekaletPdf({
      tarih, tarihYazi: tarihYaz(tarih),
      gunAd: s.ayarlar.gunler[gi] || '',
      dersler: sonuc.dersler, sebepler: kayit.sebepler || {},
      yoklar: kayit.yoklar,
    });
    const r = await window.api.print.html(html);
    if (!r.ok && !r.canceled) bildir(r.error || 'Yazdırılamadı', 'hata');
  }

  V._vekaletYazdir = yazdir;

})(window);
