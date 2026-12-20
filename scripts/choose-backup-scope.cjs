'use strict';
const fs=require('node:fs');
const {accessToken,requestJSON}=require('./financial-backup.cjs');
function month(value){const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit'}).formatToParts(date);return f.find(x=>x.type==='year').value+'-'+f.find(x=>x.type==='month').value;}
function choose(status={},now=Date.now(),force=false){
 const fullAt=Date.parse(status.lastFullAt||'');
 // A lastFullAt is recorded only after a full backup was uploaded and restore-tested.
 const verifiedThisMonth=Number.isFinite(fullAt)&&fullAt<=now+300000&&month(fullAt)===month(now);
 if(force)return{run:true,scope:'full-rtdb',reason:'requested-full'};
 if(verifiedThisMonth)return{run:false,scope:'full-rtdb',reason:'monthly-full-already-verified'};
 return{run:true,scope:'full-rtdb',reason:'monthly-full-due'};
}
async function main(){
 const account=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');if(account.project_id!=='collection-app-479e0')throw Error();
 const token=await accessToken(account),status=await requestJSON('https://collection-app-479e0-default-rtdb.firebaseio.com/appConfig/backupStatus.json',{headers:{Authorization:'Bearer '+token}});
 const plan=choose(status||{},Date.now(),process.env.GITHUB_EVENT_NAME==='workflow_dispatch');
 if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'should_run='+plan.run+'\n');
 if(process.env.GITHUB_ENV)fs.appendFileSync(process.env.GITHUB_ENV,'BACKUP_SCOPE='+plan.scope+'\n');
 console.log('Backup plan: '+plan.reason+'; scope='+plan.scope+'; run='+plan.run+'. No financial records changed.');
}
module.exports={choose,month};if(require.main===module)main().catch(()=>{console.error('Backup planning failed; no backup was marked successful.');process.exitCode=1;});
