// Node.js, ağsız. Kapalı işlevleri yalnızca bellekte dışa açar. Yazıcı ve gönderim yok.
const assert=require('node:assert/strict');
const fs=require('fs'),vm=require('vm'),path=require('path')
const c={UI:{bildir:console.log}, setTimeout:()=>{},clearTimeout:()=>{}}
c.window=c
for(const name of ['store','solver','views-vekalet','views-nobet','rapor']){
 const expose={ 'views-vekalet':"V.doldur=otomatikDoldur;seciliTarih='2026-12-21';",'views-nobet':'V.ata=otomatikAta;'}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../src/js/'+name+'.js'),'utf8').replace('})(window);',(expose[name]||'')+'})(window);'),c)
}
const {Store:S, Views:V, Rapor:R}=c
const t=id=>({id,ad:id,kisitlar:{}}),cl=id=>({id,ad:id,gunUzunluk:[2,0,0,0,0],grup:'ogle'}),cell=id=>({dersId:id,ogretmenId:id})
let s=S.get()
s.ogretmenler=[t('A'),t('B'),t('C')]
s.dersler=s.ogretmenler.map(o=>({id:o.id,ad:'Ders'+o.id}))
s.siniflar=[cl('5A'),cl('5B')]
s.program={'5A':[[cell('A'),cell('B')]],'5B':[[cell('B'),cell('C')]]}
s.ayarlar.ogretimSekli='ikili'
let vak=(y=['A'],a={})=>S.vekaletGunu(s,0,y,a).dersler[0]
const bas=html=>html.match(/\d\d:\d\d/)[0]
for(const html of [R.sinifSayfa(s,'5A'),R.ogretmenSayfa(s,'A'),R.vekaletSayfa(s,{dersler:[vak()]})])assert.equal(bas(html),'12:40');
console.log('Öğle 5A ilk ders, sınıf / öğretmen / vekâlet HTML',bas(R.sinifSayfa(s,'5A')),bas(R.ogretmenSayfa(s,'A')),bas(R.vekaletSayfa(s,{dersler:[vak()]})))
console.log('Varsayılan son sabah dersi / ilk öğle dersi',S.saatCetveli('sabah').at(-1),S.saatCetveli('ogle')[0])
s.ayarlar.ogretimSekli='normal'
for(const kisit of [{},{kapaliGunler:[0]},{kapaliSaatler:[[0,0]]},{maxGunlukSaat:1},{bosGunIstegi:0,bosGunKesin:true}]){
 s.ogretmenler[2].kisitlar=kisit
 assert.equal(vak().adaylar.length,Object.keys(kisit).length?0:1);
 console.log('C, ikinci saatte dersli. İlk saat için',JSON.stringify(kisit),'adaylar',vak().adaylar.map(o=>o.id))
}
s.ogretmenler[2].kisitlar={}
const v=vak(['A','C'],{'5A|0':'C'})
assert.equal(v.secili,'');assert(!R.vekaletSayfa(s,{dersler:[v]}).includes('<td><b>C</b></td>'));
console.log('Vekil C de yok. Adaylar / seçili / çıktıda C',v.adaylar,v.secili,R.vekaletSayfa(s,{dersler:[v]}).includes('<td><b>C</b></td>'))
s.program=null;s.ogretmenler=[t('A')]
s.nobet.atama.A={gun:0,yerId:'x'}
for(let n=0;n<3;n++){console.log('Eksikleri ata düğmesine basış sayısı',n,'A nöbeti',s.ayarlar.gunler[s.nobet.atama.A.gun]);V.ata(false);assert.equal(s.nobet.atama.A.gun,0)}
s.nobet.yerler=[{id:'x',ad:'Bahçe'},{id:'y',ad:'Kat'}]
s.ogretmenler=[t('A'),t('B')]; s.ogretmenler.forEach(o=>o.kisitlar.kapaliGunler=[1,2,3,4])
s.nobet.atama={A:{gun:0,yerId:'y'}}
V.ata(false)
assert.equal(s.nobet.atama.B.yerId,'x');
console.log('İki nöbetçi, iki yer, ilk nöbetçi Kat (y), ikincisi boş. Sonuç',s.nobet.atama)
for (const n of [199,200,201]){
 s.program={};s.siniflar=[];s.ogretmenler=[];const yoklar=[]
 for(let i=0;i<n;i++){
  s.siniflar.push(cl('s'+i));s.ogretmenler.push(t('a'+i),t('b'+i));yoklar.push('a'+i)
  s.program['s'+i]=[[{dersId:'A',ogretmenId:'a'+i}]]
 }
 s.vekalet=[{tarih:'2026-12-21',yoklar,atamalar:{}}]
 V.doldur(0,()=>{})
 assert.equal(Object.keys(s.vekalet[0].atamalar).length,n);
 console.log('Yük testi, boşalan',n,'gerçek açık',n-Object.keys(s.vekalet[0].atamalar).length)
}
