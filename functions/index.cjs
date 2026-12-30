'use strict';
const crypto=require('node:crypto');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {onDocumentWritten,onDocumentCreated}=require('firebase-functions/v2/firestore');
const {logger}=require('firebase-functions');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {getMessaging}=require('firebase-admin/messaging');
const {dueNotices,preferences,validTimezone,nextCheckAt,scheduleSignature}=require('./schedule.cjs');
const {enforceAppCheck}=require('./security-config.cjs');

initializeApp();
const db=getFirestore(),messaging=getMessaging();
const REGION='us-central1';
const WEBSITE='https://camdeun.github.io/day-by-day-firebase/';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const devices=db.collection('plannerPushDevices');
const tokenOK=t=>typeof t==='string'&&t.length>=20&&t.length<=4096&&!/\s/.test(t);
function uidOf(request){
  if(!request.auth?.uid)throw new HttpsError('unauthenticated','Sign in first.');
  return request.auth.uid;
}
function tokenOf(request){
  const t=request.data?.token;
  if(!tokenOK(t))throw new HttpsError('invalid-argument','Missing or invalid device registration.');
  return t;
}
function verifiedUid(request){
  const uid=uidOf(request);
  if(request.auth.token.email_verified!==true)throw new HttpsError('failed-precondition','Verify your email first.');
  return uid;
}
const callOpts={region:REGION,maxInstances:3,enforceAppCheck};
const limits=db.collection('plannerPushLimits');
exports.registerPlannerPush=onCall(callOpts,async request=>{
  const uid=verifiedUid(request),token=tokenOf(request),{timezone,prefs,previousToken}=request.data||{};
  if(!validTimezone(timezone))throw new HttpsError('invalid-argument','Invalid device time zone.');
  // Only the server can write these records. A token belongs to one signed-in
  // account at a time; re-registration on a shared device changes its owner.
  const ref=devices.doc(hash(token));
  const oldRef=tokenOK(previousToken)&&previousToken!==token?devices.doc(hash(previousToken)):null;
  const now=Date.now(),hour=Math.floor(now/3600000),limitRef=limits.doc(uid);
  await db.runTransaction(async tx=>{
    const [current,old,quota,owned,marker,planner]=await Promise.all([
      tx.get(ref),oldRef?tx.get(oldRef):Promise.resolve(null),tx.get(limitRef),
      tx.get(devices.where('uid','==',uid).limit(7)),
      tx.get(db.doc('accountDeletions/'+uid)),tx.get(db.doc('plannerAccounts/'+uid))
    ]);
    if(marker.exists||!planner.exists)throw new HttpsError('failed-precondition','Your planner account is unavailable.');
    const same=current.exists&&current.data().uid===uid,retire=!!(old?.exists&&old.data().uid===uid);
    if(!same&&owned.size-(retire?1:0)>=5)throw new HttpsError('resource-exhausted','You can enable up to five devices. Disable a previous device first.');
    const used=quota.data()||{},count=used.hour===hour?(used.count||0):0;
    if(count>=30)throw new HttpsError('resource-exhausted','Too many device updates. Try again later.');
    tx.set(limitRef,{hour,count:count+1});
    tx.set(ref,{uid,token,timezone,prefs:preferences(prefs||{}),updatedAt:FieldValue.serverTimestamp(),
      nextDueAt:now,scheduleVersion:(current.data()?.scheduleVersion||0)+1,
      sent:same?(current.data().sent||{}):{},testAt:same?(current.data().testAt||0):0});
    if(retire)tx.delete(oldRef);
  });
  return {enabled:true};
});
exports.removePlannerPush=onCall(callOpts,async request=>{
  const uid=uidOf(request),token=tokenOf(request),ref=devices.doc(hash(token));
  await db.runTransaction(async tx=>{
    const snap=await tx.get(ref);
    if(snap.exists&&snap.data().uid===uid)tx.delete(ref);
  });
  return {enabled:false};
});
function messageFor(token,note,tag,ttl){
  return {token,notification:{title:note.title,body:note.body},data:{tag},
    webpush:{headers:{TTL:String(ttl),Urgency:'normal'},notification:{tag,icon:WEBSITE+'icons/icon-192.png'},fcmOptions:{link:WEBSITE}}};
}
const invalidToken=e=>['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(e?.code);
async function removeIfCurrent(ref,uid,token){
  await db.runTransaction(async tx=>{
    const s=await tx.get(ref);
    if(s.exists&&s.data().uid===uid&&s.data().token===token)tx.delete(ref);
  });
}
exports.testPlannerPush=onCall(callOpts,async request=>{
  const uid=verifiedUid(request),token=tokenOf(request),ref=devices.doc(hash(token)),now=Date.now();
  await db.runTransaction(async tx=>{
    const [s,marker]=await Promise.all([tx.get(ref),tx.get(db.doc('accountDeletions/'+uid))]);
    if(marker.exists||!s.exists||s.data().uid!==uid)throw new HttpsError('failed-precondition','Enable notifications on this device first.');
    if(now-(s.data().testAt||0)<30000)throw new HttpsError('resource-exhausted','Wait 30 seconds before sending another test.');
    tx.update(ref,{testAt:now});
  });
  try{
    await messaging.send(messageFor(token,{title:'Day by Day',body:'Your planner notifications are working!'},'planner-test',300));
  }catch(e){
    if(invalidToken(e)){await removeIfCurrent(ref,uid,token);throw new HttpsError('failed-precondition','Device registration expired. Disable and enable notifications again.')}
    logger.warn('FCM test send failed',{code:e?.code});
    throw new HttpsError('unavailable','Could not deliver the test notification. Check Cloud Messaging and try again.');
  }
  return {sent:true};
});
// Persist each delivery key before send so overlapping invocations cannot send
// the same reminder twice. A failed send releases its key for a short retry window.
async function claim(ref,uid,token,key,now,scheduleVersion){
  return db.runTransaction(async tx=>{
    const [s,marker]=await Promise.all([tx.get(ref),tx.get(db.doc('accountDeletions/'+uid))]);
    if(marker.exists||!s.exists||s.data().uid!==uid||s.data().token!==token||s.data().scheduleVersion!==scheduleVersion)return false;
    const existing=s.data().sent||{};
    if(existing[key])return false;
    const recent=Object.fromEntries(Object.entries(existing).filter(([,ms])=>typeof ms==='number'&&ms>now-86400000*2));
    recent[key]=now;tx.update(ref,{sent:recent});return true;
  });
}
async function release(ref,uid,token,key){
  await db.runTransaction(async tx=>{
    const s=await tx.get(ref);
    if(s.exists&&s.data().uid===uid&&s.data().token===token)tx.update(ref,{['sent.'+key]:FieldValue.delete()});
  });
}
// A planner write wakes only that account's registered devices when its
// timing-related data changes. On deletion, retire every device registration.
exports.refreshPlannerSchedule=onDocumentWritten({document:'plannerAccounts/{uid}',region:REGION,maxInstances:5},async event=>{
  const uid=event.params.uid,before=event.data?.before?.data()?.data,after=event.data?.after?.data()?.data;
  if(after&&scheduleSignature(before)===scheduleSignature(after))return;
  if(!after&&(await db.doc('plannerAccounts/'+uid).get()).exists)return; // stale event
  const owned=await devices.where('uid','==',uid).get();
  for(const device of owned.docs){
    await db.runTransaction(async tx=>{
      const current=await tx.get(device.ref);
      if(!current.exists||current.data().uid!==uid)return;
      if(!after)tx.delete(device.ref);
      else tx.update(device.ref,{nextDueAt:Date.now(),scheduleVersion:FieldValue.increment(1)});
    });
  }
  if(!after)await limits.doc(uid).delete();
});
exports.cleanupDeletedPlannerAccount=onDocumentCreated({document:'accountDeletions/{uid}',region:REGION,maxInstances:5},async event=>{
  const uid=event.params.uid,owned=await devices.where('uid','==',uid).get();
  for(const doc of owned.docs)await db.runTransaction(async tx=>{
    const current=await tx.get(doc.ref);
    if(current.exists&&current.data().uid===uid)tx.delete(doc.ref);
  });
  await limits.doc(uid).delete();
});
async function setNext(ref,device,when){
  await db.runTransaction(async tx=>{
    const current=await tx.get(ref);
    if(!current.exists)return;
    const d=current.data();
    if(d.uid!==device.uid||d.token!==device.token||d.scheduleVersion!==device.scheduleVersion)return;
    tx.update(ref,{nextDueAt:when===null?FieldValue.delete():when});
  });
}
exports.sendPlannerReminders=onSchedule({schedule:'every 5 minutes',timeZone:'UTC',region:REGION,maxInstances:1,timeoutSeconds:240},async()=>{
  const now=Date.now(),accountCache=new Map();
  // Firestore uses its single-field nextDueAt index: fetch only due devices.
  // Bound work each run so a sudden wave of users does not scan the whole DB.
  let last=null,processed=0;
  while(processed<500){
    let query=devices.where('nextDueAt','<=',now).orderBy('nextDueAt').limit(100);
    if(last)query=query.startAfter(last);
    const batch=await query.get();
    if(batch.empty)break;
    for(const doc of batch.docs){
      processed++;
      const device=doc.data(),{uid,token,timezone}=device;
      if(!uid||!tokenOK(token)||!validTimezone(timezone)){await setNext(doc.ref,device,null);continue}
      try{
        if(!accountCache.has(uid))accountCache.set(uid,(await db.doc('plannerAccounts/'+uid).get()).data()?.data||null);
        const planner=accountCache.get(uid);
        if(!planner){await removeIfCurrent(doc.ref,uid,token);continue}
        const notes=dueNotices(planner,device.prefs,timezone,now);
        let retryNeeded=false,removed=false;
        for(const note of notes.slice(0,30)){
          const key=hash(note.key);
          if(!await claim(doc.ref,uid,token,key,now,device.scheduleVersion))continue;
          try{await messaging.send(messageFor(token,note,'planner-'+key.slice(0,32),900))}
          catch(e){
            if(invalidToken(e)){await removeIfCurrent(doc.ref,uid,token);removed=true;break}
            await release(doc.ref,uid,token,key);retryNeeded=true;
            logger.warn('Planner push failed',{code:e?.code});
          }
        }
        if(!removed){
          const next=nextCheckAt(planner,device.prefs,timezone,now);
          await setNext(doc.ref,device,retryNeeded?Math.min(next??Infinity,now+5*60000):next);
        }
      }catch(e){
        logger.warn('Device reminder processing failed',{code:e?.code||'unknown'});
        try{await setNext(doc.ref,device,now+5*60000)}catch{}
      }
    }
    last=batch.docs[batch.docs.length-1];
    if(batch.size<100)break;
  }
  if(processed>=500)logger.warn('Scheduled reminder batch limit reached; remaining devices stay queued.');
});
