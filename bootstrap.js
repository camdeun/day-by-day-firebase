import {auth,db} from './firebase-config.js';
import {doc,getDocFromServer,setDoc} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import {setupAccount} from './account.js';
import {setupLogin} from './login.js';
const keys=['alisia-planner-v1','alisia-planner-theme-v1','alisia-planner-welcome-font-v1'];
const login=location.pathname.endsWith('/login.html');
async function start(){
 await auth.authStateReady();const user=auth.currentUser;
 if(login){if(user){location.replace('index.html');return}setupLogin();return;}
 if(!user){location.replace('login.html');return;}
 const ref=doc(db,'users',user.uid), snapshot=await getDocFromServer(ref), values=snapshot.data()||{};
 if(!snapshot.exists()){
 const legacy=Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]).filter(([,v])=>v!==null));
 if(Object.keys(legacy).length&&confirm('Import the old planner stored in this browser into your new cloud account? Only continue if this data belongs to you.'))Object.assign(values,legacy);
 await setDoc(ref,values,{merge:true});
 }
 const status=document.createElement('div');status.className='cloud-status';status.setAttribute('role','status');status.textContent='Cloud connected';document.body.append(status);
 let queue=Promise.resolve(),pending=0;const dirty=new Map();
 function write(key,value){dirty.set(key,value);pending++;status.textContent='Saving to cloud…';queue=queue.catch(()=>{}).then(async()=>{if(auth.currentUser?.uid!==user.uid)throw Error('Account changed');await setDoc(ref,{[key]:value},{merge:true});if(dirty.get(key)===value)dirty.delete(key);}).catch(e=>{console.error(e);status.textContent='Cloud save failed — click to retry';}).finally(()=>{pending--;if(!pending&&!dirty.size)status.textContent='Saved to cloud';});}
 status.onclick=()=>{if(!pending)for(const [k,v] of dirty)write(k,v)};
 window.PlannerCloud={getItem:k=>values[k]??null,setItem:(k,v)=>{values[k]=v;write(k,v)},ready:fn=>fn(),flush:async()=>{await queue;if(dirty.size)throw Error('Cloud changes not saved. Click the cloud status to retry.');}};
 window.addEventListener('beforeunload',e=>{if(pending||dirty.size){e.preventDefault();e.returnValue='';}});
 document.addEventListener('click',async e=>{const a=e.target.closest('a[href]');if(!a||!pending&&!dirty.size||a.target||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const url=new URL(a.href);if(url.origin!==location.origin)return;e.preventDefault();try{await window.PlannerCloud.flush();location.href=a.href}catch(err){alert(err.message)}},true);
 setupAccount(user);await import('./theme.js');if(document.getElementById('accountSettings'))await import('./welcome-font.js');await import('./app.js');delete document.documentElement.dataset.accountLocked;
 auth.onAuthStateChanged(u=>{if(u?.uid!==user.uid)location.replace('login.html')});
}
start().catch(e=>{console.error(e);delete document.documentElement.dataset.accountLocked;const main=document.createElement('main');main.className='account-shell';const box=document.createElement('section');box.className='account-card';const p=document.createElement('p');p.textContent='Unable to connect to your cloud planner: '+e.message;const a=document.createElement('a');a.href='login.html';a.textContent='Return to sign in';const b=document.createElement('button');b.textContent='Retry';b.onclick=()=>location.reload();box.append(p,b,a);main.append(box);document.body.replaceChildren(main);});
