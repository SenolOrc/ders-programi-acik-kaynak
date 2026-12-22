'use strict';
const {ipcMain} = require('electron');
const { Worker } = require('node:worker_threads');
const path = require('node:path');
const active = new Map();
ipcMain.handle('hesap:durdur', ({sender}) => {
  const cancel = active.get(sender);
  if (cancel) cancel();
  return !!cancel;
});
ipcMain.handle('hesap:baslat', ({sender},state,opt) => new Promise((resolve,reject) => {
  if (active.has(sender)) return reject(new Error('Başka bir hesaplama sürüyor.'));
  const worker = new Worker(path.join(__dirname,'hesap-worker.js'),{workerData:{state,opt}});
  let done=false;
  function finish(r,err) {
    if(done) return;
    done=true;
    active.delete(sender);
    sender.removeListener('destroyed',cancel);
    worker.terminate().catch(()=>{});
    if(err) reject(err); else resolve(r);
  }
  function cancel(){finish({iptal:true});}
  active.set(sender,cancel);
  sender.once('destroyed',cancel);
  worker.on('error',err=>finish(null,err));
  worker.on('exit',()=>finish(null,new Error('Hesaplama tamamlanamadı.')));
  worker.on('message',m=>{
    if (m.progress) {
      if(!sender.isDestroyed()&&!done) sender.send('hesap:durum',m.progress);
    } else finish(m.result);
  });
}));
