'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const base=path.join(__dirname,'..'),code=fs.readFileSync(path.join(base,'assets/hisab360-app-check.js'),'utf8'),index=fs.readFileSync(path.join(base,'index.html'),'utf8');
async function check(){
 const events=[],apps=[];
 let fail=false,initializations=0,tokenCalls=0;
 const firebase={
  initializeApp(config,name){const check={activate(provider,refresh){events.push([name,provider.siteKey,refresh]);},async getToken(){tokenCalls++;if(fail)throw Error('unavailable');return {token:'test-token'};}};const app={name,appCheck:()=>check};apps.push(app);initializations++;return app;},
  appCheck:{ReCaptchaEnterpriseProvider:class{constructor(siteKey){this.siteKey=siteKey;}}}
 };
 const c={firebase,location:{protocol:'https:',hostname:'zahangirkabir.github.io'},console,setTimeout,clearTimeout,Date};vm.createContext(c);vm.runInContext(code,c);
 const a=c.PortalAppCheck.initializeApp({},'portal-credentials'),b=c.PortalAppCheck.initializeApp({},'portal-device-801');
 assert.equal(initializations,2);assert.equal(events.length,2);assert(events.every(e=>e[1].length===40&&e[2]===true));
 const [x,y]=await Promise.all([c.PortalAppCheck.headers(a,{'Content-Type':'application/json'}),c.PortalAppCheck.headers(a)]);
 assert.equal(x['Content-Type'],'application/json');assert.equal(x['X-Firebase-AppCheck'],'test-token');assert.equal(y['X-Firebase-AppCheck'],'test-token');assert.equal(tokenCalls,1);
 fail=true;const noToken=await c.PortalAppCheck.headers(b,{'Content-Type':'application/json'});assert.equal(noToken['Content-Type'],'application/json');assert(!Object.hasOwn(noToken,'X-Firebase-AppCheck'));
 await c.PortalAppCheck.headers(b);assert.equal(tokenCalls,2,'Failed attestation must not be repeatedly retried on REST calls');
 c.location.hostname='localhost';const local=c.PortalAppCheck.initializeApp({},'test');assert.equal(events.length,2,'Local tests must not produce production assessments');assert(!Object.hasOwn(await c.PortalAppCheck.headers(local),'X-Firebase-AppCheck'));
 assert.equal((index.match(/PortalAppCheck\.initializeApp\(firebaseConfig/g)||[]).length,5);assert.equal((index.match(/PortalAppCheck\.headers\(app\)/g)||[]).length,3);
 assert(index.includes('loginServerXHR(url.href,appCheckHeaders)'));assert(index.includes('xhr.setRequestHeader(name,value)'));
 assert(index.includes("headers:{'Content-Type':'application/json',...appCheckHeaders}"));assert(index.includes("headers:appCheckHeaders,cache:'no-store'"));
 for(const name of ['app','auth','database','app-check'])assert(fs.existsSync(path.join(base,'assets/vendor/firebase-'+name+'-compat-13.5.1.js')));
 console.log('PASS App Check initializes per production app; tokens attach to REST requests; concurrent requests coalesce; errors remain nonblocking during monitoring; local tests do not attest.');
}
check().catch(e=>{console.error(e);process.exitCode=1;});
