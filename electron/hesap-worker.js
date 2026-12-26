'use strict';
const { workerData, parentPort } = require('node:worker_threads');
global.window = global;
global.Views = {};
require('../src/js/store');
require('../src/js/solver');
require('../src/js/yayin');
require('../src/js/secici');

let last = 0;
const onProgress = (progress) => {
  if (progress.asama === 'iyilestirme' && Date.now() - last < 250) return;
  last = Date.now();
  parentPort.postMessage({ progress });
};

(async () => {
  const { state, opt = {} } = workerData;
  if (opt.tekTur) {
    const sonuc = await Solver.tekTurAsync(state, { ...opt, onProgress });
    const olcum = sonuc && sonuc.ok && sonuc.program
      ? Secici.degerlendir(state, sonuc.program)
      : { gecerli: false, hatalar: sonuc?.hatalar?.length ? sonuc.hatalar : ['Tam program kurulamadı.'] };
    const mevcutOlcum = opt.mevcutKontrol && state.program
      ? Secici.degerlendir(state, state.program)
      : null;
    parentPort.postMessage({ result: sonuc, olcum, mevcutOlcum, tur: opt.tur });
  } else {
    const result = await Solver.cozAsync(state, { ...opt, onProgress });
    parentPort.postMessage({ result });
  }
})().catch((err) => {
  parentPort.postMessage({ error: String(err && err.message ? err.message : err) });
});
