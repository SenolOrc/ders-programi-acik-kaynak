/* Küçük/orta okullarda gerileme testi — cozAsync yeniden yazıldıktan sonra.
   xvfb-run npx electron test/gerileme.js */
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const sahte = { 'project:loadAutosave': { ok: true, data: null } };
['project:autosave','project:saveAs','project:open','project:backup','file:openText','file:saveText',
 'pdf:saveSingle','pdf:saveMany','pdf:toTemp','print:html','shell:openPath','shell:showItem',
 'wa:open','wa:status','wa:logout','wa:send','wa:cancel'].forEach(k => sahte[k] = { ok: true });
Object.keys(sahte).forEach(k => ipcMain.handle(k, async () => sahte[k]));
const konsol = [];

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1500, height: 950,
    webPreferences: { preload: path.join(__dirname, '..', 'electron', 'preload.js'), contextIsolation: true } });
  win.webContents.on('console-message', (_e, l, m) => { if (l >= 2) konsol.push(m); });
  await win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  await new Promise(r => setTimeout(r, 800));

  const den = fs.readFileSync(path.join(__dirname, 'denetle.js'), 'utf8');

  const log = await win.webContents.executeJavaScript(den + '\n' + `
  (async function () {
    const L = [];

    function kur(sube, istekli, ad) {
      const s = Store.bosProje();
      s.meta.okulAdi = ad;
      s.ayarlar.ogleArasiSonrasi = 5; s.ayarlar.minGunlukSaat = 6; s.ayarlar.maxGunlukSaat = 8;
      const D = [['Matematik',6],['Türkçe',5],['Fen Bilimleri',4],['Sosyal Bilgiler',3],
        ['İngilizce',4],['Din Kültürü',2],['Görsel Sanatlar',2],['Müzik',2],
        ['Beden Eğitimi',2],['Bilişim',2],['Rehberlik',2],['Teknoloji ve Tasarım',2],
        ['Seçmeli Etkinlik',4]];
      const dId={};
      D.forEach((x,i)=>{ s.dersler.push({id:'d'+i,ad:x[0],kisa:x[0].slice(0,3),renk:Store.RENKLER[i%18]}); dId[x[0]]='d'+i; });
      s.cizelgeler.push({id:'cz',ad:'Ortak',dersler:D.map(x=>({dersId:dId[x[0]],saat:x[1],bolunme:null,derslikId:null}))});
      for (let i=0;i<sube;i++) {
        const sf = (5 + Math.floor(i/4)) + '-' + 'ABCD'[i%4];
        s.siniflar.push({id:'s'+i,ad:sf,rehberOgretmenId:null,grup:'sabah',gunUzunluk:null,cizelgeId:'cz'});
      }
      const toplam = {};
      D.forEach(x => { toplam[x[0]] = x[1] * sube; });
      let n=0;
      Object.keys(toplam).forEach(b => {
        const adet = Math.max(1, Math.ceil(toplam[b]/22));
        for (let i=0;i<adet;i++){ n++;
          s.ogretmenler.push({id:'o'+n,ad:b.slice(0,8)+' Ö'+(i+1),brans:b,telefon:'05321110000',
            maasKarsiligi:15,nobetTutmaz:false,nobetGunSecimi:'otomatik',nobetGunu:null,
            nobetYeriId:null,oncelik:((n%5)+1),
            kisitlar:{kapaliGunler:[],kapaliSaatler:[],tercih:'yok',bosGunIstegi:null,
              bosGunKesin:true,maxGunlukSaat:null}});
        }
      });
      Store.set(s);
      Store.guncelle(st=>{ st.siniflar.forEach(c=>Store.cizelgeUygula(st,c.id,'cz'));
        Store.ogretmenleriOtomatikAta(st,true); });
      // istekler
      Store.guncelle(st => {
        const o = st.ogretmenler;
        const k = Math.min(o.length, Math.round(o.length * istekli));
        for (let i=0;i<k;i++) {
          const t = i % 4;
          if (t===0) { o[i].kisitlar.bosGunIstegi = i%5; o[i].kisitlar.bosGunKesin = true; }
          else if (t===1) { o[i].kisitlar.tercih = (i%2) ? 'sabah' : 'ogleden_sonra'; }
          else if (t===2) { o[i].kisitlar.bosGunIstegi = (i+2)%5; o[i].kisitlar.bosGunKesin = false; }
          else if (t===3 && i%3===0) { o[i].kisitlar.kapaliGunler = [(i+1)%5]; }
        }
      });
      return Store.get();
    }

    const senaryolar = [[8,0.3,'8 şube hafif'], [16,0.5,'16 şube orta'], [24,0.65,'24 şube ağır']];
    for (const [sube, oran, ad] of senaryolar) {
      const st = kur(sube, oran, ad);
      const dg = Solver.dogrula(st);
      const sure = Solver.onerilenSure(st);
      const t0 = Date.now();
      const r = await Solver.cozAsync(Store.get(),
        { deneme: 6, kurmaMs: 2500, iyilestirmeMs: 1800, toplamMs: sure*1000 });
      Store.guncelle(d => { d.program = r.program; });
      const d2 = denetle(Store.get());
      const kesin = d2.kesin.filter(k => k.kural.indexOf('9 Günlük') < 0);
      L.push(ad + ': önerilen süre ' + sure + ' sn · gerçek ' + ((Date.now()-t0)/1000).toFixed(0) + ' sn · ' +
        (r.ok ? 'TAM' : 'EKSİK ' + r.rapor.yerlesemeyen.length) +
        ' · ön kontrol ' + dg.hatalar.length + ' hata' +
        ' · feragat ' + r.rapor.feragatler.length + '/' + (r.rapor.feragatler.length +
          d2.yumusak.kesinBosGunTutan + d2.yumusak.tercihBosGunTutan) +
        ' · kesildi ' + (r.rapor.aramaKesildi ? 'EVET' : 'hayır'));
      L.push('   bağımsız denetim: ' + (kesin.length ? '✖ ' + kesin.map(k=>k.kural+'×'+k.adet).join(' | ')
        : '✔ kesin kural ihlali yok') +
        ' · boşluk ' + d2.yumusak.ogretmenBosluk + ' · sarkma ' + d2.yumusak.sabahSarkma +
        ' · kesin boş gün ' + d2.yumusak.kesinBosGunTutan + '/' +
        (d2.yumusak.kesinBosGunTutan + d2.yumusak.kesinBosGunKacan));
    }
    return L;
  })()`, true);

  console.log('\n======== GERİLEME TESTİ (küçük/orta okullar) ========');
  (log || []).forEach(l => console.log(l));
  console.log('\n--- KONSOL (' + konsol.length + ') ---');
  konsol.slice(0,6).forEach(h => console.log('  ' + h));
  app.exit(0);
});
