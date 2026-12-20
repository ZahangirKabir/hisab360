const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox']});try{
const page=await browser.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*', async route=>{const u=new URL(route.request().url());if(u.hostname!=='localhost'||u.port!=='9864')return route.abort();const rel=u.pathname.replace(/^\/hisab360\//,'')||'index.html',file=path.resolve(process.cwd(),rel);if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});const type={'.js':'application/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png','.ico':'image/x-icon'}[path.extname(file)]||'application/octet-stream';await route.fulfill({status:200,body:fs.readFileSync(file),contentType:type});});
await page.goto('http://localhost:9864/hisab360/index.html',{waitUntil:'load'});
await page.waitForFunction(()=>typeof handleLogin==='function'&&typeof window.createPortalDsoUser==='function',undefined,{timeout:15000});
const result=await page.evaluate(()=>({version:firebase.SDK_VERSION,appCheck:typeof firebase.appCheck.ReCaptchaEnterpriseProvider==='function',auth:!!firebase.auth.Auth.Persistence,database:typeof firebase.app().database().INTERNAL.forceLongPolling==='function',appNames:firebase.apps.map(a=>a.name),login:!!document.getElementById('loginBtn'),management:typeof window.createPortalDsoUser==='function'}));
console.log(JSON.stringify({result,errors}));if(result.version!=='13.5.1'||!result.appCheck||!result.auth||!result.database||!result.login||!result.management||errors.length)process.exitCode=1;
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
