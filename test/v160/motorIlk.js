'use strict';
const assert=require('node:assert/strict');
global.window=global;
// Haftalık kapasite sınırını, eksik ders günlerinden doğan blok hatalarından ayır.
function doldur(s){
 const orijinal=s.dagitim.slice();
 orijinal.forEach((a,i)=>{
  const id='ek'+i, need=10-a.haftalikSaat;
  s.ogretmenler.push({id,ad:id,kisitlar:{}});
  s.dersler.push({id,ad:id});
  s.dagitim.push({id,sinifId:a.sinifId,dersId:id,ogretmenId:id,haftalikSaat:need});
 });
}
const root=__dirname+'/../../';
require(root+'src/js/solver.js');
const check=require('vm').runInThisContext(require('fs').readFileSync(root+'test/denetle.js','utf8')+'\n;denetle');
function okul(n){
  const a=Array.from({length:n},(_,i)=>i);
  return {ayarlar:{gunler:['Pzt','Sal','Çar','Per','Cum'],minGunlukSaat:1,maxGunlukSaat:8},
   siniflar:a.map(i=>({id:'s'+i,ad:'S'+i})),dersler:a.map(i=>({id:'d'+i,ad:'D'+i})),
   ogretmenler:a.map(i=>({id:'o'+i,ad:'Ö'+i,kisitlar:{}})),
   derslikler:a.map(i=>({id:'r'+i,ad:'R'+i})),
   dagitim:a.map(i=>({id:'a'+i,sinifId:'s'+i,dersId:'d'+i,ogretmenId:'o'+i,derslikId:'r'+i,haftalikSaat:1,havuzId:n===2?'H':null}))};
}
async function dene(ad,s){
 const r=await Solver.cozAsync(s,{deneme:1,kurmaMs:80,iyilestirmeMs:5,toplamMs:2000});
 console.log(ad,JSON.stringify({ok:r.ok,hata:r.hatalar,feragat:r.rapor?.feragatler.map(f=>f.tip),program:r.program,denetim:r.program&&check({...s,program:r.program}).kesin}));
}
(async()=>{
for(const n of [39,40,41]){
 const s=okul(5);s.siniflar.length=1;if(n<41)s.dagitim.pop();
 s.dagitim.forEach((a,i)=>{a.sinifId='s0';a.haftalikSaat=Math.min(10,n-i*10)});
 const r=await Solver.cozAsync(s,{deneme:2,kurmaMs:100,iyilestirmeMs:5,toplamMs:2000});
 console.log('Tavan 5×8 yük',n,r.ok,r.program?.s0.map(g=>g.filter(Boolean).length),r.hatalar || r.rapor.uyarilar);
}
for(const x of ['farklı','ogretmenId','derslikId']) {
 let s=okul(2);if(x!=='farklı')s.dagitim[1][x]=s.dagitim[0][x];await dene('Havuz '+x,s);
}
for(const k of [{kapaliSaatler:[[0,0]]},{bosGunIstegi:0,bosGunKesin:true},{kapaliGunler:[0]}]) {
 let s=okul(1);s.ogretmenler[0].kisitlar=k;await dene(JSON.stringify(k),s);
}
for(const ogr of [null,'silindi']) {let s=okul(1);s.dagitim[0].ogretmenId=ogr;await dene('Öğretmen '+ogr,s)}
const t=okul(2),[a,b]=t.dagitim.map(d=>({...d,havuzId:null}));
const p={s0:[[a,b]],s1:[[b,null]]};
t.ogretmenler[1].kisitlar={};
const yer=saat=>({sinifId:'s0',gun:0,saat});
console.log('Takas: B öğretmeni ilk saatte s1 sınıfında. A→B',Solver.tasimaKontrol(t,p,yer(0),yer(1)),'B→A',Solver.tasimaKontrol(t,p,yer(1),yer(0)));
delete p.s1;t.dersler[0].enGecSaat=1;
console.log('A en geç 1. saat. A→2',Solver.tasimaKontrol(t,p,yer(0),yer(1)));
for(const n of [27,28,29,30,31,35,36]){
 const s=okul(5);s.ayarlar.maxGunlukSaat=7;
 s.dagitim.forEach((a,i)=>{a.haftalikSaat=Math.floor(n/5)+(i<n%5?1:0);a.derslikId='r0'});
 doldur(s);
 assert.equal(Solver.dogrula(s).hatalar.length===0,n<=35);
 console.log('Lab 5×7 yük',n,Solver.dogrula(s));
}
for(const n of [24,25,32,33]){
 const s=okul(4); s.ogretmenler[0].kisitlar={kapaliGunler:[0],bosGunIstegi:0,bosGunKesin:true};
 s.dagitim.forEach((a,i)=>{a.haftalikSaat=Math.floor(n/4)+(i<n%4?1:0);a.ogretmenId='o0'});
 doldur(s);
 assert.equal(Solver.dogrula(s).hatalar.length===0,n<=32);
 console.log('Pazartesi iki kez kapalı yük',n,Solver.dogrula(s).hatalar);
}
})();

// 5 şube × 5 ders × 7 saat. Her gün üç çift ve bir tek saat.
// Her sınıf, öğretmen ve laboratuvar için çakışmasız tanık çizelge.
function tanik(){
 const s=okul(5);s.ayarlar.maxGunlukSaat=7;s.ayarlar.minGunlukSaat=7;
 s.dagitim=[];s.program={};
 for(let i=0;i<5;i++){
   const a=s.dersler.map((d,j)=>({id:'a'+i+j,sinifId:'s'+i,dersId:d.id,ogretmenId:'o'+j,derslikId:j===0?'r0':null,haftalikSaat:7}));
   s.dagitim.push(...a);
   s.program['s'+i]=Array.from({length:5},(_,g)=>[0,0,1,1,2,2,3].map(k=>{
    const c=a[(i+g+k)%5];return {dagitimId:c.id,dersId:c.dersId,ogretmenId:c.ogretmenId,derslikId:c.derslikId};
   }));
 }
 console.log('5×7 tanık program: saat',Object.values(s.program).flat(2).length,'bağımsız denetim',check(s).kesin,'ön kontrol',Solver.dogrula(s).hatalar);
}
tanik();
