const fs=require('fs'),vm=require('vm'),assert=require('assert');const html=fs.readFileSync(require('node:path').join(__dirname,'../Investment.html'),'utf8');const c={window:{},bridge:{getAllowedDsoIds:()=>['801','802']},banks:['Islami','City'],console};vm.createContext(c);vm.runInContext(html.slice(html.indexOf('window.investmentPettyReturnAmount='),html.indexOf('window.investmentSyncCalculatorReports=')),c);vm.runInContext(html.slice(html.indexOf('function selectedDateDsoTotals('),html.indexOf('function cashHeadOfficeRows(')),c);const report={date:'2026-11-14',userId:'801',emReturn:100,emReceived:80,cashReceived:20,cashDeposit:10,slips:[{requestKey:'approved',bankName:'Islami',amt:30},{requestKey:'pending',bankName:'Islami',amt:40},{requestKey:'rejected',bankName:'City',amt:50},{bankName:'City',amt:5},{bankName:'City',amt:7,status:'pending'}]};let totals=c.selectedDateDsoTotals({}, {a:{date:report.date,userId:'801',report,requests:{approved:{status:'approved'},pending:{status:'pending'},rejected:{status:'rejected'}}}},report.date);assert.equal(totals.bankDeposits.reduce((s,x)=>s+x.amount,0),132);assert.equal(totals.receive,100);assert.equal(totals.send,80);assert.equal(Object.values(totals.marketCash).reduce((s,x)=>s+x,0),10);assert.equal(c.window.investmentMATotal({opening:100,cashCalculation:{cashDepositLifting:20}}),120);assert.equal(c.window.investmentCashTotals({openingCash:100,cashDepositLifting:20}).netCash,80);assert.equal(c.window.investmentCashTotals({openingCash:100,cashDepositLifting:20}).cashInHand,100,'Lifting must leave Cash In Hand unchanged');const liftingCase={openingCash:100,cashReceivedFromBank:30,cashIssueDso:10,cashDepositLifting:20,marketCash:{total:5}};assert.equal(c.window.investmentCashTotals(liftingCase).cashInHand,120);assert.equal(c.window.investmentCashTotals(liftingCase).netCash,105);assert.equal(c.window.investmentMATotal({opening:100,cashCalculation:{transfers:{petty:10,pettySource:'MA'}}}),90);assert.equal(c.window.investmentCashTotals({openingCash:100,transfers:{petty:10,pettySource:'MA'}}).netCash,100);

// Bank Details uses submitted report slips, including pending linked slips.
const requestOnly={date:report.date,userId:'801',requests:{one:{status:'approved',slips:[{bankName:'Islami',amt:100}]}}};
assert.equal(c.selectedDateDsoTotals({}, {a:requestOnly},report.date).bankDeposits.length,0,'Unsubmitted requests are not Bank Details reports');
const copy=JSON.parse(JSON.stringify(requestOnly));
copy.report={date:report.date,userId:'801',slips:[{bankName:'Islami',amt:580000},{bankName:'City',amt:650000},{bankName:'Pubali',amt:983000}]};
assert.equal(c.selectedDateDsoTotals({}, {a:copy},report.date).bankDeposits.reduce((n,x)=>n+x.amount,0),2213000,'Calculator matches Bank Details total');
copy.report={date:report.date,userId:'801',bankName:'City',bankDeposit:'২,২১,৩০০'};
assert.equal(c.selectedDateDsoTotals({}, {a:copy},report.date).bankDeposits[0].amount,221300,'Legacy report fallback remains included even with requests');
copy.date='2026-11-13';assert.equal(c.selectedDateDsoTotals({}, {a:copy},report.date).bankDeposits.length,0,'Other dates excluded');


