'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {accessToken,requestJSON,seal}=require('./financial-backup.cjs'),{build}=require('./build-slip-unique-rules.cjs');
require('../assets/hisab360-protected-writes.js');
const {slipClaimPaths}=globalThis.Hisab360ProtectedWrites;
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex'),dir=process.env.RUNNER_TEMP;
function collect(ledger){
 const claims={},stats={accounts:0,slips:0,missingId:0,missingImage:0,duplicateClaims:0};
 function add(account,request,index,s){
  if(!s||typeof s!=='object')return;
  stats.slips++;let img=String(s.img||'');
  if(img.startsWith('data:image/'))img='rtdb:'+crypto.createHash('sha256').update(img).digest('hex');
  const paths=slipClaimPaths({...s,img},false);
  if(!paths.some(p=>p.includes('/txn/')))stats.missingId++;
  if(!paths.some(p=>p.includes('/image/')))stats.missingImage++;
  const value={account,request,index:String(index)};
  for(const p of paths){if(claims[p]){if(JSON.stringify(claims[p])!==JSON.stringify(value))stats.duplicateClaims++;continue;}claims[p]=value;}
 }
 for(const [key,a]of Object.entries(ledger||{}).sort(([a],[b])=>a.localeCompare(b))){
  stats.accounts++;
  for(const [req,r]of Object.entries(a?.requests||{}).sort(([a],[b])=>a.localeCompare(b)))for(const [i,s]of Object.entries(r?.slips||{}))add(key,req,i,s);
  for(const [i,s]of Object.entries(a?.report?.slips||{}))if(!s?.requestKey||!a?.requests?.[s.requestKey])add(key,'legacy-report',i,s);
 }
 return {claims,stats};
}
module.exports={collect};
async function main(){
 const mode=process.argv[2],account=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');
 if(account.project_id!=='collection-app-479e0'||!dir)throw Error('Wrong project or runner');
 const base='https://collection-app-479e0-default-rtdb.firebaseio.com',token=await accessToken(account),headers={Authorization:'Bearer '+token},get=p=>requestJSON(base+'/'+p+'.json',{headers}),put=(p,v)=>requestJSON(base+'/'+p+'.json',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(v)}),patch=(v)=>requestJSON(base+'/.json',{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(v)});
 const current=await get('.settings/rules');
 if(mode==='prepare'){
  if(current.rules?.slipUnique){if(await get('appConfig/slipUniquenessVersion')!==1)throw Error('Duplicate Rules already exist but config is inconsistent; inspect before rerunning.');fs.appendFileSync(process.env.GITHUB_OUTPUT,'skip=true\n');console.log('Global duplicate rules already active; no migration required.');return;}
  fs.appendFileSync(process.env.GITHUB_OUTPUT,'skip=false\n');
  fs.writeFileSync(path.join(dir,'slip-rules-original.json'),JSON.stringify(current),{mode:0o600});
  for(const phase of ['freeze','enforce'])fs.writeFileSync(path.join(dir,'slip-rules-'+phase+'.json'),JSON.stringify(build(current,phase)),{mode:0o600});
  fs.writeFileSync('firebase.slip-test.json',JSON.stringify({database:{rules:path.join(dir,'slip-rules-enforce.json')},emulators:{database:{port:9000},ui:{enabled:false}}}));
  console.log('Prepared isolated rules only; production unchanged.');return;
 }
 if(mode!=='apply')throw Error('Unknown mode');
 const expected=JSON.parse(fs.readFileSync(path.join(dir,'slip-rules-original.json'))),test=JSON.parse(fs.readFileSync(path.join(dir,'slip-test-result.json')));
 if(digest(current)!==digest(expected)||test.enforced!==digest(build(current,'enforce'))||test.frozen!==digest(build(current,'freeze'))||test.passed<12)throw Error('Rules changed or tests incomplete; nothing modified.');
 const release=JSON.parse(fs.readFileSync('release.json')),hosted=await requestJSON('https://zahangirkabir.github.io/hisab360/release.json?verify='+Date.now());
 if(hosted.index!==release.index)throw Error('New application not live; no changes made.');
 const writer=await fetch('https://zahangirkabir.github.io/hisab360/assets/hisab360-protected-writes.js?verify='+Date.now());
 if(!writer.ok||crypto.createHash('sha256').update(await writer.text()).digest('hex')!==crypto.createHash('sha256').update(fs.readFileSync('assets/hisab360-protected-writes.js')).digest('hex'))throw Error('Live app writer differs; no changes made.');
 const backup=await get('appConfig/backupStatus'),at=Date.parse(backup?.lastFullAt||'');
 if(backup?.restoreVerified!==true||!Number.isFinite(at)||at>Date.now()+300000||at<Date.now()-6*3600000)throw Error('Recent verified full financial backup required; no changes made.');
 if(await get('appConfig/slipUniquenessVersion')!==null)throw Error('Unexpected existing uniqueness version; no changes made.');
 const frozen=build(current,'freeze'),enforced=build(current,'enforce'),backupPath=path.join(dir,'Slip-Rules-before.hisabbackup');
 fs.writeFileSync(backupPath,JSON.stringify(seal({format:'Hisab360Backup',version:1,projectId:account.project_id,createdAt:new Date().toISOString(),scope:'rules-before-slip-uniqueness',database:{},rules:current},process.env.BACKUP_PASSPHRASE)),{mode:0o600});
 if(digest(await get('.settings/rules'))!==digest(current))throw Error('Rules changed before freeze; no changes made.');
 let frozenWritten=false,configWritten=false;
 try{
  await put('.settings/rules',frozen);frozenWritten=true;
  if(digest(await get('.settings/rules'))!==digest(frozen))throw Error('Freeze verification failed');
  // Canonical ledger has migrated historical reports + requests, with images stored separately.
  const ledger=await get('ledgerAccounts'),{claims,stats}=collect(ledger);
  if(!stats.accounts)throw Error('Ledger empty; migration stopped');
  const existing=await get('slipUnique'),already={};
  for(const [bank,ids]of Object.entries(existing?.txn||{}))for(const [id,value]of Object.entries(ids||{}))already['slipUnique/txn/'+bank+'/'+id]=value;
  for(const [img,value]of Object.entries(existing?.image||{}))already['slipUnique/image/'+img]=value;
  const missing=Object.fromEntries(Object.entries(claims).filter(([key])=>!already[key]));
  // Never delete or overwrite existing index entries. Chunk only metadata, no financial records.
  const entries=Object.entries(missing);
  for(let i=0;i<entries.length;i+=500)await patch(Object.fromEntries(entries.slice(i,i+500)));
  const verified=await get('slipUnique'),check=p=>p.split('/').slice(1).reduce((v,k)=>v?.[k],verified);
  if(Object.keys(claims).some(key=>!check(key)))throw Error('Incomplete claim backfill');
  if(digest(await get('.settings/rules'))!==digest(frozen))throw Error('Rules changed during migration');
  await put('appConfig/slipUniquenessVersion',1);configWritten=true;
  await put('.settings/rules',enforced);
  if(digest(await get('.settings/rules'))!==digest(enforced)||await get('appConfig/slipUniquenessVersion')!==1)throw Error('Enforcement verification failed');
  fs.writeFileSync(path.join(dir,'slip-unique-deployment.json'),JSON.stringify({verified:true,stats,claims:Object.keys(claims).length}));
  console.log('Global duplicate protection verified. Counts only:',JSON.stringify({...stats,claims:Object.keys(claims).length}));
 }catch(error){
  // Roll back only our own rules/config; leave the non-destructive claim index intact.
  const actual=await get('.settings/rules').catch(()=>null);
  if(frozenWritten&&actual&&(digest(actual)===digest(frozen)||digest(actual)===digest(enforced))){
   if(configWritten)await put('appConfig/slipUniquenessVersion',null);
   await put('.settings/rules',current);
   console.log('Original Rules restored. No financial record changed.');
  }
  throw error;
 }
}
if(require.main===module)main().catch(e=>{console.error('Slip uniqueness rollout stopped:',e.message);process.exitCode=1;});
