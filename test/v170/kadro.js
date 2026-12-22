'use strict';
const assert=require('node:assert/strict');
global.window=global;global.Views={};
for(const f of ['store','solver','yayin'])require('../../src/js/'+f);
function okul(n,rol){
 const s=Store.bosProje();
 Object.assign(s.ayarlar,{minGunlukSaat:1,maxGunlukSaat:8});
 s.ogretmenler=[{id:'o',ad:'Deneme',rol,gorev:rol==='idareci'?'Müdür':'',kisitlar:{}}];
 const gu=Array(5).fill(0);
 for(let i=0;i<n;i++)gu[rol==='idareci'?0:i%5]++;
 s.siniflar=[{id:'s',ad:'9-A',gunUzunluk:gu}];
 s.dersler=Array.from({length:n},(_,i)=>({id:'d'+i,ad:'Ders '+i}));
 s.dagitim=s.dersler.map(d=>({id:'a'+d.id,dersId:d.id,ogretmenId:'o',sinifId:'s',haftalikSaat:1}));
 return s;
}
for(const n of [2,4,6,8,14,15,16]){
 const rol=n<10?'idareci':'ogretmen',s=Store.projeOku(okul(n,rol));
 const r=Solver.coz(s,{deneme:1,kurmaMs:400,iyilestirmeMs:50,toplamMs:1500});
 assert.ok(r.ok,JSON.stringify(r.hatalar));
 s.program=r.program;assert.equal(r.program.s.flat().filter(Boolean).length,n);
 assert.deepEqual(Yayin.denetle(s),[]);
 assert.equal(Store.projeOku(JSON.parse(JSON.stringify(s))).ogretmenler[0].rol,rol);
 console.log(rol,n,'saat yerleşti ve yeniden okundu.');
}
const s=okul(4,'idareci');s.ogretmenler[0].rol='yanlış';
assert.throws(()=>Store.projeOku(s));delete s.ogretmenler[0].rol;delete s.ogretmenler[0].gorev;
assert.equal(Store.projeOku(s).ogretmenler[0].rol,'ogretmen');
console.log('Hatalı rol reddedildi ve eski kayıt öğretmen olarak açıldı.');