const input=()=>({value:'stale',dataset:{}});for(const n of ['commissionReceived','cashLifting','cashSalary','cashRoute','cashPetty','pettySource','lifting','maRefund','maOpening','cashOpening','cashBankReceived','cashIssue','marketTeam'])c[n]=input();c.pettySource.value='Cash';c.inputMoney=x=>String(x||0);c.Event=function(){};c.headOfficeRows={children:[{querySelector:()=>({value:'stale',dispatchEvent:()=>{}})}]};c.date={value:'2026-11-14'};c.withdrawalRows=[{type:'withdrawal',scope:'company',date:c.date.value,reasonAmounts:[{reason:'For lifting',amount:'10,00,000'}]},{type:'withdrawal',scope:'company',date:c.date.value,purpose:'For lifting',amount:'2,00,000'}];c.lifting.value=c.inputMoney(c.selectedDateLiftingTotal(c.withdrawalRows,c.date.value));c.refundTotal=()=>2;c.previous={closing:{}};c.bankDrafts={Islami:{opening:101,depositDso:202,fundTransfer:303,bankCharge:4},City:{opening:0}};c.maOpening.value='101';c.cashOpening.value='102';c.cashBankReceived.value='103';c.cashIssue.value='104';c.marketTeam.value='105';const start=html.indexOf(' function restoreSavedCalculator('),end=html.indexOf(' async function source',start);vm.runInContext(html.slice(start,end),c);c.restoreSavedCalculator({opening:1,lifting:8,refund:9,commissionReceived:3,cashCalculation:{openingCash:2,cashReceivedFromBank:3,cashIssueDso:4,marketCash:{total:5}},bankCalculations:{Islami:{opening:6,depositDso:7}}},false);assert.equal(c.maOpening.value,'101');assert.equal(c.cashOpening.value,'102');assert.equal(c.cashBankReceived.value,'103');assert.equal(c.bankDrafts.Islami.depositDso,202);assert.equal(c.bankDrafts.Islami.fundTransfer,303);assert.equal(c.lifting.value,'1200000');assert.equal(c.maRefund.value,'9');assert.equal(c.commissionReceived.value,'3');c.restoreSavedCalculator({},true);assert.equal(c.commissionReceived.value,'0');assert.equal(c.cashLifting.value,'0');assert.equal(c.cashPetty.value,'0');c.previous=null;c.restoreSavedCalculator({opening:500,cashCalculation:{openingCash:600},bankCalculations:{Islami:{opening:700}}},false);assert.equal(c.maOpening.value,'500');assert.equal(c.cashOpening.value,'600');assert.equal(c.bankDrafts.Islami.opening,700);let n=0;for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){new vm.Script(m[1]);n++;}console.log('Calculator checks passed: approved/pending/rejected deposits; DSO totals; MA/cash lifting; petty source; fresh source preservation; date reset; first-day opening seed; '+n+' scripts parsed.');

