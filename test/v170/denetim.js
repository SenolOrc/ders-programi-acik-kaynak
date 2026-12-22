'use strict';
// node test/v170/denetim.js okul.dpj [--sinir] [--hedef]
// --sinir: 40 şubeli örneğin kopyalarında yayın sınırlarını sına.
// --hedef: örnek okul için öğretmen yükü, boş gün ve boşluk hedeflerini zorunlu tut.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const toplam = sayilar => sayilar.reduce((a,b)=>a+b,0);
const bagimsiz = vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../denetle.js'),'utf8')+'\ndenetle');

function kisi(o,gunler) {
  const idareci = o.rol==='idareci';
  const gunluk = gunler.map(saat=>saat.length);
  const haftalik = toplam(gunluk);
  const ara = gunler.map(saat=>saat.length ? Math.max(...saat)-Math.min(...saat)+1-new Set(saat).size : 0);
  const bosGun = gunluk.filter(n=>!n).length;
  return {ad:o.ad,rol:idareci?'idareci':'ogretmen',gorev:o.gorev||'',haftalik,gunluk,bosGun,
    ara,bosluk:toplam(ara),onBesAlti:!idareci && haftalik<15,ikiVeyaFazlaBosGun:!idareci && bosGun>=2};
}

function ozet(s) {
  assert(s.program,'Program bulunamadı.');
  assert.notEqual(s.ayarlar.ogretimSekli,'ikili','Bu test tek zaman çizelgesi kullanır.');
  const saatler = new Map(s.ogretmenler.map(o=>[o.id,s.ayarlar.gunler.map(()=>[])]));
  for (const gunler of Object.values(s.program))
    gunler.forEach((row,g)=>row.forEach((x,h)=>{ if(x) saatler.get(x.ogretmenId)?.[g]?.push(h); }));
  const liste = s.ogretmenler.map(o=>kisi(o,saatler.get(o.id)));
  const kadro = liste.filter(t=>t.rol==='ogretmen');
  const idareciler = liste.filter(t=>t.rol==='idareci');
  const yukler = kadro.map(t=>t.haftalik);
  const d = bagimsiz(s);
  const yayin = Yayin.denetle(s);
  return {
    sube:s.siniflar.length,dagitim:s.dagitim.length,hedefSaat:d.istatistik.toplamSaat,doluSaat:d.istatistik.doluHucre,
    ogretmen:kadro.length,idareci:idareciler.length,
    enAz:yukler.length?Math.min(...yukler):null,enCok:yukler.length?Math.max(...yukler):null,
    onBesAlti:kadro.filter(t=>t.onBesAlti).map(t=>t.ad),
    ikiVeyaFazlaBosGun:kadro.filter(t=>t.ikiVeyaFazlaBosGun).map(t=>t.ad),
    dersGunuDagilimi:kadro.reduce((a,t)=>{const n=t.gunluk.length-t.bosGun;a[n]=(a[n]||0)+1;return a;},{}),
    ogretmenAra:toplam(kadro.map(t=>t.bosluk)),idareciAra:toplam(idareciler.map(t=>t.bosluk)),
    enFazlaGunlukAra:Math.max(0,...liste.flatMap(t=>t.ara)),
    tekDersliGun:kadro.flatMap(t=>t.gunluk).filter(n=>n===1).length,
    sekizDersliGun:kadro.flatMap(t=>t.gunluk).filter(n=>n===8).length,
    kesin:d.kesin,yayin,yumusak:d.yumusak,gunler:s.ayarlar.gunler,idareciler,ogretmenler:kadro
  };
}

