'use strict';
const assert=require('node:assert/strict');
global.window=global;
let calls=[],ok=false,timer;
global.setTimeout=(fn,delay)=>timer={fn,delay};
global.clearTimeout=()=>{timer=null};
let proje;
global.api={project:{
 autosave(s){calls.push('kayıt '+s.meta.okulAdi);return {ok,error:ok?undefined:'Disk dolu'}},
 open:async flag=>({ok:true,data:proje}),
 backup:s=>{calls.push('yedek '+s.meta.okulAdi);return {ok:true}}
}};
require('../../src/js/store');
require('../../src/js/rapor');
(async()=>{
const S=Store;
S.guncelle(s=>s.meta.okulAdi='B');
assert.equal(timer.delay,900); assert.equal(S.kayitDurum(),'Kayıt bekliyor'); assert.equal(calls.length,0);
console.log('0–899 ms durum',S.kayitDurum(),'beklenen zamanlayıcı',timer.delay);
await timer.fn();assert.match(S.kayitDurum(),/Kaydedilemedi/);
console.log('900 ms',S.kayitDurum());
proje=S.bosProje();proje.meta.okulAdi='C';
assert.equal((await S.ac()).ok,false);assert.equal(S.get().meta.okulAdi,'B');
ok=true;
assert.equal((await S.ac()).ok,true);await S.flush();assert.equal(S.get().meta.okulAdi,'C');
assert.deepEqual(calls,['kayıt B','kayıt B','kayıt B','yedek B','kayıt C']);
console.log('Disk doluyken B açık kaldı, düzelince',calls);
for(proje of [{ogretmenler:'yanlış tür'},{ogretmenler:[{id:'a',ad:'A'},{id:'a',ad:'A'}]},{dagitim:[{id:'dag',ogretmenId:'silindi'}]},{dersler:[],surum:99}]){
const r=await S.ac();assert.equal(r.ok,false);assert.equal(S.get().meta.okulAdi,'C');console.log('C korundu',r.error)}
const st=S.get();st.ayarlar.maxGunlukSaat=8;
const ogr={id:'t',ad:'T',brans:'Tarih',kisitlar:{kapaliGunler:[0],bosGunIstegi:0,bosGunKesin:true}};
assert.equal(S.ogretmenKapasitesi(st,ogr),32);console.log('Aynı gün kapalı ve kesin boş. Kapasite',32);
ogr.kisitlar={};st.ogretmenler=[ogr];
st.dersler=[{id:'d',ad:'Tarih'}];
for(let n of [39,40,41]){
st.dagitim=[{dersId:'d',haftalikSaat:n-1,ogretmenId:'t'},{dersId:'d',haftalikSaat:1}];
const r=S.ogretmenleriOtomatikAta(st,true);
assert.equal(r.atanan,n>40?0:1);
console.log('Son ders ile yük',n,'Atama',r.atanan)}
st.dersler[0].ad='Sanat Tarihi';st.dagitim=[{dersId:'d',haftalikSaat:1}];
assert.equal(S.ogretmenleriOtomatikAta(st,true).atanan,0);
console.log('Sanat Tarihi ile Tarih otomatik eşleşmedi');
assert.match(Rapor.puantajSayfa(st),/TAHMİNİ EK DERS/);
for(const n of [14,15,16]){
st.dagitim=[{dersId:'d',haftalikSaat:n,ogretmenId:'t'}];
const tutar=S.puantaj(st).toplam.aylikEk;
assert.equal(tutar,n>15?16:12);console.log('Planlanan',n,'tahmin',tutar)}
st.ayarlar.ilkDersSaati='00:00';assert.equal(S.saatCetveli()[0].bas,'00:00');
st.ayarlar.ogretimSekli='ikili';st.ayarlar.gecisDakika=10;
st.siniflar=[{id:'s',ad:'S',grup:'sabah'},{id:'o',ad:'O',grup:'ogle'}];
st.program={s:[[null,null,null,null,null,null,{ogretmenId:'t',dersId:'d'}]],o:[[{ogretmenId:'y',dersId:'d'}]]};
for(let dakika of [19,20,21]){
st.ayarlar.ikili.ogleBaslangic='13:'+dakika;
const aday=S.vekaletGunu(st,0,['y'],{}).dersler[0].adaylar.length;
assert.equal(aday,dakika<20?0:1);console.log('10 dk geçiş için',dakika-10,'dk aday',aday)}
})().catch(e=>{console.error(e);process.exitCode=1})
{
 const once=Date.now,rastgele=Math.random;
 Date.now=()=>1000;Math.random=()=>0;
 const ids=new Set(Array.from({length:10000},()=>Store.uid('test')));
 Date.now=once;Math.random=rastgele;
 assert.equal(ids.size,10000);
 console.log('Aynı anda ve aynı rastgele değerde benzersiz kod',ids.size);
 const s=Store.bosProje();s.ayarlar.ogretimSekli='ikili';
 const o={kisitlar:{}};
 for(const [bas,expected] of [['12:40',65],['13:10',70]]){
  s.ayarlar.ikili.ogleBaslangic=bas;
  assert.equal(Store.ogretmenKapasitesi(s,o),expected);
  console.log('İkili kapasite',bas,expected)
 }
}
