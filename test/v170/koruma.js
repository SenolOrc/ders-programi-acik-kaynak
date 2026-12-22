'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
global.window=global;global.Views={};
let create,confirm,applied=0,refused=0;
function el(tag,attrs,...children){
 return {style:{},firstChild:children[0],appendChild(){},addEventListener(ev,fn){
  if(children[0]?.includes?.('Programı Oluştur'))create=fn;
 }};
}
global.UI={el,kart:el,alan:el,girdi:el,temizle(){},yenileyici(){},esc:x=>x,
 onay:(msg,approve)=>{confirm=approve},bildir(){refused++}};
global.App={temizleEkle(){},goster(){}};
for(const f of ['store','solver','yayin','views-nobet','views-program'])require('../../src/js/'+f);
const load=f=>Store.projeOku(JSON.parse(fs.readFileSync(f,'utf8')));
const s=load(process.argv[2]),other=load(process.argv[3]);
assert.deepEqual(Yayin.denetle(s),[]);
assert.deepEqual(Yayin.denetle({...s,program:other.program}),[]);
const original=s.program;
global.Store={...Store,get:()=>s,ogretmenYuku:()=>16,guncelle:f=>{applied++;f(s)}};
let result;
global.api={on(){},hesap:{baslat:async()=>result}};
(async()=>{
 const adaylar=[{tur:0,gecerli:true},{tur:1,gecerli:true}];
 result={ok:true,mevcut:true,program:s.program,secim:{adaylar,kazanan:0}};
 Views.olustur(el());
 await create();
 assert.equal(applied,0);
 assert.equal(s.program,original);
 result={ok:true,program:other.program,secim:{adaylar,kazanan:1}};
 await create();
 assert.equal(s.program,other.program);
 assert.ok(applied>0);
 const once=applied;
 result={ok:false,program:original,hatalar:['Geçersiz'],secim:{adaylar:[{tur:1,gecerli:false}],kazanan:0}};
 await create();
 assert.equal(applied,once);
 assert.equal(s.program,other.program);
 console.log('Mevcut korundu, yeni uygulandı, geçersiz reddedildi.');
})();
