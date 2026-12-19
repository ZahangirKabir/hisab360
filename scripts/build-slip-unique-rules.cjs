'use strict';
const clone=x=>JSON.parse(JSON.stringify(x));
function and(old,expr){return old&&old!==true?'('+old+') && ('+expr+')':expr;}
function build(source,phase){
 if(!['freeze','enforce'].includes(phase))throw Error('Invalid phase');
 const result=clone(source),r=result.rules,ledger=r?.ledgerAccounts?.$key,requests=ledger?.requests?.$request;
 if(!requests||!ledger['.write']||r['.write']!==false||r.slipUnique)throw Error('Unexpected live financial Rules; no changes made');
 const same="data.exists() && newData.child('transactionId').val() == data.child('transactionId').val() && newData.child('bankName').val() == data.child('bankName').val() && newData.child('img').val() == data.child('img').val()";
 requests['.validate']=and(requests['.validate'],phase==='freeze'?"data.exists()":"data.exists() || newData.child('slips').hasChildren()");
 const slip=(((requests.slips??={})['$i'])??={});
 if(phase==='freeze'){slip['.validate']=and(slip['.validate'],same);return result;}
 const root='newData.parent().parent().parent().parent().parent().parent()';
 const claim=(kind,key)=>root+".child('slipUnique/"+kind+"')."+key;
 const pathTxn=claim("txn","child(newData.child('bankName').val()).child(newData.child('transactionId').val())");
 // RTDB Rules String.replace is not supported. Use the entire rtdb: image reference as the image key.
 const imagePath=claim("image","child(newData.child('img').val())");
 const bind=x=>"("+x+".child('account').val() == $key && "+x+".child('request').val() == $request && "+x+".child('index').val() == $i)";
 const format="newData.child('transactionId').isString() && newData.child('transactionId').val().matches(/^[A-Z0-9]{6,40}$/) && newData.child('transactionId').val().matches(/.*[0-9].*/) && newData.child('bankName').isString() && newData.child('bankName').val().matches(/^[A-Za-z0-9 ]{2,50}$/) && newData.child('img').isString() && newData.child('img').val().matches(/^rtdb:[a-f0-9]{64}$/)";
 slip['.validate']=and(slip['.validate'],"("+same+") || (!data.exists() && "+format+" && "+bind(pathTxn)+" && "+bind(imagePath)+")");
 function claimRule(kind,parents){
  const future='newData'+'.parent()'.repeat(parents);
  const path=".child('ledgerAccounts').child(newData.child('account').val()).child('requests').child(newData.child('request').val()).child('slips').child(newData.child('index').val())";
  const old='root'+path, next=future+path;
  const auth="auth != null && root.child('deviceAccess').child(auth.uid).child('status').val() == 'approved' && root.child('deviceSessions').child(auth.uid).child('active').val() == true && root.child('deviceSessions').child(auth.uid).child('expiresAt').val() > now && root.child('accountMeta').child(root.child('deviceAccess').child(auth.uid).child('credentialUid').val()).child('enabled').val() == true";
  const keyCheck=kind==='txn'?"$bank.matches(/^[A-Za-z0-9 ]{2,50}$/) && $txn.matches(/^[A-Z0-9]{6,40}$/) && "+next+".child('bankName').val() == $bank && "+next+".child('transactionId').val() == $txn":"$image.matches(/^rtdb:[a-f0-9]{64}$/) && "+next+".child('img').val() == $image";
  return {'.write':auth+" && !data.exists() && newData.exists() && newData.child('account').isString() && newData.child('request').isString() && newData.child('index').isString() && newData.child('index').val().matches(/^[0-9]+$/) && !"+old+".exists() && "+next+".exists() && ("+keyCheck+")",'.validate':"newData.hasChildren(['account','request','index'])"};
 }
 r.slipUnique={'.read':false,'.write':false,txn:{$bank:{$txn:claimRule('txn',4)}},image:{$image:claimRule('image',3)}};
 return result;
}
module.exports={build};
