'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('fs');
const handlers={},sender=new (require('events').EventEmitter)();
sender.isDestroyed=()=>false;sender.send=()=>{};
const dir=require('path').resolve(__dirname,'../../electron');
vm.runInNewContext(fs.readFileSync(dir+'/hesap.js','utf8'),{require:n=>n==='electron'?{ipcMain:{handle:(key,f)=>handlers[key]=f}}:require(n),__dirname:dir});
global.window=global;require('../../src/js/store');require('../../src/js/solver');
global.api={project:{autosave:async()=>({ok:true})}};
vm.runInThisContext(fs.readFileSync(__dirname+'/../okul40.js','utf8'));okul40Kur();
(async()=>{
 const s=Store.get(),p=handlers['hesap:baslat']({sender},s,{toplamMs:20000});
 await new Promise(r=>setTimeout(r,180));
 const t=Date.now();assert(handlers['hesap:durdur']({sender}));
 assert((await p).iptal);assert.equal(s.program,null);assert(Date.now()-t<1000);
 console.log('40 şubede iptal bildirimi',Date.now()-t,'ms. Program değişmedi.');
})();
