'use strict';
// Pure reminder selection: use local calendar dates, not UTC dates, for each device.
const MINUTE=60000, DAY=86400000;
const defaults={tasks:true,events:true,travel:true,daily:false,wellness:false,details:false};
function preferences(raw={}){
  return Object.fromEntries(Object.keys(defaults).map(key=>[key,typeof raw[key]==='boolean'?raw[key]:defaults[key]]));
}
function validTimezone(zone){
  if(typeof zone!=='string'||zone.length>100)return false;
  try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format();return true}catch{return false}
}
const formatter=zone=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function localTime(ms,fmt){
  const p=Object.fromEntries(fmt.formatToParts(new Date(ms)).map(({type,value})=>[type,value]));
  return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
const ordinal=date=>Date.parse(date+'T00:00:00Z')/DAY;
function occurs(record,date){
  return record.date===date||(record.date<date&&(record.repeat==='Daily'||(record.repeat==='Weekly'&&Number.isInteger(ordinal(date)-ordinal(record.date))&&(ordinal(date)-ordinal(record.date))%7===0)));
}
function done(record,date){return record.date===date?!!record.done:!!record.completions?.[date]}
const array=v=>Array.isArray(v)?v.filter(v=>v&&typeof v==='object'):[];
const safeText=(v,max=130)=>String(v??'').replace(/[\r\n\u0000-\u001f]/g,' ').trim().slice(0,max);
function dueNotices(data,rawPrefs,zone,now=Date.now(),lookback=12){
  const prefs=preferences(rawPrefs), fmt=formatter(zone), result=new Map();
  const tasks=array(data.tasks),events=array(data.events),trips=array(data.trips);
  const add=(key,title,body)=>{if(!result.has(key))result.set(key,{key,title,body})};
  // A short catch-up window absorbs scheduler jitter, while persistent delivery keys
  // prevent duplicates across scheduler runs, retries and DST fall-back.
  const minute=Math.floor(now/MINUTE)*MINUTE;
  for(let i=0;i<lookback;i++){
    const elapsed=minute-i*MINUTE,slot=localTime(elapsed,fmt),future=localTime(elapsed+15*MINUTE,fmt);
    if(prefs.tasks)for(const t of tasks){
      if(t.id&&t.time===future.time&&occurs(t,future.date)&&!done(t,future.date)){
        add('task:'+t.id+':'+future.date+':'+future.time,'Task reminder',
          prefs.details?safeText(t.title)+' is coming up.':'A planner task is due soon. Open Day by Day for details.');
      }
    }
    if(prefs.events)for(const e of events){
      if(e.id&&e.time===slot.time&&occurs(e,slot.date)){
        add('event:'+e.id+':'+slot.date+':'+slot.time,e.type==='Reminder'?'Reminder':'Calendar reminder',
          prefs.details?safeText(e.title)+' is scheduled now.':'You have a scheduled plan or reminder. Open Day by Day.');
      }
    }
    if(prefs.travel&&slot.time==='09:00')for(const t of trips){
      const days=ordinal(t.start)-ordinal(slot.date);
      if(!t.id||!Number.isInteger(days)||days<0||days>10)continue;
      const title=days===0?'Today is your trip day!':days===1?'1 day until your trip!':days+' days until your trip!';
      add('trip:'+t.id+':'+slot.date+':'+t.start,title,prefs.details?safeText([t.title,t.destination].filter(Boolean).join(' · ')):'Open Day by Day to review your travel plans.');
    }
    if(prefs.daily&&slot.time==='19:00'){
      const remaining=tasks.filter(t=>occurs(t,slot.date)&&!done(t,slot.date)).length;
      if(remaining)add('daily:'+slot.date,'Daily planner',remaining+' unfinished '+(remaining===1?'task':'tasks')+' today.');
    }
    if(prefs.wellness&&slot.time==='18:00'){
      const day=data.days?.[slot.date]||{},water=data.goals?.water??8;
      const steps=day.stepGoal??data.goals?.steps??0;
      const completed=Number(day.water)>=Number(water)&&(!steps||Number(day.steps)>=Number(steps))&&['Breakfast','Lunch','Dinner'].every(k=>day.mealChecks?.[k]);
      if(!completed)add('wellness:'+slot.date,'Wellness check-in','Take a moment to review and log your wellness entries.');
    }
  }
  return [...result.values()];
}
module.exports={dueNotices,preferences,validTimezone,occurs,localTime};

// Translate a local wall clock to all valid UTC instants (a fall-back hour can
// occur twice; a spring-forward gap has no instant). Sampling offsets on either
// side of the date avoids iterating minute-by-minute over every device.
function wallTimes(date,time,fmt){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return [];
  const naive=Date.parse(date+'T'+time+':00Z');
  if(!Number.isFinite(naive))return [];
  const candidates=new Set();
  for(const sample of [naive-DAY*2,naive-DAY,naive,naive+DAY,naive+DAY*2]){
    const p=localTime(sample,fmt);
    const offset=Date.parse(p.date+'T'+p.time+':00Z')-sample;
    const candidate=naive-offset;
    const result=localTime(candidate,fmt);
    if(result.date===date&&result.time===time)candidates.add(candidate);
  }
  return [...candidates].sort((a,b)=>a-b);
}
function nextCheckAt(data,rawPrefs,zone,now=Date.now()){
  const prefs=preferences(rawPrefs),fmt=formatter(zone);
  if(!['tasks','events','travel','daily','wellness'].some(k=>prefs[k]))return null;
  const today=localTime(now,fmt).date;
  const tomorrow=new Date((ordinal(today)+1)*DAY).toISOString().slice(0,10);
  const afterTomorrow=new Date((ordinal(today)+2)*DAY).toISOString().slice(0,10);
  const cutoff=Math.floor(now/MINUTE)*MINUTE;
  // A daily refresh catches distant reminders even if no planner edit occurs.
  // No idle device needs to be scanned 288 times per day.
  let next=now+DAY;
  const consider=(date,time,advance=0)=>{
    for(const at of wallTimes(date,time,fmt)){
      const due=at-advance*MINUTE;
      if(due>cutoff&&due<next)next=due;
    }
  };
  const tasks=array(data.tasks),events=array(data.events),trips=array(data.trips);
  for(const date of [today,tomorrow,afterTomorrow]){
    if(prefs.tasks)for(const task of tasks)if(task.time&&occurs(task,date)&&!done(task,date))consider(date,task.time,15);
    if(prefs.events)for(const event of events)if(event.time&&occurs(event,date))consider(date,event.time);
    if(prefs.travel&&trips.some(t=>{const d=ordinal(t.start)-ordinal(date);return Number.isInteger(d)&&d>=0&&d<=10}))consider(date,'09:00');
    if(prefs.daily)consider(date,'19:00');
    if(prefs.wellness)consider(date,'18:00');
  }
  return next;
}
// Only changes that affect reminder timing should wake a device. Reminder
// content and completion status are read from the latest planner when due.
function scheduleSignature(data){
  return JSON.stringify({
    tasks:array(data?.tasks).map(t=>[t.id,t.date,t.time,t.repeat,t.done,t.completions]),
    events:array(data?.events).map(t=>[t.id,t.date,t.time,t.repeat]),
    trips:array(data?.trips).map(t=>[t.id,t.start])
  });
}
module.exports.nextCheckAt=nextCheckAt;
module.exports.scheduleSignature=scheduleSignature;
module.exports.wallTimes=wallTimes;
