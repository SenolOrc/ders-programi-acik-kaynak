'use strict';
(function (global) {
  const bos='Boş gün istemiyorum', yok='İstek yok', ilk='Sabah ilk dersler dolu', son='Son dersler dolu';
  const kod='Öğretmen kodu', ad='Ad soyad', gun='Boş gün tercihi', saat='Saat tercihi', tek='Tek tercih';
  const gunSinir='Günlük azami ders', nobetTercih='Nöbet günü tercihi', yasal='Yasal mazeret (MEB Md. 12 / 657 SK)';
  const SINIR_SEC=['Sınır yok','5','6','7','8'];
  const NOBET_SEC=['Program dağıtsın','En az dersli gün','En çok dersli gün','Nöbet muafiyeti (MEB Md. 91)'];
  const YASAL_SEC=['Yok','Engelli öğretmen','Engelli yakını','Süt izni','Başka okul / BTR','Koordinatörlük','Yüksek lisans / Doktora'];
  const norm=s=>String(s??'').trim().normalize('NFC').toLocaleLowerCase('tr').replace(/\s+/g,' ');
  function sorular(gunler,mod) {
    if (mod==='genis') return [
      [gun,[bos,...gunler]],
      [saat,[yok,ilk,son]],
      [gunSinir,SINIR_SEC],
      [nobetTercih,NOBET_SEC],
      [yasal,YASAL_SEC],
    ];
    if (mod==='birlikte') return [[gun,[bos,...gunler]],[saat,[yok,ilk,son]]];
    if (mod==='tek') return [[tek,[yok,ilk,son,...gunler.map(g=>'Boş gün — '+g)]]];
    throw Error('Form türü geçersiz.');
  }
  function betik(s,mod){
    const title=[s.meta.okulAdi,s.meta.egitimYili,s.meta.donem,'Ders programı istekleri'].filter(Boolean).join(' • ');
    const qs=sorular(s.ayarlar.gunler,mod);
    return `// Google Apps Script • Bir kez formOlustur işlevini çalıştırın.
function formOlustur() {
  const baslik = ${JSON.stringify(title)};
  const form = FormApp.create(baslik, false);
  form.setDescription('İdarenin verdiği öğretmen kodunu girin. Tercihler programın uygunluğuna bağlıdır. ${mod==='tek'?'Tek bir seçenek işaretleyin.':'Boş gün ile saat tercihini birlikte veya ayrı ayrı seçebilirsiniz.'}');
  form.setConfirmationMessage('İsteğiniz alındı. Değişiklik için okul idaresine başvurun.');
  form.addTextItem().setTitle('Öğretmen kodu').setRequired(true);
  form.addTextItem().setTitle('Ad soyad').setRequired(true);
  const sorular = ${JSON.stringify(qs)};
  sorular.forEach(([ad, secenekler]) => form.addMultipleChoiceItem().setTitle(ad).setChoiceValues(secenekler).setRequired(true));
  const tablo = SpreadsheetApp.create(baslik + ' • Yanıtlar');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, tablo.getId());
  console.log('Düzenle ve yayınla • ' + form.getEditUrl());
  console.log('Yanıt tablosu • ' + tablo.getUrl());
  return form.getEditUrl();
}`;
  }
  function oku(s,text,mod){
    const rows=Store.csvParse(text.replace(/^\uFEFF/,''));
    const h=(rows.shift()||[]).map(norm);
    const qs=sorular(s.ayarlar.gunler,mod);
    const needed=[kod,ad,...qs.map(q=>q[0])];
    if(needed.some(n=>h.filter(x=>x===norm(n)).length!==1)||
       (mod==='tek'?[gun,saat]:[tek]).some(n=>h.includes(norm(n)))) throw Error('Başlıklar hatalı. Doğru form türünü seçin. Özgün soru başlıklarını koruyun.');
    if(!rows.length)throw Error('Yanıt yok.');
    const ids=new Set();
    return rows.map((r,i)=>{
      const get=n=>String(r[h.indexOf(norm(n))]??'').trim();
      const matches=s.ogretmenler.filter(t=>t.id===get(kod)||t.personelKod===get(kod));
      const o=matches.length===1?matches[0]:null,id=o?.id;
      const fail=msg=>{throw Error((i+2)+'. satır • '+msg);};
      if(!o||!id||!get(kod)||!get(ad)||norm(o.ad)!==norm(get(ad)))fail('Öğretmen kodu ve adı eşleşmedi.');
      if(ids.has(id))fail('Aynı öğretmen için iki yanıt var. Geçerli satırı seçip diğerini kaldırın.');
      ids.add(id);
      if(qs.some(([n,opts])=>!opts.includes(get(n))))fail('Geçersiz veya birden fazla tercih.');
      const choice=get(tek),t=mod==='tek'?choice:get(saat);
      const g=mod==='tek'?choice.replace(/^Boş gün — /,''):get(gun);
      const d=s.ayarlar.gunler.indexOf(g);
      const k=o.kisitlar||{};
      const sabit=k.bosGunIstegi!=null&&k.bosGunKesin!==false;
      if(sabit&&d>=0&&d!==k.bosGunIstegi) fail('Kesin boş günle çelişiyor. Öğretmen kartını inceleyin.');
      const eski=[s.ayarlar.gunler[k.bosGunIstegi]||'—',k.tercih==='sabah'?'Sabah':k.tercih==='ogleden_sonra'?'Son':'—'].join(' / ');
      const yeni={bosGunIstegi:sabit?k.bosGunIstegi:d<0?null:d,bosGunKesin:sabit,
        tercih:t===ilk?'sabah':t===son?'ogleden_sonra':'yok',yogunluk:t===ilk?'ilk':t===son?'son':null};
      const ek={};
      if (mod==='genis') {
        const sn=Number(get(gunSinir));
        yeni.maxGunlukSaat=Number.isInteger(sn)&&sn>=1?sn:null;
        const ym=get(yasal);
        if (ym && ym!=='Yok') { yeni.yasalKoruma=true; yeni.yasalGerekce=ym; }
        const nb=get(nobetTercih);
        if (nb==='En az dersli gün') ek.nobetGunSecimi='enAzDersGunu';
        else if (nb==='En çok dersli gün') ek.nobetGunSecimi='enCokDersGunu';
        else if (nb==='Nöbet muafiyeti (MEB Md. 91)') {
          ek.nobetTutmaz=true;
          const mNeden=ym==='Engelli öğretmen'?'engelli':ym==='Engelli yakını'?'engelli_yakini':ym==='Süt izni'?'hamile':'diger';
          ek.nobetMuafiyet={neden:mNeden,bitisTarihi:''};
        }
        else ek.nobetGunSecimi='otomatik';
      }
      return {id,ad:o.ad,eski,yeni,ek,ozet:(s.ayarlar.gunler[yeni.bosGunIstegi]||'—')+(sabit?' (kesin korundu)':'')+' / '+(t===ilk||t===son?t:'—')+(yeni.yasalKoruma?' / 🛡️ '+yeni.yasalGerekce:'')};
    });
  }
  function uygula(st,rows){
    for(const r of rows){
      const o=st.ogretmenler.find(x=>x.id===r.id);
      Object.assign(o.kisitlar,r.yeni);
      if (r.ek) Object.assign(o, r.ek);
    }
  }
  global.Formlar={sorular,betik,oku,uygula};
  global.Views.formlar=function(kap){
    const {el,kart,secim,tablo,bildir,modal}=UI;
    const s=Store.get();let mod=['tek','birlikte','genis'].includes(s.formTuru)?s.formTuru:'birlikte';
    const btn=(label,fn,cls='')=>el('button',{class:'btn '+cls,onclick:fn},label);
    const body=el('div');
    const code=el('textarea',{rows:10,readonly:true,style:{width:'100%',fontFamily:'monospace'},'aria-label':'Apps Script kodu'});
    const draw=()=>{
      UI.temizle(body);
      code.value=betik(s,mod);
      for(const [name,opts] of sorular(s.ayarlar.gunler,mod)){
        body.appendChild(el('p',{},el('b',{},name)));
        body.appendChild(el('div',{class:'satir'},opts.map(x=>el('span',{class:'etiket mavi'},x))));
      }
    };
    const save=async(v,n,e)=>{
      const r=await api.file.saveText(v,n,e);
      if(!r.canceled)bildir(r.ok?'Kaydedildi.':r.error,r.ok?'iyi':'hata');
    };
    const select=secim([
      {deger:'birlikte',ad:'Boş gün ve saat tercihi birlikte'},
      {deger:'tek',ad:'Tek seçim • sabah, son ders veya boş gün'},
      {deger:'genis',ad:'Genişletilmiş Lise Formu • yasal mazeret, günlük limit ve nöbet dâhil'},
    ],mod,v=>{
      mod=v;Store.guncelle(st=>{st.formTuru=v;});draw();
    });
    draw();
    kap.appendChild(kart('1 • İdareci olarak form türünü seçin',el('div',{},select,body,
      el('p',{},'İlk iki soru öğretmen kodu ve ad soyaddır. Her öğretmene yalnızca kendi kodunu verin. Kod kimlik doğrulama sağlamaz.'),
      btn('Öğretmen kodlarını kaydet',()=>save(Store.csvUret([[kod,ad,'Branş'],...s.ogretmenler.map(o=>[o.id,o.ad,o.brans])]),'Ogretmen-kodlari','csv')))));
    kap.appendChild(kart('2 • Google Form oluşturun',el('div',{},
      el('p',{},'Okul hesabınızla script.google.com/create adresini açın. Kodu yapıştırın. formOlustur işlevini bir kez çalıştırın. Google izinlerini inceleyin.'),
      el('div',{class:'satir'},btn('Kodu kopyala',async()=>{try{await navigator.clipboard.writeText(code.value);bildir('Kod kopyalandı.','iyi');}catch{code.focus();code.select();bildir('Kodu Ctrl+C ile kopyalayın.');}},'ana'),
      btn('Betik olarak kaydet',()=>save(code.value,'FormOlustur','gs'))),
      el('details',{},el('summary',{},'Google Apps Script kodunu göster'),code),
      el('p',{},'Çalıştırma günlüğündeki düzenleme bağlantısını açın. Yanıt erişimini okul hesabıyla sınırlayın. Formu yayınlayın. Katılımcı bağlantısını öğretmenlere verin.'))));
    kap.appendChild(kart('3 • Yanıtları denetleyin',el('div',{},
      el('p',{},'Google E-Tablolar’da yanıt sekmesini açın. Dosya → İndir → CSV seçin. Yukarıda aynı form türünü seçin.'),
      el('p',{class:'uyari bilgi'},'Yanıtlar önceki saat ve esnek boş gün tercihlerini değiştirir. Kesin günler ve kapalı saatler korunur. Yanıt vermeyen kişiler değişmez.'),
      btn('Yanıt CSV dosyasını incele',async()=>{
        try{
          const f=await api.file.openText('Yanıtlar',['csv','tsv','txt']);
          if(!f.ok){if(!f.canceled)throw Error(f.error);return;}
          const rows=oku(s,f.text,mod);
          const once=JSON.stringify(s.ogretmenler);
          modal('İstekleri karşılaştırın • '+rows.length+' öğretmen',tablo(['Öğretmen','Önce','Sonra'],rows.map(r=>el('tr',{},[r.ad,r.eski,r.ozet].map(x=>el('td',{},x))))),[
            {text:'Vazgeç'},{text:'Tercihleri uygula',sinif:'ana',onclick:()=>{
              if(Store.get()!==s||once!==JSON.stringify(s.ogretmenler))return bildir('Liste değişti. Yeniden içe aktarın.','hata');
              Store.guncelle(st=>uygula(st,rows));App.goster('istekler');bildir('Tercihler güncellendi.','iyi');
            }}],'820px');
        }catch(e){bildir(e.message,'hata',8500);}
      },'ana'))));
  };
})(window);
