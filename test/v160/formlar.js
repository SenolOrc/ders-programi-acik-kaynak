const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('fs');
global.window=global;global.Views={};
require('../../src/js/store');require('../../src/js/formlar');
const s=Store.bosProje();
s.ogretmenler=[{id:'T1',ad:'Ayşe Öztürk',kisitlar:{kapaliSaatler:[[2,1]]}},{id:'T2',ad:'Ayşe Öztürk',kisitlar:{}}];
s.meta.okulAdi='Örnek "Okul"';
let passed=0;
for(const mod of ['birlikte','tek']){
 const items=[],mock={create(title,published){assert.equal(published,false);return this;},
  setDescription(){},setConfirmationMessage(){},addTextItem(){const item={setTitle(t){this.t=t;return this},setRequired(v){assert(v);return this},setChoiceValues(v){this.v=v;return this}};items.push(item);return item},
  addMultipleChoiceItem(){return this.addTextItem()},DestinationType:{SPREADSHEET:'S'},setDestination(type,id){assert.equal(id,1)},getEditUrl(){return 'form'}};
 const code=Formlar.betik(s,mod);
 vm.runInNewContext(code+'\nformOlustur();',{FormApp:mock,SpreadsheetApp:{create(){return {getId:()=>1,getUrl:()=>''}}}});
 const h=items.map(i=>i.t).join(','),answers=items.slice(2);
 const combos=answers.reduce((prev,q)=>prev.flatMap(x=>q.v.map(opt=>[...x,opt])),[[]]);
 console.log(mod,h,combos.length);
 for(const cols of combos){
  const raw='\uFEFFZaman damgası,'+h+'\r\nBugün,T1,Ayşe Öztürk,'+cols.join(',');
  const rows=Formlar.oku(s,raw,mod);
  Formlar.uygula(s,rows);
  const k=s.ogretmenler[0].kisitlar;
  assert.equal(k.yogunluk,raw.split('\n')[1].includes('Sabah')?'ilk':raw.split('\n')[1].includes('Son ders')?'son':null);
  const day=s.ayarlar.gunler.findIndex(g=>cols.join('/').includes(g));
  assert.equal(k.bosGunIstegi,day<0?null:day);
  assert.equal(k.bosGunKesin,false);
  assert.deepEqual(k.kapaliSaatler,[[2,1]]);
  assert.deepEqual(s.ogretmenler[1].kisitlar,{});
  assert.throws(()=>Formlar.oku(s,raw+'\n'+raw.split('\n')[1],mod));
  assert.throws(()=>Formlar.oku(s,raw.replace('T1','T3'),mod));
  assert.throws(()=>Formlar.oku(s,raw,mod==='tek'?'birlikte':'tek'));
  passed++;
 }
}
s.ogretmenler[0].kisitlar={bosGunIstegi:0,bosGunKesin:true};
const base='Öğretmen kodu;Ad soyad;Tek tercih\nT1;Ayşe Öztürk;';
for(const x of ['Boş gün — Cuma','Sabah ilk dersler dolu, Son dersler dolu',''])assert.throws(()=>Formlar.oku(s,base+x,'tek'));
assert.equal(Formlar.oku(s,base+'Son dersler dolu','tek')[0].yeni.bosGunIstegi,0);
console.log(passed,'geçerli yanıt. Yinelenen, farklı mod, bilinmeyen kod, boş veya çelişen yanıt engellendi.');
