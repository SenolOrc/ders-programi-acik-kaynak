'use strict';
// node test/v170/yeniden.js kaynak.dpj yeni.dpj [saniye]
const {Worker}=require('node:worker_threads'),fs=require('node:fs');
global.window=global;global.Views={};global.UI={};
for (const f of ['store','solver','yayin','views-nobet'])require('../../src/js/'+f);
const [, ,kaynak,hedef,sn='45']=process.argv;
if(!kaynak||!hedef||!(+sn>=20&&+sn<=1800))throw Error('Kaynak, hedef ve 20–1800 saniye girin.');
const state=Store.projeOku(JSON.parse(fs.readFileSync(kaynak,'utf8')));
if(state.kilitler.length)throw Error('Bu test için kilitsiz bir örnek kullanın.');
state.program=null;state.nobet.atama={};state.vekalet=[];delete state.yayin;
state.solverAyar={...state.solverAyar,toplamSure:+sn};
const opt={...Solver.onerilenAyar(state),...state.solverAyar,toplamMs:1000*Number(sn)};
const w=new Worker(require.resolve('../../electron/hesap-worker'),{workerData:{state,opt}});
w.on('message',({result:r,progress:p})=>{
 if(p?.mesaj)console.log(p.mesaj);
 if(!r)return;
 if(!r.ok)throw Error('Çözüm tamamlanmadı.');
 state.program=r.program;
 global.Store={...Store,get:()=>state,guncelle:f=>f(state)};
 Nobet.otomatikAta(true);
 const errors=Yayin.denetle(state);
 if(errors.length)throw Error(errors.slice(0,5).join('\n'));
 fs.writeFileSync(hedef,JSON.stringify(state,null,2),{flag:'wx'});
 console.log('Yayın kontrolü geçti.');
});
