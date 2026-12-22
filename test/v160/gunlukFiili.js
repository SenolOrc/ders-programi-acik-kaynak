'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const all=[];
const doc={createTextNode:t=>t,createElement(tag){
 const el={tag,style:{},children:[],appendChild(c){this.children.push(c)},get firstChild(){return this.children[0]},
   removeChild(c){this.children.splice(this.children.indexOf(c),1)},setAttribute(k,v){this[k]=v},addEventListener(k,f){this[k]=f}};
 all.push(el);return el;
}};
const ctx=vm.createContext({document:doc,console,setTimeout(){},clearTimeout(){}});
ctx.window=ctx;
for(const file of ['store','ui','views-vekalet']){
 const src=fs.readFileSync(__dirname+'/../../src/js/'+file+'.js','utf8');
 if(file==='views-vekalet')ctx.UI.bildir=console.log;
 vm.runInContext(src.replace('})(window);',file==='views-vekalet'?"V.fiili=fiiliKart;seciliTarih='2026-12-21';})(window);":'})(window);'),ctx)
}
const {Store:S,Views:V}=ctx,s=S.get();
s.siniflar=[{id:'s',ad:'Şube'}];s.ogretmenler=[{id:'t',ad:'T'}];s.program={s:[[]]};
s.vekalet=[{tarih:'2026-12-20',tatil:true,fiili:{t:{ders:3}},yoklar:[],atamalar:{}},
 {tarih:'2026-11-02',fiili:{t:{ders:2}},yoklar:[],atamalar:{}}];
V.fiili(s,0,{},()=>{});
const det=all.find(e=>e.tag==='details');det.open=true;det.toggle();
const ders=all.find(e=>e['aria-label']==='T ders'),vekil=all.find(e=>e['aria-label']==='T vekil');
ders.value='9';ders.change();
vekil.value='2';vekil.change();
const r=s.vekalet.at(-1);assert.equal(r.fiili.t.ders,9);assert.equal(r.fiili.t.vekil,undefined);
vekil.value='1';vekil.change();assert.equal(r.fiili.t.vekil,1);
const [tatil,izin]=all.filter(e=>e.type==='checkbox');izin.checked=true;izin.change();assert.equal(r.fiili.t.izin,true);
det.toggle();assert(all.some(e=>e.children.includes('9 + 1 vekâlet')));
tatil.checked=true;tatil.change();assert.equal(r.tatil,true);
const restore=S.projeOku(JSON.parse(JSON.stringify(s)));assert.equal(restore.vekalet.at(-1).fiili.t.vekil,1);
console.log('Fiilî ders ve vekâlet 9+2 reddedildi. 9+1 kabul edildi. İzin kaydı, tatil ve diğer ay hariç toplam, proje okuma geçti.');
