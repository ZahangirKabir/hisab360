'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
function harness(html,{known=true,identity=true}={}){
 let now=0,serial=0,id='801',readyAt=Infinity,initializations=0,persistence=0,connections=0;
 const timers=new Map(),apps=[],user=identity?{uid:'mock-device',isAnonymous:true}:null;
 const ctx={WeakSet,Promise,currentUser:null,loginInProgress:false,normalizeLoginId:v=>String(v||'').trim(),
 document:{getElementById:()=>({value:id})},localStorage:{getItem:key=>known&&key==='collectionDeviceUid:801'?'mock-device':null},
 firebase:{apps},firebaseConfig:{},PortalAppCheck:{initializeApp(_cfg,name){initializations++;const app={name,auth:()=>({currentUser:user})};apps.push(app);return app;}},
 authReady:async()=>user,isPortalDeviceIdentity:u=>!!u?.isAnonymous,ensurePortalDevicePersistence:async()=>{persistence++;},
 waitLoginDatabase:async()=>{connections++;readyAt=now+600;},
 setTimeout(fn,delay){timers.set(++serial,{at:now+delay,fn});return serial;},clearTimeout:n=>timers.delete(n)};
 vm.createContext(ctx);
 vm.runInContext(html.slice(html.indexOf('const prewarmedDeviceConnections='),html.indexOf('    async function prepareLoginDevice(')),ctx);
 async function advance(t){for(;;){const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>t)break;now=next[1].at;timers.delete(next[0]);next[1].fn();for(let i=0;i<8;i++)await Promise.resolve();}now=t;for(let i=0;i<8;i++)await Promise.resolve();}
 return {ctx,advance,setId:v=>{id=v;},stats:()=>({initializations,persistence,connections,readyAt}),waitAtClick:()=>Math.max(0,readyAt-now)};
}
(async()=>{
 const h=harness(source);h.ctx.scheduleTypedDeviceWarmup();await h.advance(199);assert.equal(h.stats().connections,0);await h.advance(200);assert.equal(h.stats().connections,1);
 await h.advance(900);assert.equal(h.waitAtClick(),0);
 h.ctx.prewarmPortalDeviceIdentity();h.ctx.scheduleTypedDeviceWarmup();await h.advance(1200);assert.equal(h.stats().connections,1);
 const unknown=harness(source,{known:false});unknown.ctx.scheduleTypedDeviceWarmup();await unknown.advance(300);assert.equal(unknown.stats().initializations,0);
 const missing=harness(source,{identity:false});missing.ctx.scheduleTypedDeviceWarmup();await missing.advance(300);assert.equal(missing.stats().connections,0);assert.equal(missing.stats().persistence,0);
 const busy=harness(source);busy.ctx.scheduleTypedDeviceWarmup();busy.ctx.loginInProgress=true;await busy.advance(300);assert.equal(busy.stats().initializations,0);
 const debounce=harness(source);debounce.ctx.scheduleTypedDeviceWarmup();await debounce.advance(100);debounce.setId('802');debounce.ctx.scheduleTypedDeviceWarmup();await debounce.advance(400);assert.equal(debounce.stats().initializations,0);
 console.log('PASS typed-device warm-up is debounced, bounded, reuses known identities, and does not create new identities or read financial data.');
 if(process.env.HISAB_LOGIN_BASELINE){
  const before=harness(fs.readFileSync(process.env.HISAB_LOGIN_BASELINE,'utf8'));
  await before.advance(900);before.ctx.prewarmPortalDeviceIdentity();await before.advance(900);
  const after=harness(source);after.ctx.scheduleTypedDeviceWarmup();await after.advance(900);after.ctx.prewarmPortalDeviceIdentity();await after.advance(900);
  console.log('SIMULATED known-device transport wait at submit (600ms connection, 900ms typing pause): before '+before.waitAtClick()+'ms, after '+after.waitAtClick()+'ms. Not a production login measurement.');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
