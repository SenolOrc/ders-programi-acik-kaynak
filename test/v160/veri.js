'use strict';
const path=require('path'),fs=require('fs'),vm=require('vm'),os=require('os'),assert=require('assert/strict')
const root=path.resolve(__dirname,'../..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'veri160-')), ipc={}, handlers={};
const mock={app:{getPath:()=>tmp,whenReady(){return {then(){}}},on(){}},ipcMain:{handle:(k,f)=>ipc[k]=f}}
const normalizePhone=require(path.join(root,'electron/telefon'))
const ctx={console,require:k=>k==='electron'?mock:k==='./hesap'?{}:k==='./whatsapp'?{normalizePhone,sendBatch:async()=>({ok:true})}:k==='os'?{tmpdir:()=>tmp}:require(k),__dirname:root,process}
vm.runInNewContext(read('electron/main.js')+'\nhtmlToPdfBuffer=async html=>html;',ctx)
let delay=0, tick, writes=[],fail=true,openData={},restoreMode=false
const c={console,UI:{},api:{project:{autosave:async d=>{writes.push(d.meta.okulAdi);return {ok:!fail,error:'Disk dolu'}},open:async flag=>{restoreMode=flag;return {ok:true,data:openData}},backup:d=>ipc['project:backup'](null,d)}},setTimeout(f,ms){delay=ms; tick=f;},clearTimeout(){tick=null}}
c.window=c
vm.runInNewContext(read('src/js/store.js'),c)
vm.runInNewContext(read('src/js/views-ogretmen.js').replace('})(window);','global.plan=uygula;})(window);'),c)
const S=c.Store
;(async()=>{
try{
 for (let len of [6,120,121]){
  const a=['1','2'].map(key=>({name:len===6?'Adaş A':'A'.repeat(len-1)+key,key,html:'Ders '+key}))
  let r=await ipc['pdf:toTemp'](null,{items:a})
  assert(r.ok,r.error); assert.notEqual(r.files[0].path,r.files[1].path)
  for(let f of r.files) assert.equal(fs.readFileSync(f.path,'utf8'),'Ders '+f.key)
  let recipients=r.files.map(f=>({filePath:f.path,key:f.key}))
  assert.equal((await ipc['wa:send'](null,{recipients:[{key:'2',filePath:recipients[0].filePath}]})).ok,false)
  assert.equal((await ipc['wa:send'](null,{recipients:[{key:'1'}]})).ok,false)
  assert((await ipc['wa:send'](null,{recipients})).ok)
  console.log('12 PDF',len,'karakter, dosya ve kişi eşleşti. Yanlış / eksik ek engellendi.')
 }
 const nums=['500000000','5000000000','05000000000','+905000000000','9050000000000000']
 const result=await ipc['wa:phones'](null,nums,'90')
 assert.deepEqual(result,[null,'905000000000','905000000000','905000000000',null])
 console.log('13 Telefon',result)
 S.guncelle(d=>d.meta.okulAdi='A')
 assert.equal(writes.length,0); assert.equal(delay,900);assert.match(S.kayitDurum(),/bekliyor/)
 const step=async n=>{delay-=n;if (delay<=0) await tick()}
 await step(899);assert.equal(writes.length,0)
 await step(1); assert.match(S.kayitDurum(),/Disk dolu/);fail=false
 S.guncelle(d=>d.meta.okulAdi='B');openData=S.bosProje();openData.meta.okulAdi='C'
 assert((await S.ac()).ok);assert.deepEqual(writes,['A','B']);await S.bekleyenKaydet();assert.deepEqual(writes,['A','B','C'])
 console.log('14 0 / 899 / 900 ms tetikleme, disk hatası ve proje sırası',writes)
 openData={ogretmenler:'yanlış tür'};assert.equal((await S.ac()).ok,false);assert.equal(S.get().meta.okulAdi,'C')
 console.log('15 Hatalı proje reddedildi, eski proje korundu.')
 const bdir=path.join(tmp,'yedekler')
 if(fs.existsSync(bdir))fs.renameSync(bdir,bdir+'-once')
 fs.mkdirSync(bdir,{recursive:true});fs.writeFileSync(path.join(bdir,'elle.dpj'),'kalmalı')
 for(let i=1;i<=42;i++){
  let r=await ipc['project:backup'](null,{i});assert(r.ok,r.error)
  let names=fs.readdirSync(bdir).filter(f=>f.startsWith('yedek-'))
  assert.equal(names.length,Math.min(40,i))
  if(i>=39)console.log('16 Yedek',i,names.length)
  if(i===42)assert(names.some(f=>JSON.parse(fs.readFileSync(path.join(bdir,f))).i===41))
 }
 assert(fs.existsSync(path.join(bdir,'elle.dpj')))
 const d=S.bosProje();d.meta.okulAdi='Geri yükleme'
 const file=(await ipc['project:backup'](null,d)).path
 openData=JSON.parse(fs.readFileSync(file,'utf8'))
 assert((await S.ac(true)).ok);assert(restoreMode);assert.equal(S.get().meta.okulAdi,'Geri yükleme')
 console.log('16 Yedekten geri yükleme başarılı.')
 const map={ad:0,brans:1,telefon:2,kapaliGunler:3,bosGun:4,nobetGunu:5,maxGunlukSaat:6,kod:7}
 const init=['Ö','Fen','05000000001','Pazartesi','Salı','Cuma','5','A1']
 let plan=c.plan([init,[...init.slice(0,-1),'A2']],map,false)
 assert.equal(plan.eklenen,2)
 S.guncelle(s=>s.ogretmenler=plan.liste)
 let vals=['Ö','','','Yok','İstemiyorum','Farketmez','Farketmez','A1']
 let o=c.plan([vals],map,false).liste[0]
 assert.equal(o.kisitlar.kapaliGunler.length,0);assert.equal(o.kisitlar.bosGunIstegi,null);assert.equal(o.nobetGunu,null);assert.equal(o.kisitlar.maxGunlukSaat,null)
 assert.throws(()=>c.plan([['Ö']],{ad:-1},true))
 assert.throws(()=>c.plan([['Ö']],{ad:0},false))
 assert.throws(()=>c.plan([init,init],map,true))
 assert.equal(S.get().ogretmenler.length,2)
 console.log('17 İki adaş ayrı. Açık sıfırlamalar doğru. Eşlenmemiş ve tekrarlı kayıtlar engellendi.')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1})
