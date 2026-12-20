'use strict';
// Narrow, one-time site-key preparation. No financial data, billing or IAM changes.
const {accessToken}=require('./financial-backup.cjs');
const project='collection-app-479e0', domain='zahangirkabir.github.io', displayName='Hisab360 App Check';
(async()=>{
 const account=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');
 if(account.project_id!==project) throw Error('PROJECT_MISMATCH');
 const token=await accessToken(account,'https://www.googleapis.com/auth/cloud-platform');
 const auth={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 const endpoint='https://recaptchaenterprise.googleapis.com/v1/projects/'+project+'/keys';
 async function call(url,init={}){
  const res=await fetch(url,{...init,headers:auth,signal:AbortSignal.timeout(30000),redirect:'error'});
  let body={};try{body=await res.json()}catch{}
  if(!res.ok){const details=body.error?.details||[];const reason=details.find(d=>typeof d.reason==='string')?.reason||body.error?.status||'HTTP_ERROR';
   console.log('Google API result:',res.status, /^[A-Z_]+$/.test(reason)?reason:'HTTP_ERROR');throw Object.assign(Error('API_DENIED'),{reason});}
  return body;
 }
 const billing=await call('https://cloudbilling.googleapis.com/v1/projects/'+project+'/billingInfo').catch(()=>null);
 if(billing?.billingEnabled===true)throw Error('BILLING_ENABLED_STOP');
 if(billing?.billingEnabled===false) console.log('Billing disabled; no billing changes.');
 else console.log('Billing API not readable; Firebase console Spark verified separately. No billing changes.');
 let pageToken='',keys=[];
 do{const u=new URL(endpoint);u.searchParams.set('pageSize','100');if(pageToken)u.searchParams.set('pageToken',pageToken);let list;try{list=await call(u.href)}catch(error){
 if(error.reason!=='SERVICE_DISABLED'||pageToken)throw error;
 // App Check requires this specific API. Enabling it does not attach a billing account.
 const serviceURL='https://serviceusage.googleapis.com/v1/projects/351312003148/services/recaptchaenterprise.googleapis.com:enable';
 const op=await call(serviceURL,{method:'POST'});
 if(op.error)throw Error('ENABLE_FAILED');
 let current=op;
 for(let i=0;!current.done&&i<12;i++){if(!/^operations\/[A-Za-z0-9._/-]+$/.test(current.name||''))throw Error('INVALID_OPERATION');await new Promise(r=>setTimeout(r,2500));current=await call('https://serviceusage.googleapis.com/v1/'+current.name);}
 if(!current.done||current.error)throw Error('ENABLE_UNVERIFIED');
 console.log('reCAPTCHA Enterprise API enabled; billing unchanged.');
 await new Promise(r=>setTimeout(r,5000));list=await call(u.href);
 }keys.push(...(list.keys||[]));pageToken=list.nextPageToken||'';}while(pageToken);
 const suitable=k=>k.displayName===displayName&&k.webSettings?.integrationType==='SCORE'&&k.webSettings.allowedDomains?.includes(domain)&&k.webSettings.allowedDomains.length===1&&k.webSettings.allowAllDomains!==true;
 if(keys.some(k=>k.displayName===displayName&&!suitable(k)))throw Error('EXISTING_KEY_CONFIG_CONFLICT');
 let key=keys.find(suitable);
 if(!key)key=await call(endpoint,{method:'POST',body:JSON.stringify({displayName,webSettings:{allowedDomains:[domain],allowAllDomains:false,integrationType:'SCORE',allowAmpTraffic:false}})});
 if(!suitable(key))throw Error('KEY_CONFIGURATION_UNVERIFIED');
 const id=key.name?.split('/').pop();if(!/^[a-zA-Z0-9_-]{30,100}$/.test(id||''))throw Error('INVALID_PUBLIC_KEY_ID');
 console.log('Hisab360 public site key:',id);console.log('Project/domain/score-based key verified. App Check enforcement unchanged.');
})().catch(e=>{console.error('App Check preparation stopped:',/^[A-Z_]+$/.test(e.message||'')?e.message:'UNEXPECTED_ERROR');process.exitCode=1});
