import { WEB_PUSH_PUBLIC_KEY, FUNCTIONS_REGION } from './notification-config.js?v=1';

const $=id=>document.getElementById(id);
const fields={tasks:'notifyTasks',events:'notifyEvents',travel:'notifyTravel',daily:'notifyDaily',wellness:'notifyWellness',details:'notifyDetails'};
const defaults={tasks:true,events:true,travel:true,daily:false,wellness:false,details:false};
const validKey=()=>/^[A-Za-z0-9_-]{80,120}={0,2}$/.test(WEB_PUSH_PUBLIC_KEY)&&!WEB_PUSH_PUBLIC_KEY.includes('PASTE_');
const supported=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const scope=new URL('./',import.meta.url);
const storageKey='day-by-day-push-v1:'+scope.pathname;
function read(){try{return JSON.parse(localStorage.getItem(storageKey))||null}catch{return null}}
function store(value){if(value)localStorage.setItem(storageKey,JSON.stringify(value));else localStorage.removeItem(storageKey)}
const readPrefs=()=>Object.fromEntries(Object.entries(fields).map(([k,id])=>[k,!!$(id).checked]));
function showPrefs(prefs){for(const [k,id] of Object.entries(fields))$(id).checked=!!(prefs||defaults)[k]}
function waitForWorker(reg){
  if(reg.active)return Promise.resolve(reg);
  const worker=reg.installing||reg.waiting;
  if(!worker)return Promise.reject(Error('Notification service worker is not ready.'));
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{worker.removeEventListener('statechange',check);reject(Error('Notification worker could not start. Reload the app and try again.'))},20000);
    function check(){
      if(worker.state==='activated'||reg.active){clearTimeout(timer);worker.removeEventListener('statechange',check);resolve(reg)}
      else if(worker.state==='redundant'){clearTimeout(timer);worker.removeEventListener('statechange',check);reject(Error('Notification worker could not install.'))}
    }
    worker.addEventListener('statechange',check);check();
  });
}
export function createNotifications({app,auth,sdkBase}){
  let uid=null,record=null,busy=false,work=Promise.resolve(),msgSDK=null,messaging=null,registration=null,functionsSDK=null,functions=null,unsubscribe=null;
  const live=(user)=>!!user&&uid===user&&auth.currentUser?.uid===user;
  function status(message='',error=false){$('notificationStatus').textContent=message;$('notificationStatus').classList.toggle('error',error)}
  function refreshUI(){
    const enabled=!!(record?.uid===uid&&record?.enabled&&supported()&&Notification.permission==='granted');
    $('notificationHint').textContent=!validKey()?'Setup required: paste the public Web Push key in notification-config.js.':
      !supported()?'For iPhone, open the installed Home Screen web app. On Android, use a supported HTTPS browser.':
      Notification.permission==='denied'?'Permission is blocked. Allow notifications in your device settings and reopen the app.':
      enabled?'Notifications are enabled on this device.':'Enable notifications to receive reminders even when the planner is closed.';
    $('enableNotifications').disabled=busy||enabled||!uid||!validKey()||!supported()||(supported()&&Notification.permission==='denied');
    $('saveNotificationSettings').disabled=busy||!enabled;
    $('testNotification').disabled=busy||!enabled;
    $('disableNotifications').disabled=busy||!uid||!record?.token||record.uid!==uid;
    for(const id of Object.values(fields))$(id).disabled=busy;
  }
  async function call(name,data){
    if(!functionsSDK){functionsSDK=await import(sdkBase+'firebase-functions.js');functions=functionsSDK.getFunctions(app,FUNCTIONS_REGION)}
    return (await functionsSDK.httpsCallable(functions,name)(data)).data;
  }
  async function getMessaging(){
    if(!msgSDK)msgSDK=await import(sdkBase+'firebase-messaging.js');
    if(!await msgSDK.isSupported())throw Error('This browser does not support Firebase Web Push. Install the web app on your Home Screen first.');
    messaging ||= msgSDK.getMessaging(app);
    return messaging;
  }
  function clearForegroundListener(){unsubscribe?.();unsubscribe=null}
  async function register(user,prefs){
    if(!live(user))throw Error('Sign in before enabling notifications.');
    if(!validKey())throw Error('Add your public Web Push key in notification-config.js first.');
    if(!supported()||Notification.permission!=='granted')throw Error('Allow notifications on this device first.');
    // Verify persistent local storage before asking Firebase to register a device.
    store(read());
    await getMessaging();
    registration=await waitForWorker(await navigator.serviceWorker.register(new URL('firebase-messaging-sw.js',scope),{scope:scope.pathname}));
    const token=await msgSDK.getToken(messaging,{vapidKey:WEB_PUSH_PUBLIC_KEY,serviceWorkerRegistration:registration});
    if(!token||!live(user))throw Error('Notification registration was interrupted. Sign in and try again.');
    const previous=read();
    // Keep the receipt before the network call so even an interrupted request can be revoked.
    record={uid:user,token,prefs,enabled:false};
    store(record);
    await call('registerPlannerPush',{token,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',prefs,
      previousToken:previous?.uid===user&&previous.token!==token?previous.token:''});
    if(!live(user))throw Error('Your account changed. Please sign in again.');
    record.enabled=true;store(record);
    clearForegroundListener();
    unsubscribe=msgSDK.onMessage(messaging,payload=>{
      if(!live(user)||!record?.enabled||Notification.permission!=='granted')return;
      const note=payload.notification||payload.data||{};
      void registration.showNotification(note.title||'Day by Day',{
        body:note.body||'You have a planner reminder.',
        icon:new URL('icons/icon-192.png',scope).href,
        tag:payload.data?.tag||undefined
      }).catch(()=>{});
    });
    refreshUI();
  }
  async function revoke(user){
    const saved=read()||record;
    if(!saved?.token||saved.uid!==user)return;
    // Remove server registration first so this account stops sending to the device.
    await call('removePlannerPush',{token:saved.token});
    clearForegroundListener();record=null;store(null);
    try{await getMessaging();await msgSDK.deleteToken(messaging)}catch{/* server recipient is already removed */}
    refreshUI();
  }
  function run(fn,success=''){
    if(busy)return work;
    busy=true;refreshUI();
    work=(async()=>{
      try{await fn();if(success)status(success)}
      catch(e){status(e?.code==='functions/not-found'||e?.code==='functions/unavailable'||e?.code==='functions/internal'?
        'Could not reach the notification backend. Deploy the Firebase functions in NOTIFICATIONS-SETUP.md, then retry.':
        e?.message||'Could not complete notification setup.',true)}
      finally{busy=false;refreshUI()}
    })();
    return work;
  }
  $('enableNotifications').onclick=()=>{
    const user=uid,prefs=readPrefs();
    if(!live(user)||!supported()||!validKey()||busy)return;
    // On iOS, request permission directly inside the actual button tap.
    const permission=Notification.permission==='granted'?Promise.resolve('granted'):Notification.requestPermission();
    void run(async()=>{
      if(await permission!=='granted')throw Error('Notifications were not allowed. You can change this in device settings.');
      await register(user,prefs);
    },'Notifications enabled on this device.');
  };
  $('saveNotificationSettings').onclick=()=>void run(()=>register(uid,readPrefs()),'Notification preferences saved.');
  $('testNotification').onclick=()=>void run(async()=>{
    if(!record?.enabled||record.uid!==uid)throw Error('Enable notifications first.');
    await call('testPlannerPush',{token:record.token});
  },'Test sent. Check your notification center.');
  $('disableNotifications').onclick=()=>void run(()=>revoke(uid),'Notifications disabled on this device.');
  return {
    attach(user){
      uid=user;record=read();clearForegroundListener();
      const previous=record;
      if(record?.uid!==user){record=null;showPrefs(defaults)}else showPrefs(record.prefs);
      refreshUI();status();
      if(previous?.uid&&previous.uid!==user&&supported()){
        // Invalidate a previously signed-in account's FCM registration before
        // enabling the new account on this browser. The server drops invalid tokens.
        void run(async()=>{
          await getMessaging();
          await msgSDK.deleteToken(messaging);
          if(live(user))store(null);
        });
        return;
      }
      if(record?.enabled&&validKey()&&supported()&&Notification.permission==='granted'){
        void run(()=>register(user,record.prefs),'Notifications enabled on this device.');
      }else if(record?.uid===user&&supported()&&Notification.permission==='denied'){
        void run(()=>revoke(user),'Notifications disabled because permission was revoked.');
      }
    },
    detach(){uid=null;record=null;clearForegroundListener();refreshUI();status()},
    show(){refreshUI()},
    async beforeSignOut(user){
      await work;
      if(read()?.uid===user||record?.uid===user){
        try{await revoke(user)}
        catch{
          // If the backend is not yet deployed, invalidating the FCM token is
          // also sufficient to prevent future deliveries to this device.
          try{
            await getMessaging();
            if(!await msgSDK.deleteToken(messaging))throw Error('Token revocation failed.');
            clearForegroundListener();record=null;store(null);
          }catch{throw Error('Could not disable this device’s notifications. Reconnect and try signing out again.')}
        }
      }
    }
  };
}