// Regression coverage for missing deposits and unverified calculator saves.
(()=>{
async function run(){
 const c={window:{},setTimeout,clearTimeout,Error,Promise};vm.createContext(c);
 const start=html.indexOf('window.investmentVerifiedCalculatorRead=');
 vm.runInContext(html.slice(start,html.indexOf('window.investmentReadSnapshot=',start)),c);
 const data={verified:true};assert.equal(await c.window.investmentVerifiedCalculatorRead({readInvestmentData:async()=>data},'ledgerAccounts','2026-11-15'),data);
 await assert.rejects(c.window.investmentVerifiedCalculatorRead({},'ledgerAccounts','2026-11-15'),/Server verification/);
 await assert.rejects(c.window.investmentVerifiedCalculatorRead({readInvestmentData:async()=>{throw Error('offline');}},'ledgerAccounts','2026-11-15'),/offline/);
 let timeout; c.setTimeout=fn=>{timeout=fn;return 1;};c.clearTimeout=()=>{};
 const pending=c.window.investmentVerifiedCalculatorRead({readInvestmentData:()=>new Promise(()=>{})},'ledgerAccounts','2026-11-15');timeout();await assert.rejects(pending,/timeout/);
 const formStart=html.indexOf('function balanceCalculator('),submitStart=html.indexOf(' form.onsubmit=async event=>',formStart),end=html.indexOf('   const headOfficeMovements=',submitStart);
 const handler=html.slice(submitStart,end)+"return 'verified';}catch(e){return e.message;}finally{busy=false;date.disabled=false;paint();}};";
 Object.assign(c,{busy:false,loaded:true,loading:false,dsoSyncError:false,bankSyncError:false,preview:false,owner:'admin',bridge:{getUser:()=> 'admin'},date:{value:'2026-11-15'},sourceEpoch:1,form:{isConnected:true,reportValidity:()=>true},paint:()=>{},status:{textContent:''},numeric:x=>Number(x.value)||0,banks:['Islami'],bankDrafts:{Islami:{depositDso:0}},receive:{value:0},send:{value:0},cashIssue:{value:0},marketTeam:{value:0},choice:{onchange:()=>{}},selectedDateDsoTotals:(_,value)=>value});
 c.applyDsoTotals=t=>{c.receive.value=t.receive;c.send.value=t.send;c.cashIssue.value=t.cashIssueDso;c.marketTeam.value=t.marketCash;c.bankDrafts.Islami.depositDso=t.deposit;};
 const totals={receive:0,send:0,cashIssueDso:0,marketCash:0,deposit:3696500};
 c.calculatorSourceSignature=()=>JSON.stringify({deposit:c.bankDrafts.Islami.depositDso,receive:c.receive.value,bank:c.cashBankReceived?.value||0});
 c.applyWithdrawalRows=()=>{};c.window.investmentVerifiedCalculatorRead=async()=>totals;vm.runInContext(handler,c);
 assert.match(await c.form.onsubmit({preventDefault(){}}),/আবার Submit/,'Stale zero must block saving');assert.equal(c.bankDrafts.Islami.depositDso,3696500,'Fresh deposit must replace stale zero');
 assert.equal(await c.form.onsubmit({preventDefault(){}}),'verified','Unchanged server totals pass verification');
 c.cashBankReceived={value:0};c.applyWithdrawalRows=()=>{c.cashBankReceived.value=3640000;};
 assert.match(await c.form.onsubmit({preventDefault(){}}),/আবার Submit/,'Changed bank source must block save');assert.equal(c.cashBankReceived.value,3640000);
 c.window.investmentVerifiedCalculatorRead=async()=>{throw Error('offline');};
 assert.equal(await c.form.onsubmit({preventDefault(){}}),'offline');assert.equal(c.bankDrafts.Islami.depositDso,3696500,'Offline read must retain prior amount');assert.equal(c.busy,false);assert.equal(c.date.disabled,false);
 // A stale SDK bank snapshot must be verified before replacing displayed money.
 Object.assign(c,{selectedDate:'2026-11-15',epoch:1,bankRevision:0,bankSyncError:false,cashBankReceived:{value:3640000},status:{textContent:''},stop:()=>{},failedBank:e=>{c.bankSyncError=true;c.status.textContent=e.message;}});
 c.applyWithdrawalRows=value=>{c.cashBankReceived.value=value.cash;};
 c.window.investmentVerifiedCalculatorRead=async()=>({cash:3640000});
 const watchStart=html.indexOf('  const handler=async snap=>',html.indexOf(' function watchWithdrawals(')),watchEnd=html.indexOf('  let cancel=',watchStart);
 vm.runInContext(html.slice(watchStart,watchEnd).replace('const handler=','handler='),c);
 await c.handler({val:()=>({})});assert.equal(c.cashBankReceived.value,3640000,'Empty cached bank snapshot must not clear server amount');assert.equal(c.bankSyncError,false);
 c.window.investmentVerifiedCalculatorRead=async()=>{throw Error('bank offline');};await c.handler({val:()=>({})});assert.equal(c.cashBankReceived.value,3640000);assert.equal(c.bankSyncError,true,'Unverified bank data must disable saving');
 c.window.investmentVerifiedCalculatorRead=async()=>({cash:120});await c.handler({val:()=>({})});assert.equal(c.cashBankReceived.value,120);assert.equal(c.bankSyncError,false,'Successful verification must restore saving');
 console.log('Calculator verification passed: authenticated read; missing bridge; offline; timeout; stale deposit blocks save; corrected retry; amount retained on failure.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});

})();

(async()=>{
 const timers=new Map(),callbacks={},values=[],errors=[];let seq=0,server={verified:100},reads=0;
 const context={window:{},document:{hidden:false,addEventListener(){},removeEventListener(){}},setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),console};
 context.window.addEventListener=()=>{};context.window.removeEventListener=()=>{};
 vm.createContext(context);
 const begin=html.indexOf('window.investmentWatchData='),end=html.indexOf(' // Calculator money',begin);
 vm.runInContext(html.slice(begin,end),context);
 const query={on:(event,fn)=>{callbacks.value=fn;},off(){},orderByChild(){return this;},equalTo(){return this;}};
 const connection={on:(event,fn)=>{callbacks.connection=fn;},off(){}};
 const bridge={database:{ref:path=>path==='.info/connected'?connection:query},readInvestmentData:async()=>{reads++;if(server instanceof Error)throw server;return server;}};
 const stop=context.window.investmentWatchData(bridge,'investmentEntries',snap=>values.push(snap.val()),error=>errors.push(error),'2026-11-15');
 const tick=async()=>{const entry=[...timers.entries()].at(-1);assert(entry,'Expected verification timer');timers.delete(entry[0]);await entry[1]();};
 callbacks.connection({val:()=>true});callbacks.value({val:()=>({cached:0})});assert.equal(values.length,0,'Initial SDK cache must not be published');
 await tick();assert.equal(values.at(-1).verified,100);assert.equal(reads,1);
 callbacks.value({val:()=>({verified:200})});assert.equal(values.at(-1).verified,200,'Verified live connection keeps realtime updates');
 callbacks.connection({val:()=>false});callbacks.value({val:()=>({cached:0})});assert.equal(values.at(-1).verified,200,'Disconnected cache cannot clear displayed data');
 server={verified:300};callbacks.connection({val:()=>true});await tick();assert.equal(values.at(-1).verified,300,'Reconnect verifies server first');
 callbacks.connection({val:()=>false});server=Error('offline');await tick();assert.equal(values.at(-1).verified,300);assert.equal(errors.length,1);
 stop();assert.equal(timers.size,0);console.log('Initial financial snapshot, realtime updates, reconnect verification, offline retention and cleanup checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});

(async()=>{
 const source=fs.readFileSync(require('path').join(__dirname,'../assets/hisab360-user-management-v3.js'),'utf8');
 let registryCallback,reads=0,reloads=0,reattached=0,refreshes=0,filterRefreshes=0,off=0;
 let registry={'848':{assignedAdmin:'adminSadar',enabled:true}};
 const range={value:'847'},start={value:'801'},app={database:()=>({ref:path=>{assert.equal(path,'appConfig/dsoAssignments');return {on:(event,fn)=>registryCallback=fn,off:()=>off++};}})};
 const context={window:{},SUB_ADMIN_GROUPS:{adminSadar:new Set(['801']),adminSaturia:new Set(['802'])},portalDsoRegistry:{},currentUser:'admin',portalFinancialApp:app,realtimeListenerAttached:true,refreshPortalDsoTransferOptions(){refreshes++;},populateDsoDropdown(){},populateAdminFilter(){},globalAllData:{},applyAdminFilters(){filterRefreshes++;},portalDsoIds:()=>[...new Set(['801','847',...Object.keys(context.portalDsoRegistry)])].sort((a,b)=>Number(a)-Number(b)),isGroupAdmin:id=>id==='adminSadar'||id==='adminSaturia',listenRealtimeData:()=>reattached++,refreshCurrentData:()=>{reloads++;return Promise.resolve();},readLoginREST:async(source,path)=>{assert.equal(source,app);assert.equal(path,'appConfig/dsoAssignments');reads++;return registry;},document:{getElementById:id=>id==='filterDsoEnd'?range:id==='filterDsoStart'?start:null},setTimeout,clearTimeout};
 vm.createContext(context);vm.runInContext(source,context);
 await context.window.portalEnsureDsoRegistry();assert.equal(range.value,'848');assert(context.SUB_ADMIN_GROUPS.adminSadar.has('848'));assert.equal(filterRefreshes,1);assert.equal(refreshes,1);assert.equal(reloads,0);
 registry={...registry,'850':{assignedAdmin:'adminSaturia',enabled:true}};registryCallback({val:()=>({})});await context.window.portalEnsureDsoRegistry();assert.equal(range.value,'850');assert(context.SUB_ADMIN_GROUPS.adminSaturia.has('850'));assert.equal(filterRefreshes,2);
 range.value='848';registry={...registry,'851':{assignedAdmin:'adminSadar',enabled:true}};registryCallback();await context.window.portalEnsureDsoRegistry();assert.equal(range.value,'848','Custom range must remain narrowed');
 const before=refreshes;registryCallback();await context.window.portalEnsureDsoRegistry();assert.equal(refreshes,before,'Unchanged registry must not redraw');assert.equal(reloads,0);
 context.window.portalStopDsoRegistrySync();assert.equal(off,1);assert(!context.SUB_ADMIN_GROUPS.adminSadar.has('848'));context.currentUser='adminSadar';context.window.portalStartDsoRegistrySync();await context.window.portalEnsureDsoRegistry();assert.equal(reattached,1);assert(context.SUB_ADMIN_GROUPS.adminSadar.has('851'));assert(!context.SUB_ADMIN_GROUPS.adminSadar.has('850'));
 const prev=reattached;registryCallback();await context.window.portalEnsureDsoRegistry();assert.equal(reattached,prev);assert(reads>=5);context.window.portalStopDsoRegistrySync();
 console.log('Authenticated live DSO registry: new IDs, full range expansion, custom filter preservation, group scope, no reload, unchanged data, logout cleanup passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});

(()=>{
 const path=require('path');let count=0;
 for(const directory of ['assets','scripts','setup'])for(const name of fs.readdirSync(path.join(__dirname,'..',directory)).filter(name=>/\.(js|cjs)$/.test(name))){
  if(directory==='assets'&&name==='vendor')continue;
  new vm.Script(fs.readFileSync(path.join(__dirname,'..',directory,name),'utf8'),{filename:directory+'/'+name});count++;
 }
 const source=fs.readFileSync(path.join(__dirname,'apply-data-protection.cjs'),'utf8'),start=source.indexOf('function recentProtectionBackup('),end=source.indexOf('const expectedRelease=',start),ctx={Date,Number};vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
 const now=Date.parse('2026-11-15T12:00:00Z');
 assert.equal(ctx.recentProtectionBackup({restoreVerified:true,lastFullAt:'2026-11-15T11:00:00Z'},now),true);
 for(const backup of [{restoreVerified:true},{restoreVerified:true,lastFullAt:'invalid'},{restoreVerified:true,lastFullAt:'2026-11-14T11:00:00Z'},{restoreVerified:true,lastFullAt:'2026-11-16T11:00:00Z'},{restoreVerified:false,lastFullAt:'2026-11-15T11:00:00Z'}])assert.equal(ctx.recentProtectionBackup(backup,now),false);
 console.log(count+' standalone scripts parse; missing, invalid, stale, future and unverified protection backups rejected.');
})();

(()=>{
 const context={window:{investmentLegacyBankCharge:()=>0},banks:['Islami']};vm.createContext(context);vm.runInContext(html.slice(html.indexOf('window.investmentPettyReturnAmount='),html.indexOf('window.investmentSyncCalculatorReports=')),context);
 const parts=[['const declarations=entries','function pettyDeclaration()'],['function bankChargeExpenseRows(','function reportActions('],['function pettyReportBalances(','window.investmentIncomeMonthVisible'],['function pettyBreakdownCents(','function pettyReturnForm(']];
 for(const [start,end] of parts){const a=html.indexOf(start),b=html.indexOf(end,a);assert(a>=0&&b>a);vm.runInContext(html.slice(a,b),context);}
 const entries={initial:{type:'pettyDeclaration',scope:'company',date:'2026-12-30',openingBalance:1000,receivedBalance:0}},record={type:'pettyBreakdown',scope:'company',date:'2026-12-30',breakdown:[{details:'Office',amount:600},{details:'Other',amount:400}]};
 assert.equal(context.window.investmentValidatePettyBreakdown(entries,record),true);
 assert.throws(()=>context.window.investmentValidatePettyBreakdown(entries,{...record,breakdown:[{details:'Mismatch',amount:1}]}),/Net Balance/);
 entries.breakdown=record;assert.equal(context.window.investmentPettyReportBalances(entries,'2026-12-31').net,1000);assert.equal(context.window.investmentPettyBreakdownForReport(entries,'2026-12-31').valid,true);
 assert.equal(context.window.investmentPettyBreakdownForReport(entries,'2026-12-29').valid,false);
 entries.expense={type:'petty',scope:'company',date:'2026-12-31',expenses:[{expenseType:'Other',amount:50,note:'test'}]};
 assert.equal(context.window.investmentPettyReportBalances(entries,'2026-12-31').net,950);assert.equal(context.window.investmentPettyBreakdownForReport(entries,'2026-12-31').valid,false);

 // The report accrues unclosed-month expenses separately, never counting them again.
 entries.capital={type:'capital',scope:'company',date:'2026-12-30',amount:5000};
 entries.januaryExpense={type:'petty',scope:'company',date:'2027-01-01',expenses:[{expenseType:'Other',amount:25,note:'test'}]};
 const makeNode=(tag,text='')=>({tag,text:String(text),children:[],append(...nodes){this.children.push(...nodes);}});
 Object.assign(context,{items:entries,dataReady:true,preview:false,document:{getElementById:()=>null},today:()=> '2027-01-01',node:makeNode,money:n=>String(n),monthLabel:m=>m});
 const start=html.indexOf('function renderInvestmentOverview(list,month)'),end=html.indexOf('function render(){',start);assert(start>=0&&end>start);vm.runInContext(html.slice(start,end),context);
 for(const [month,expense,total] of [['2026-12',50,5950],['2027-01',75,5925]]){
  const list=makeNode('div');context.renderInvestmentOverview(list,month);const table=list.children.find(x=>x.tag==='table'),body=table.children.find(x=>x.tag==='tbody'),foot=table.children.find(x=>x.tag==='tfoot');
  const expenseRow=body.children.find(x=>x.children[0].text.startsWith('Till Date Expense'));assert.equal(expenseRow.children[1].text,String(expense));
  assert.equal(foot.children[0].children[1].text,String(total),'Till Date Expense must not be deducted again');
 }
 // Closing one month removes only its expenses; reopening restores them.
 assert.equal(context.window.investmentPettyUnclosedTillDateExpense(entries,'2027-01-01'),75);
 entries['2026-12_pettyMonthClosing']={};assert.equal(context.window.investmentPettyUnclosedTillDateExpense(entries,'2027-01-01'),25);
 assert.equal(context.window.investmentPettyUnclosedTillDateExpense(entries,'2026-12-31'),0);
 delete entries['2026-12_pettyMonthClosing'];assert.equal(context.window.investmentPettyUnclosedTillDateExpense(entries,'2027-01-01'),75);
 entries['2026-12_pettyMonthClosing']={};assert.throws(()=>context.window.investmentValidatePettyBreakdown(entries,record),/Close/);
 console.log('Petty Cash Breakdown reconciles, prevents double counting, rejects stale/future data and respects closed months.');
})();

(()=>{
 const context={window:{}};vm.createContext(context);const start=html.indexOf('window.headOfficeReportRows='),end=html.indexOf('function headOfficeReportPage()',start);assert(start>=0&&end>start);vm.runInContext(html.slice(start,end),context);
 const entries={legacy:{type:'capital',scope:'company',date:'2026-11-01',headOfficeReceive:{amount:1000,via:'person',personName:'A'}},current:{type:'calculator',scope:'company',date:'2026-12-01',cashCalculation:{headOfficeMovements:[{direction:'received',amount:500,balanceType:'bank',bankName:'City'},{direction:'transfer',amount:200,balanceType:'cash',personName:'A'}]}},mirror:{type:'capital',scope:'company',date:'2026-12-01',headOfficeReceive:[{amount:500,via:'bank',bankName:'City'}],headOfficeTransfer:[{amount:200,via:'person',personName:'A'}]},jan:{type:'calculator',scope:'company',date:'2027-01-01',cashCalculation:{headOfficeMovements:[{direction:'transfer',amount:100,balanceType:'cash'}]}}};
 const rows=context.window.headOfficeReportRows(entries),all=context.window.headOfficeReportTotals(rows);
 assert.equal(rows.length,4,'Calculator and mirrored capital movements must not be counted twice');
 assert.equal(all.received,1500);assert.equal(all.transfer,300);assert.deepEqual(Object.keys(all).sort(),['received','transfer']);
 const filtered=context.window.headOfficeReportTotals(rows.filter(x=>x.date.startsWith('2026-12')));assert.equal(filtered.received,500);assert.equal(filtered.transfer,200);
 const reverse=context.window.headOfficeReportTotals([{direction:'transfer',amount:100},{direction:'received',amount:25}]);assert.equal(reverse.received,25);assert.equal(reverse.transfer,100);
 const makeNode=(tag,text='')=>({tag,text:String(text),children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
 const summary=makeNode('div'),list=makeNode('div'),controls={hoReportList:list,hoReportSummary:summary,hoReportMonth:{value:'2026-12'},hoReportDate:{value:''},hoReportDirection:{value:'transfer'},hoReportType:{value:''}};
 Object.assign(context,{items:entries,dataReady:true,document:{getElementById:id=>controls[id]},today:()=> '2027-01-01',node:makeNode,money:n=>String(n),monthLabel:m=>m});
 const a=html.indexOf('function renderHeadOfficeReport()'),b=html.indexOf('function report(key)',a);assert(a>=0&&b>a);vm.runInContext(html.slice(a,b),context);
 context.renderHeadOfficeReport();assert.equal(summary.children[0].children[1].text,'1500');assert.equal(summary.children[1].children[1].text,'300');assert.equal(summary.children.length,2,'Only actual received and transfer amounts are shown');
 const table=list.children.find(x=>x.tag==='table');assert.equal(table.children.find(x=>x.tag==='tbody').children.length,1);const foot=table.children.find(x=>x.tag==='tfoot');assert.equal(foot.children[0].children[3].text,'');assert.equal(foot.children[1].children[3].text,'');
 controls.hoReportMonth.value='';controls.hoReportDirection.value='';context.renderHeadOfficeReport();assert.equal(list.children.find(x=>x.tag==='table').children.find(x=>x.tag==='tbody').children.length,4);
 console.log('Head Office all-date history, legacy fallback, duplicate prevention, filtered report and two actual transaction totals checks passed.');
})();

;(async()=>{
 const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const source=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=source.indexOf('    function validateNewPortalPassword('),end=source.indexOf('    async function changeUserPasswordByAdmin(',start);
 assert(start>=0&&end>start);
 let updated=0,reauth=0,writes=0,opens=0,failWrite=false,failOpen=false,confirmed=true;
 const button={disabled:false,textContent:''},fields={passwordGate:{style:{display:'flex'}},appContainer:{style:{display:'none'}},gateOldPassword:{value:'OldPass123'},gateNewPassword:{value:'GoodPass456'},passwordGateError:{textContent:''}};
 const user={uid:'uid-test',reauthenticateWithCredential:async()=>{reauth++;},updatePassword:async()=>{updated++;},getIdToken:async force=>{assert.equal(force,true);return 'mock';}};
 const c={currentUser:'801',credentialActionEpoch:1,credentialAuth:{currentUser:user},credentialApp:{},firebase:{auth:{EmailAuthProvider:{credential:()=>({})}}},accountEmail:id=>id+'@example.invalid',saveLoginAttempts:()=>{},loginReadDeadline:fn=>fn(),writeLoginServer:async(_app,path,value)=>{assert.equal(path,'accountMeta/uid-test/forceChange');assert.equal(value,false);assert(updated>0);writes++;if(failWrite)throw Error('offline');},readLoginREST:async()=>confirmed,rememberPortalSession:async()=>{},openPortalForUser:async()=>{opens++;if(failOpen)throw Error('device failed');fields.appContainer.style.display='block';},document:{getElementById:id=>fields[id],querySelector:()=>button},loginWaitMessage:()=>'',isWrongLogin:()=>false,recordWrongLogin:()=>'',loginErrorMessage:()=>'',alert:()=>{}};
 vm.createContext(c);vm.runInContext(source.slice(start,end),c);
 await assert.rejects(c.updateOwnPassword('OldPass123','weak'),/৮/);assert.equal(updated,0);assert.equal(writes,0);
 failWrite=true;await c.changePasswordAtGate();assert.equal(updated,1);assert.equal(reauth,1);assert.equal(writes,1);assert.equal(opens,0);assert.match(fields.passwordGateError.textContent,/নতুন password সেভ হয়েছে/);assert.equal(fields.gateNewPassword.value,'');
 failWrite=false;await c.changePasswordAtGate();assert.equal(updated,1,'completion retry must not repeat password change');assert.equal(writes,2);assert.equal(opens,1);assert.equal(fields.passwordGate.style.display,'none');
 fields.appContainer.style.display='none';fields.passwordGate.style.display='flex';failWrite=true;confirmed=false;failOpen=true;
 await assert.rejects(c.updateOwnPassword('GoodPass456','OtherPass789'),e=>e.code==='portal/password-login-pending');assert.equal(updated,2);assert.equal(opens,2);assert.equal(fields.passwordGate.style.display,'flex');
 c.credentialActionEpoch++;await c.changePasswordAtGate();assert.equal(updated,2);assert.equal(opens,2);
 console.log('Forced password change: validation, acknowledged metadata, retry without repeated change, and stale-session rejection passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});

(()=>{
 const w=c.window,initial={type:'calculator',scope:'company',date:'2027-01-01',netMA:100,cashCalculation:{openingCash:200,cashInHand:200,netCash:200},bankCalculations:{City:{opening:300,net:300}},totalClosing:600};
 const cash=w.investmentApplyPettyReturn(initial,'Cash',50.25);assert.equal(cash.cashCalculation.netCash,250.25);assert.equal(w.investmentCashTotals(cash.cashCalculation).netCash,250.25);assert.equal(cash.totalClosing,650.25);assert.equal(initial.totalClosing,600);
 const bank=w.investmentApplyPettyReturn(cash,'City',100);assert.equal(bank.bankCalculations.City.net,400);assert.equal(bank.totalClosing,750.25);assert.equal(w.investmentPettyReturnTotal(bank.cashCalculation),150.25);
 const correction=w.investmentApplyPettyReturn(bank,'Cash',20);assert.equal(correction.totalClosing,720);assert.equal(w.investmentApplyPettyReturn(correction,'Cash',20).totalClosing,720);assert.throws(()=>w.investmentApplyPettyReturn(bank,'Other',1));assert.throws(()=>w.investmentApplyPettyReturn(bank,'Cash',-1));
 const context={window:{investmentLegacyBankCharge:()=>0},banks:['City']};vm.createContext(context);for(const [a,b]of [['window.investmentPettyReturnAmount=','window.investmentSyncCalculatorReports='],['const declarations=entries','function pettyDeclaration()'],['function bankChargeExpenseRows(','function reportActions('],['function pettyReportBalances(','window.investmentIncomeMonthVisible']])vm.runInContext(html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a))),context);
 const entries={opening:{type:'pettyDeclaration',scope:'company',date:'2027-01-01',openingBalance:500,receivedBalance:0},'2027-01-01_calculator':bank};const report=context.window.investmentPettyReportBalances(entries,'2027-01-01');assert.equal(report.net,349.75);assert.equal(report.expense,0);assert.equal(bank.totalClosing+report.net,1100);console.log('Petty Cash return: Cash, Bank, correction, repeat, invalid destination, no expense and investment conservation passed.');
})();

// The 47th DSO is part of the default roster, filters and all calculator totals.
(()=>{
 const app=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),ctx={portalDsoRegistry:{},currentUser:'admin',SUB_ADMIN_GROUPS:{},getSelectedAdminGroup:()=>'',isGroupAdmin:()=>false,getSelectedDsoValues:()=>[],document:{getElementById:id=>({value:id==='filterDsoStart'?'801':'847'})}};vm.createContext(ctx);
 for(const [a,b] of [['function portalDsoIds(){','function isKnownPortalDsoId('],['function getActiveDsoFilterSet()','function buildFilteredAdminData()']])vm.runInContext(app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a))),ctx);
 assert.equal(ctx.portalDsoIds().length,47);assert(ctx.portalDsoIds().includes('847'));assert(ctx.getActiveDsoFilterSet().has('847'));assert.equal(ctx.getActiveDsoFilterSet().size,47);assert.match(app,/id="filterDsoEnd" value="847"/);
 const r={date:'2027-01-02',userId:'847',emReturn:100,emReceived:200,cashReceived:300,cashReturn:400,slips:[{bankName:'City',amt:500}]};const original=c.bridge;c.bridge={getAllowedDsoIds:()=>ctx.portalDsoIds()};
 const totals=c.selectedDateDsoTotals({}, {newDso:{date:r.date,userId:r.userId,report:r}},r.date);assert.equal(totals.count,1);assert.equal(totals.receive,100);assert.equal(totals.send,200);assert.equal(totals.cashIssueDso,300);assert.equal(totals.marketCash.Unassigned,400);assert.equal(totals.bankDeposits.reduce((n,x)=>n+x.amount,0),500);
 c.bridge={getAllowedDsoIds:()=>['847'],getDsoGroups:()=>({adminSadar:['847'],adminSaturia:['847']})};const assigned=c.selectedDateDsoTotals({r},{},r.date);assert.equal(Object.values(assigned.marketCash).reduce((n,x)=>n+x,0),400);assert.equal(assigned.marketCash.Unassigned,0);
 c.bridge={};assert.equal(c.selectedDateDsoTotals({r},{},r.date).count,1);c.bridge=original;console.log('DSO 847 included in 47-ID roster, filter, B2B, cash and bank totals; assigned/unassigned cash counted once.');
})();

(()=>{
 const app=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8'),ctx={portalDsoRegistry:{'848':{assignedAdmin:'adminSadar',enabled:true},'850':{assignedAdmin:'adminSaturia',enabled:true}},currentUser:'admin',SUB_ADMIN_GROUPS:{},getSelectedAdminGroup:()=>'',isGroupAdmin:()=>false,getSelectedDsoValues:()=>[],document:{getElementById:id=>({value:id==='filterDsoStart'?'801':'850'})}};vm.createContext(ctx);
 for(const [a,b]of [['function portalDsoIds(){','function isKnownPortalDsoId('],['function getActiveDsoFilterSet()','function buildFilteredAdminData()']])vm.runInContext(app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a))),ctx);
 assert.equal(ctx.portalDsoIds().length,49);assert.equal(ctx.getActiveDsoFilterSet().size,49);assert(!ctx.getActiveDsoFilterSet().has('849'));
 const prev=c.bridge;c.bridge={getAllowedDsoIds:()=>ctx.portalDsoIds(),getDsoGroups:()=>({adminSadar:['848'],adminSaturia:['850']})};const r={date:'2027-01-02',userId:'850',emReturn:11,emReceived:22,cashReceived:33,cashReturn:44,slips:[{bankName:'City',amt:55}]};const result=c.selectedDateDsoTotals({r},{},r.date);assert.equal(result.receive,11);assert.equal(result.send,22);assert.equal(result.cashIssueDso,33);assert.equal(result.marketCash.Saturia,44);assert.equal(result.bankDeposits.reduce((s,x)=>s+x.amount,0),55);c.bridge=prev;console.log('Future DSO IDs dynamically enter filters and all financial totals; gaps are not counted.');
})();
