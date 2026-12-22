'use strict';
const fs=require('node:fs');
const s=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!s.program)throw Error('Program yok');
const A=s.ayarlar,G=A.gunler.length;
const O=new Map(s.ogretmenler.map(o=>[o.id,{o,days:Array.from({length:G},()=>[])}]));
let saat=0,hatali=0;
for(const c of s.siniflar){
  const rows=s.program[c.id];
  if(!rows||rows.length!==G)throw Error('Şube programı eksik: '+c.id);
  rows.forEach((row,d)=>row.forEach((x,h)=>{
    if(!x||!O.has(x.ogretmenId)){hatali++;return;}
    O.get(x.ogretmenId).days[d].push({h,last:h===row.length-1,first:h===0,
      pm:A.ogretimSekli==='ikili'?c.grup==='ogle':h>=(A.ogleArasiSonrasi||Math.ceil(A.maxGunlukSaat/2))});
    saat++;
  }));
}
let gunler=[],yukler=[],fazlaGun=0,bosluk=0,istek=0,tam=0,kismi=0,sifir=0,puan=0,idareci=0;
function puanla(p){istek++;puan+=p;if(p===1)tam++;else if(p>0)kismi++;else sifir++;}
for(const {o,days} of O.values()){
  const aktif=days.filter(d=>d.length),k=o.kisitlar||{},nb=s.nobet?.atama?.[o.id]?.gun;
  const yuk=aktif.reduce((a,d)=>a+d.length,0);
  if(o.rol==='idareci')idareci++;
  else {gunler.push(aktif.length);yukler.push(yuk);fazlaGun+=Math.max(0,G-aktif.length-1);}
  for(const day of aktif){
    const hs=day.map(x=>x.h);
    bosluk+=Math.max(...hs)-Math.min(...hs)+1-new Set(hs).size;
  }
  if(Number.isInteger(k.bosGunIstegi))puanla(!days[k.bosGunIstegi]?.length&&nb!==k.bosGunIstegi?1:0);
  if(k.yogunluk==='ilk'||k.yogunluk==='son')
    puanla(aktif.length?aktif.filter(d=>d.some(x=>k.yogunluk==='ilk'?x.first:x.last)).length/aktif.length:0);
  else if(k.tercih==='sabah'||k.tercih==='ogleden_sonra'){
    const uygun=aktif.flat().filter(x=>k.tercih==='sabah'?!x.pm:x.pm).length;
    puanla(yuk?uygun/yuk:0);
  }
}
const aralik=a=>[Math.min(...a),Math.max(...a)];
console.log(JSON.stringify({sube:s.siniflar.length,saat,eksik:hatali,ogretmen:gunler.length,idareci,
  dersGunu:aralik(gunler),yuk:aralik(yukler),fazlaGun,bosluk,istek,tam,kismi,sifir,
  kismiOrani:istek?+(100*kismi/istek).toFixed(3):0,oran:istek?+(100*puan/istek).toFixed(3):100}));
