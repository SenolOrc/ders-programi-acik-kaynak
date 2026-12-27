'use strict';
(function(g){
  function degerlendir(state,program){
    let hatalar;
    try {
      if(!program) throw Error('Program eksik.');
      hatalar=Yayin.denetle({...state,program},state.program);
      if(!Array.isArray(hatalar)) throw Error('Doğrulama sonucu eksik.');
    } catch(e){hatalar=[e.message||'Program doğrulanamadı.'];}
    const gecersiz=()=>({gecerli:false,istek:null,tam:null,oran:null,bosluk:null,fazlaGun:null,hatalar});
    if(hatalar.length)return gecersiz();
    try {
      const G=state.ayarlar.gunler.length, A=state.ayarlar;
      if(!G || !state.ogretmenler.length || !state.siniflar.length) throw Error('Eksik veri.');
      const ders=new Map(state.ogretmenler.map(o=>[o.id,Array.from({length:G},()=>[])]));
      for(const c of state.siniflar){
        const z=Store.saatCetveli(c.grup,state);
        program[c.id].forEach((row,d)=>row.forEach((x,h)=>{
          if(!x||!x.ogretmenId)throw Error('Ders bilgisi eksik.');
          const esik=A.ogretimSekli==='ikili'?A.ikili.sabahDers:(A.ogleArasiSonrasi||Math.ceil(A.maxGunlukSaat/2));
          const son=A.ogretimSekli==='ikili'?c.grup==='ogle':esik>0&&h>=esik;
          const konum=A.ogretimSekli==='ikili'&&son? h+A.ikili.sabahDers:h;
          const tumOgr=[...new Set([x.ogretmenId,...(x.ekOgretmenIds||[])])];
          for(const oid of tumOgr){
            const v=ders.get(oid);
            if(!v || !z[h])throw Error('Ders bilgisi eksik.');
            if(!v[d].some(e=>e.h===konum)) v[d].push({h:konum,son,ilk:h===0,bitis:h===row.length-1});
          }
        }));
      }
      let istek=0,tam=0,puan=0,bosluk=0,nobetBosluk=0,fazlaGun=0;
      let istekliOgr=0,tamOgr=0;
      const eksikListe=[];
      const GAd=state.ayarlar.gunler||[];
      for(const o of state.ogretmenler){
        const gunler=ders.get(o.id), nb=state.nobet.atama?.[o.id]?.gun;
        const calis=gunler.filter(v=>v.length).length;
        if(o.rol!=='idareci')
          fazlaGun+=Math.max(0,G-calis-1);
        let bos=0,nbBos=0,sonSaat=0,ilkSaat=0,top=0;
        const k=o.kisitlar||{};
        gunler.forEach((v,d)=>{
          if(!v.length)return;
          const hs=v.map(x=>x.h);
          const gBos=Math.max(0,Math.max(...hs)-Math.min(...hs)+1-new Set(hs).size);
          if(d===nb) nbBos+=gBos; else bos+=gBos;
          sonSaat+=v.filter(x=>x.son).length;
          ilkSaat+=v.filter(x=>!x.son).length;
          top+=v.length;
        });
        bosluk+=bos;
        nobetBosluk+=nbBos;
        let ogrIstek=0,ogrTam=0;
        const nedenler=[];
        const ekle=(p,neden)=>{
          p=Math.max(0,Math.min(1,p));
          istek++;ogrIstek++;puan+=p;
          if(p>=1-1e-9){tam++;ogrTam++;}
          else if(neden) nedenler.push(neden);
        };
        if(Number.isInteger(k.bosGunIstegi)){
          const d=k.bosGunIstegi;
          if(d<0||d>=G)throw Error('Boş gün tercihi geçersiz.');
          const ok=!gunler[d].length&&nb!==d;
          ekle(ok?1:0,(GAd[d]||('Gün '+(d+1)))+' boş gün isteği karşılanamadı');
        }
        if(!['ilk','son'].includes(k.yogunluk)&&(k.tercih==='sabah'||k.tercih==='ogleden_sonra')){
          const r=top?(k.tercih==='sabah'?ilkSaat:sonSaat)/top:0;
          const ad=k.tercih==='sabah'?'Sabah':(A.ogretimSekli==='ikili'?'Öğleden sonra':'İlk dersleri boş');
          ekle(r,ad+' tercihi %'+Math.round(r*100)+' karşılandı');
        }
        if(k.yogunluk==='ilk'||k.yogunluk==='son'){
          const calisG=gunler.filter(v=>v.length);
          const uygun=calisG.filter(v=>v.some(x=>k.yogunluk==='ilk'?x.ilk:x.bitis)).length;
          const kacan=calisG.length-uygun;
          ekle(calisG.length?uygun/calisG.length:0,
            (k.yogunluk==='ilk'?'"İlk dersler dolu"':'"Son dersler dolu"')+' '+kacan+' gün kaçtı');
        }
        if(ogrIstek>0){
          istekliOgr++;
          if(ogrTam===ogrIstek) tamOgr++;
          else eksikListe.push({id:o.id,ad:o.ad,brans:o.brans||'',nedenler});
        }
      }
      const eksikOgr=istekliOgr-tamOgr;
      return {gecerli:true,istek,tam,oran:istek?100*puan/istek:100,istekliOgr,tamOgr,eksikOgr,eksikListe,bosluk,nobetBosluk,fazlaGun,hatalar:[]};
    }catch(e){hatalar=[e.message||'Ölçüm yapılamadı.'];return gecersiz();}
  }
  function dahaIyi(a,b){
    if(!a)return false;
    if(!b)return a.gecerli;
    if(a.gecerli!==b.gecerli)return a.gecerli;
    if(!a.gecerli)return false;
    if(a.fazlaGun!==b.fazlaGun)return a.fazlaGun<b.fazlaGun;
    if(Math.abs(a.oran-b.oran)>1e-9)return a.oran>b.oran;
    if(a.tam!==b.tam)return a.tam>b.tam;
    if(a.bosluk!==b.bosluk)return a.bosluk<b.bosluk;
    return (a.nobetBosluk||0)<(b.nobetBosluk||0);
  }
  g.Secici={degerlendir,dahaIyi};
})(window);
