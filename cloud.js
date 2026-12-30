import { firebaseConfig } from './firebase-config.js?v=3';
import { clone, diff, mergeChanges } from './sync-core.js?v=3';

const $ = id => document.getElementById(id);
const bridge = window.plannerBridge;
const sdkBase='https://www.gstatic.com/firebasejs/13.5.1/';
let auth, db, authSDK, dbSDK, session=null, generation=0, signupName='', mode='signin';
let authBusy=false, accountBusy=false, authReady=false;
let authWatcher, authUser=null;
const syncLabels={
  loading:'Connecting…', ready:'Cloud connected', saving:'Syncing…',
  pending:'Not synced — retry', offline:'Offline — unsaved', error:'Sync failed'
};

function showGate(visible){
  $('authHeader').hidden=!visible;
  $('authMain').hidden=!visible;
  $('plannerShell').hidden=visible;
}
function message(text='',error=false){
  $('authMessage').textContent=text;
  $('authMessage').classList.toggle('error',error);
}
function feedback(text='',error=false){
  $('accountFeedback').textContent=text;
  $('accountFeedback').classList.toggle('error',error);
}
function showAuthForm(visible){$('authForm').hidden=!visible}
function showRetry(visible){$('authRetry').hidden=!visible}
function status(s,kind,detail=''){
  if(session!==s)return;
  s.status=kind;
  $('cloudStatus').textContent=syncLabels[kind]||kind;
  $('cloudStatus').title=detail||syncLabels[kind]||kind;
  $('accountSyncStatus').textContent=detail||syncLabels[kind]||kind;
}
function setMode(next){
  mode=next;
  const register=next==='signup';
  $('authTitle').textContent=register?'Create your account':'Welcome back';
  $('authSubtitle').textContent=register?'Your planner follows you from device to device.':'Sign in to access your planner on every device.';
  $('signupNameField').hidden=!register;$('signupName').required=register;
  $('signupConfirmField').hidden=!register;$('signupConfirm').required=register;
  $('authPassword').autocomplete=register?'new-password':'current-password';
  $('authPassword').minLength=register?8:0;
  $('authSubmit').textContent=register?'Create account':'Sign in';
  $('authToggle').textContent=register?'Already have an account? Sign in':'Create an account';
  $('resetPassword').hidden=register;
  $('authPassword').value='';$('signupConfirm').value='';message();
}
function authError(error){
  const code=error?.code||'';
  const errors={
    'auth/invalid-credential':'Email or password is incorrect.',
    'auth/wrong-password':'Your current password is incorrect.',
    'auth/user-not-found':'Email or password is incorrect.',
    'auth/invalid-email':'Enter a valid email address.',
    'auth/email-already-in-use':'An account already uses this email. Sign in or reset your password.',
    'auth/weak-password':'Choose a stronger password that meets the project password policy.',
    'auth/password-does-not-meet-requirements':'Your password does not meet the Firebase password policy.',
    'auth/network-request-failed':'Could not connect. Check your internet connection and retry.',
    'auth/too-many-requests':'Too many attempts. Please try again later.',
    'auth/operation-not-allowed':'Email/password authentication is not enabled in Firebase.',
    'auth/unauthorized-domain':'Add this website domain in Firebase Authentication settings.',
    'auth/invalid-api-key':'Check the Firebase web configuration.',
    'auth/requires-recent-login':'Sign in again before changing your password.'
  };
  return errors[code]||'The request failed. Check your connection and Firebase settings, then try again.';
}
function syncError(error){
  const code=error?.code||'';
  if(code==='permission-denied')return 'Firestore denied access. Confirm that the private planner security rules have been published.';
  if(code==='unavailable'||!navigator.onLine)return 'Cloud sync is unavailable. Keep this tab open and try again. Export a backup before closing.';
  if(error?.message==='PLANNER_TOO_LARGE')return 'This planner exceeds the supported cloud document size. Export a backup and remove old entries before syncing.';
  return 'Cloud sync was not completed. Keep this tab open, retry, or export a backup.';
}
function validateDoc(raw){
  if(!raw||!Number.isInteger(raw.revision)||raw.revision<0)throw Error('Invalid cloud planner.');
  return {revision:raw.revision,data:bridge.normalize(raw.data)};
}
function isCurrent(s){return !!s&&session===s&&auth?.currentUser?.uid===s.uid}
function safeToRender(){
  const a=document.activeElement;
  return !$('dialog').open&&!$('accountDialog').open&&!(a&&a.closest('#plannerShell')&&a.matches('input,select,textarea,[contenteditable="true"]'));
}
function renderLatest(s,force=false){
  if(!isCurrent(s)||!s.latest||(!force&&!safeToRender()))return;
  const desired=mergeChanges(s.latest.data,s.pending);
  // Avoid replacing a focused input or making an unnecessary render.
  if(force||diff(bridge.snapshot(),desired)){
    bridge.replace(desired);
    s.lastView=bridge.snapshot();
  }
}
function accept(s,newer){
  if(!isCurrent(s))return;
  if(!s.latest||newer.revision>=s.latest.revision)s.latest=newer;
  if(!s.busy&&!s.pending.length){
    status(s,'ready');renderLatest(s);
  }
}
function scheduleFlush(s,delay=300){
  if(!isCurrent(s))return;
  clearTimeout(s.timer);
  s.timer=setTimeout(()=>void flush(s),delay);
}
function enqueue(s,next){
  if(!isCurrent(s))return;
  const change=diff(s.lastView,next);
  s.lastView=clone(next);
  if(!change)return;
  s.pending.push(change);
  status(s,navigator.onLine?'saving':'offline',navigator.onLine?'Saving changes to your account…':'Changes are not synced yet. Keep this page open or export a backup.');
  scheduleFlush(s,450);
}
async function flush(s){
  if(!isCurrent(s))return false;
  if(s.busy)return s.busy;
  if(!s.pending.length)return true;
  if(!navigator.onLine){status(s,'offline','Offline. Changes are only in this open tab; export a backup before closing.');return false}
  const count=s.pending.length, changes=s.pending.slice(0,count);
  status(s,'saving','Saving changes to your account…');
  s.busy=(async()=>{
    try{
      const result=await dbSDK.runTransaction(db,async tx=>{
        const snap=await tx.get(s.ref);
        if(!snap.exists())throw Error('Cloud planner missing.');
        const latest=validateDoc(snap.data());
        const data=mergeChanges(latest.data,changes);
        // Leave room for Firestore field overhead and metadata beneath the 1 MiB limit.
        if(new TextEncoder().encode(JSON.stringify(data)).length>850000)throw Error('PLANNER_TOO_LARGE');
        const revision=latest.revision+1;
        tx.set(s.ref,{data,revision,updatedAt:dbSDK.serverTimestamp()});
        return {data,revision};
      });
      if(!isCurrent(s))return false;
      s.pending.splice(0,count);
      if(!s.latest||result.revision>=s.latest.revision)s.latest=result;
      return true;
    }catch(e){
      if(isCurrent(s))status(s,navigator.onLine?'pending':'offline',syncError(e));
      return false;
    }
  })();
  const ok=await s.busy;
  s.busy=null;
  if(isCurrent(s)&&ok){
    if(s.pending.length){status(s,'saving');scheduleFlush(s,50)}
    else{status(s,'ready');renderLatest(s)}
  }
  return ok;
}
function stopSession(){
  if(session){clearTimeout(session.timer);session.unsubscribe?.();session=null}
  bridge.disconnect();
  if($('accountDialog').open)$('accountDialog').close();
  $('passwordForm').reset();
  $('accountEmail').textContent='';
  $('accountUsername').value='';
  $('authPassword').value='';$('signupConfirm').value='';
}
async function loadAccount(user){
  const turn=++generation, previousUser=authUser;
  stopSession();
  authUser=user;
  if(!user&&previousUser){$('authEmail').value='';$('signupName').value=''}
  showGate(true);showRetry(false);showAuthForm(false);
  if(!user){setMode('signin');showAuthForm(authReady);return}
  $('authTitle').textContent='Opening your planner';
  $('authSubtitle').textContent='Loading your private cloud data.';
  message('Connecting securely…');
  const ref=dbSDK.doc(db,'plannerAccounts',user.uid);
  const s={uid:user.uid,ref,latest:null,pending:[],lastView:null,busy:null,timer:null,unsubscribe:null,status:'loading'};
  session=s;
  try{
    const initial=await dbSDK.runTransaction(db,async tx=>{
      const snapshot=await tx.get(ref);
      if(snapshot.exists())return validateDoc(snapshot.data());
      const data=bridge.defaults();
      data.name=(signupName||user.displayName||user.email?.split('@')[0]||'Alisia').slice(0,60);
      tx.set(ref,{data,revision:0,updatedAt:dbSDK.serverTimestamp()});
      return {data,revision:0};
    });
    if(turn!==generation||!isCurrent(s))return;
    signupName='';
    s.latest=initial;
    bridge.connect(next=>enqueue(s,next));
    bridge.replace(initial.data);
    s.lastView=bridge.snapshot();
    showGate(false);message();status(s,'ready');
    s.unsubscribe=dbSDK.onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      if(!isCurrent(s)||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      if(!snap.exists()){status(s,'error','Cloud planner is missing; contact the project owner.');return}
      try{accept(s,validateDoc(snap.data()))}catch(e){status(s,'error','Cloud data could not be read safely.')}
    },e=>{status(s,'error',syncError(e))});
  }catch(e){
    if(turn!==generation||!isCurrent(s))return;
    message(syncError(e),true);showRetry(true);
    $('authTitle').textContent='Could not open planner';
  }
}
async function setAuthBusy(on){
  authBusy=on;
  $('authSubmit').disabled=on;$('authToggle').disabled=on;$('resetPassword').disabled=on;
}
$('authToggle').onclick=()=>setMode(mode==='signin'?'signup':'signin');
$('showAuthPassword').onchange=e=>{
  const type=e.target.checked?'text':'password';
  $('authPassword').type=type;$('signupConfirm').type=type;
};
$('authForm').onsubmit=async e=>{
  e.preventDefault();if(!authReady||authBusy)return;
  const email=$('authEmail').value.trim(),password=$('authPassword').value;
  const creating=mode==='signup',name=$('signupName').value.trim();
  if(creating&&(!name||name.length>60)){message('Enter a username of 1–60 characters.',true);return}
  if(creating&&(password.length<8||password!==$('signupConfirm').value)){message('Choose at least 8 characters and enter the same password twice.',true);return}
  message(creating?'Creating your account…':'Signing in…');
  await setAuthBusy(true);
  try{
    if(creating){signupName=name;await authSDK.createUserWithEmailAndPassword(auth,email,password)}
    else{signupName='';await authSDK.signInWithEmailAndPassword(auth,email,password)}
    $('authPassword').value='';$('signupConfirm').value='';
  }catch(e){signupName='';message(authError(e),true)}
  finally{await setAuthBusy(false)}
};
$('resetPassword').onclick=async()=>{
  if(!authReady||authBusy)return;
  const input=$('authEmail');
  if(!input.value||!input.checkValidity()){message('Enter your email address first.',true);input.focus();return}
  await setAuthBusy(true);
  try{
    await authSDK.sendPasswordResetEmail(auth,input.value.trim());
    message('If an account uses that email, check your inbox for password-reset instructions.');
  }catch(e){message(e?.code==='auth/user-not-found'?'If an account uses that email, check your inbox for password-reset instructions.':authError(e),e?.code!=='auth/user-not-found')}
  finally{await setAuthBusy(false)}
};
$('retryLoad').onclick=()=>{if(auth?.currentUser)void loadAccount(auth.currentUser)};
$('gateSignOut').onclick=async()=>{try{await authSDK.signOut(auth)}catch(e){message(authError(e),true)}};
window.openPlannerAccount=()=>{
  const s=session;if(!isCurrent(s))return;
  $('accountEmail').textContent='Signed in as '+(auth.currentUser.email||'');
  $('accountUsername').value=bridge.snapshot().name||'';
  $('passwordForm').reset();
  for(const id of ['currentPassword','newPassword','confirmPassword'])$(id).type='password';
  $('legacyImport').hidden=!bridge.legacy();
  feedback();
  $('accountDialog').showModal();
};
$('accountClose').onclick=()=>$('accountDialog').close();
$('accountDialog').addEventListener('close',()=>{
  $('passwordForm').reset();
  for(const id of ['currentPassword','newPassword','confirmPassword'])$(id).type='password';
  feedback();if(session)renderLatest(session);
});
$('usernameForm').onsubmit=async e=>{
  e.preventDefault();const s=session;
  if(!isCurrent(s)||accountBusy)return;
  const name=$('accountUsername').value.trim();
  if(!name||name.length>60){feedback('Enter a username of 1–60 characters.',true);return}
  bridge.setUsername(name);
  const ok=await flush(s);
  if(isCurrent(s)&&$('accountDialog').open)feedback(ok&&!s.pending.length?'Username saved.':'Username changed locally; cloud sync is still pending.',!ok);
};
$('showAccountPasswords').onchange=e=>{
  for(const id of ['currentPassword','newPassword','confirmPassword'])$(id).type=e.target.checked?'text':'password';
};
$('passwordForm').onsubmit=async e=>{
  e.preventDefault();const user=auth?.currentUser;
  if(!user||!session||accountBusy)return;
  const current=$('currentPassword').value,next=$('newPassword').value,confirmation=$('confirmPassword').value;
  if(next.length<8||next!==confirmation){feedback('Enter a new password of at least 8 characters and confirm it.',true);return}
  accountBusy=true;$('changePassword').disabled=true;feedback('Updating your password securely…');
  try{
    const credential=authSDK.EmailAuthProvider.credential(user.email,current);
    await authSDK.reauthenticateWithCredential(user,credential);
    await authSDK.updatePassword(user,next);
    $('passwordForm').reset();
    for(const id of ['currentPassword','newPassword','confirmPassword'])$(id).type='password';
    feedback('Password changed. Use your new password on other devices.');
  }catch(e){feedback(e?.code==='auth/invalid-credential'?'The current password is incorrect.':authError(e),true)}
  finally{accountBusy=false;$('changePassword').disabled=false}
};
$('backupExport').onclick=()=>bridge.exportBackup();
$('backupImport').onclick=()=>bridge.importBackup();
$('legacyImport').onclick=()=>{
  if(!session||!bridge.legacy())return;
  if(confirm('Replace this cloud planner with the previous planner data from this browser? Only import this if the old data belongs to you. Export a backup of your cloud planner first if needed.')){
    if(bridge.importPrevious())feedback('Previous browser data imported. Syncing now…');
  }
};
$('retrySync').onclick=async()=>{
  const s=session;if(!isCurrent(s))return;
  const ok=await flush(s);feedback(ok&&!s.pending.length?'Cloud data saved.':'Sync pending. Keep the tab open or export a backup.',!ok);
};
$('signOutButton').onclick=async()=>{
  const s=session;if(!isCurrent(s)||accountBusy)return;
  $('signOutButton').disabled=true;
  try{
    clearTimeout(s.timer);
    if(s.pending.length||s.busy)await flush(s);
    if(s.pending.length){feedback('Some changes have not synced. Retry or export a backup before signing out.',true);return}
    await authSDK.signOut(auth);
  }catch(e){feedback(authError(e),true)}
  finally{$('signOutButton').disabled=false}
};
document.addEventListener('focusout',()=>setTimeout(()=>{if(session)renderLatest(session)},0));
$('dialog').addEventListener('close',()=>{if(session)renderLatest(session)});
window.addEventListener('online',async()=>{
  const s=session;if(!isCurrent(s))return;
  if(s.pending.length){scheduleFlush(s,0);return}
  try{const snap=await dbSDK.getDocFromServer(s.ref);if(snap.exists()&&isCurrent(s))accept(s,validateDoc(snap.data()))}
  catch(e){if(isCurrent(s))status(s,'pending',syncError(e))}
});
window.addEventListener('offline',()=>{if(session)status(session,'offline','Offline. Reconnect to sync edits.')});
window.addEventListener('beforeunload',e=>{
  if(session?.pending.length){e.preventDefault();e.returnValue=''}
});

