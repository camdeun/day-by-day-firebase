import {auth} from './firebase-config.js';
import {updateProfile,updatePassword,reauthenticateWithCredential,EmailAuthProvider,signOut as logout} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
export function setupAccount(user){
 const current=()=>auth.currentUser?{username:auth.currentUser.displayName||auth.currentUser.email.split('@')[0]}:null;
 async function updateSettings(username,password,newPassword,confirmPassword){
 username=username.trim(); if(!username||username.length>40)throw Error('Enter a name between 1 and 40 characters.');
 if(password||newPassword||confirmPassword){if(!password||newPassword.length<8||newPassword!==confirmPassword)throw Error('Enter your current password and matching new passwords of at least 8 characters.');await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));await updatePassword(user,newPassword);}
 await updateProfile(user,{displayName:username});
 }
 async function signOut(){try{await window.PlannerCloud.flush();await logout(auth);location.replace('login.html')}catch(e){alert(e.message)}}
 const account=current();window.PlannerAccount={current,authorized:true,username:account.username,signOut};
   document.querySelectorAll('[data-account-name]').forEach(e=>e.textContent=account.username);
   document.querySelectorAll('[data-account-initial]').forEach(e=>e.textContent=Array.from(account.username)[0].toLocaleUpperCase());
   document.querySelectorAll('[data-account-logout]').forEach(e=>e.addEventListener('click',signOut));
   const dialog=document.getElementById('accountSettings');
   if(dialog){
    const form=dialog.querySelector('form'), status=dialog.querySelector('[role=alert]');
    const fields=['currentPassword','newPassword','confirmPassword'].map(name=>form.elements[name]);
    const toggle=form.elements.showPasswords, submit=form.querySelector('[type=submit]');
    let busy=false;
    function resetPasswords(){fields.forEach(f=>{f.value='';f.type='password'});toggle.checked=false;}
    document.getElementById('accountSettingsOpen').addEventListener('click',()=>{form.elements.username.value=current().username;resetPasswords();status.hidden=true;dialog.showModal();});
    toggle.addEventListener('change',()=>fields.forEach(f=>f.type=toggle.checked?'text':'password'));
    dialog.querySelectorAll('[data-account-cancel]').forEach(b=>b.addEventListener('click',()=>{if(!busy)dialog.close()}));
    dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
    dialog.addEventListener('close',resetPasswords);
    form.addEventListener('submit',async e=>{
     e.preventDefault();if(busy)return;busy=true;submit.disabled=true;status.hidden=true;
     try{await updateSettings(form.elements.username.value,...fields.map(f=>f.value));resetPasswords();location.reload();}
     catch(err){status.textContent=err.message;status.hidden=false;}
     finally{busy=false;submit.disabled=false;}
    });
   }

}
