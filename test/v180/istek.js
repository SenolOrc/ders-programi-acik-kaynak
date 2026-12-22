'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const ctx={window:{},Yayin:{denetle:s=>s.program?.bad?['Hata']:[]},Store:{saatCetveli:()=>Array(10).fill({})}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../src/js/secici.js'),'utf8'),ctx);
const {degerlendir,dahaIyi}=ctx.window.Secici;
const state={program:null,ayarlar:{gunler:['P','S','Ç'],maxGunlukSaat:4,ogleArasiSonrasi:0},ogretmenler:[{id:'o',kisitlar:{tercih:'sabah',yogunluk:'ilk'}}],siniflar:[{id:'c'}],nobet:{atama:{o:{gun:2}}}};
const p={c:[[{ogretmenId:'o'},null],[null,{ogretmenId:'o'}],[]]};
// Doğrulayıcı burada taklit edilir. Gerçek programda boş hücre bulunmaz.
p.c[0][1]={ogretmenId:'o'};
p.c[1][0]={ogretmenId:'x'};
p.c[1]=[{ogretmenId:'o'}];
let r=degerlendir(state,p);
assert.equal(r.gecerli,true);
assert.equal(r.istek,1);
assert.equal(r.tam,1);
assert.equal(r.fazlaGun,0); // nöbet ders değildir, bir boş gün
state.ogretmenler[0].kisitlar={tercih:'ogleden_sonra'};
p.c[0]=[{ogretmenId:'o'},{ogretmenId:'o'},{ogretmenId:'o'}];
r=degerlendir(state,p);
assert.equal(r.oran,25); // dört dersin biri orta noktadan sonra
state.nobet.atama.o.gun=1;
p.c[1]=[];
r=degerlendir(state,p);
assert.equal(r.fazlaGun,1); // nöbet günü ders günü sayılmaz
state.ogretmenler[0].rol='idareci';
assert.equal(degerlendir(state,p).fazlaGun,0);
const bad=degerlendir(state,{bad:true});
assert.equal(bad.gecerli,false);
assert.equal(dahaIyi(bad,null),false);
assert.equal(dahaIyi(r,bad),true);
assert.equal(dahaIyi({...r,tam:2,bosluk:9},{...r,tam:1,bosluk:0}),true);
console.log('İstek testleri geçti.');