async function start(){
  if(!bridge){message('Planner code could not load. Check app.js.',true);return}
  if(!firebaseConfig.apiKey||!firebaseConfig.projectId||!firebaseConfig.appId||Object.values(firebaseConfig).some(v=>String(v).includes('PASTE_'))){
    message('Firebase has not been configured yet. Follow FIREBASE-SETUP.md and paste your public web app configuration into firebase-config.js.',true);
    $('authTitle').textContent='Connect your Firebase project';
    return;
  }
  try{
    const [appModule,authentication,firestore]=await Promise.all([
      import(sdkBase+'firebase-app.js'),import(sdkBase+'firebase-auth.js'),import(sdkBase+'firebase-firestore.js')
    ]);
    authSDK=authentication;dbSDK=firestore;
    const app=appModule.initializeApp(firebaseConfig);
    auth=authSDK.getAuth(app);
    db=dbSDK.getFirestore(app);
    try{await authSDK.setPersistence(auth,authSDK.browserLocalPersistence)}
    catch{try{await authSDK.setPersistence(auth,authSDK.browserSessionPersistence)}catch{await authSDK.setPersistence(auth,authSDK.inMemoryPersistence)}}
    authReady=true;
    authWatcher=authSDK.onAuthStateChanged(auth,user=>void loadAccount(user),e=>message(authError(e),true));
  }catch(e){message(authError(e),true);$('authTitle').textContent='Could not connect to Firebase'}
}
void start();
