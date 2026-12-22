'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const code=html.match(/<script id="portalFirebaseSdkWarmup">([\s\S]*?)<\/script>/)[1];
const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
function harness(reject=()=>false){
 const events=[],timers=new Map(),warnings=[];let n=0,now=0;
 const c={console:{warn:m=>warnings.push(m)},setTimeout(fn,ms){timers.set(++n,{fn,at:now+ms});return n;},clearTimeout(id){timers.delete(id);}};
 c.window=c;c.document={createElement(){return{remove(){}};},head:{appendChild(el){events.push({src:el.src,at:now});const ms=el.src.includes('firebase-app-compat')?100:120;c.setTimeout(()=>{if(reject(el.src)){el.onerror?.();return;}if(el.src.includes('firebase-app-compat'))c.firebase={initializeApp(){throw Error('SDK warm-up must not initialize Firebase');}};else if(el.src.includes('firebase-auth-compat'))c.firebase.auth=()=>{throw Error('Auth not allowed during SDK warm-up');};else if(el.src.includes('firebase-database-compat'))c.firebase.database=()=>{throw Error('Database not allowed during SDK warm-up');};else if(el.src.includes('firebase-app-check-compat'))c.firebase.appCheck={ReCaptchaEnterpriseProvider:function(){throw Error('App Check activation not allowed during SDK warm-up');}};el.onload?.();},ms);}}};
 vm.createContext(c);vm.runInContext(code,c);
 async function advance(t){for(;;){const next=[...timers].sort((p,q)=>p[1].at-q[1].at)[0];if(!next||next[1].at>t)break;now=next[1].at;timers.delete(next[0]);next[1].fn();await tick();}now=t;await tick();}
 return {c,events,warnings,advance};
}
(async()=>{
 const h=harness();let done=false;
 const task=h.c.portalPrepareFirebaseSDKs();assert.equal(task,h.c.portalPrepareFirebaseSDKs());
 task.then(()=>done=true);assert.equal(h.events.length,1);assert.equal(h.events[0].at,0);
 await h.advance(99);assert.equal(h.events.length,1);await h.advance(100);
 assert.equal(h.events.length,4);assert(h.events.slice(1).every(e=>e.at===100));
 await h.advance(180);assert(!done);await h.advance(220);assert(done);
 assert.equal(h.events.length,4);assert.equal(h.c.portalPrepareFirebaseSDKs(),task);
 assert(!h.events.some(e=>e.src.includes('user-management')),'User-management execution must wait for main application initialization');
 const fallback=harness(url=>url.startsWith('assets/vendor/')&&url.includes('firebase-auth'));
 await fallback.advance(440);await fallback.c.portalPrepareFirebaseSDKs();
 assert(fallback.events.some(e=>e.src.startsWith('https://www.gstatic.com/')&&e.src.includes('firebase-auth')));
 const monitoring=harness(url=>url.includes('firebase-app-check-compat'));
 await monitoring.advance(600);await monitoring.c.portalPrepareFirebaseSDKs();assert.equal(monitoring.warnings.length,1);
 assert(html.indexOf('id="portalFirebaseSdkWarmup"')<html.indexOf('id="portalApplicationCode"'));
 assert(html.includes('await window.portalPrepareFirebaseSDKs();\n    injected=true;')||html.includes('await window.portalPrepareFirebaseSDKs();\n   injected=true;'));
 assert(html.indexOf('if(typeof handleLogin')<html.indexOf('await window.portalLoadUserManagement()'));
 console.log('PASS early SDK loading, single-flight, dependency order, existing CDN fallback, monitoring fallback, no early authentication/database/App Check activation, correct application execution order.');
 console.log('SIMULATION: 220ms SDK readiness delay, 180ms parser overlap: 220ms after parser before change vs 40ms after parser with early loading. Not live Login timing.');
})().catch(e=>{console.error(e);process.exitCode=1;});