// Bu ölçüm testleri çözücünün tercihlerinden ve puanlarından bağımsızdır.
function sinirlar(s) {
  const sonuclar=[];
  function kaydet(deney,beklenen,gercek){
    sonuclar.push({deney,beklenen,gercek,gecti:gercek===beklenen});
  }
  const saat=n=>Array.from({length:n},(_,i)=>i);
  for(const n of [2,4,6,8]){
    const t=kisi({rol:'idareci'},[saat(n),[],[],[],[]]);
    kaydet('İdareci '+n+' saat, öğretmen sınırlarından muaf',true,t.haftalik===n&&!t.onBesAlti&&!t.ikiVeyaFazlaBosGun);
  }
  for(const n of [14,15,16]){
    const t=kisi({rol:'ogretmen'},[3,3,3,3,n-12].map(saat));
    kaydet('Öğretmen '+n+' saat, yük uyarısı',n<15,t.onBesAlti);
  }
  for(const n of [3,4,5]){
    const t=kisi({},Array.from({length:5},(_,i)=>saat(i<n?5:0)));
    kaydet('Eski kayıt '+n+' ders günü, boş gün uyarısı',n<4,t.ikiVeyaFazlaBosGun);
  }
  for(const n of [0,1,2])kaydet('Aynı gün ara sayısı '+n,n,kisi({},[[1,2,3+n]]).bosluk);
  function yayinTesti(ad,degistir,kabul,desen) {
    const z=structuredClone(s);
    degistir(z);
    const hatalar=Yayin.denetle(z,s.program);
    kaydet(ad,kabul?'kabul':'ret',!hatalar.length?'kabul':!desen||hatalar.some(x=>desen.test(x))?'ret':'başka hata');
    if(hatalar.length) sonuclar.at(-1).ornek=hatalar.find(x=>desen?.test(x))||hatalar[0];
  }
  for(const [alan,degerler] of [['dersSuresi',[19,20,60,61]],['teneffus',[-1,0,30,31]],['maxGunlukSaat',[7,8,9]]]){
    degerler.forEach((n,i)=>yayinTesti(alan+' '+n,z=>z.ayarlar[alan]=n,i===1||i===2));
  }
  const [a,b]=s.siniflar.map(c=>c.id);
  const ilk=z=>z.program[a][0][0];
  const ogretmen=z=>z.ogretmenler.find(o=>o.id===ilk(z).ogretmenId);
  const hucreler=Object.values(s.program);
  const enYogun=Math.max(...s.ayarlar.gunler.map((_,g)=>hucreler.flatMap(r=>r[g]).filter(x=>x.ogretmenId===ilk(s).ogretmenId).length));
  for(const n of [enYogun-1,enYogun,enYogun+1].filter(n=>n>0&&n<=8))
    yayinTesti('Günlük yük '+enYogun+', sınır '+n,z=>ogretmen(z).kisitlar.maxGunlukSaat=n,n>=enYogun);
  yayinTesti('Eksik ders',z=>z.program[a][0][0]=null,false,/boş/);
  yayinTesti('Kapalı saat',z=>ogretmen(z).kisitlar.kapaliSaatler.push([0,0]),false);
  yayinTesti('Kesin boş gün',z=>Object.assign(ogretmen(z).kisitlar,{bosGunKesin:true,bosGunIstegi:0}),false);
  for(const alan of ['ogretmenId','derslikId']){
    yayinTesti('Çakışma '+alan,z=>{
      const deger='sinir-deneyi';
      if(alan==='derslikId')z.derslikler.push({id:deger,ad:'Test odası'});
      else z.ogretmenler.push({...ogretmen(z),id:deger,ad:'Test öğretmeni',kisitlar:{kapaliSaatler:[],kapaliGunler:[]}});

      for(const sid of [a,b]){
        const x=z.program[sid][0][0];
        z.dagitim.find(v=>v.id===x.dagitimId)[alan]=deger;
        for(const y of z.program[sid].flat())if(y.dagitimId===x.dagitimId)y[alan]=deger;
      }
    },false,/çakışması/);
  }
  for(const degis of [false,true])yayinTesti(degis?'Kilit değişti':'Kilit korundu',z=>{
    z.kilitler=[a+'|0|0'];
    if(degis) z.program[a][0][0]=null;
  },!degis,/Kilit/);
  return sonuclar;
}

if(require.main===module){
  global.window=global;
  global.Views={};
  for(const js of ['store','solver','yayin'])require('../../src/js/'+js);
  const s=Store.projeOku(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
  const r=ozet(s);
  if(process.argv.includes('--sinir')){
    r.sinirlar=sinirlar(s);
    r.basarisiz=r.sinirlar.filter(x=>!x.gecti).length;
  }
  if(process.argv.includes('--hedef')){
    r.hedefSaglandi=r.sube===40&&r.doluSaat===1600&&r.ogretmen===85&&r.idareci===3&&
      !r.onBesAlti.length&&!r.ikiVeyaFazlaBosGun.length&&!r.ogretmenAra&&!r.idareciAra;
  }
  console.log(JSON.stringify(r,null,2));
  if(r.kesin.length||r.yayin.length||r.yumusak.kesinBosGunKacan||r.basarisiz||r.hedefSaglandi===false)process.exitCode=1;
}
module.exports={kisi,ozet,sinirlar};
