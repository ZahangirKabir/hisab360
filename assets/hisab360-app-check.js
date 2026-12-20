/* Firebase App Check: monitoring-first integration for the Hisab360 HTTPS site.
 * Public reCAPTCHA site key only. Do not add a debug/secret key to browser code.
 */
(function(global){
 'use strict';
 const siteKey='6LeZx0wuAAAAAJmMScgFmMPDOvEROe0rFxeWYGvt';
 const appChecks=new WeakMap();
 function initializeApp(config,name){
  const sdk=global.firebase,app=name===undefined?sdk.initializeApp(config):sdk.initializeApp(config,name);
  // Local/offline tests must not use production assessments.
  if(global.location?.protocol==='https:'&&global.location.hostname==='zahangirkabir.github.io'){
   try{
    const check=app.appCheck();
    check.activate(new sdk.appCheck.ReCaptchaEnterpriseProvider(siteKey),true);
    appChecks.set(app,check);
   }catch(error){
    // Monitoring rollout: retain existing authenticated access if attestation is unavailable.
    console.warn('Hisab360 App Check initialization unavailable.');
   }
  }
  return app;
 }
 const inFlight=new WeakMap(), retryAfter=new WeakMap();
 function appCheckToken(app){
  if(!appChecks.has(app)||Date.now()<(retryAfter.get(app)||0))return Promise.resolve('');
  if(inFlight.has(app))return inFlight.get(app);
  const check=appChecks.get(app);
  const task=Promise.resolve().then(()=>check.getToken(false)).then(result=>{
   if(typeof result?.token!=='string'||!result.token){retryAfter.set(app,Date.now()+60000);return '';}
   return result.token;
  },()=>{retryAfter.set(app,Date.now()+60000);return '';});
  inFlight.set(app,task);task.finally(()=>{if(inFlight.get(app)===task)inFlight.delete(app);});
  return task;
 }
 async function headers(app,base={}){
  // Do not delay login indefinitely if Google attestation is slow or unavailable.
  // Enforcement remains OFF until verified production traffic is observed.
  let timer;
  try{
   const token=await Promise.race([appCheckToken(app),new Promise(resolve=>{timer=setTimeout(()=>resolve(''),1500);})]);
   return token?{...base,'X-Firebase-AppCheck':token}:{...base};
  }finally{clearTimeout(timer);}
 }
 global.PortalAppCheck=Object.freeze({initializeApp,headers});
})(typeof window!=='undefined'?window:globalThis);
