'use strict';
const assert = require('node:assert/strict')
global.window=global
require('../../src/js/solver')
function okul(){
 const ids=['a','b']
 return {ayarlar:{gunler:['Pzt','Sal','Çar','Per','Cum'],minGunlukSaat:1,maxGunlukSaat:8},
  siniflar:ids.map(id=>({id,ad:id})),dersler:ids.map(id=>({id,ad:id})),
  derslikler:ids.map(id=>({id,ad:id})),ogretmenler:ids.map(id=>({id,ad:id,kisitlar:{}})),
  dagitim:ids.map(id=>({id,sinifId:id,ogretmenId:id,dersId:id,derslikId:id,haftalikSaat:1})),
  program:Object.fromEntries(ids.map(id=>[id,[[{dagitimId:id,dersId:id,ogretmenId:id,derslikId:id}],[],[],[],[]]])),
  kilitler:['a|0|0','b|0|0']}
}
let n=0
async function run(s,expected,label){
 const r=await Solver.cozAsync(s,{deneme:1,kurmaMs:100,toplamMs:1500,iyilestirmeMs:0})
 assert.equal(r.ok,expected,label+JSON.stringify(r))
 console.log(++n,label,'✓',r.ok?'yerleşti':r.hatalar?.join(', ') || 'tamamlanmadı')
}
;(async()=>{
for (const tur of ['doğru','gün','saat','oda','sınır','öğretmen','önceki program yok']){
 let s=okul()
 if(tur==='gün')s.ogretmenler[0].kisitlar.kapaliGunler=[0]
 if(tur==='saat')s.ogretmenler[0].kisitlar.kapaliSaatler=[[0,0]]
 if(tur==='oda')s.dagitim[1].derslikId=s.program.b[0][0].derslikId='a'
 if(tur==='sınır')s.dersler[0].enErkenSaat=2
 if(tur==='öğretmen')s.dagitim[1].ogretmenId=s.program.b[0][0].ogretmenId='a'
 if(tur==='önceki program yok')s.program=null
 await run(s,tur==='doğru','Kilit '+tur)
}
for(const [gecis,saat,ortak,ok] of [[0,'08:09','ogretmenId',false],[0,'08:10','ogretmenId',true],[0,'08:11','ogretmenId',true],[10,'08:19','ogretmenId',false],[10,'08:20','ogretmenId',true],[10,'08:21','ogretmenId',true],[10,'08:10','derslikId',true],[0,'08:09','derslikId',false],[0,'13:11','ogretmenId',true]]){
 let s=okul()
 s.kilitler=[];s.siniflar[1].grup='ogle';s.dagitim[1][ortak]='a'
 Object.assign(s.ayarlar,{ogretimSekli:'ikili',gecisDakika:gecis,ikili:{sabahDers:7,ogleDers:7,sabahBaslangic:'07:30',ogleBaslangic:saat}})
 await run(s,ok,'Sabah sonu 08:10 öğle '+saat+' geçiş '+gecis+' '+ortak)
}
for(const m of [1,2,3]){
 const s=okul();s.kilitler=[];s.siniflar.length=1;s.siniflar[0].gunUzunluk=[2,0,0,0,0]
 Object.assign(s.dagitim[1],{sinifId:'a',ogretmenId:'a'})
 s.ogretmenler[0].kisitlar.maxGunlukSaat=m
 await run(s,m>=2,'İki saatin tavanı '+m)
}
for (const h of [6,7,8]){
 const s=okul()
 s.kilitler=[];s.ayarlar.ogretimSekli='ikili';s.ayarlar.ikili={sabahDers:7,ogleDers:7,sabahBaslangic:'07:30',ogleBaslangic:'13:10'}
 s.dagitim[0].haftalikSaat=h;s.siniflar[0].gunUzunluk=[h,0,0,0,0]
 // Aynı dersin altı kez üst üste gelmesi geçersizdir. Grup tavanını farklı derslerle ayır.
 if(h===6)assert(Solver.dogrula(s).hatalar.some(x=>x.includes('ikili blok')));
 s.dagitim[0].haftalikSaat=1;
 for(let i=1;i<h;i++){
  const id='ders'+i;s.dersler.push({id,ad:id});
  s.dagitim.push({...s.dagitim[0],id,dersId:id});
 }
 assert.equal(Solver.dogrula(s).hatalar.length===0,h<=7); console.log(++n,'Grup tavanı 7, saat',h,'✓')
}
{
 const s=okul();s.dagitim[0].haftalikSaat=2;s.siniflar[0].gunUzunluk=[2,0,0,0,0]
 s.program.a[0].push({...s.program.a[0][0]})
 await run(s,true,'İki saatlik blokta tek kilit')
}
for (const t of ['ilk','son']){
 const s=okul();s.kilitler=[];s.siniflar.length=1;s.siniflar[0].gunUzunluk=[2,0,0,0,0]
 s.dagitim[1].sinifId='a'
 s.ogretmenler[0].kisitlar={yogunluk:t,tercih:t==='ilk'?'sabah':'ogleden_sonra'}
 s.ogretmenler[1].kisitlar={yogunluk:t==='ilk'?'son':'ilk'}
 const r=await Solver.cozAsync(s,{deneme:2,kurmaMs:100,toplamMs:1500,iyilestirmeMs:30})
 assert.equal(r.program.a[0][t==='ilk'?0:1].ogretmenId,'a')
 console.log(++n,'Ders tercihi',t,'✓')
}
})()
