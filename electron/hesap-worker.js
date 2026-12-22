'use strict';
const {workerData,parentPort}=require('node:worker_threads');
global.window=global;global.Views={};
require('../src/js/store');
require('../src/js/solver');
require('../src/js/yayin');
require('../src/js/secici');
let last=0;
Solver.cozAsync(workerData.state,{...workerData.opt,onProgress(progress){
  if(progress.asama==='iyilestirme' && Date.now()-last<250)return;
  last=Date.now();
  parentPort.postMessage({progress});
}}).then(result=>parentPort.postMessage({result}));
