'use strict';
const assert=require('node:assert/strict');
global.window=global;global.Views={};global.api={project:{autosave:async()=>({ok:true})}};
for(const k of ['store','solver','yayin','rapor'])require('../../src/js/'+k);
const s=Store.bosProje();
s.siniflar=[{id:'s',ad:'9A'}];s.ayarlar.minGunlukSaat=1;
s.ogretmenler=['a','b'].map(id=>({id,ad:'Ada',kisitlar:{}}));
s.dersler=['a','b'].map(id=>({id,ad:id}));
s.dagitim=s.dersler.map(({id})=>({id,dersId:id,sinifId:'s',ogretmenId:id,haftalikSaat:1}));
s.program={s:s.dagitim.map(x=>[{dagitimId:x.id,dersId:x.id,ogretmenId:x.id}]).concat([[],[],[]])};
Store.set(s);
assert(!Yayin.izin());Yayin.onayla();assert(Yayin.izin());
Store.guncelle(t=>t.yayin.dagitilan=structuredClone(t.yayin.onay));
assert.deepEqual(Yayin.degisenler(),[]);
const p=Store.projeOku(JSON.parse(JSON.stringify(Store.get())));
Store.set(p);assert(Yayin.izin());console.log('Onaylı proje yeniden açıldı.');
Store.guncelle(t=>t.ogretmenler[1].telefon='05550000001');assert(!Yayin.izin());assert.deepEqual(Yayin.degisenler(),['b']);Store.geriAl();assert(Yayin.izin());
Store.guncelle(t=>t.program.s[0][0]=null);assert.throws(Yayin.onayla);assert(!Yayin.izin());Store.geriAl();
Store.guncelle(t=>t.ogretmenler[0].kisitlar.kapaliGunler=[0]);assert.throws(Yayin.onayla);Store.geriAl();
Store.guncelle(t=>{t.nobet.atama.a={gun:0};t.ogretmenler[0].nobetTutmaz=true});assert.throws(Yayin.onayla);Store.geriAl();
for(let [bas,ok] of [['00:00',true],['23:19',true],['23:20',true],['23:21',false]]){
 const t=Store.get();t.ayarlar.ilkDersSaati=bas;
 assert.equal(!Yayin.denetle(t).length,ok);
 console.log('40 dk ders başlangıcı',bas,ok)
}
for(const n of [29,30,31]){Store.set(Store.bosProje());for(let i=0;i<n;i++)Store.guncelle(s=>s.meta.okulAdi=String(i));let r=0;while(Store.geriAl())r++;assert.equal(r,Math.min(30,n));console.log('Geri al',n,r)}
console.log('Yayın ve değişen alıcı denetimleri geçti.');
