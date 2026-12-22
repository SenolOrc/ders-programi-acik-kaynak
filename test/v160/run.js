'use strict';
const {spawnSync}=require('node:child_process');
for(const t of ['formlar','gunluk','gunlukFiili','gunlukSinir','iptal','motorIlk','motorSinir','veri','yayin','olcek']){
 console.log('=== '+t+' ===');
 const r=spawnSync(process.execPath,[require.resolve('./'+t)],{stdio:'inherit'});
 if(r.status!==0)process.exit(1);
}
