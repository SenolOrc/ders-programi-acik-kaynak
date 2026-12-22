'use strict';
const vm=require('node:vm'),fs=require('node:fs'),{Worker}=require('node:worker_threads');
global.window=global;global.Views={};global.api={project:{autosave:async()=>({ok:true})}};
require('../../src/js/store');require('../../src/js/solver');require('../../src/js/yayin');
const read=f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8');
for(const x of ['okul40','denetle'])vm.runInThisContext(read(x));
const f=read('gerileme');
vm.runInThisContext(f.slice(f.indexOf('function kur(sube'),f.indexOf('const senaryolar')));
async function run(n,p,limit) {
 if(n===40)okul40Kur();else kur(n,p,'Test');
 const s=Store.get(),opt=Solver.onerilenAyar(s);
 const errors=Solver.dogrula(s).hatalar;
 console.log(n,'ön kontrol',errors.length,errors.slice(0,3));
 if(errors.length)return;
 const t=Date.now();
 let prev=t,max=0;
 const tick=setInterval(()=>{max=Math.max(max,Date.now()-prev);prev=Date.now()},100);
 const result=await new Promise((resolve,reject)=>{
  const w=new Worker(require.resolve('../../electron/hesap-worker'),{workerData:{state:s,opt:{...opt,toplamMs:limit*1000}}});
  w.on('error',reject);w.on('message',m=>{if(m.result){resolve(m.result);w.terminate();}});
 });
 clearInterval(tick);
 s.program=result.program;
 const d=denetle(s),e=Yayin.denetle(s);
 console.log(JSON.stringify({n,limit,ms:Date.now()-t,max,ok:result.ok,saat:d.istatistik.doluHucre,toplam:d.istatistik.toplamSaat,kural:d.kesin.slice(0,2),bosGun:d.yumusak.kesinBosGunKacan,hata:e.length,ornek:e.slice(0,4)}));
 if(result.ok&&e.length)process.exitCode=1;
}
(async()=>{for(const [n,p] of [[8,.30],[16,.50],[24,.65],[40,0]])if(!process.argv[2]||Number(process.argv[2])===n)await run(n,p,Number(process.argv[3])||20)})();
