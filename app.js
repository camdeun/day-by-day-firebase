'use strict';
const $=id=>document.getElementById(id);
const icons={home:'<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M21 10h-6a3 3 0 0 0 0 6h6M15 13h1"/>',heart:'<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.9-8.6a5.5 5.5 0 0 0-.1-7.8Z"/>',basket:'<path d="m3 10 3 11h12l3-11zM7 10l5-7 5 7M9 14v3M15 14v3"/>',book:'<path d="M12 5c-3-2-6-2-9-1v16c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zM12 5v16"/>',plane:'<path d="m22 2-7 20-3-9-9-4 19-7ZM12 13 22 2"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',check:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7 12 3 3 7-7"/>',tick:'<path d="m5 12 4 4L19 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',drop:'<path d="M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12Z"/>',cup:'<path d="M5 3h14l-2 19H7L5 3Z"/><path d="M6 11c3-2 6 2 12 0"/>',steps:'<ellipse cx="8" cy="7" rx="3" ry="5" transform="rotate(-20 8 7)"/><ellipse cx="16" cy="17" rx="3" ry="5" transform="rotate(20 16 17)"/>',edit:'<path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/>',trash:'<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/>',settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="white"/><circle cx="15" cy="17" r="3" fill="white"/>',spark:'<path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/>',graph:'<path d="M3 3v18h18M7 15l4-5 4 3 6-8"/>',minus:'<path d="M5 12h14"/>'};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[k]||icons.spark)+'</svg>';
const nav=[['home','Home'],['planner','Planner'],['calendar','Calendar'],['travel','Travel'],['health','Wellness'],['groceries','Meals'],['faith','Faith'],['finance','Finances']];
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
let actualToday=dateKey(new Date());
const dateObj=s=>new Date(s+'T12:00:00');
// Calendar-day arithmetic must not count 23- or 25-hour DST days incorrectly.
const daysUntil=(start,today=dateKey(new Date()))=>
  (Date.parse(start+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
const fmt=s=>s?dateObj(s).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const longDate=s=>dateObj(s).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(Number(n)||0);
const num=n=>(Number(n)||0).toLocaleString('en-US');
const pct=(n,total)=>total?Math.max(0,Math.min(100,Math.round(n/total*100))):0;
const sum=(a,k='amount')=>a.reduce((t,x)=>t+(Number(x[k])||0),0);
const storageKey='daily-planner-2027-v1';
const defaults=()=>({version:1,name:'Alisia',welcomeFont:'great-vibes',theme:null,goals:{water:8,steps:0,workouts:0,savings:0},days:{},weeks:{},tasks:[],events:[],transactions:[],bills:[],subscriptions:[],investments:[],budgets:[],groceries:[],pantry:[],meals:[],workouts:[],food:[],prayers:[],gratitude:[],journal:[],trips:[],bucket:[],tripItems:[]});
let state=defaults(),storageOk=true,cloudSave=null;
const cloneData=s=>JSON.parse(JSON.stringify(s));
function normalizePlanner(incoming){
  const base=defaults();
  if(!incoming||incoming.version!==1||!incoming.days||!incoming.goals||
    Object.keys(base).some(k=>Array.isArray(base[k])&&!Array.isArray(incoming[k])))throw Error('Invalid planner data');
  const normalized={};
  for(const key of Object.keys(base))normalized[key]=incoming[key]??base[key];
  normalized.goals={...base.goals,...normalized.goals};
  // Missing theme on older accounts is migrated after sign-in.
  normalized.theme=['pink','energy'].includes(incoming.theme)?incoming.theme:null;
  return cloneData(normalized);
}
function legacyPlanner(){
  try{const s=JSON.parse(localStorage.getItem(storageKey));return s?normalizePlanner(s):null}catch{return null}
}
let selected=actualToday,month=dateObj(selected.slice(0,7)+'-01'),financeMonth=selected.slice(0,7),tab='home',tripId=null,financeFilter='all',calendarOpenDate=null;
// The selected date is session-only. Never restore it from cloud storage.
let pendingTodayReset=false, windowWasInactive=false;
function resetPlannerDate(){
  actualToday=dateKey(new Date());
  selected=actualToday;
  month=dateObj(selected.slice(0,7)+'-01');
  financeMonth=selected.slice(0,7);
  calendarOpenDate=null;
  pendingTodayReset=false;
}
function dateResetBlocked(){
  // Do not discard a task or change the date underneath an open form.
  return $('dialog')?.open||$('accountDialog')?.open||
    !!document.activeElement?.matches?.('#content input,#content select,#content textarea,#content [contenteditable="true"]');
}
function applyPendingDateReset(){
  if(!pendingTodayReset||!cloudSave||document.hidden||dateResetBlocked())return;
  resetPlannerDate();
  render();
}
function resumePlannerDate(){
  if(!cloudSave||document.hidden)return;
  const now=dateKey(new Date()),ym=now.slice(0,7);
  const changed=now!==actualToday;
  actualToday=now;
  if(changed||selected!==now||dateKey(month).slice(0,7)!==ym||financeMonth!==ym){
    pendingTodayReset=true;
  }
  applyPendingDateReset();
}
function refreshCurrentDay(){
  const now=dateKey(new Date());
  if(now===actualToday)return;
  const followingToday=selected===actualToday;
  actualToday=now;
  if(!cloudSave)return;
  if(followingToday){
    pendingTodayReset=true;
    applyPendingDateReset();
  }else if(!document.hidden&&!dateResetBlocked()){
    // Keep a deliberately selected date, but update the calendar's today marker.
    render();
  }
}
const day=(key=selected)=>state.days[key]||(state.days[key]={water:0,steps:0});
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
let timer;function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),2300)}
function save(){
  if(cloudSave){cloudSave(cloneData(state));return}
  toast('Sign in before changing planner data.');
}
function update(){save();render()}
function btn(label,act,ico='plus',cls='primary'){return '<button class="'+cls+'" data-act="'+esc(act)+'">'+(ico?icon(ico):'')+esc(label)+'</button>'}
function iconBtn(act,label,ico){return '<button class="icon-btn" data-act="'+esc(act)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon(ico)+'</button>'}
function head(title,subtitle,action='',eyebrow='2027'){return '<div class="page-head"><div><div class="eyebrow">'+esc(eyebrow)+'</div><h1>'+esc(title)+'</h1><p>'+esc(subtitle)+'</p></div>'+action+'</div>'}
function card(title,sub,body,add='',ico='',span=false){return '<section class="card'+(span?' span2':'')+'"><div class="card-head"><div><h2>'+(ico?icon(ico):'')+esc(title)+'</h2>'+(sub?'<p class="sub">'+esc(sub)+'</p>':'')+'</div>'+add+'</div>'+body+'</section>'}
function metric(label,value,ico,sub=''){return '<div class="metric"><span class="metric-icon">'+icon(ico)+'</span><div><div class="metric-label">'+esc(label)+'</div><strong>'+esc(value)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div></div>'}
const metrics=(...a)=>'<div class="metrics">'+a.join('')+'</div>';
const grid=(...a)=>'<div class="grid">'+a.join('')+'</div>';
const empty=s=>'<div class="empty">'+esc(s)+'</div>';
function progress(n,total,gold=false){return '<div class="progress'+(gold?' gold':'')+'"><i style="width:'+pct(n,total)+'%"></i></div>'}
function row(collection,r,{title='title',meta='',desc='',amount='',check='',status=''}={}){const done=check&&r[check];return '<div class="row'+(done?' completed':'')+'">'+(check?'<button class="check '+(done?'done':'')+'" data-act="toggle:'+collection+':'+r.id+':'+check+'" aria-label="'+(done?'Mark incomplete':'Mark complete')+'" aria-pressed="'+!!done+'">'+(done?icon('tick'):'')+'</button>':'')+'<div class="row-body"><div class="row-title">'+esc(r[title]||'Untitled')+'</div>'+(meta?'<div class="row-meta">'+esc(meta)+'</div>':'')+(desc?'<div class="row-desc">'+esc(desc)+'</div>':'')+'</div>'+(status?'<span class="complete-label">'+esc(status)+'</span>':'')+(amount!==''?'<span class="amount">'+esc(amount)+'</span>':'')+'<div class="actions"><button data-act="edit:'+collection+':'+r.id+'" aria-label="Edit" title="Edit">'+icon('edit')+'</button><button data-act="delete:'+collection+':'+r.id+'" aria-label="Delete" title="Delete">'+icon('trash')+'</button></div></div>'}
function list(arr,fn,msg){return arr.length?arr.map(fn).join(''):empty(msg)}
const dateSort=(a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||'');
const inMonth=(r,m=financeMonth)=>(r.date||'').startsWith(m);
const byDay=(key)=>state[key].filter(x=>x.date===selected).sort(dateSort);
const occursOn=(x,key)=>x.date===key||((x.repeat==='Daily'||x.repeat==='Weekly')&&x.date<key&&(x.repeat==='Daily'||dateObj(x.date).getDay()===dateObj(key).getDay()));
const tasksFor=(key=selected)=>state.tasks.filter(x=>occursOn(x,key)).map(x=>x.date===key?x:{...x,done:!!x.completions?.[key]});
/* Home celebration popups: transient UI only, never saved to Firestore. */
const taskCelebratedDays=new Set(), travelCelebratedKeys=new Set();
let activeCelebration=null, celebrationHoldTimer=null, celebrationFadeTimer=null;
const celebrationDuration=3000, celebrationFade=450;
function allTasksCompleted(key){
  const tasks=tasksFor(key);
  return tasks.length>0&&tasks.every(t=>!!t.done);
}
function tripCelebrationKey(trip,today){
  return JSON.stringify([today,trip.id,trip.start]);
}
function clearCelebration(){
  clearTimeout(celebrationHoldTimer);clearTimeout(celebrationFadeTimer);
  celebrationHoldTimer=celebrationFadeTimer=null;
  activeCelebration=null;
  const popup=$('homeCelebration');
  if(popup){
    popup.hidden=true;
    popup.classList.remove('is-fading');
  }
  const announcement=$('celebrationAnnouncement');
  if(announcement)announcement.textContent='';
}
function clearCelebrationSession(){
  clearCelebration();
  taskCelebratedDays.clear();
  travelCelebratedKeys.clear();
}
function validCelebration(item,today){
  if(item.kind==='tasks')return item.date===selected&&allTasksCompleted(item.date);
  const trip=state.trips.find(t=>t.id===item.tripId);
  return !!trip&&trip.start===item.start&&item.today===today&&daysUntil(trip.start,today)>=0&&daysUntil(trip.start,today)<=10;
}
function showCelebration(item){
  const popup=$('homeCelebration');
  if(!popup)return;
  activeCelebration=item;
  // Only insert trusted, built-in icons as HTML; account data is plain text.
  $('celebrationIcon').innerHTML=icon(item.kind==='tasks'?'tick':'plane');
  $('celebrationTitle').textContent=item.title;
  $('celebrationDetail').textContent=item.detail;
  popup.dataset.kind=item.kind;
  popup.classList.remove('is-fading');
  popup.hidden=false;
  $('celebrationAnnouncement').textContent=item.title+'. '+item.detail;
  celebrationHoldTimer=setTimeout(()=>{
    if(activeCelebration!==item)return;
    // Count a notice as delivered only after the entire three-second display.
    if(item.kind==='tasks')taskCelebratedDays.add(item.date);
    else travelCelebratedKeys.add(item.key);
    popup.classList.add('is-fading');
    celebrationFadeTimer=setTimeout(()=>{
      if(activeCelebration!==item)return;
      clearCelebration();
      syncHomeCelebrations();
    },celebrationFade);
  },celebrationDuration);
}
function syncHomeCelebrations(){
  // If a task is unchecked or another task is added, allow celebrating again.
  for(const key of taskCelebratedDays){
    if(!allTasksCompleted(key))taskCelebratedDays.delete(key);
  }
  if(!cloudSave||tab!=='home'||document.hidden){
    if(activeCelebration)clearCelebration();
    return;
  }
  const today=dateKey(new Date());
  if(activeCelebration&&!validCelebration(activeCelebration,today))clearCelebration();
  if(activeCelebration)return;
  if($('dialog')?.open||$('accountDialog')?.open)return;
  if(allTasksCompleted(selected)&&!taskCelebratedDays.has(selected)){
    showCelebration({kind:'tasks',date:selected,title:'All tasks are completed!',detail:shortDate(selected)});
    return;
  }
  const upcoming=state.trips.map(trip=>({trip,days:daysUntil(trip.start,today)}))
    .filter(({trip,days})=>Number.isInteger(days)&&days>=0&&days<=10&&!travelCelebratedKeys.has(tripCelebrationKey(trip,today)))
    .sort((a,b)=>a.days-b.days||String(a.trip.title||'').localeCompare(String(b.trip.title||'')));
  if(upcoming.length){
    const {trip,days}=upcoming[0];
    showCelebration({
      kind:'travel',tripId:trip.id,start:trip.start,today,key:tripCelebrationKey(trip,today),
      title:days===0?'Today is your trip day!':days===1?'1 day until your trip!':days+' days until your trip!',
      detail:[trip.title,trip.destination].filter(Boolean).join(' · ')
    });
  }
}
const timeSort=(a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99');
function taskRow(t){return row('tasks',t,{meta:t.repeat&&t.repeat!=='None'?t.repeat:'',check:'done'})}
function tasksCard(){let a=tasksFor(),n=a.filter(x=>x.done).length;return card('Daily tasks','Your priorities for '+fmt(selected),'<div class="between"><span>'+n+' of '+a.length+' complete</span><b>'+pct(n,a.length)+'%</b></div>'+progress(n,a.length)+list(a,taskRow,'No tasks yet. Add your first priority.')+btn('Add task','add:tasks','plus','text-btn'),iconBtn('add:tasks','Add task','plus'),'check')}
function eventRow(r){return row('events',r,{meta:[r.time?formatTime(r.time):'',r.type,r.repeat!=='None'?r.repeat:''].filter(Boolean).join(' · '),desc:r.notes})}
function eventsFor(key=selected){return state.events.filter(x=>occursOn(x,key)).sort(timeSort)}
function scheduleCard(){return card('Daily schedule',longDate(selected),list(eventsFor(),eventRow,'Nothing planned for this day.')+btn('Add activity','add:events','plus','text-btn'),iconBtn('add:events','Add activity','plus'),'clock')}
function formatTime(t){if(!t)return '';let [h,m]=t.split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+' '+(h<12?'AM':'PM')}
function calendarCard(){let offset=month.getDay(),last=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(),days='';for(let i=0;i<Math.ceil((offset+last)/7)*7;i++){let d=new Date(month.getFullYear(),month.getMonth(),i-offset+1),k=dateKey(d),has=state.tasks.some(r=>r.date===k)||state.events.some(r=>r.date===k)||state.trips.some(r=>r.start===k)||state.bills.some(r=>r.date===k);days+='<button class="day'+(d.getMonth()!==month.getMonth()?' other':'')+(k===actualToday?' today':'')+(k===selected?' selected':'')+(has?' has':'')+'" aria-label="'+esc(longDate(k))+'" aria-pressed="'+(k===selected)+'" data-act="date:'+k+'">'+d.getDate()+'</button>'}return card('Calendar','Select a day to organize your plans.','<div class="month">'+iconBtn('prev-month','Previous month','left')+'<b>'+month.toLocaleDateString('en-US',{month:'long',year:'numeric'})+'</b>'+iconBtn('next-month','Next month','right')+'</div><div class="calendar">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>'<div class="weekday">'+x+'</div>').join('')+days+'</div><div class="controls" style="margin-top:15px">'+btn('Today','today','','secondary')+btn('Choose date','choose-date','calendar','secondary')+'</div>','','calendar')}
function habitCard(){let d=day(),g=state.goals,cups='';for(let i=1;i<=g.water;i++)cups+='<button class="cup '+(i<=d.water?'filled':'')+'" aria-label="Log '+i+' glasses" aria-pressed="'+(i<=d.water)+'" data-act="water:'+i+'">'+icon('cup')+'</button>';return card('Daily wellness',fmt(selected),'<div class="habit-box"><div class="habit-head"><strong>'+icon('drop')+' Water intake</strong><span class="badge">'+d.water+' / '+g.water+' glasses</span></div><div class="cup-list">'+cups+'</div><div class="controls">'+btn('− Glass','water-minus','','secondary')+btn('+ Glass','water-plus','','secondary')+'</div></div><div class="habit-box"><div class="habit-head"><strong>'+icon('steps')+' Steps</strong><span class="badge">'+num(d.steps)+' / '+num(g.steps)+'</span></div>'+progress(d.steps,g.steps,true)+'<div class="controls" style="margin-top:12px">'+btn('Log steps','steps-add','plus','secondary')+btn('Edit total','steps-edit','edit','secondary')+'</div></div>',iconBtn('goals','Edit wellness goals','settings'),'heart')}
function upcomingBills(){let a=state.bills.filter(x=>!x.paid).sort(dateSort).slice(0,4);return card('Upcoming bills','Unpaid bills by due date',list(a,r=>row('bills',r,{meta:fmt(r.date),amount:money(r.amount),check:'paid'}),'No unpaid bills.')+btn('View finances','nav:finance','','text-btn'),'','wallet')}
function countdown(r){let n=daysUntil(r.start,actualToday);return n>0?n+' days to go':n===0?'Starts today':(r.end>=actualToday?'In progress':'Past trip')}
function home(){let d=day(),a=tasksFor(),income=sum(state.transactions.filter(x=>inMonth(x,selected.slice(0,7))&&x.type==='Income')),expense=sum(state.transactions.filter(x=>inMonth(x,selected.slice(0,7))&&x.type==='Expense')),upcoming=state.trips.filter(x=>x.end>=actualToday).sort((a,b)=>a.start.localeCompare(b.start))[0];return '<section class="hero"><div><div class="eyebrow">'+esc(longDate(selected))+'</div><h1>Welcome'+(state.name?', '+esc(state.name):'')+'.</h1><p>Your priorities, plans, and progress.</p></div>'+btn('Add daily task','add:tasks')+'<div class="year-watermark" aria-hidden="true">2027</div></section>'+metrics(metric('Daily tasks',a.filter(t=>t.done).length+' / '+a.length,'check'),metric('Water intake',d.water+' / '+state.goals.water,'drop','Glasses'),metric('Steps',num(d.steps),'steps','of '+num(state.goals.steps)),metric('Monthly balance',money(income-expense),'wallet'))+'<div class="grid home-grid">'+tasksCard()+calendarCard()+habitCard()+scheduleCard()+upcomingBills()+card('Next adventure','Travel & trips',upcoming?'<div class="trip-card"><div><h3>'+esc(upcoming.title)+'</h3><small>'+esc(upcoming.destination)+'</small><span class="badge">'+esc(countdown(upcoming))+'</span></div>'+btn('Open trip','trip:'+upcoming.id,'','secondary')+'</div>':empty('No upcoming trips yet.')+btn('Plan a trip','add:trips','plus','text-btn'),'','plane')+'</div>'}
function transactionRow(r){return row('transactions',r,{meta:r.category+' · '+fmt(r.date),desc:r.notes,amount:(r.type==='Income'?'+':r.type==='Expense'?'−':'')+money(r.amount)})}
function finance(){const a=state.transactions.filter(x=>inMonth(x)),inc=sum(a.filter(x=>x.type==='Income')),exp=sum(a.filter(x=>x.type==='Expense')),sav=sum(state.transactions.filter(x=>x.type==='Savings'&&x.date.startsWith('2027'))),monthSav=sum(a.filter(x=>x.type==='Savings')),bills=state.bills.filter(x=>inMonth(x)),subs=state.subscriptions,inv=state.investments,cats={};a.filter(x=>x.type==='Expense').forEach(x=>cats[x.category]=(cats[x.category]||0)+Number(x.amount));let filtered=a.filter(x=>financeFilter==='all'||x.type===financeFilter).sort((a,b)=>dateSort(b,a)),goal=state.goals.savings,budget=state.budgets.find(x=>x.month===financeMonth),budgetAmount=Number(budget?.amount||0);
return head('Finances','',btn('Add transaction','add:transactions'))+'<div class="finance-month"><label for="financeMonth">Financial month</label><input type="month" id="financeMonth" value="'+financeMonth+'"></div>'+metrics(metric('Income',money(inc),'wallet'),metric('Expenses',money(exp),'basket'),metric('Monthly savings',money(monthSav),'spark'),metric('Remaining cash',money(inc-exp-monthSav),'graph'))+grid(card('Spending breakdown','Expenses by category',Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<div class="chart-row"><div class="between"><span>'+esc(k)+'</span><b>'+money(v)+'</b></div>'+progress(v,exp,true)+'</div>').join('')||empty('Add expenses to view your spending chart.'),'','graph'),card('Savings & budget','2027 savings target and monthly planned spending','<div class="habit-box"><div class="between"><span>Saved in 2027</span><b>'+money(sav)+' / '+money(goal)+'</b></div>'+progress(sav,goal,true)+btn('Set savings goal','saving-goal','edit','text-btn')+'</div><div class="habit-box"><div class="between"><span>Monthly expenses</span><b>'+money(exp)+' / '+money(budgetAmount)+'</b></div>'+progress(exp,budgetAmount)+btn('Set monthly budget','budget','edit','text-btn')+'</div>','','spark'),card('Transactions',financeMonth,'<div class="section-tabs">'+['all','Income','Expense','Savings'].map(x=>'<button class="'+(financeFilter===x?'active':'')+'" data-act="finfilter:'+x+'">'+(x==='all'?'All':x)+'</button>').join('')+'</div>'+list(filtered,transactionRow,'No transactions for this view.'),iconBtn('add:transactions','Add transaction','plus'),'wallet',true),card('Monthly bills',money(sum(bills.filter(r=>!r.paid)))+' unpaid',list(bills.sort(dateSort),r=>row('bills',r,{meta:fmt(r.date),amount:money(r.amount),check:'paid'}),'No bills this month.'),iconBtn('add:bills','Add bill','plus'),'calendar'),card('Subscriptions',money(sum(subs.map(r=>({...r,amount:r.frequency==='Yearly'?Number(r.amount)/12:r.frequency==='Weekly'?Number(r.amount)*52/12:Number(r.amount)}))))+' estimated monthly cost',list(subs,r=>row('subscriptions',r,{meta:r.frequency+' · next '+fmt(r.date),amount:money(r.amount)}),'No subscriptions tracked.'),iconBtn('add:subscriptions','Add subscription','plus'),'clock'),card('Investments','Manual portfolio log · Total value '+money(sum(inv,'value')),list(inv,r=>row('investments',r,{meta:'Contributed '+money(r.amount)+' · '+fmt(r.date),desc:r.notes,amount:money(r.value),status:(Number(r.value)-Number(r.amount)>=0?'+':'')+money(Number(r.value)-Number(r.amount))}),'No investments logged. Enter balances and contributions manually.'),iconBtn('add:investments','Add investment','plus'),'graph',true))}
function weekRange(s){let d=dateObj(s);d.setDate(d.getDate()-d.getDay());let a=dateKey(d);d.setDate(d.getDate()+6);return [a,dateKey(d)]}
function health(){let [start,end]=weekRange(selected),w=state.workouts.filter(x=>x.date>=start&&x.date<=end),monthDays=Object.entries(state.days).filter(([k])=>k.startsWith(selected.slice(0,7)));return head('Health & Wellness','Build consistent habits, one day at a time.',btn('Edit goals','goals','settings'))+metrics(metric('Workouts this week',w.length+' / '+state.goals.workouts,'heart'),metric('Water goal days',monthDays.filter(([,d])=>d.water>=state.goals.water).length,'drop','This month'),metric('Step goal days',monthDays.filter(([,d])=>d.steps>=state.goals.steps).length,'steps','This month'),metric('Monthly steps',num(sum(monthDays.map(([,d])=>d),'steps')),'graph'))+grid(habitCard(),card('Weekly fitness',fmt(start)+' – '+fmt(end),'<div class="between"><span>Workout sessions</span><b>'+w.length+' / '+state.goals.workouts+'</b></div>'+progress(w.length,state.goals.workouts,true)+list(w.sort(dateSort),r=>row('workouts',r,{meta:fmt(r.date)+' · '+r.minutes+' min',desc:r.notes}),'No workouts logged this week.'),iconBtn('add:workouts','Log workout','plus'),'heart'),card('Monthly habit history',dateObj(selected).toLocaleDateString('en-US',{month:'long',year:'numeric'}),list(monthDays.sort((a,b)=>b[0].localeCompare(a[0])).filter(([,d])=>d.water||d.steps),([k,d])=>'<div class="row"><div class="row-body"><div class="row-title">'+esc(fmt(k))+'</div><div class="row-meta">'+d.water+' glasses · '+num(d.steps)+' steps</div></div>'+btn('Open','date:'+k,'','secondary')+'</div>','Your daily habit logs appear here.'),'','graph'))}
function groceries(){const a=state.groceries,total=sum(a,'price'),bought=sum(a.filter(x=>x.done),'price'),p=state.pantry,monthBudget=state.budgets.find(x=>x.month===selected.slice(0,7))?.groceries||0,actual=sum(state.transactions.filter(x=>x.type==='Expense'&&x.category==='Groceries'&&x.date.startsWith(selected.slice(0,7))));return head('Meals','',btn('Add grocery','add:groceries'))+metrics(metric('Shopping list',a.length,'basket'),metric('Purchased',a.filter(x=>x.done).length+' / '+a.length,'check'),metric('Estimated total',money(total),'wallet'),metric('Purchased total',money(bought),'graph'))+grid(card('Shopping list','Estimated cost per item or quantity',list(a,r=>row('groceries',r,{meta:[r.quantity,r.category].filter(Boolean).join(' · '),amount:money(r.price),check:'done'}),'Your grocery list is empty.')+btn('Add item','add:groceries','plus','text-btn'),iconBtn('add:groceries','Add grocery','plus'),'basket'),card('Grocery budget',selected.slice(0,7),'<div class="between"><span>Logged grocery expenses</span><b>'+money(actual)+' / '+money(monthBudget)+'</b></div>'+progress(actual,monthBudget,true)+'<div class="status-note">Uses grocery expenses logged in Finances.</div>'+btn('Set grocery budget','grocery-budget','edit','text-btn'),'','wallet'),card('Pantry inventory','Keep track of what you have at home.',list(p,r=>row('pantry',r,{meta:r.quantity+(r.date?' · expires '+fmt(r.date):''),desc:r.notes}),'No pantry items yet.'),iconBtn('add:pantry','Add pantry item','plus'),'basket'),card('Weekly meal plan',fmt(weekRange(selected)[0])+' – '+fmt(weekRange(selected)[1]),list(state.meals.filter(x=>x.date>=weekRange(selected)[0]&&x.date<=weekRange(selected)[1]).sort(dateSort),r=>row('meals',r,{meta:fmt(r.date)+' · '+r.meal,desc:r.notes}),'Plan meals for the week.'),iconBtn('add:meals','Add meal','plus'),'calendar',true),card('Food journal',fmt(selected),list(byDay('food'),r=>row('food',r,{meta:r.meal,desc:r.notes}),'No entries yet.')+btn('Add food entry','add:food','plus','secondary'),iconBtn('choose-date','Choose journal date','calendar'),'book',true))}
function faith(){let open=state.prayers.filter(x=>!x.answered),answered=state.prayers.filter(x=>x.answered);return head('Faith','',btn('New journal entry','add:journal'))+metrics(metric('Prayer requests',open.length,'heart'),metric('Answered prayers',answered.length,'spark'),metric('Gratitude entries',state.gratitude.length,'book'),metric('Journal entries',state.journal.length,'book'))+grid(card('Prayer requests','Keep your prayers close.',list(open,r=>row('prayers',r,{meta:fmt(r.date),desc:r.notes,check:'answered'}),'Add a prayer request when you are ready.'),iconBtn('add:prayers','Add prayer request','plus'),'heart'),card('Answered prayers','Remember what you have prayed for.',list(answered,r=>row('prayers',r,{meta:'Prayed '+fmt(r.date)+(r.answeredDate?' · answered '+fmt(r.answeredDate):''),desc:r.notes+(r.answer?'\nAnswer: '+r.answer:''),check:'answered'}),'Answered prayer requests will appear here.'),iconBtn('add:prayers','Add prayer','plus'),'spark'),card('Gratitude journal','Make space for what you are thankful for.',list([...state.gratitude].sort((a,b)=>dateSort(b,a)),r=>row('gratitude',r,{meta:fmt(r.date),desc:r.notes}),'Write down something you are grateful for.'),iconBtn('add:gratitude','Add gratitude','plus'),'book'),card('Personal journal','Your thoughts, reflections and memories.',list([...state.journal].sort((a,b)=>dateSort(b,a)),r=>row('journal',r,{meta:fmt(r.date),desc:r.notes}),'Start with a blank page.'),iconBtn('add:journal','Add journal entry','plus'),'book'))}
function travel(){if(tripId&&state.trips.some(t=>t.id===tripId))return tripDetail(state.trips.find(t=>t.id===tripId));let a=state.trips.sort((a,b)=>a.start.localeCompare(b.start));return head('Travel','',btn('New trip','add:trips'))+metrics(metric('Planned trips',a.length,'plane'),metric('Upcoming',a.filter(x=>x.end>=actualToday).length,'calendar'),metric('Travel budget',money(sum(a,'budget')),'wallet'),metric('Travel spending',money(sum(state.tripItems.filter(x=>x.kind==='Expense'))),'graph'))+grid(card('Your trips','Each trip has its own planner.',list(a,r=>'<div class="trip-card"><div><h3>'+esc(r.title)+'</h3><small>'+esc(r.destination)+' · '+esc(fmt(r.start))+' – '+esc(fmt(r.end))+'</small><span class="badge">'+esc(countdown(r))+'</span></div>'+btn('Open trip','trip:'+r.id,'','secondary')+'</div>','No trips planned yet.'),iconBtn('add:trips','Add trip','plus'),'plane',true),card('Travel bucket list','Places you dream of visiting.',list(state.bucket,r=>row('bucket',r,{meta:r.destination,desc:r.notes,check:'done'}),'Add a dream destination.'),iconBtn('add:bucket','Add destination','plus'),'spark',true))}
function tripDetail(t){let items=state.tripItems.filter(x=>x.trip===t.id),by=k=>items.filter(x=>x.kind===k),cost=sum(by('Expense')),packing=by('Packing'),add=k=>iconBtn('addtrip:'+k,'Add '+k,'plus');return '<div class="controls" style="margin-bottom:16px">'+btn('All trips','trip-back','','secondary')+btn('Edit trip','edit:trips:'+t.id,'edit','secondary')+btn('Delete trip','delete:trips:'+t.id,'trash','secondary')+'</div>'+head(t.title,t.destination+' · '+fmt(t.start)+' – '+fmt(t.end),'<span class="badge">'+esc(countdown(t))+'</span>','TRAVEL PLANNER')+metrics(metric('Trip budget',money(t.budget),'wallet'),metric('Spent',money(cost),'graph'),metric('Remaining',money(Number(t.budget)-cost),'wallet'),metric('Packed',packing.filter(x=>x.done).length+' / '+packing.length,'check'))+grid(card('Travel expenses','Budget progress',progress(cost,t.budget,true)+list(by('Expense'),r=>row('tripItems',r,{meta:fmt(r.date),amount:money(r.amount),desc:r.notes}),'No expenses logged.'),add('Expense'),'wallet'),card('Packing checklist','Everything you need to take.',list(packing,r=>row('tripItems',r,{check:'done',desc:r.notes}),'No packing items.'),add('Packing'),'check'),card('Flights & hotels','Keep reservations in one place.',list([...by('Flight'),...by('Hotel')],r=>row('tripItems',r,{meta:r.kind+' · '+fmt(r.date)+(r.time?' · '+formatTime(r.time):''),desc:r.notes}),'No reservations yet.')+'<div class="controls">'+btn('Add flight','addtrip:Flight','plus','secondary')+btn('Add hotel','addtrip:Hotel','plus','secondary')+'</div>','','plane'),card('Daily itinerary','Schedule activities throughout your trip.',list(by('Itinerary').sort(dateSort),r=>row('tripItems',r,{meta:fmt(r.date)+(r.time?' · '+formatTime(r.time):''),desc:r.notes}),'No activities planned.'),add('Itinerary'),'calendar'))}
function calendarPage(){return head('Calendar & Planner','Make time for the things that matter.',btn('Add activity','add:events'))+grid(calendarCard(),scheduleCard(),tasksCard(),card('Upcoming schedule','Future appointments, activities and reminders.',list(state.events.filter(x=>x.date>=selected).sort(dateSort).slice(0,15),r=>row('events',r,{meta:fmt(r.date)+' · '+formatTime(r.time)+' · '+r.type,desc:r.notes}),'No upcoming events.'),iconBtn('add:events','Add activity','plus'),'calendar'))}
/* Pink day-by-day design */
const displayName=()=>state.name?.trim()||'Alisia';
const bannerFonts=[['chancery','Chancery','Classic calligraphy'],['caveat','Caveat','Light handwriting'],['caveat-bold','Caveat Bold','Bold handwriting'],['cormorant','Cormorant Italic','Elegant italic']];
const activeFont=()=> 'great-vibes';

const shortDate=s=>dateObj(s).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
function shiftDate(s,n){let d=dateObj(s);d.setDate(d.getDate()+n);return dateKey(d)}
function weekLabel(s){let [a,b]=weekRange(s);let opts={month:'short',day:'numeric'};return dateObj(a).toLocaleDateString('en-US',opts)+' – '+dateObj(b).toLocaleDateString('en-US',{...opts,year:'numeric'})}
const doneLabel=()=>{let a=tasksFor();return a.filter(t=>t.done).length+'/'+a.length+' done'};
const mealsList=['Breakfast','Lunch','Dinner'];
const suppList=['Vitamins','Protein shake'];
const checked=(kind,label)=>!!day()[kind]?.[label];
function countChecked(kind,labels){return labels.filter(label=>checked(kind,label)).length}
function miniHeading(title,status=''){return '<div class="mini-heading"><h2>'+esc(title)+'</h2><span>'+esc(status)+'</span></div>'}
function taskForm(){return '<form class="task-form" data-form="task"><input name="title" maxlength="200" placeholder="Add a task..." aria-label="Task name"><button class="primary add-task" type="submit" aria-label="Add task">+</button></form>'}
function openQuickTask(title){let date=selected;let times=['No time'];let values={'No time':''};for(let h=0;h<24;h++)for(let m of [0,15,30,45]){let v=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'),label=formatTime(v);times.push(label);values[label]=v}openModal('Add task',[field('title','Task','text',{value:title}),field('time','Time','select',{options:times,value:'No time'})],v=>{if(!v.title.trim()){toast('Please enter a task.');return false}state.tasks.push({id:uid(),title:v.title.trim(),date,time:values[v.time]||'',repeat:'None',done:false})});$('saveModal').textContent='Add task';if(title)$('fields').querySelector('[name="time"]')?.focus()}
function simpleTasks(showUntimed=false){let a=tasksFor().sort(timeSort);return miniHeading('Daily to-do list',doneLabel())+(a.length?'<div class="daily-task-list">'+a.map(t=>'<div class="check-row task-row'+(t.done?' completed':'')+'"><button class="circle-check '+(t.done?'done':'')+'" aria-label="'+(t.done?'Mark incomplete':'Mark complete')+'" aria-pressed="'+!!t.done+'" data-act="toggle:tasks:'+t.id+':done">'+(t.done?icon('tick'):'')+'</button><div class="row-body"><button class="task-title-button row-title" data-act="edit:tasks:'+t.id+'" aria-label="Edit task: '+esc(t.title)+'">'+esc(t.title)+'</button>'+(t.time?'<small class="scheduled-time">'+esc(formatTime(t.time))+'</small>':showUntimed?'<small>No time set</small>':'')+'</div><button class="delete-task" aria-label="Delete task" data-act="quick-delete:'+t.id+'">×</button></div>').join('')+'</div>':empty('No tasks yet.'))+taskForm()}
function bottleGrid(){let d=day(),goal=Number(state.goals.water)||8;return '<div class="bottles">'+Array.from({length:Math.max(8,Math.min(goal,20))},(_,i)=>'<button type="button" class="bottle '+(i<d.water?'filled':'')+'" data-act="water:'+(i+1)+'" aria-label="Bottle '+(i+1)+'" aria-pressed="'+(i<d.water)+'"><span class="bottle-cap"></span><span class="bottle-body"><i></i><i></i></span></button>').join('')+'</div>'}
function waterStatus(){return (Number(day().water)||0)+'/'+(state.goals.water||8)+' bottles'}
function checkList(kind,labels){return '<div class="check-list">'+labels.map(label=>'<button type="button" class="check-row" data-act="check-daily:'+kind+':'+label+'" aria-pressed="'+checked(kind,label)+'"><span class="circle-check '+(checked(kind,label)?'done':'')+'">'+(checked(kind,label)?icon('tick'):'')+'</span><span>'+esc(label)+'</span></button>').join('')+'</div>'}
function intakeBlock(){return miniHeading('Meals & water')+'<div class="intake-section">'+miniHeading('Water',waterStatus())+bottleGrid()+'</div><div class="intake-section meal-section">'+miniHeading('Meals',countChecked('mealChecks',mealsList)+'/3 meals')+checkList('mealChecks',mealsList)+'</div>'}
function reminderDate(r,key){
  if(r.date>=key)return r.date;
  if(r.repeat==='Daily')return key;
  if(r.repeat==='Weekly')return shiftDate(key,(dateObj(r.date).getDay()-dateObj(key).getDay()+7)%7);
  return '';
}
function remindersCard(){
  let entries=state.events.filter(r=>r.type==='Reminder').map(r=>({r,date:reminderDate(r,selected)})).filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date)||timeSort(a.r,b.r));
  return miniHeading('Reminders')+list(entries,({r,date})=>row('events',r,{meta:[date===actualToday?'Today':fmt(date),r.time?formatTime(r.time):'No time set',r.repeat&&r.repeat!=='None'?r.repeat:''].filter(Boolean).join(' · '),desc:r.notes}),'No upcoming reminders.')+btn('Add reminder','add-reminder','plus','primary');
}
function plansFor(key=selected){
  let events=eventsFor(key).map(r=>({kind:'event',r,time:r.time||''}));
  let tripItems=state.tripItems.filter(r=>r.date===key&&['Flight','Hotel','Itinerary'].includes(r.kind)&&state.trips.some(t=>t.id===r.trip)).map(r=>({kind:'tripItem',r,time:r.time||''}));
  let trips=state.trips.filter(t=>t.start<=key&&t.end>=key).map(r=>({kind:'trip',r,time:''}));
  return [...events,...tripItems,...trips].sort(timeSort);
}
function calendarPlanRow({kind,r}){
  if(kind==='event')return row('events',r,{meta:[r.time?formatTime(r.time):'No time set',r.type,r.repeat&&r.repeat!=='None'?r.repeat:''].filter(Boolean).join(' · '),desc:r.notes});
  if(kind==='tripItem'){let t=state.trips.find(t=>t.id===r.trip);return row('tripItems',r,{meta:[r.time?formatTime(r.time):'No time set',r.kind,t?.title].filter(Boolean).join(' · '),desc:r.notes})}
  return '<div class="row"><div class="row-body"><div class="row-title">'+esc(r.title)+'</div><div class="row-meta">'+esc('Trip · '+r.destination+' · '+fmt(r.start)+' – '+fmt(r.end))+'</div></div>'+btn('Open trip','trip:'+r.id,'','secondary')+'</div>';
}
function calendarPlans(){return miniHeading('Plans')+list(plansFor(),calendarPlanRow,'No plans scheduled for this day.')+btn('Add plan','add-plan','plus','secondary')}
function openNewPlan(reminder){
  let fields=[title(reminder?'Reminder':'Plan'),dateField(),field('time','Time','time',{optional:true}),...(reminder?[]:[select('type','Type',['Activity','Appointment','Personal','Other'])]),repeat(),notes()];
  openModal(reminder?'Add reminder':'Add plan',fields,v=>{
    if(!v.title.trim()){toast('Please enter a name.');return false}
    state.events.push({id:uid(),...v,type:reminder?'Reminder':v.type});
  });
  $('saveModal').textContent=reminder?'Add reminder':'Add plan';
}
function homePink(){let a=tasksFor().sort(timeSort),events=eventsFor(),first=a.find(t=>!t.done)||events[0];return '<section class="welcome-banner"><div class="welcome-inner"><p class="welcome-label">Welcome</p><h1 class="font-'+activeFont()+'">'+esc(displayName())+'</h1><div class="welcome-bottom"><strong>'+doneLabel()+'</strong><p>Here’s your to-do list for the day. Let’s make it a good one.</p></div></div></section><section class="date-banner"><button class="date-banner-title" data-act="choose-date">'+esc(shortDate(selected))+'</button><p>'+esc(first?(first.time?formatTime(first.time)+' · ':'')+first.title:'No tasks scheduled')+'</p></section><div class="pink-home-grid"><div class="home-left-stack"><section class="pink-card">'+simpleTasks()+'</section><section class="pink-card reminders-card">'+remindersCard()+'</section></div><section class="pink-card">'+intakeBlock()+'</section></div>'}
function dateNavigator(label,prev,next){return '<div class="date-navigation">'+iconBtn(prev,'Previous date','left')+'<strong>'+esc(label)+'</strong>'+iconBtn(next,'Next date','right')+'</div>'}
const calendarTags=[['period','Period'],['work','Work'],['workout','Workout'],['travel','Travel']];
function calendarTagsFor(key){
  const marks=state.days[key]||{};
  const scheduledWorkout=state.workouts.some(r=>r.date===key);
  const scheduledTravel=state.trips.some(t=>t.start<=key&&t.end>=key)||
    state.tripItems.some(r=>r.date===key&&['Flight','Hotel','Itinerary'].includes(r.kind)&&state.trips.some(t=>t.id===r.trip));
  return {period:!!marks.period,work:!!marks.work,workout:marks.workout??scheduledWorkout,travel:marks.travel??scheduledTravel};
}
function calendarTagIcon(key){return '<i class="'+key+'-mark" aria-hidden="true"></i>'}
function calendarPink(){
  let offset=month.getDay(),last=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(),cells='';
  for(let i=0;i<Math.ceil((offset+last)/7)*7;i++){
    let d=new Date(month.getFullYear(),month.getMonth(),i-offset+1),k=dateKey(d),other=d.getMonth()!==month.getMonth();
    if(other){cells+='<span class="cal-empty"></span>';continue}
    let marks=calendarTagsFor(k),tags=calendarTags.filter(([key])=>marks[key]),taskCount=tasksFor(k).length,planCount=plansFor(k).length,has=taskCount||planCount||state.bills.some(r=>r.date===k);
    let tagClasses=tags.length?(tags.length===1?' single-tag':' multi-tag')+tags.map(([key])=>' tag-'+key).join(''):'';
    cells+='<button class="cal-day tint-'+((d.getDate()*7+Math.floor(d.getDate()/4))%5)+tagClasses+(k===calendarOpenDate?' selected':'')+(k===actualToday?' today':'')+(has?' has':'')+'" aria-label="'+esc(longDate(k)+tags.map(([,label])=>' · '+label).join('')+(taskCount?' · '+taskCount+(taskCount===1?' task':' tasks'):'')+(planCount?' · '+planCount+(planCount===1?' plan':' plans'):''))+'" aria-expanded="'+(k===calendarOpenDate)+'" '+(k===calendarOpenDate?'aria-controls="calendarDayDetails" ':'')+'data-act="calendar-day:'+k+'">'+d.getDate()+'<span class="day-marks">'+tags.map(([key])=>calendarTagIcon(key)).join('')+'</span></button>';
  }
  const marks=calendarTagsFor(selected);
  return '<section class="pink-card calendar-shell"><div class="calendar-heading"><h1>Calendar</h1>'+dateNavigator(month.toLocaleDateString('en-US',{month:'long',year:'numeric'}),'prev-month','next-month')+'</div><div class="calendar-legend">'+calendarTags.map(([key,label])=>'<span>'+calendarTagIcon(key)+label+'</span>').join('')+'</div><div class="pink-calendar">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>'<span class="weekday">'+x+'</span>').join('')+cells+'</div>'+(calendarOpenDate===selected?'<section id="calendarDayDetails" class="selected-day"><div class="selected-header"><div><h2>'+esc(shortDate(selected))+'</h2><p>'+doneLabel()+'</p></div>'+btn('Open daily planner','nav:planner','')+'</div><div class="calendar-mark-actions">'+calendarTags.map(([key,label])=>'<button class="mark-button" data-act="mark-day:'+key+'" aria-pressed="'+!!marks[key]+'">'+calendarTagIcon(key)+label+'</button>').join('')+'</div><section>'+simpleTasks(true)+'</section><section class="calendar-schedule">'+calendarPlans()+'</section><section class="calendar-intake">'+intakeBlock()+'</section></section>':'')+'</section>';
}
function plannerPink(){let a=tasksFor().sort((a,b)=>(a.time||'99').localeCompare(b.time||'99')),start=weekRange(selected)[0],tabs=Array.from({length:7},(_,i)=>{let k=shiftDate(start,i),d=dateObj(k);return '<button class="'+(k===selected?'chosen':'')+'" data-act="date:'+k+'" aria-pressed="'+(k===selected)+'">'+d.toLocaleDateString('en-US',{weekday:'short'})+'<strong>'+d.getDate()+'</strong></button>'}).join('');let lines=a.map(t=>'<div class="book-line" tabindex="0"><time>'+esc(t.time?formatTime(t.time):'')+'</time><span>'+esc(t.title)+'</span><button data-act="quick-delete:'+t.id+'" aria-label="Delete '+esc(t.title)+'">×</button></div>').join('')+Array.from({length:Math.max(0,10-a.length)},()=>'<div class="book-line blank"></div>').join('');return '<div class="planner-heading"><h1>Planner</h1>'+dateNavigator(weekLabel(selected),'prev-week','next-week')+'</div><div class="book-tabs">'+tabs+'</div><div class="book"><section class="book-paper book-left"><div class="book-title"><h2>'+dateObj(selected).toLocaleDateString('en-US',{weekday:'long'})+'</h2><p>'+dateObj(selected).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})+'</p></div>'+miniHeading('To-do list',doneLabel())+taskForm()+'<div class="book-lines">'+lines+'</div></section><div class="book-binding" aria-hidden="true">'+Array.from({length:12},()=>'<i></i>').join('')+'</div><section class="book-paper book-right"><div class="book-title"><h2>Daily progress</h2></div><div class="book-progress"><h3>Water</h3><p>'+(day().water||0)+' bottles</p></div><div class="book-progress"><h3>Meals</h3><p>'+esc(mealsList.filter(x=>checked('mealChecks',x)).join(', ')||'No meals recorded')+'</p></div><div class="notes-area"><h3>Notes</h3><textarea id="dailyNotes" aria-label="Daily notes" placeholder="Write a note...">'+esc(day().note||'')+'</textarea></div></section></div>'}
function streak(test){let k=selected,n=0;while(state.days[k]&&test(state.days[k])&&n<36600){n++;k=shiftDate(k,-1)}return n}
function wellnessPink(){let w=weekRange(selected),d=day(),wg=state.weeks?.[w[0]]||{},logged=state.workouts.filter(x=>x.date>=w[0]&&x.date<=w[1]),daysCount=wg.count??new Set(logged.map(x=>x.date)).size,weeklyGoal=wg.goal??state.goals.workouts??0,stepsTarget=d.stepGoal??state.goals.steps??0;let streaks=[['Water goal',streak(x=>x.water>=(state.goals.water||8))],['Meal goal',streak(x=>mealsList.every(m=>x.mealChecks?.[m]))],['Step goal',streak(x=>{let g=x.stepGoal??state.goals.steps;return g>0&&x.steps>=g})]];return '<div class="wellness-banner"><h1>Wellness</h1>'+dateNavigator(shortDate(selected),'prev-day','next-day')+'</div><div class="wellness-grid"><section class="pink-card">'+miniHeading('Meals',countChecked('mealChecks',mealsList)+'/3 meals')+checkList('mealChecks',mealsList)+'</section><section class="pink-card">'+miniHeading('Water intake',waterStatus())+bottleGrid()+'</section><section class="pink-card">'+miniHeading('Vitamins & protein shake')+'<p class="supp-count">'+countChecked('suppChecks',suppList)+'/2 done</p>'+checkList('suppChecks',suppList)+'</section><section class="pink-card">'+miniHeading('Steps',num(d.steps)+' steps')+'<form class="wellness-form" data-form="steps"><label>Steps today<input type="number" min="0" max="1000000" name="steps" value="'+(d.steps||0)+'" required></label><label>Daily goal<input type="number" min="1" max="1000000" name="goal" placeholder="Set goal" value="'+(stepsTarget||'')+'"></label><button class="primary" type="submit">Save</button></form>'+(stepsTarget?'<p class="goal-status">'+(d.steps>=stepsTarget?'Daily goal met!':num(Math.max(0,stepsTarget-(d.steps||0)))+' steps to goal')+'</p>':'')+'</section><section class="pink-card streak-card">'+miniHeading('Streaks','Consecutive days through selected date')+'<div class="streak-grid">'+streaks.map(([label,n])=>'<div><strong>'+n+'</strong><small>days</small><span>'+label+'</span></div>').join('')+'</div></section></div><div class="week-section-heading"><strong>'+esc(weekLabel(selected))+'</strong><div>'+iconBtn('prev-week','Previous week','left')+iconBtn('next-week','Next week','right')+'</div></div><div class="wellness-grid"><section class="pink-card">'+miniHeading('Workout days',daysCount+' days')+'<form class="wellness-form" data-form="workout"><label>Days worked out<input type="number" name="count" min="0" max="7" value="'+daysCount+'" required></label><label>Weekly goal<input type="number" name="goal" min="1" max="7" placeholder="Set goal" value="'+(weeklyGoal||'')+'"></label><button class="primary" type="submit">Save</button></form><p class="goal-status">'+(weeklyGoal?(daysCount>=weeklyGoal?'Weekly goal met!':Math.max(0,weeklyGoal-daysCount)+' days left to reach your goal'):'Set your weekly goal')+'</p><details class="more-wellness"><summary>Workout log</summary>'+list(logged,r=>row('workouts',r,{meta:fmt(r.date)+' · '+r.minutes+' min',desc:r.notes}),'No workouts logged.')+btn('Log workout','add:workouts','plus','secondary')+'</details></section></div><details class="pink-card month-history"><summary>Monthly habit history</summary>'+list(Object.entries(state.days).filter(([k,d])=>k.startsWith(selected.slice(0,7))&&(d.water||d.steps||Object.values(d.mealChecks||{}).some(Boolean))).sort((a,b)=>b[0].localeCompare(a[0])),([k,v])=>'<div class="row"><div class="row-body"><div class="row-title">'+esc(fmt(k))+'</div><div class="row-meta">'+(v.water||0)+' bottles · '+num(v.steps)+' steps · '+mealsList.filter(m=>v.mealChecks?.[m]).length+' meals</div></div>'+btn('Open','date:'+k,'','secondary')+'</div>','Your daily habit logs appear here.')+'</details>'}
const pages={home:homePink,planner:plannerPink,calendar:calendarPink,finance,health:wellnessPink,groceries,faith,travel};
function render(){document.querySelectorAll('[data-icon]').forEach(x=>x.innerHTML=icon(x.dataset.icon));$('nav').innerHTML=nav.map(([id,label])=>'<button data-act="nav:'+id+'" class="'+(id===tab?'active':'')+'" '+(id===tab?'aria-current="page"':'')+'>'+esc(label)+'</button>').join('');$('profileName').textContent=displayName()+"’s 2027";$('content').dataset.page=tab;$('content').innerHTML=pages[tab]();if(!storageOk)$('content').insertAdjacentHTML('afterbegin','<p class="status-note">Browser storage is unavailable. Export a backup in Settings.</p>');const m=$('financeMonth');if(m)m.onchange=()=>{if(m.value){financeMonth=m.value;render()}};syncHomeCelebrations()}
const field=(name,label,type='text',opts={})=>({name,label,type,...opts});
const dateField=()=>field('date','Date','date',{value:selected});
const notes=label=>field('notes',label||'Notes','textarea',{optional:true});
const amt=(name='amount',label='Amount ($)')=>field(name,label,'number',{min:0,step:'0.01'});
const select=(name,label,options)=>field(name,label,'select',{options});
const title=(label='Name')=>field('title',label);
const repeat=()=>select('repeat','Repeat',['None','Daily','Weekly']);
const schema={
tasks:()=>[title('Task'),dateField(),field('time','Time','time',{optional:true}),repeat()],
events:()=>[title('Activity'),dateField(),field('time','Time','time',{value:'09:00',optional:true}),select('type','Type',['Activity','Appointment','Reminder','Personal','Other']),repeat(),notes()],
transactions:()=>[title('Description'),select('type','Transaction type',['Expense','Income','Savings']),amt(),dateField(),select('category','Category',['Groceries','Dining','Housing','Utilities','Transportation','Shopping','Health','Entertainment','Travel','Salary','Savings','Other']),notes()],
bills:()=>[title('Bill name'),amt(),field('date','Due date','date',{value:financeMonth+'-01'}),notes()],
subscriptions:()=>[title('Subscription'),amt(),select('frequency','Billing frequency',['Monthly','Yearly','Weekly']),field('date','Next billing date','date',{value:selected}),notes()],
investments:()=>[title('Investment / account'),amt('amount','Total contributed ($)'),amt('value','Current value ($)'),dateField(),notes()],
groceries:()=>[title('Grocery item'),field('quantity','Quantity','text',{optional:true}),select('category','Category',['Produce','Meat & seafood','Dairy','Pantry','Frozen','Household','Other']),field('price','Estimated total cost ($)','number',{min:0,step:'0.01',value:0})],
pantry:()=>[title('Pantry item'),field('quantity','Quantity'),field('date','Expiration date','date',{optional:true}),notes()],
meals:()=>[title('Meal'),dateField(),select('meal','Meal type',['Breakfast','Lunch','Dinner','Snack']),notes('Ingredients or preparation')],
workouts:()=>[title('Workout'),dateField(),field('minutes','Duration (minutes)','number',{min:1,max:1440}),notes('Exercises or notes')],
food:()=>[title('Food or meal'),dateField(),select('meal','Meal type',['Breakfast','Lunch','Dinner','Snack']),notes('How did you feel?')],
prayers:()=>[title('Prayer request'),dateField(),notes('Prayer'),field('answer','Answer or reflection','textarea',{optional:true})],
gratitude:()=>[title('Grateful for'),dateField(),notes('Reflection')],
journal:()=>[title('Title'),dateField(),field('notes','Journal entry','textarea')],
trips:()=>[title('Trip name'),field('destination','Destination'),field('start','Departure date','date',{value:selected}),field('end','Return date','date',{value:selected}),field('budget','Trip budget ($)','number',{min:0,step:'0.01',value:0}),notes()],
bucket:()=>[title('Dream trip'),field('destination','Destination'),notes()],
};
const names={tasks:'task',events:'activity',transactions:'transaction',bills:'bill',subscriptions:'subscription',investments:'investment',groceries:'grocery item',pantry:'pantry item',meals:'meal',workouts:'workout',food:'food entry',prayers:'prayer request',gratitude:'gratitude entry',journal:'journal entry',trips:'trip',bucket:'destination',tripItems:'trip item'};
let modalHandler;
function openModal(heading,fields,handler,extra=''){$('modalTitle').textContent=heading;$('fields').replaceChildren();$('saveModal').hidden=false;$('saveModal').textContent='Save';modalHandler=handler;for(let f of fields){let label=document.createElement('label');label.className='field';label.append(document.createTextNode(f.label));let inp=document.createElement(f.type==='select'?'select':f.type==='textarea'?'textarea':'input');inp.name=f.name;inp.required=!f.optional;if(f.type==='select'){for(let opt of f.options){let o=document.createElement('option');o.textContent=opt;o.value=opt;inp.append(o)}}else if(f.type!=='textarea')inp.type=f.type;if(f.min!=null)inp.min=f.min;if(f.max!=null)inp.max=f.max;if(f.step!=null)inp.step=f.step;inp.value=f.value??(f.type==='select'?f.options[0]:'');if(f.type==='text')inp.maxLength=200;if(f.type==='textarea')inp.maxLength=20000;label.append(inp);$('fields').append(label)}if(extra)$('fields').insertAdjacentHTML('beforeend',extra);$('dialog').showModal();$('fields').querySelector('input,textarea,select')?.focus()}
$('modalForm').onsubmit=e=>{e.preventDefault();let values=Object.fromEntries(new FormData(e.target));for(let k in values)values[k]=values[k].trim();if(modalHandler(values)!==false){$('dialog').close();update();toast('Saved')}};
$('closeModal').onclick=$('cancelModal').onclick=()=>$('dialog').close();
function tripFields(kind,t){let a=[title(kind==='Packing'?'Item':kind==='Flight'?'Flight / airline':kind==='Hotel'?'Hotel / accommodation':kind==='Expense'?'Expense':'Activity')];if(kind!=='Packing')a.push(field('date','Date','date',{value:t.start}));if(['Flight','Hotel','Itinerary'].includes(kind))a.push(field('time','Time','time',{optional:true}));if(kind==='Expense')a.push(amt());a.push(notes(kind==='Flight'?'Flight number, departure, arrival & confirmation':kind==='Hotel'?'Address, check-in, check-out & confirmation':'Notes'));return a}
function editRecord(collection,id,kind){const r=id?state[collection].find(x=>x.id===id):null;if(id&&!r)return;let trip=state.trips.find(x=>x.id===(r?.trip||tripId)),type=r?.kind||kind;let fields=collection==='tripItems'?tripFields(type,trip):schema[collection]();if(r)fields=fields.map(f=>({...f,value:r[f.name]??f.value}));if(!r&&collection==='transactions')fields=fields.map(f=>f.name==='date'&&tab==='finance'?{...f,value:financeMonth+'-01'}:f);openModal((r?'Edit ':'Add ')+(collection==='tripItems'?type.toLowerCase():collection==='events'&&r?.type==='Reminder'?'reminder':names[collection]),fields,v=>{if(!v.title?.trim()){toast('Please enter a name.');return false}if(collection==='trips'&&v.end<v.start){toast('Return date must be on or after departure.');return false}for(let f of fields)if(f.type==='number')v[f.name]=Number(v[f.name]);if(r)Object.assign(r,v);else{let item={id:uid(),...v};if(collection==='tripItems')Object.assign(item,{trip:trip.id,kind:type});state[collection].push(item);if(collection==='trips'){tab='travel';tripId=item.id}}})}
function settings(){if(typeof window.openPlannerAccount==='function')window.openPlannerAccount()}
function exportBackup(){let b=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='daily-planner-2027-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);toast('Backup exported')}
$('importFile').onchange=async e=>{
  const file=e.target.files[0],owner=cloudSave;
  if(!file||!owner)return;
  try{
    const incoming=normalizePlanner(JSON.parse(await file.text()));
    if(owner!==cloudSave)return;
    if(!confirm('Replace the planner stored in your signed-in cloud account with this backup?'))return;
    incoming.theme=incoming.theme||state.theme;
    state=incoming;
    if(state.theme)window.plannerTheme?.applyAccount(state.theme);
    if($('dialog').open)$('dialog').close();
    update();toast('Backup imported; syncing to cloud.');
  }catch{toast('This is not a valid planner backup.')}finally{e.target.value=''}
};
function chooseDate(){openModal('Choose a date',[dateField()],v=>{pendingTodayReset=false;selected=v.date;month=dateObj(selected.slice(0,7)+'-01');financeMonth=selected.slice(0,7)})}
function adjustSteps(add){openModal(add?'Log steps':'Edit steps',[field('steps',add?'Steps to add':'Total daily steps','number',{min:add?1:0,max:1000000,value:add?'':day().steps})],v=>{day().steps=add?day().steps+Number(v.steps):Number(v.steps)})}
function doAction(raw){let [act,a,b,c]=raw.split(':');if(act==='add-reminder'||act==='add-plan'){openNewPlan(act==='add-reminder');return}if(act==='check-daily'){const d=day();d[a]??={};d[a][b]=!d[a][b];update();return}if(act==='mark-day'){if(calendarTags.some(([key])=>key===a)){day()[a]=!calendarTagsFor(selected)[a];update()}return}if(act==='quick-delete'){let t=state.tasks.find(t=>t.id===a);if(t?.repeat&&t.repeat!=='None'&&!confirm('Delete this repeating task and all its occurrences?'))return;state.tasks=state.tasks.filter(t=>t.id!==a);update();return}if(['prev-day','next-day','prev-week','next-week'].includes(act)){pendingTodayReset=false;selected=shiftDate(selected,(act.startsWith('prev')?-1:1)*(act.endsWith('week')?7:1));month=dateObj(selected.slice(0,7)+'-01');render();return}if(act==='nav'){if(a==='calendar'&&tab!=='calendar')calendarOpenDate=null;tab=a;tripId=null;render();window.scrollTo({top:0,behavior:'instant'});return}if(act==='add'){editRecord(a);return}if(act==='edit'){editRecord(a,b);return}if(act==='delete'){let item=state[a].find(x=>x.id===b);if(!item||!confirm('Delete "'+(item.title||'this entry')+'"?'))return;state[a]=state[a].filter(x=>x.id!==b);if(a==='trips'){state.tripItems=state.tripItems.filter(x=>x.trip!==b);tripId=null}update();return}if(act==='toggle'){let r=state[a].find(x=>x.id===b);if(!r)return;if(a==='tasks'&&r.date!==selected){r.completions=r.completions||{};r.completions[selected]=!r.completions[selected]}else{r[c]=!r[c];if(a==='prayers'&&c==='answered')r.answeredDate=r.answered?selected:''}update();return}if(act==='calendar-day'){pendingTodayReset=false;calendarOpenDate=calendarOpenDate===a?null:a;selected=a;financeMonth=a.slice(0,7);render();document.querySelector('[data-act="calendar-day:'+a+'"]')?.focus({preventScroll:true});return}if(act==='date'){pendingTodayReset=false;selected=a;month=dateObj(a.slice(0,7)+'-01');financeMonth=a.slice(0,7);render();return}if(act==='prev-month'||act==='next-month'){pendingTodayReset=false;calendarOpenDate=null;month.setMonth(month.getMonth()+(act==='prev-month'?-1:1));render();return}if(act==='today'){resetPlannerDate();render();return}if(act==='choose-date'){chooseDate();return}if(act==='water'){day().water=day().water===Number(a)?Number(a)-1:Number(a);update();return}if(act==='water-plus'||act==='water-minus'){day().water=Math.max(0,day().water+(act==='water-plus'?1:-1));update();return}if(act==='steps-add'||act==='steps-edit'){adjustSteps(act==='steps-add');return}if(act==='goals'){openModal('Wellness goals',[field('water','Daily glasses of water','number',{min:1,max:20,value:state.goals.water}),field('steps','Daily steps','number',{min:1,max:100000,value:state.goals.steps}),field('workouts','Weekly workouts','number',{min:1,max:21,value:state.goals.workouts})],v=>{for(let k in v)state.goals[k]=Number(v[k])});return}if(act==='saving-goal'){openModal('2027 savings goal',[field('amount','Annual target ($)','number',{min:0,step:'0.01',value:state.goals.savings})],v=>state.goals.savings=Number(v.amount));return}if(act==='budget'){let row=state.budgets.find(x=>x.month===financeMonth);openModal('Monthly budget',[field('amount','Planned expenses ($)','number',{min:0,step:'0.01',value:row?.amount??0})],v=>{if(row)row.amount=Number(v.amount);else state.budgets.push({month:financeMonth,amount:Number(v.amount)})});return}if(act==='grocery-budget'){let m=selected.slice(0,7),r=state.budgets.find(x=>x.month===m);openModal('Monthly grocery budget',[field('amount','Grocery budget ($)','number',{min:0,step:'0.01',value:r?.groceries??0})],v=>{if(r)r.groceries=Number(v.amount);else state.budgets.push({month:m,amount:0,groceries:Number(v.amount)})});return}if(act==='finfilter'){financeFilter=a;render();return}if(act==='trip'){tab='travel';tripId=a;render();window.scrollTo(0,0);return}if(act==='trip-back'){tripId=null;render();return}if(act==='addtrip'){editRecord('tripItems',null,a);return}if(act==='export'){exportBackup();return}if(act==='import'){$('importFile').click();return}}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(el){e.preventDefault();doAction(el.dataset.act)}});
document.addEventListener('submit',e=>{let f=e.target;if(!f.dataset.form)return;e.preventDefault();let v=Object.fromEntries(new FormData(f));if(f.dataset.form==='task'){openQuickTask(v.title?.trim()||'')}else if(f.dataset.form==='steps'){let d=day();d.steps=Number(v.steps);if(v.goal){d.stepGoal=Number(v.goal);state.goals.steps=Number(v.goal)}update();toast('Saved')}else if(f.dataset.form==='workout'){state.weeks??={};let k=weekRange(selected)[0];state.weeks[k]={count:Number(v.count),goal:Number(v.goal)||0};if(v.goal)state.goals.workouts=Number(v.goal);update();toast('Saved')}});
document.addEventListener('input',e=>{if(e.target.id==='dailyNotes'){day().note=e.target.value;save()}});
$('settings').onclick=$('mobileSettings').onclick=settings;

window.plannerBridge={
  defaults:()=>cloneData(defaults()),
  normalize:normalizePlanner,
  snapshot:()=>cloneData(state),
  legacy:legacyPlanner,
  connect(fn){clearCelebrationSession();resetPlannerDate();cloudSave=fn},
  disconnect(){cloudSave=null;clearCelebrationSession();state=defaults();$('content').textContent='';if($('dialog').open)$('dialog').close();resetPlannerDate();tab='home';tripId=null},
  replace(next,rerender=true){state=normalizePlanner(next);if(state.theme)window.plannerTheme?.applyAccount(state.theme);if(rerender)render()},
  setUsername(name){if(!cloudSave)return;state.name=name;update()},
  setTheme(theme){
    if(!cloudSave||!['pink','energy'].includes(theme))return false;
    window.plannerTheme?.applyAccount(theme);
    if(state.theme!==theme){state.theme=theme;save()}
    return true;
  },
  importPrevious(){const s=legacyPlanner();if(!s||!cloudSave)return false;const name=state.name,theme=state.theme;state={...s,name,theme};update();return true},
  exportBackup,
  importBackup:()=>$('importFile').click(),
  toast
};

// A fresh login, a restored browser tab, and returning from another app all
// start on the real local calendar day. Ordinary navigation does not reset it.
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)resumePlannerDate();
  syncHomeCelebrations();
});
window.addEventListener('pageshow',()=>{resumePlannerDate();syncHomeCelebrations()});
window.addEventListener('blur',()=>{windowWasInactive=true});
window.addEventListener('focus',()=>{
  if(windowWasInactive){windowWasInactive=false;resumePlannerDate();syncHomeCelebrations()}
});
document.addEventListener('focusout',()=>setTimeout(applyPendingDateReset,100));
$('dialog').addEventListener('close',()=>{applyPendingDateReset();syncHomeCelebrations()});
$('accountDialog').addEventListener('close',()=>{applyPendingDateReset();syncHomeCelebrations()});
// Also update if the planner remains open past local midnight.
setInterval(()=>{refreshCurrentDay();syncHomeCelebrations()},15000);

// If the module cannot load (for example, a stale mobile cache), keep a useful
// login/setup message on the screen instead of leaving just a wallpaper.
setTimeout(()=>{
  const message=$('authMessage'),form=$('authForm');
  if(message&&form&&form.hidden&&message.textContent==='Connecting securely…'&&$('authTitle')?.textContent==='Welcome back'){
    message.textContent='Account code has not loaded. Check your connection and make sure cloud.js and firebase-config.js were uploaded.';
  }
},15000);
