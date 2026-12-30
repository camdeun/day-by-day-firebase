'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {dueNotices,preferences,validTimezone}=require('../schedule.cjs');
const zone='America/Chicago', ms=value=>Date.parse(value);
const base={tasks:[],events:[],trips:[],days:{},goals:{water:8,steps:0}};
test('15-minute advance, daily and weekly recurrence, completed task exclusion',()=>{
  const data={...base,tasks:[
    {id:'a',title:'Meeting',date:'2027-01-10',time:'10:00',done:false},
    {id:'b',date:'2027-01-09',time:'10:00',repeat:'Daily',completions:{'2027-01-10':true}},
    {id:'c',date:'2027-01-03',time:'10:00',repeat:'Weekly'},
    {id:'d',date:'2027-01-10',time:'10:00',done:true},
    {id:'e',date:'2027-01-10',time:'',done:false}]};
  const result=dueNotices(data,{details:true},zone,ms('2027-01-10T15:45:00Z'));
  assert.deepEqual(result.map(r=>r.key),['task:a:2027-01-10:10:00','task:c:2027-01-10:10:00']);
  assert.match(result[0].body,/Meeting/);
  assert.equal(dueNotices(data,{tasks:false},zone,ms('2027-01-10T15:45:00Z')).length,0);
});
test('timed reminder and privacy default',()=>{
  const data={...base,events:[{id:'r',title:'Private appointment',date:'2027-01-10',time:'09:00',type:'Reminder'}]};
  const result=dueNotices(data,{},zone,ms('2027-01-10T15:05:00Z'));
  assert.equal(result.length,1);assert.equal(result[0].title,'Reminder');
  assert.ok(!result[0].body.includes('Private appointment'));
});
test('travel countdown includes 10 and day-of, excludes 11 and past',()=>{
  const data={...base,trips:[
    {id:'10',start:'2027-01-20'},{id:'11',start:'2027-01-21'},{id:'0',start:'2027-01-10'},{id:'past',start:'2027-01-09'},{id:'1',start:'2027-01-11'}]};
  const result=dueNotices(data,{},zone,ms('2027-01-10T15:00:00Z'));
  assert.deepEqual(result.map(x=>x.title),['10 days until your trip!','Today is your trip day!','1 day until your trip!']);
});
test('time zones use local day, task reminders work across midnight',()=>{
  const data={...base,tasks:[{id:'night',date:'2027-01-11',time:'00:05'}]};
  assert.equal(dueNotices(data,{},zone,ms('2027-01-11T05:50:00Z'))[0].key,'task:night:2027-01-11:00:05');
  const east='Pacific/Kiritimati';
  assert.equal(dueNotices({...base,trips:[{id:'today',start:'2027-01-11'}]}, {},east,ms('2027-01-10T19:00:00Z'))[0].title,'Today is your trip day!');
});
test('daily and wellness reminders are independently opt-in and completion-aware',()=>{
  const data={...base,tasks:[{id:'x',date:'2027-01-10',done:false}]};
  assert.equal(dueNotices(data,{},zone,ms('2027-01-11T01:00:00Z')).length,0);
  assert.equal(dueNotices(data,{daily:true},zone,ms('2027-01-11T01:00:00Z'))[0].title,'Daily planner');
  assert.equal(dueNotices(data,{wellness:true},zone,ms('2027-01-11T00:00:00Z'))[0].title,'Wellness check-in');
  data.days={'2027-01-10':{water:8,mealChecks:{Breakfast:true,Lunch:true,Dinner:true}}};
  assert.equal(dueNotices(data,{wellness:true},zone,ms('2027-01-11T00:00:00Z')).length,0);
});
test('stable delivery keys over repeated scheduler runs and daylight saving',()=>{
  const data={...base,events:[{id:'dst',date:'2027-11-07',time:'01:30'}]};
  const first=dueNotices(data,{},zone,ms('2027-11-07T06:30:00Z'))[0];
  const second=dueNotices(data,{},zone,ms('2027-11-07T07:30:00Z'))[0];
  assert.equal(first.key,second.key);
  assert.equal(validTimezone(zone),true);assert.equal(validTimezone('Invalid/TimeZone'),false);
  assert.equal(preferences({details:1}).details,false);
});

const {nextCheckAt,scheduleSignature,wallTimes}=require('../schedule.cjs');
test('indexed next check wakes only at the next due time or daily refresh',()=>{
  const now=ms('2027-01-10T14:00:00Z');
  const data={...base,tasks:[{id:'meeting',date:'2027-01-10',time:'10:00'}]};
  assert.equal(nextCheckAt(data,{},zone,now),ms('2027-01-10T15:45:00Z'));
  assert.equal(nextCheckAt({...base}, {},zone,now),now+86400000);
  assert.equal(nextCheckAt(data,{tasks:false,events:false,travel:false,daily:false,wellness:false},zone,now),null);
});
test('next check handles travel, reminder recurrence and midnight crossing',()=>{
  const data={...base,trips:[{id:'t',start:'2027-01-20'}],events:[{id:'x',date:'2027-01-03',time:'08:30',repeat:'Weekly'}]};
  assert.equal(nextCheckAt(data,{},zone,ms('2027-01-10T14:00:00Z')),ms('2027-01-10T14:30:00Z'));
  assert.equal(nextCheckAt({...base,tasks:[{id:'x',date:'2027-01-11',time:'00:05'}]}, {},zone,ms('2027-01-11T05:00:00Z')),ms('2027-01-11T05:50:00Z'));
  assert.equal(nextCheckAt({...base,trips:[{id:'t',start:'2027-01-11'}]}, {},'Pacific/Kiritimati',ms('2027-01-10T18:00:00Z')),ms('2027-01-10T19:00:00Z'));
});
test('wall clock conversion handles DST skip and duplicate hour',()=>{
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  assert.deepEqual(wallTimes('2027-03-14','02:30',fmt),[]);
  assert.deepEqual(wallTimes('2027-11-07','01:30',fmt),[ms('2027-11-07T06:30:00Z'),ms('2027-11-07T07:30:00Z')]);
});
test('finance and wellness edits do not unnecessarily wake the scheduler',()=>{
  const data={...base,tasks:[{id:'x',date:'2027-01-10',time:'10:00'}]};
  assert.equal(scheduleSignature(data),scheduleSignature({...data,days:{'2027-01-10':{water:3}},transactions:[{amount:5}]}));
  assert.notEqual(scheduleSignature(data),scheduleSignature({...data,tasks:[{...data.tasks[0],time:'11:00'}]}));
});
