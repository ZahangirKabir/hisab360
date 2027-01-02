(function(){
 const initialGroups=Object.fromEntries(Object.entries(SUB_ADMIN_GROUPS).map(([id,ids])=>[id,[...ids]]));
 let ref=null,handler=null,actor='',app=null,epoch=0,revision=0,ready=false,pending=null,retryTimer=null;
 function normalize(value){
  return Object.fromEntries(Object.entries(value&&typeof value==='object'?value:{}).filter(([id,row])=>/^\d{3,6}$/.test(id)&&Number(id)>=801&&String(Number(id))===id&&Object.hasOwn(initialGroups,row?.assignedAdmin)).sort(([a],[b])=>Number(a)-Number(b)).map(([id,row])=>[id,{assignedAdmin:row.assignedAdmin,enabled:row.enabled!==false}]));
 }
 function applyRegistry(value,notify=true){
  const previous=JSON.stringify(portalDsoRegistry),oldMax=Number(portalDsoIds().at(-1)),priorGroup=isGroupAdmin(currentUser)?[...SUB_ADMIN_GROUPS[currentUser]].sort().join('|'):'';
  portalDsoRegistry=normalize(value);
  if(previous===JSON.stringify(portalDsoRegistry))return;
  for(const [id,ids]of Object.entries(initialGroups))SUB_ADMIN_GROUPS[id]=new Set(ids);
  for(const [id,record]of Object.entries(portalDsoRegistry)){
   for(const group of Object.values(SUB_ADMIN_GROUPS))group.delete(id);
   if(record.enabled)SUB_ADMIN_GROUPS[record.assignedAdmin].add(id);
  }
  if(!notify||!currentUser)return;
  const end=document.getElementById('filterDsoEnd'),start=document.getElementById('filterDsoStart');
  // Preserve a deliberately narrowed range; expand the default full roster.
  if(end&&(!end.value||Number(end.value)===oldMax&&(!start?.value||Number(start.value)===801)))end.value=portalDsoIds().at(-1);
  try{refreshPortalDsoTransferOptions();}catch(_){}
  if(currentUser==='admin'||isGroupAdmin(currentUser)){
   try{populateDsoDropdown(globalAllData);populateAdminFilter();}catch(_){}
   if(isGroupAdmin(currentUser)&&priorGroup!==[...SUB_ADMIN_GROUPS[currentUser]].sort().join('|')){realtimeListenerAttached=false;listenRealtimeData();}
   else try{applyAdminFilters(true);}catch(_){}
  }
  try{const frame=document.getElementById('investmentFrame')?.contentWindow;frame?.dispatchEvent(new frame.Event('investment-dso-roster-changed'));}catch(_){}
 }
 function active(){return !!app&&currentUser===actor&&portalFinancialApp===app;}
 function retry(){clearTimeout(retryTimer);if(active())retryTimer=setTimeout(()=>{if(active()){attach();void refresh(true).catch(()=>{});}},10000);}
 function refresh(force=false){
  if(!active())return Promise.reject(Error('DSO তালিকা যাচাই করতে Login করুন।'));
  if(pending&&!force)return pending;
  const e=epoch,v=++revision,source=app;ready=false;
  let task;task=Promise.resolve().then(()=>readLoginREST(source,'appConfig/dsoAssignments')).then(value=>{
   if(e!==epoch||!active())throw Error('Login session পরিবর্তিত হয়েছে।');
   if(v!==revision)return pending&&pending!==task?pending:undefined;
   applyRegistry(value);ready=true;clearTimeout(retryTimer);if(!ref)retry();
  }).catch(error=>{if(e===epoch&&v===revision&&active()){ready=false;retry();}throw error;}).finally(()=>{if(pending===task)pending=null;});
  pending=task;return task;
 }
 function attach(){
  if(!active()||ref)return;
  ref=app.database().ref('appConfig/dsoAssignments');
  handler=()=>{if(active())void refresh(true).catch(()=>{});};
  const failed=()=>{if(!active())return;try{ref?.off('value',handler);}catch(_){}ref=null;handler=null;ready=false;retry();};
  try{ref.on('value',handler,failed);}catch(_){failed();}
 }
 function resume(){if(active()){attach();void refresh(true).catch(()=>{});}}
 window.portalStopDsoRegistrySync=function(){
  ++epoch;++revision;clearTimeout(retryTimer);try{ref?.off('value',handler);}catch(_){}ref=null;handler=null;app=null;actor='';ready=false;pending=null;
  window.removeEventListener?.('online',resume);applyRegistry({},false);
 };
 window.portalStartDsoRegistrySync=function(){
  if(!currentUser||!portalFinancialApp)return;
  if(active()){attach();return;}
  window.portalStopDsoRegistrySync();app=portalFinancialApp;actor=currentUser;window.addEventListener?.('online',resume);attach();void refresh().catch(()=>{});
 };
 window.portalEnsureDsoRegistry=async function(force=false){
  if(!active())window.portalStartDsoRegistrySync();
  if(!ready||force)await refresh(force);
  if(!active()||!ready)throw Error('DSO তালিকা Server থেকে যাচাই হয়নি। Refresh করুন।');
 };
 if(currentUser)window.portalStartDsoRegistrySync();
 window.changePortalNewUserRole=function(){const viewer=document.getElementById('newPortalUserRole').value==='report_viewer';document.getElementById('newUserAssignedAdminField').hidden=viewer;const input=document.getElementById('newDsoUserId');input.removeAttribute('pattern');input.inputMode=viewer?'text':'numeric';if(viewer&&/^\d+$/.test(input.value))input.value='';};
 window.createPortalDsoUser=async function(event){
  event.preventDefault();if(currentUser!=='admin')return;
  const form=document.getElementById('portalNewUserForm'),button=document.getElementById('createDsoUserButton'),status=document.getElementById('newDsoUserStatus'),help=document.getElementById('userManagementRulesHelp');
  if(button.disabled||!form.reportValidity())return;
  const role=document.getElementById('newPortalUserRole').value,viewer=role==='report_viewer',id=document.getElementById('newDsoUserId').value.trim().toLowerCase(),assignedAdmin=document.getElementById('newDsoAssignedAdmin').value,password=document.getElementById('newDsoTemporaryPassword').value,confirmPassword=document.getElementById('newDsoConfirmPassword').value,ownPassword=document.getElementById('newDsoAdminPassword').value;
  status.textContent='';help.hidden=true;
  if(viewer?!/^[a-z][a-z0-9_]{2,31}$/.test(id)||['admin',...Object.keys(SUB_ADMIN_GROUPS).map(x=>x.toLowerCase())].includes(id):!/^\d{3,6}$/.test(id)||Number(id)<801||String(Number(id))!==id){status.textContent='সঠিক User ID দিন। DSO-এর জন্য ৮০১ বা বেশি সংখ্যা; Report Viewer-এর জন্য selim-এর মতো নাম দিন।';return;}
  if(!viewer&&!Object.hasOwn(SUB_ADMIN_GROUPS,assignedAdmin)){status.textContent='Assigned Admin নির্বাচন করুন।';return;}
  if(password.length<8||password.length>128||password.trim()!==password||password!==confirmPassword){status.textContent='কমপক্ষে ৮ অক্ষরের একই password দুবার দিন; শুরু/শেষে space নয়।';return;}
  button.disabled=true;status.textContent='Admin যাচাই হচ্ছে…';
  let secondary=null,createdUser=null,saved=false;
  try{
   if(!credentialAuth.currentUser||credentialAuth.currentUser.email!==accountEmail('admin')||!portalFinancialApp?.auth().currentUser)throw Error('মূল Admin দিয়ে আবার login করুন।');
   await credentialAuth.currentUser.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(accountEmail('admin'),ownPassword));
   const financialDb=portalFinancialApp.database(),snapshot=await financialDb.ref('accountMeta').once('value'),metadata=snapshot.val()||{};
   if(currentUser!=='admin')throw Error('Admin login প্রয়োজন।');
   if(Object.values(metadata).some(row=>String(row?.userId)===id))throw Error('এই User ID আগে থেকেই আছে।');
   const assigned=Object.entries(metadata).filter(([,row])=>row?.userId===assignedAdmin&&row.enabled===true);if(!viewer&&assigned.length!==1)throw Error('Assigned Admin-এর সক্রিয় account পাওয়া যায়নি।');
   status.textContent='নতুন DSO তৈরি হচ্ছে…';
   const suffix=crypto.getRandomValues(new Uint32Array(2)).join('-');secondary=PortalAppCheck.initializeApp(firebaseConfig,'portal-create-user-'+suffix);
   await secondary.auth().setPersistence(firebase.auth.Auth.Persistence.NONE);
   const result=await secondary.auth().createUserWithEmailAndPassword(accountEmail(id),password);createdUser=result.user;
   if(currentUser!=='admin')throw Error('Admin login প্রয়োজন।');
   const assignedUid=assigned[0]?.[0],timestamp=firebase.database.ServerValue.TIMESTAMP,updates={};
   updates['accountMeta/'+createdUser.uid]={userId:id,role,enabled:true,forceChange:true,...(!viewer?{assignedAdmin}:{}),createdBy:'admin',createdAt:timestamp};
   if(!viewer){updates['accountMeta/'+assignedUid+'/allowedDso/'+id]=true;
   updates['appConfig/dsoAssignments/'+id]={assignedAdmin,enabled:true};}
   await financialDb.ref().update(updates);saved=true;
   if(!viewer&&currentUser==='admin'){++revision;try{applyRegistry({...portalDsoRegistry,[id]:{assignedAdmin,enabled:true}});}catch(_){}void refresh(true).catch(()=>{});}
   document.getElementById('newDsoTemporaryPassword').value='';document.getElementById('newDsoConfirmPassword').value='';
   status.textContent='✅ '+(viewer?'Report Viewer':'DSO')+' '+id+' তৈরি হয়েছে।'+(viewer?'':'\nAssigned Admin: '+assignedAdmin)+'\nপ্রথম login-এ password পরিবর্তন করতে হবে। নতুন device হলে Device Permission দিন।';
   document.getElementById('newDsoUserId').value=viewer?'':String(Number(id)+1);
  }catch(error){
   if(createdUser&&!saved){try{await createdUser.delete();}catch(_){status.textContent='অ্যাকাউন্টের setup অসম্পূর্ণ। একই ID আবার তৈরির আগে Admin-কে দিয়ে যাচাই করুন।\n';}}
   const denied=/permission.denied|PERMISSION_DENIED/i.test(String(error.code||'')+' '+String(error.message||''));
   if(denied){help.hidden=false;status.textContent+='Firebase Rules একবার আপডেট করুন। তারপর আবার Create User চাপুন।';}
   else if(error.code==='auth/email-already-in-use')status.textContent+='এই User ID-এর login account আগে থেকেই আছে। আগের account ব্যবহার করুন।';
   else status.textContent+=error.code?.startsWith('auth/')?loginErrorMessage(error):error.message;
  }finally{
   document.getElementById('newDsoAdminPassword').value='';button.disabled=false;
   if(secondary){try{await secondary.auth().signOut();await secondary.delete();}catch(_){}}
  }
 };
})();
