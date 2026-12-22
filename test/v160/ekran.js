const pw=require('playwright'),assert=require('assert/strict');
(async()=>{
 const b=await pw.chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--disable-background-networking']});
 try{
 const page=await b.newPage({viewport:{width:1400,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/^https?:/,route=>route.abort());
 await page.addInitScript(()=>{
 window.api={on:()=>()=>{},project:{loadAutosave:async()=>({ok:true,data:null}),autosave:async()=>({ok:true}),backup:async()=>({ok:true}),saveAs:async()=>({ok:true})},wa:{status:async()=>({loggedIn:false})},file:{openText:async()=>({ok:true,text:'Öğretmen kodu,Ad soyad,Boş gün tercihi,Saat tercihi\na,A,Cuma,Son dersler dolu'})}};
 });
 await page.goto(require('url').pathToFileURL(require('path').resolve(__dirname,'../../src/index.html')).href);
 await page.waitForSelector('#icerik input',{timeout:4000});
 const nav=async x=>page.locator('[data-goster="'+x+'"]').click({timeout:2500});
 const text=()=>page.locator('#icerik').innerText();
 await page.evaluate(()=>{
 const s=Store.bosProje();
 s.ayarlar.minGunlukSaat=1;
 s.siniflar=[{id:'s',ad:'9A'}];
 s.dersler=['a','b'].map(id=>({id,ad:id.toUpperCase(),kisa:id}));
 s.ogretmenler=s.dersler.map(d=>({...d,kisitlar:{},brans:d.ad}));
 s.dagitim=s.dersler.map(d=>({id:d.id,dersId:d.id,ogretmenId:d.id,sinifId:'s',haftalikSaat:1}));
 s.program={s:s.dagitim.map(x=>[{dagitimId:x.id,dersId:x.id,ogretmenId:x.id,derslikId:null,havuzId:null}]).concat([[],[],[]])};
 Store.set(s);});
 for(const x of await page.locator('#yan a').evaluateAll(a=>a.map(t=>t.dataset.goster))){
 await nav(x);let t=await text();if(t.includes('Ekran yüklenirken hata'))errors.push([x,t.slice(-140)]);console.log(x,t.slice(0,40));
 }
 assert.deepEqual(errors,[]);
 await nav('yayin');console.log((await text()).slice(0,220));
 await page.getByText('Programı onayla',{exact:true}).click({timeout:3000});
 assert(await page.evaluate(()=>Yayin.izin()));
 await nav('cikti');assert((await text()).includes('Hepsi Tek PDF'));
 await nav('whatsapp');await nav('program');
 const cells=page.locator('td[data-gun]');
 await cells.first().press('Enter');assert.equal(await page.locator('td.uygun').count(),1);
 await cells.nth(1).press('Enter');assert.equal(await page.evaluate(()=>Store.get().program.s[0][0].dersId),'b');
 assert.equal(await page.evaluate(()=>Yayin.izin()),false);
 await nav('formlar');
 await page.getByText('Yanıt CSV dosyasını incele').click();
 await page.getByText('Tercihleri uygula').click({timeout:2500});
 assert.equal(await page.evaluate(()=>Store.get().ogretmenler[0].kisitlar.yogunluk),'son');
 await nav('ayarlar');
 async function enter(label,x){let n=page.locator('.alan').filter({has:page.getByText(label,{exact:true})}).locator('input').first();await n.fill(String(x));await n.press('Tab');}
 for(let [key,name,values] of [['teneffus','Teneffüs (dk)',[-1,0,1,30,31]],['dersSuresi','Ders Süresi (dk)',[19,20,20.5,60,61]]]){
 for(let v of values){await enter(name,v);console.log(key,v,await page.evaluate(k=>Store.get().ayarlar[k],key));}}
 await nav('yayin');await page.getByText('Son onaya dön').click();await page.getByText('Evet',{exact:true}).click();
 assert(await page.evaluate(()=>Yayin.izin()));
 await page.evaluate(()=>Store.guncelle(s=>{s.ogretmenler.forEach(o=>o.kisitlar.kapaliGunler=[0]);s.solverAyar={toplamSure:1}}));
 await nav('olustur');await page.getByText('⚡ Programı Oluştur',{exact:true}).click({timeout:3000});
 await page.getByText('Yeniden oluştur',{exact:true}).waitFor({timeout:5000});
 console.log((await text()).slice(-440));assert.equal(await page.evaluate(()=>Store.get().program.s[0][0].dersId),'a');
 assert.deepEqual(errors,[]);console.log('Ekran denetimi geçti');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
