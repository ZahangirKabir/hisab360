'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:crypto.webcrypto});
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing'),{ref,get,set,update,remove}=require('firebase/database');require('../assets/hisab360-protected-writes.js');
const adapt=db=>({ref(path=''){const r=path?ref(db,path):ref(db);return {key:r.key,get:()=>get(r),once:()=>get(r),update:patch=>update(r,patch),set:value=>set(r,value),remove:()=>remove(r),child:p=>adapt(db).ref([path,p].filter(Boolean).join('/'))};}});
(async()=>{const environment=await initializeTestEnvironment({projectId:'demo-hisab360-protection',database:{host:'127.0.0.1',port:9000,rules:fs.readFileSync(process.env.RUNNER_TEMP+'/protected-rules.json','utf8')}});let count=0;const pass=name=>{count++;console.log('PASS '+name);};
 try{const expires=Date.now()+3600000,bank={type:'withdrawal',scope:'company',date:'2026-11-11',bankName:'City',amount:100,withdrawBy:'APP',reasonAmounts:[{reason:'For lifting',amount:100}]},capital={type:'capital',scope:'company',date:'2026-11-11',openingTotal:100,closingTotal:100,monthKey:'2026-11',schemaVersion:2,writeToken:'a'.repeat(32)},report={date:'2026-11-11',userId:'801',cashReceived:100,cashDeposit:100,bankDeposit:0,emReceived:0,emReturn:0,approvalStatus:'pending'};
 await environment.withSecurityRulesDisabled(async context=>set(ref(context.database()),{deviceAccess:{'test-admin':{status:'approved',userId:'admin',credentialUid:'test-credential'}},deviceSessions:{'test-admin':{active:true,expiresAt:expires}},accountMeta:{'test-credential':{enabled:true,role:'admin'}},accountSessions:{'test-credential':{deviceUid:'test-admin',expiresAt:expires}},appConfig:{ledgerSchemaVersion:1,slipUniquenessVersion:JSON.parse(fs.readFileSync(process.env.RUNNER_TEMP+'/protected-rules.json','utf8')).rules.slipUnique?1:0},ledgerAccounts:{'2026-11-11_801':{date:'2026-11-11',userId:'801',reportKey:'daily_2026-11-11_801',report,requests:{}}},investmentEntries:{'2026-11-11_company':capital},bankTrackerEntries:{existing:bank},slipImages:{['a'.repeat(64)]:{data:'data:image/png;base64,TEST'}}}));
 const db=environment.authenticatedContext('test-admin',{firebase:{sign_in_provider:'anonymous'},auth_time:Math.floor(Date.now()/1000)}).database(),protectedDB=Hisab360ProtectedWrites.create(()=>adapt(db),()=>'test-admin');
 for(const root of ['ledgerAccounts','investmentEntries','bankTrackerEntries']){await assertFails(remove(ref(db,root)));pass(root+' root deletion denied');}
 for(const [root,key]of [['ledgerAccounts','2026-11-11_801'],['investmentEntries','2026-11-11_company'],['bankTrackerEntries','existing']]){await assertFails(remove(ref(db,root+'/'+key)));pass(root+' record deletion denied');await assertFails(update(ref(db,root+'/'+key),{note:'bypass'}));pass(root+' unarchived write denied');}
 await protectedDB.ref('bankTrackerEntries/existing').transaction(current=>({...current,note:'verified'}));let saved=(await get(ref(db,'bankTrackerEntries/existing'))).val();assert.equal(saved.note,'verified');assert.equal(saved.amount,100);const history=(await get(ref(db,'financialHistory/bankTrackerEntries/'+saved._auditId))).val();assert.equal(history.changes.existing.before.amount,100);assert.equal(history.changes.existing.after.note,'verified');pass('bank edit and before/after history commit together');
 await assertFails(remove(ref(db,'financialHistory/bankTrackerEntries/'+saved._auditId)));await assertFails(update(ref(db,'financialHistory/bankTrackerEntries/'+saved._auditId),{actor:'changed'}));pass('committed history cannot be edited or deleted');
 await Promise.all([protectedDB.ref('bankTrackerEntries/existing').transaction(current=>({...current,auditA:true})),protectedDB.ref('bankTrackerEntries/existing').transaction(current=>({...current,auditB:true}))]);saved=(await get(ref(db,'bankTrackerEntries/existing'))).val();assert(saved.auditA&&saved.auditB);assert.equal((await get(ref(db,'financialRevisions/bankTrackerEntries/version'))).val(),3);pass('concurrent saves preserve both edits with revision retry');
 await protectedDB.ref('investmentEntries').transaction(current=>({...current,'2026-11-11_company':{...current['2026-11-11_company'],note:'capital checked'}}));pass('atomic multi-record-capable investment save works');
 await protectedDB.ref('ledgerAccounts/2026-11-11_801').transaction(current=>({...current,report:{...current.report,note:'daily checked'}}));pass('daily ledger edit works with immutable history');
 await assert.rejects(protectedDB.ref('bankTrackerEntries').transaction(current=>{delete current.existing;return current;}),/বন্ধ/);assert((await get(ref(db,'bankTrackerEntries/existing'))).exists());pass('client root transaction cannot drop existing record');
 await assertFails(set(ref(db,'financialRevisions/bankTrackerEntries'),{version:99,auditId:'missing'}));pass('revision cannot advance without matching archive');
 await assertFails(remove(ref(db,'slipImages/'+'a'.repeat(64))));await assertFails(update(ref(db,'slipImages/'+'a'.repeat(64)),{data:'replacement'}));pass('saved source slip images cannot be removed or replaced');
 await environment.withSecurityRulesDisabled(async context=>update(ref(context.database()),{'deviceAccess/test-dso':{status:'approved',userId:'801',credentialUid:'test-dso-credential'},'deviceSessions/test-dso':{active:true,expiresAt:expires},'accountMeta/test-dso-credential':{enabled:true,role:'dso'},'accountSessions/test-dso-credential':{deviceUid:'test-dso',expiresAt:expires}}));
 const dsoDB=environment.authenticatedContext('test-dso',{firebase:{sign_in_provider:'anonymous'},auth_time:Math.floor(Date.now()/1000)}).database(),dsoProtected=Hisab360ProtectedWrites.create(()=>adapt(dsoDB),()=>'test-dso');
 await dsoProtected.ref('ledgerAccounts/2026-11-11_801').transaction(current=>({...current,report:{...current.report,note:'DSO checked'}}));pass('approved DSO can update own daily account with history');
 await assertFails(get(ref(dsoDB,'financialHistory')));await assertFails(get(ref(dsoDB,'ledgerAccounts/2026-11-11_802')));pass('DSO cannot read all history or another DSO account');
 require('../ledger.js');
 const adminLedger=globalThis.PortalLedger.create(protectedDB);
 const adminSlip={bankName:'City Bank',accountNumber:'1504397777001',accountName:'M/S. Mostafa',transactionId:'ADMINREF123456',depositDate:'2026-11-11',amt:10,img:'rtdb:'+'a'.repeat(64)};
 await adminLedger.database.ref('bankSlipRequests/801_2026-11-11_adminupload').transaction(current=>current===null?{userId:'801',date:'2026-11-11',status:'pending',submittedBy:'admin',submittedVia:'admin',slips:[adminSlip]}:undefined);
 let adminAccount=(await get(ref(db,'ledgerAccounts/2026-11-11_801'))).val();
 assert.equal(adminAccount.requests['801_2026-11-11_adminupload'].submittedBy,'admin');assert.equal(adminAccount.report.bankDeposit,10);assert.equal(adminAccount.requests['801_2026-11-11_adminupload'].status,'pending');pass('Admin uploads a pending slip for a selected DSO and historical date with audit history');
 await adminLedger.database.ref('collections/daily_2026-11-11_801').transaction(current=>({...current,cashDeposit:90,notes:{n50:0,n100:0,n200:0,n500:0,n1000:0},adminEditHistory:[{by:'admin',at:Date.now(),changes:['full report edited']}]}));
 adminAccount=(await get(ref(db,'ledgerAccounts/2026-11-11_801'))).val();assert.equal(adminAccount.report.cashDeposit,90);assert.equal(adminAccount.report.bankDeposit,10);assert.equal(adminAccount.requests['801_2026-11-11_adminupload'].slips[0].img,adminSlip.img);pass('Admin report correction preserves the uploaded request and immutable image');
 const ledger=globalThis.PortalLedger.create(dsoProtected,{scope:()=>['801']});
 const newReport={...report,date:'2026-11-12'};await ledger.database.ref('collections/daily_2026-11-12_801').transaction(current=>current===null?newReport:undefined);assert((await get(ref(dsoDB,'ledgerAccounts/2026-11-12_801/report'))).exists());pass('new DSO daily report submits through the canonical protected ledger');
 const slip={bankName:'City Bank',transactionId:'REF123456',depositDate:'2026-11-12',amt:10,img:'rtdb:'+'b'.repeat(64)};await ledger.database.ref('bankSlipRequests/801_2026-11-12_first').transaction(current=>current===null?{userId:'801',date:'2026-11-12',status:'pending',slips:[slip]}:undefined);pass('new DSO slip request is atomically archived');
 await assert.rejects(ledger.database.ref('bankSlipRequests/801_2026-11-12_duplicate').transaction(()=>({userId:'801',date:'2026-11-12',status:'pending',slips:[slip]})),/আগে জমা/);pass('duplicate slip rejection survives protected writer integration');
 await protectedDB.ref('bankTrackerEntries/new_entry').transaction(current=>current===null?{...bank,note:'new entry'}:undefined);pass('new Bank entry saves with history');
 await protectedDB.ref('investmentEntries/2026-11-12_company').transaction(current=>current===null?{...capital,date:'2026-11-12'}:undefined);pass('new Working Capital record saves with history');
 // Isolated login test: exercise identical root multipath writes under the deployed Rules.
 const authCred='login-test-credential',authDevice='login-test-device',blockedDevice='login-test-blocked',otherCred='login-test-other';
 const sessionExpiry=Date.now()+3600000;
 await environment.withSecurityRulesDisabled(async c=>update(ref(c.database()),{
  ['accountMeta/'+authCred]:{enabled:true,role:'dso',userId:'801'},
  ['accountMeta/'+otherCred]:{enabled:true,role:'dso',userId:'802'},
  ['deviceAccess/'+authDevice]:{status:'approved',userId:'801',credentialUid:authCred},
  ['deviceAccess/'+blockedDevice]:{status:'blocked',userId:'801',credentialUid:authCred}
 }));
 const credentialDb=environment.authenticatedContext(authCred,{firebase:{sign_in_provider:'password'}}).database();
 const sessionPatch=device=>({['deviceSessions/'+device]:{active:true,credentialUid:authCred,expiresAt:sessionExpiry},['accountSessions/'+authCred]:{deviceUid:device,credentialUid:authCred,userId:'801',expiresAt:sessionExpiry,updatedAt:{'.sv':'timestamp'}}});
 const {createMockUserToken}=require('@firebase/util');
 const mockToken=createMockUserToken({sub:authCred,user_id:authCred,firebase:{sign_in_provider:'password'}},'demo-hisab360-protection');
 const sessionUrl=new URL('http://127.0.0.1:9000/.json');sessionUrl.searchParams.set('ns','demo-hisab360-protection');sessionUrl.searchParams.set('auth',mockToken);
 const rest=await fetch(sessionUrl,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(sessionPatch(authDevice))});
 assert.equal(rest.status,200,'REST multipath session write must be allowed');
 const rejectedRest=await fetch(sessionUrl,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(sessionPatch(blockedDevice))});
 assert([401,403].includes(rejectedRest.status),'REST must reject blocked device');
 await environment.withSecurityRulesDisabled(async c=>{const d=c.database();assert.equal((await get(ref(d,'deviceSessions/'+authDevice))).val().active,true);assert.equal((await get(ref(d,'accountSessions/'+authCred))).val().deviceUid,authDevice);});
 pass('credential writes both approved device and account session atomically');
 await assertFails(update(ref(credentialDb),sessionPatch(blockedDevice)));
 await environment.withSecurityRulesDisabled(async c=>{const d=c.database();assert.equal((await get(ref(d,'deviceSessions/'+blockedDevice))).exists(),false);assert.equal((await get(ref(d,'accountSessions/'+authCred))).val().deviceUid,authDevice);});
 pass('blocked-device multipath write rejected in full; previous session stays intact');
 const other=environment.authenticatedContext(otherCred,{firebase:{sign_in_provider:'password'}}).database();
 await assertFails(update(ref(other),sessionPatch(authDevice)));pass('different credential cannot claim another account or device');
 await assertFails(update(ref(credentialDb),{...sessionPatch(authDevice),['ledgerAccounts/2026-11-11_801/report/cashDeposit']:999}));pass('root session patch grants no financial-data write');
 const anonymous=environment.unauthenticatedContext().database();await assertFails(get(ref(anonymous,'financialHistory')));await assertFails(get(ref(anonymous,'bankTrackerEntries')));pass('public access remains denied');
 // Verify role and device boundaries in the copied live Rules with synthetic data only.
 const roleFixtures=[
  ['role-sadar','adminSadar','group_admin','approved',true,expires],
  ['role-blocked','801','dso','blocked',true,expires],
  ['role-disabled','801','dso','approved',false,expires],
  ['role-expired','801','dso','approved',true,Date.now()-10000]
 ];
 await environment.withSecurityRulesDisabled(async c=>{
  const patch={};
  patch['ledgerAccounts/2026-11-11_805']={date:'2026-11-11',userId:'805',report:{...report,userId:'805'},requests:{}};
  for(const [uid,userId,role,status,enabled,expiry] of roleFixtures){
   const cred=uid+'-cred';patch['deviceAccess/'+uid]={status,userId,credentialUid:cred};
   patch['deviceSessions/'+uid]={active:true,expiresAt:expiry};
   patch['accountMeta/'+cred]={enabled,role,userId};
   patch['accountSessions/'+cred]={deviceUid:uid,expiresAt:expiry};
  }await update(ref(c.database()),patch);
 });
 const roleDb=uid=>environment.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'},auth_time:Math.floor(Date.now()/1000)}).database();
 const sadar=roleDb('role-sadar');
 assert((await get(ref(sadar,'ledgerAccounts/2026-11-11_801'))).exists());
 await assertFails(get(ref(sadar,'ledgerAccounts/2026-11-11_805')));
 await assertFails(get(ref(sadar,'ledgerAccounts')));
 pass('group admin reads only assigned DSO records; cross-group and unscoped reads denied');
 for(const [uid,label] of [['role-blocked','blocked device'],['role-disabled','disabled account'],['role-expired','expired session']]){
  const denied=roleDb(uid);
  await assertFails(get(ref(denied,'ledgerAccounts/2026-11-11_801')));
  await assertFails(update(ref(denied,'ledgerAccounts/2026-11-11_801/report'),{note:'must reject'}));
  pass(label+' financial reads and writes denied');
 }
 
 fs.writeFileSync(process.env.RUNNER_TEMP+'/protection-test-result.json',JSON.stringify({passed:count,rulesFingerprint:fs.readFileSync(process.env.RUNNER_TEMP+'/rules-fingerprint.txt','utf8'),candidateRulesHash:crypto.createHash('sha256').update(JSON.stringify(JSON.parse(fs.readFileSync(process.env.RUNNER_TEMP+'/protected-rules.json','utf8')))).digest('hex'),productionChanged:false},null,2));
 }finally{await environment.cleanup();}
})().catch(error=>{console.error('Protection regression test failed:',error.stack||error.message);process.exitCode=1;});
