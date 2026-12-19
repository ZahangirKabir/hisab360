'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing'),{ref,get,set,update,remove}=require('firebase/database');
require('../assets/hisab360-protected-writes.js');require('../ledger.js');
const {collect}=require('./rollout-slip-uniqueness.cjs'),{create,slipClaimPaths}=globalThis.Hisab360ProtectedWrites;
const dir=process.env.RUNNER_TEMP,read=p=>JSON.parse(fs.readFileSync(path.join(dir,p))),hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const adapt=db=>({ref(p=''){const r=p?ref(db,p):ref(db);return {key:r.key,get:()=>get(r),once:()=>get(r),update:v=>update(r,v),set:v=>set(r,v),transaction:()=>{throw Error('Unexpected raw transaction');}};}});
let count=0;function pass(label){count++;console.log('PASS '+label);}
const prior='2026-11-11',next='2026-11-12',old={bankName:'City Bank',transactionId:'LEGACY001',img:'rtdb:'+'a'.repeat(64),depositDate:prior,amt:100,requestKey:'801_'+prior+'_historical'};
const idKey='801_'+prior+'_historical',legacy={date:prior,userId:'801',requests:{[idKey]:{date:prior,userId:'801',status:'rejected',slips:[old]}}};
const migrated=collect({[prior+'_801']:legacy});
assert(migrated.claims['slipUnique/txn/City Bank/LEGACY001']);assert(migrated.claims['slipUnique/image/rtdb:'+'a'.repeat(64)]);pass('historical rejected slip indexed');
assert.equal(slipClaimPaths({...old,bankName:'City'},false)[0],'slipUnique/txn/City Bank/LEGACY001');pass('legacy bank alias canonicalized');
const fixture=()=>{const expires=Date.now()+3600000,deviceAccess={},deviceSessions={},accountMeta={},accountSessions={};for(const uid of ['admin','801','802']){deviceAccess['test-'+uid]={status:'approved',userId:uid,credentialUid:'cred-'+uid};deviceSessions['test-'+uid]={active:true,expiresAt:expires};accountMeta['cred-'+uid]={enabled:true,role:uid==='admin'?'admin':'dso'};accountSessions['cred-'+uid]={deviceUid:'test-'+uid,expiresAt:expires};}const root={deviceAccess,deviceSessions,accountMeta,accountSessions,appConfig:{ledgerSchemaVersion:1,slipUniquenessVersion:1},ledgerAccounts:{[prior+'_801']:legacy},slipUnique:{txn:{'City Bank':{LEGACY001:migrated.claims['slipUnique/txn/City Bank/LEGACY001']}},image:{['rtdb:'+'a'.repeat(64)]:migrated.claims['slipUnique/image/rtdb:'+'a'.repeat(64)]}}};return root;};
const connect=(env,uid)=>{const db=env.authenticatedContext('test-'+uid,{firebase:{sign_in_provider:'anonymous'},auth_time:Math.floor(Date.now()/1000)}).database(),writer=create(()=>adapt(db),()=>'test-'+uid);return {db,writer,ledger:globalThis.PortalLedger.create(writer).database};};
const slip=(id,img,date=next)=>({bankName:'City Bank',transactionId:id,img:'rtdb:'+img.repeat(64),depositDate:date,amt:100});
const submit=(ctx,uid,date,key,s)=>ctx.ledger.ref('bankSlipRequests/'+uid+'_'+date+'_'+key).transaction(v=>v===null?{userId:uid,date,status:'pending',slips:[s]}:undefined);
(async()=>{const enforced=read('slip-rules-enforce.json'),frozen=read('slip-rules-freeze.json');let env=await initializeTestEnvironment({projectId:'demo-hisab360-slips',database:{host:'127.0.0.1',port:9000,rules:JSON.stringify(enforced)}});
 try{
  await env.withSecurityRulesDisabled(c=>set(ref(c.database()),fixture()));
  const a=connect(env,'801'),b=connect(env,'802'),admin=connect(env,'admin');
  await submit(a,'801',next,'first',slip('TXN000001','b'));
  assert((await get(ref(a.db,'ledgerAccounts/'+next+'_801'))).exists());pass('valid slip saved atomically with claims');
  await assert.rejects(submit(b,'802',next,'duplicate',slip('TXN000001','c')));pass('same ID different DSO rejected');
  await assert.rejects(submit(a,'801',prior,'duplicate',slip('TXN000001','d',prior)));pass('same ID different date rejected');
  await assert.rejects(submit(b,'802',next,'image',slip('TXN000002','b')));pass('same image different ID rejected');
  await assert.rejects(submit(b,'802',next,'legacy',slip('LEGACY001','e')));pass('historical rejected ID blocked');
  await assert.rejects(submit(b,'802',next,'legacyimg',slip('TXN000003','a')));pass('historical image blocked');
  const race=await Promise.allSettled([submit(a,'801',next,'race',slip('RACE00001','f')),submit(b,'802',next,'race',slip('RACE00001','1'))]);assert.equal(race.filter(v=>v.status==='fulfilled').length,1);pass('concurrent duplicate only one accepted');
  const request='801_'+next+'_first';await admin.ledger.ref('bankSlipRequests/'+request).update({status:'approved'});pass('existing approval still works');
  await assertFails(get(ref(b.db,'slipUnique')));pass('DSO cannot read global index');
  await assertFails(remove(ref(a.db,'slipUnique/txn/City Bank/TXN000001')));pass('claim cannot be deleted');
  await assertFails(set(ref(b.db,'slipUnique/txn/City Bank/FAKE00001'),{account:next+'_802',request:'fake',index:'0'}));pass('claim without matching new slip denied');
  await env.withSecurityRulesDisabled(c=>set(ref(c.database(),'appConfig/slipUniquenessVersion'),0));
  await assert.rejects(submit(b,'802',next,'noclaim',slip('NOCLAIM001','2')));pass('old client cannot bypass index');
  await env.withSecurityRulesDisabled(c=>set(ref(c.database(),'appConfig/slipUniquenessVersion'),1));
  await submit(admin,'802',prior,'adminunique',slip('ADMIN0001','3',prior));pass('admin historical unique upload supported');
 }finally{await env.cleanup();}
 env=await initializeTestEnvironment({projectId:'demo-hisab360-slips',database:{host:'127.0.0.1',port:9000,rules:JSON.stringify(frozen)}});
 try{const data=fixture();data.appConfig.slipUniquenessVersion=0;await env.withSecurityRulesDisabled(c=>set(ref(c.database()),data));const a=connect(env,'801'),admin=connect(env,'admin');await assert.rejects(submit(a,'801',next,'frozen',slip('FREEZE001','4')));pass('migration freeze blocks new slips');await admin.ledger.ref('bankSlipRequests/'+idKey).update({status:'approved'});pass('migration freeze preserves existing approvals');}finally{await env.cleanup();}
 fs.writeFileSync(path.join(dir,'slip-test-result.json'),JSON.stringify({passed:count,enforced:hash(enforced),frozen:hash(frozen)}));
})().catch(e=>{console.error('Duplicate slip emulator test failed:',e.message);process.exitCode=1;});
