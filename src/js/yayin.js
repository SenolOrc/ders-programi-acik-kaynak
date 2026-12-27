'use strict';
(function(g){
  const clone=x=>JSON.parse(JSON.stringify(x));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const byId=list=>new Map(list.map(x=>[x.id,x]));
  const dk=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  // Her hücreyi dağıtım ve gerçek zil saati ile karşılaştır. Çözücünün puanını kullanma.
  function denetle(s,once=s.program){
    const errors=[];
    if(!s.program)return ['Program oluşturun.'];
    const A=s.ayarlar,G=A.gunler;
    const D=byId(s.dagitim),O=byId(s.ogretmenler),L=byId(s.dersler);
    const times=new Map(),pools=new Map(),counts=new Map(),blocks=new Map(),daily=new Map();
    const pre=Solver.dogrula(s);
    if(pre.hatalar.length)return pre.hatalar;
    for(const [id,nb] of Object.entries(s.nobet.atama||{})){
      const o=O.get(id),k=o?.kisitlar||{};
      if(!o||o.nobetTutmaz||!Number.isInteger(nb?.gun)||!G[nb.gun]||k.kapaliGunler?.includes(nb.gun)||
         (k.bosGunKesin!==false&&k.bosGunIstegi===nb.gun)||(nb.yerId&&!s.nobet.yerler.some(y=>y.id===nb.yerId)))
         errors.push((o?.ad||id)+' • Nöbet gününü ve yerini kontrol edin.');
    }
    for(const sid of Object.keys(s.program)) if(!s.siniflar.some(c=>c.id===sid))errors.push('Programda silinmiş bir şube var.');
    for(const c of s.siniflar){
      const gu=Solver.sinifGunUzunluklari(s,c),days=s.program[c.id],z=Store.saatCetveli(c.grup,s);
      if(!days||days.length!==G.length||!gu.some(Boolean)){errors.push(c.ad+' • Gün planı eksik.');continue;}
      const diller=new Set();
      for(const [d,row] of days.entries()){
        if(row.length!==gu[d]||row.length>z.length)errors.push(c.ad+' • '+G[d]+' ders sayısı yanlış.');
        for(let h=0;h<row.length;h++){
          const x=row[h],loc=c.ad+' • '+G[d]+' '+(h+1)+'. ders';
          if(!x||!z[h]){errors.push(loc+' boş veya saat aralığı dışında.');continue;}
          const a=D.get(x.dagitimId),o=O.get(x.ogretmenId),l=L.get(x.dersId);
          if(!a||!o||!l||a.sinifId!==c.id||a.ogretmenId!==o.id||a.dersId!==l.id||
             (a.derslikId||null)!==(x.derslikId||null)||(a.havuzId||'').trim()!==(x.havuzId||'')){
            errors.push(loc+' • Dağıtım değişti. Yeniden oluşturun.');continue;
          }
          diller.add(l.ad);
          const tumOgrIds=[...new Set([o.id,...(a.ekOgretmenIds||[])])];
          for(const oid of tumOgrIds){
            const ogr=O.get(oid), k=ogr?.kisitlar||{};
            if(!ogr) { errors.push(loc+' • Ek öğretmen bulunamadı.'); continue; }
            if(k.kapaliGunler?.includes(d)||(k.bosGunIstegi===d&&k.bosGunKesin!==false)||
               k.kapaliSaatler?.some(v=>v[0]===d&&v[1]===h))errors.push(loc+' • '+ogr.ad+' uygun değil.');
          }
          if(h+1<(l.enErkenSaat||1)||h+1>(l.enGecSaat||12)||l.kapaliSaatler?.some(v=>v[0]===d&&v[1]===h))errors.push(loc+' • Ders zaman tablosu / saat sınırı aşıldı.');
          const bas=dk(z[h].bas),bit=bas+A.dersSuresi;
          if(bit>1440||(h&&bas<=dk(z[h-1].bas)))errors.push(loc+' • Zil saati ertesi güne geçti.');
          const havuz=(a.havuzId||'').trim();
          for(const key of [...tumOgrIds.map(oid=>'o'+oid),...(x.derslikId?['r'+x.derslikId]:[])]){
            const id=key+'|'+d;
            const r=times.get(id)||[];
            const ortakHavuz=havuz && r.some(b=>b.havuz===havuz && b.bas===bas);
            if(!ortakHavuz){
              for(const b of r){
                const gecis=key[0]==='o'&&A.ogretimSekli==='ikili'&&b.grup!==(c.grup||'sabah')?A.gecisDakika||0:0;
                if(bas<b.bit+gecis&&b.bas<bit+gecis)errors.push(loc+' • '+(key[0]==='o'?(O.get(key.slice(1))?.ad||o.ad):'Derslik')+' çakışması • '+b.loc);
              }
              r.push({bas,bit,grup:c.grup||'sabah',loc,havuz});times.set(id,r);
              if(key[0]==='o'){
                const ogrObj=O.get(key.slice(1)), okK=ogrObj?.kisitlar||{};
                if(okK.maxGunlukSaat&&r.length>okK.maxGunlukSaat)errors.push(loc+' • '+ogrObj.ad+' günlük sınırı aştı.');
              }
            }
          }
          if(havuz){
            const key=havuz+'|'+d+'|'+bas;
            pools.set(key,(pools.get(key)||0)+1);
          }
          counts.set(a.id,(counts.get(a.id)||0)+1);
          const b=blocks.get(a.id)||[];
          if(row[h-1]?.dagitimId===a.id)b[b.length-1]++;
          else {b.push(1);const k=a.id+'|'+d;daily.set(k,(daily.get(k)||0)+1);}
          blocks.set(a.id,b);
          const azamiBlok=Math.max(2,...Solver.parcala(+a.haftalikSaat,a.bolunme,G.length));
          if(azamiBlok<=2 && h>1&&row[h-1]?.dersId===l.id&&row[h-2]?.dersId===l.id)errors.push(loc+' • Üç ardışık ders.');
        }
      }
      if(c.ad.startsWith('Hazırlık')&&diller.has('Almanca')&&diller.has('İngilizce'))errors.push(c.ad+' • Hazırlık dilini kontrol edin.');
    }
    for(const a of s.dagitim){
      const n=counts.get(a.id)||0,name=s.siniflar.find(c=>c.id===a.sinifId)?.ad+' • '+L.get(a.dersId)?.ad;
      if(n!==Number(a.haftalikSaat))errors.push(name+' • '+n+' / '+a.haftalikSaat+' saat yerleşti.');
      const expected=Solver.parcala(+a.haftalikSaat,a.bolunme,G.length).sort();
      if(!same((blocks.get(a.id)||[]).sort(),expected))errors.push(name+' • Ders blokları dağılımla uyuşmuyor.');
      if(G.some((_,d)=>daily.get(a.id+'|'+d)>Solver.gunlukBlokTavani(s,a)))errors.push(name+' • Bloklar günlere dağılmadı.');
    }
    for(const [k,n] of pools){
      const pool=k.split('|').slice(0,-2).join('|');
      if(n!==s.dagitim.filter(a=>a.havuzId?.trim()===pool).length)errors.push(pool+' • Seçmeli dersler aynı zamanda başlamıyor.');
    }
    for(const key of s.kilitler||[]){
      const [c,d,h]=key.split('|'),x=once?.[c]?.[d]?.[h];
      if(!x||!same(x,s.program[c]?.[d]?.[h]))errors.push(key+' • Kilit değişti.');
    }
    return [...new Set(errors)];
  }
  function snapshot(s){
    const {yayin,vekalet,wa,formTuru,solverAyar,...t}=s;
    const {guncelleme,...meta}=s.meta;
    return clone({...t,meta});
  }
  function izin(){
    const s=Store.get();
    try{
      return !!s.yayin?.onay && same(snapshot(s),s.yayin.onay) && !denetle(s).length;
    }catch{return false;}
  }
  function dersler(s,id){
    if(!s)return [];
    const result=[];
    for(const c of s.siniflar) (s.program?.[c.id]||[]).forEach((day,d)=>day.forEach((x,h)=>{
      if(x?.ogretmenId===id)result.push([d,h,c.ad,c.grup,s.dersler.find(l=>l.id===x.dersId)?.ad,s.derslikler.find(l=>l.id===x.derslikId)?.ad]);
    }));
    return result;
  }
  function degisenler(s=Store.get()){
    const b=s.yayin?.dagitilan;
    if(!b||!same(b.ayarlar,s.ayarlar)||!same(b.meta,snapshot(s).meta)||!same(b.cikti,s.cikti)||!same(b.nobet.yerler,s.nobet.yerler))return s.ogretmenler.map(o=>o.id);
    return s.ogretmenler.filter(o=>{
      const p=b.ogretmenler.find(t=>t.id===o.id);
      return !p||p.ad!==o.ad||p.brans!==o.brans||p.telefon!==o.telefon||!same(b.nobet.atama[o.id],s.nobet.atama[o.id])||
        b.nobet.programaYaz!==s.nobet.programaYaz||!same(dersler(b,o.id),dersler(s,o.id));
    }).map(o=>o.id);
  }
  function onayla(){
    const s=Store.get(),err=denetle(s);
    if(err.length)throw Error(err[0]);
    const onay=snapshot(s);
    Store.guncelle(t=>{t.yayin={...t.yayin,no:(t.yayin?.no||0)+1,onay,tarih:new Date().toISOString()};});
  }
  function istatistik(s,id){
    if(!s?.program)return '—';
    let sum=0,max=0,ilk=0;
    for(const d of s.ayarlar.gunler.keys()){
      for(const grup of s.ayarlar.ogretimSekli==='ikili'?['sabah','ogle']:['sabah']){
        const hs=dersler(s,id).filter(x=>x[0]===d&&(s.ayarlar.ogretimSekli!=='ikili'||(x[3]||'sabah')===grup)).map(x=>x[1]).sort((a,b)=>a-b);
        if(hs[0]===0)ilk++;
        for(let i=1;i<hs.length;i++){const gap=Math.max(0,hs[i]-hs[i-1]-1);sum+=gap;max=Math.max(max,gap);}
      }
    }
    return [sum,max,ilk].join(' / ');
  }
  g.Yayin={denetle,izin,degisenler,onayla,snapshot};
  g.Views.yayin=kap=>{
    const s=Store.get(),y=s.yayin||{},err=denetle(s),ok=izin();
    const {el,kart,tablo,onay,bildir}=UI;
    const btn=(t,f,disabled=false)=>el('button',{class:'btn',disabled,onclick:f},t);
    const yenile=()=>App.goster('yayin');
    const state=ok?(same(y.onay,y.dagitilan)?'Dağıtıldı':'Onaylandı'):(err.length?'Taslak':'Doğrulandı');
    kap.appendChild(kart(state+' • Sürüm '+(y.no||0),el('div',{},
      el('p',{},'Onay, güncel programın kopyasını saklar. Dağıtım kaydını tüm belgeleri teslim ettikten sonra güncelleyin.'),
      el('div',{class:'satir'},
      btn('Programı onayla',()=>{onayla();yenile();},!!err.length||ok),
      btn('Dağıtıldı olarak işaretle',()=>onay('Belgelerin tümünü teslim ettiniz mi?',()=>{
        if(!izin())return;
        Store.guncelle(t=>{t.yayin.dagitilan=clone(t.yayin.onay);});yenile();
      }),!ok),
      btn('Son onaya dön',()=>onay('Dersler ve tanımlar son onaylı sürüme dönecek. Günlük vekâletleri yeniden kontrol edin.',()=>{
        Store.guncelle(t=>{Object.assign(t,clone(y.onay));});yenile();
      }),!y.onay||ok),
      btn('Programı incele',()=>App.goster('program'),!s.program),
      btn('Çıktıları aç',()=>App.goster('cikti'),!ok)),
      err.length?el('div',{class:'uyari hata'},err.slice(0,40).map(e=>{
        const c=s.siniflar.find(t=>e.startsWith(t.ad+' ')||e.startsWith(t.ad+' •'));
        return el('p',{},e,' ',e.includes('Nöbet')?btn('Nöbete git',()=>App.goster('nobet')):c&&s.program?btn('Şubeyi aç',()=>Views.subeAc(c.id)):btn('Dağıtıma git',()=>App.goster('dagitim')));
      }),err.length>40?'Toplam '+err.length+' sorun. İlk 40 gösterildi.':''):el('p',{class:'uyari iyi'},'Kesin kural ihlali bulunmadı.'))));
    const changed=new Set(degisenler(s));
    const ref=y.onay&&!ok?y.onay:y.dagitilan;
    const diff=(a,b,id)=>{
      if(!a)return '—';
      const before=new Set(dersler(b,id).map(x=>JSON.stringify(x)));
      return dersler(a,id).filter(x=>!before.has(JSON.stringify(x))).map(([d,h,c,g,l,r])=>a.ayarlar.gunler[d]+' '+(Store.saatCetveli(g,a)[h]?.bas||h+1)+' '+c+' '+l+(r?' '+r:'')).join(' · ')||'—';
    };
    kap.appendChild(kart('Öğretmen karşılaştırması • '+changed.size+' dağıtım değişikliği',el('div',{},
      el('p',{},'Sayılar grup içindeki toplam boş saat / en uzun ara / ilk ders sayısıdır. Önceki sütunu son onay veya son dağıtım ile karşılaştırır.'),
      tablo(['Öğretmen','Önceki','Güncel','Dağıtım','Saat farkı'],s.ogretmenler.map(o=>el('tr',{},
        [o.ad,istatistik(ref,o.id),istatistik(s,o.id),changed.has(o.id)?'Değişti':'Aynı'].map(t=>el('td',{},t)),
        el('td',{},btn('Karşılaştır',()=>UI.modal(o.ad,tablo(['Önce','Şimdi'],[el('tr',{},el('td',{},diff(ref,s,o.id)),el('td',{},diff(s,ref,o.id)))]),null,'900px')))))))));
    kap.appendChild(kart('Yeni dönem',el('div',{},el('p',{},'Eski projeyi önce ayrı kaydedin. Öğretmenleri ve ders tanımlarını kopyalayın. Ayrılanları sonraki listede seçin.'),
      btn('Dönemi kopyala',()=>{
        const sil=new Set(),term=UI.girdi('text',s.meta.donem==='1. Dönem'?'2. Dönem':'1. Dönem',()=>{});
        UI.modal('Yeni dönem ve ayrılan öğretmenler',el('div',{},term,el('p',{},'Program, nöbetler, vekâletler ve '+s.kilitler.length+' kilit temizlenir. Şubeleri ve öğretmen isteklerini gözden geçirin.'),
          s.ogretmenler.map(o=>el('div',{},UI.onayKutu(o.ad+' • '+o.brans,false,v=>v?sil.add(o.id):sil.delete(o.id))))),
          [{text:'İptal'},{text:'Kaydet ve kopyala',onclick:async()=>{
            if(!term.value.trim())return bildir('Dönem boş kalamaz.','hata');
            const once=JSON.stringify(s);
            const r=await Store.kaydetFarkli();
            if(!r.ok||s!==Store.get()||once!==JSON.stringify(s))return bildir('Kopyalama durdu. Kaydı kontrol edin.','hata');
            const t=clone(s); t.meta.donem=term.value.trim();t.program=null;t.kilitler=[];t.vekalet=[];t.nobet.atama={};delete t.yayin;
            t.ogretmenler=t.ogretmenler.filter(o=>!sil.has(o.id));t.ogretmenler.forEach(o=>o.nobetGunu=null);
            for(const a of t.dagitim)if(sil.has(a.ogretmenId))a.ogretmenId=null;
            for(const c of t.siniflar)if(sil.has(c.rehberOgretmenId))c.rehberOgretmenId=null;
            Store.set(t);Store.guncelle(()=>{});App.goster('siniflar');
          }}]);
      }))));
  };
})(window);
