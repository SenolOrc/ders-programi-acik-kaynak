'use strict';
// node test/v180/turlar.js
const assert = require('node:assert/strict');
global.window = global;
global.Views = {};
global.UI = {};
for (const f of ['store', 'solver', 'yayin', 'secici']) require('../../src/js/' + f);

function okul() {
  const s = Store.bosProje();
  const dersler = [['Matematik', 6], ['Türkçe', 5], ['Fen', 4], ['İngilizce', 4], ['Müzik', 2]];
  s.ayarlar.minGunlukSaat = 4;
  s.ayarlar.maxGunlukSaat = 5;
  dersler.forEach(([ad], i) => s.dersler.push({ id: 'd'+i, ad, kisa: ad.slice(0,3) }));
  s.cizelgeler.push({ id: 'cz', ad: 'Ortak', dersler: dersler.map(([,saat],i) =>
    ({ dersId:'d'+i, saat, bolunme:null, derslikId:null })) });
  for (let i=0; i<2; i++) s.siniflar.push({ id:'s'+i, ad:'5-'+i, grup:'sabah', gunUzunluk:null, cizelgeId:'cz' });
  dersler.forEach(([brans],i) => s.ogretmenler.push({
    id:'o'+i, ad:'Öğretmen '+i, brans, oncelik:3,
    kisitlar:{ kapaliGunler:[], kapaliSaatler:[], tercih:'yok', bosGunIstegi:null, bosGunKesin:true, maxGunlukSaat:null }
  }));
  Store.set(s);
  Store.guncelle(st => {
    st.siniflar.forEach(c => Store.cizelgeUygula(st,c.id,'cz'));
    Store.ogretmenleriOtomatikAta(st,true);
  });
  return Store.get();
}

async function main() {
  const state = okul();
  const opt = { toplamMs:10000, deneme:1, kurmaMs:100, iyilestirmeMs:0 };
  let ilk;
  for (const [istenen, beklenen] of [[0,1],[1,1],[3,3],[5,5],[6,5]]) {
    const bas = Date.now();
    const r = await Solver.cozAsync(state, { ...opt, turSayisi:istenen });
    assert.equal(r.ok,true,JSON.stringify(r.secim));
    assert.equal(r.secim.adaylar.length,beklenen);
    assert.equal(Secici.degerlendir(state,r.program).gecerli,true);
    assert.ok(Date.now()-bas < opt.toplamMs+1500, 'Süre bütçesi aşıldı');
    ilk = r;
  }
  const mevcut = await Solver.cozAsync({ ...state, program:ilk.program }, { ...opt, toplamMs:1000 });
  assert.equal(mevcut.secim.adaylar[0].tur,0);
  assert.equal(mevcut.secim.adaylar.length,2);
  const secici = global.Secici;
  try {
    global.Secici = { ...secici, degerlendir:() => ({ gecerli:false, hatalar:['Örnek hata'] }) };
    const gecersiz = await Solver.cozAsync({ ...state, program:ilk.program }, { ...opt, toplamMs:1000 });
    assert.equal(gecersiz.ok,false);
    assert.equal(gecersiz.program,undefined);
    assert.deepEqual(gecersiz.secim.adaylar.map(a=>a.tur),[0,1]);
    assert.ok(gecersiz.secim.adaylar.every(a=>!a.gecerli && a.hatalar.length));
    assert.equal(gecersiz.secim.kazanan,null);
  } finally { global.Secici = secici; }
  console.log('Tur, mevcut program, geçersiz aday ve süre sınırı kontrolleri geçti.');
}
main().catch(e => { console.error(e); process.exitCode=1; });
