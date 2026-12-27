/* Renderer has no filesystem or network access. All writes go through a narrow IPC API. */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt = n => Number((n || 0).toFixed(2)).toString();
const plus = (day,n) => { const d=new Date(day+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const monday = day => plus(day,-((new Date(day+'T12:00Z').getUTCDay()+6)%7));
const dateLabel = day => new Date(day+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const longDate = day => new Date(day+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const timeLabel = t => {const [h,m]=t.split(':').map(Number); return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;};
const range = n => `${timeLabel(n.start)} – ${timeLabel(n.end)}${n.nextDay?' +1':''}`;
const initials = name => name.split(' ').slice(0,2).map(x=>x[0]).join('');
const today = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const CATEGORIES = ['Opening','Mid-Shift','Closing'];
const GROUP_LABEL = {Opening:'Open','Mid-Shift':'Mid',Closing:'Close'};
const dayName = day => DAYS[(new Date(day+'T12:00Z').getUTCDay()+6)%7];
const stamp = iso => iso ? new Date(iso).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : '';
let S, H, review=[], status={}, mode='home', week, selected=null, profile=null, tab='Vitals', focusDay='', boardFull=false, scrollToBoard=false, timer, lastSound=0;
let pendingScroll=null, lastNeed=null, viewTimer=null, wheel=null;
const overview=()=>S.settings.boardView!=='detail'&&!focusDay;
let lastMode=null, imp=null, affected=null, showArchived=false, editingVersion=null, availabilityDay=null, recovery=null;

async function call(command,payload) { const r=await window.genie.call(command,payload); if(!r.ok) throw Error(r.error); return r.value; }
function toast(text) { $('#toast').textContent=text; clearTimeout(timer); timer=setTimeout(()=>$('#toast').textContent='',5000); }
// ---------- Glass sounds ----------
// Sounds are made on the fly: glassy "peg" plinks, like pegs lighting up when a ball hits them. Each quick click rings one
// step higher on a bright pentatonic run (a combo); a pause resets it. Nothing is longer than SOUND_MAX seconds.
// Kinds: tick (quietest, rapid navigation), type (keystrokes), tap (clicks), soft (closing, removing, undo),
// success (saved/assigned), attention (blocked/failed), happy (clicking a good stat), womp (clicking a bad one).
const SOUND_MAX=.46;
const SOUND_GAP={tick:60,type:85,tap:70,soft:180,success:450,attention:450,happy:420,womp:420}, SOUND_GAIN={tick:.55,type:.35,tap:1,soft:.9,success:1,attention:.9,happy:1,womp:1}, soundAt={};
let chipCtx=null;
function chipAudio(){
 if(!chipCtx){ const C=window.AudioContext||window.webkitAudioContext; if(!C) return null; chipCtx=new C(); }
 if(chipCtx.state==='suspended') chipCtx.resume().catch(()=>{});
 return chipCtx;
}
// One peg: a bell-like tone (fundamental, a soft octave and a glassy upper partial, slightly detuned for shimmer) that
// lights up instantly and rings down, with a tiny click for the hit.
function peg(ctx,out,at,freq,{vol=.5,len=.3,bright=1}={}){
 const g=ctx.createGain(); g.gain.setValueAtTime(0,at); g.gain.linearRampToValueAtTime(vol,at+.004); g.gain.exponentialRampToValueAtTime(.0008,at+len);
 g.connect(out);
 for(const [ratio,amp,det] of [[1,1,0],[1,.5,6],[2,.35*bright,-4],[3.01,.18*bright,0],[5.4,.06*bright,0]]){
  const o=ctx.createOscillator(), a=ctx.createGain(); o.type='sine'; o.frequency.value=freq*ratio; o.detune.value=det; a.gain.value=amp;
  o.connect(a).connect(g); o.start(at); o.stop(at+len+.02);
 }
 const n=Math.ceil(ctx.sampleRate*.012), buf=ctx.createBuffer(1,n,ctx.sampleRate), d=buf.getChannelData(0);
 for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n);
 const src=ctx.createBufferSource(), f=ctx.createBiquadFilter(), cg=ctx.createGain(); src.buffer=buf; f.type='highpass'; f.frequency.value=4000; cg.gain.value=vol*.35*bright;
 src.connect(f).connect(cg).connect(out); src.start(at);
}
// The run of pegs: C major pentatonic from C5 up two octaves.
const PEG_SCALE=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.51,1567.98,1760,2093];
let pegStep=0, pegLast=0;
function nextPeg(){ const now=Date.now(); pegStep=now-pegLast>1200?0:Math.min(PEG_SCALE.length-1,pegStep+1); pegLast=now; return PEG_SCALE[pegStep]; }
const CHIP={
 tick:(c,o,t)=>peg(c,o,t,PEG_SCALE[Math.min(PEG_SCALE.length-1,pegStep+3)]*2,{vol:.16,len:.07,bright:.4}),
 type:(c,o,t)=>peg(c,o,t,2637,{vol:.1,len:.05,bright:.3}),
 tap:(c,o,t)=>peg(c,o,t,nextPeg(),{vol:.5,len:.32}),                                                   // one peg lights up
 soft:(c,o,t)=>peg(c,o,t,392,{vol:.4,len:.22,bright:.5}),                                              // a soft, low peg
 success:(c,o,t)=>{ peg(c,o,t,1046.5,{vol:.45,len:.3}); peg(c,o,t+.07,1567.98,{vol:.45,len:.34}); },   // two pegs: done
 attention:(c,o,t)=>{ peg(c,o,t,233.08,{vol:.5,len:.16,bright:.2}); peg(c,o,t+.14,220,{vol:.5,len:.2,bright:.2}); }, // a dull bonk-bonk
 happy:(c,o,t)=>[1046.5,1318.51,1567.98,2093].forEach((f,i)=>peg(c,o,t+i*.055,f,{vol:.42,len:i===3?.28:.18})), // a quick run of lit pegs
 womp:(c,o,t)=>[392,329.63,261.63].forEach((f,i)=>peg(c,o,t+i*.11,f,{vol:.45,len:i===2?.22:.14,bright:.25})) // pegs fading out, low and dull
};
function sound(kind='tap',force=false,volume) {
 const on=force||S?.settings?.sound; if(!on) return;
 const now=Date.now(); if(!force&&(now-(soundAt[kind]||0)<(SOUND_GAP[kind]??120)||now-lastSound<35)) return;
 soundAt[kind]=lastSound=now;
 try{
  const ctx=chipAudio(); if(!ctx) return;
  const out=ctx.createGain(); out.gain.value=Math.min(1,Math.max(0,(volume??S?.settings?.volume??.5)*(SOUND_GAIN[kind]??1)))*.6; out.connect(ctx.destination);
  const at=ctx.currentTime+.005; (CHIP[kind]||CHIP.tap)(ctx,out,at);
  out.gain.setValueAtTime(out.gain.value,at+SOUND_MAX-.03); out.gain.linearRampToValueAtTime(0,at+SOUND_MAX); // nothing runs past SOUND_MAX
 }catch{}
}
// Clicking a number that is coloured good (green, top, a win) plays a happy jingle; one coloured bad plays womp womp.
const GOOD_TONE=['good','top','win'], BAD_TONE=['bad','low','blocked','is-blocked','tier-critical'];
function statTone(el){
 for(let i=0;el&&el!==document.body&&i<5;i++,el=el.parentElement){
  const c=el.classList; if(!c) continue;
  if(BAD_TONE.some(t=>c.contains(t))) return 'womp';
  if(GOOD_TONE.some(t=>c.contains(t))) return 'happy';
 }
 return null;
}
// Click sound per data-action, chosen when the click lands. null = the outcome plays its own sound (saved() below, or the handler).
const ACTION_SOUND={'close-modal':'soft','close-drawer':'soft','cancel-edit-version':'soft','import-cancel':'soft','week-prev':'tick','week-next':'tick','tab':'tick','strike':null,'delete-writeup':null,'reuse-preview':'tick','undo-field':null,'undo':null,'remove':null,'assign':null,'select-need':null,'sound-preview':null,'import-apply':null,'delete-need':null,'delete-template':null,'delete-version':null,'delete-exception':null,'request-status':null,'demo':null,'backup':null,'export':null,'mark-reviewed':null,'restore-copy':null,'restore-file':null,'template-download':null,'employees-export':null};
// Sound for a completed save, by command. Field autosave confirms itself in runAutosave(); week switching only stores the week (its click/button already ticked).
const SAVE_SOUND={retime:'success',assign:'success',move:'success',saveNeed:'success',saveEmployee:'success',saveTemplate:'success',applyCopy:'success',demo:'success',markReviewed:'success',settings:'success',remove:'soft',undo:'soft',deleteNeed:'soft',clearWeek:'soft',deleteTemplate:'soft'};
function saveSound(command,payload,tone,result){ if(command==='settings'&&payload&&'lastWeek' in payload&&Object.keys(payload).length===1) return; sound(command==='saveEmployee'&&result?.affected?.length?'attention':tone||SAVE_SOUND[command]); } // attention when a save leaves existing assignments needing review
document.addEventListener('click',e=>{
 const tone=statTone(e.target); if(tone&&!e.target.closest?.('input,select,textarea,label')){ sound(tone); return; }
 const b=e.target.closest?.('button,[role=tab],summary');
 if(!b){ // every other mouse click still sounds: links and clickable cards tap, empty space ticks (inputs and labels sound through their own change/input events)
  const t=e.target; if(!t?.closest||t.closest('input,select,textarea,label,iframe,#craft-layer')) return;
  sound(t.closest('a,[role=button],[role=link],[data-id],[data-mode],[data-date],[onclick],[tabindex]')?'tap':'tick'); return;
 }
 if(b.disabled) return;
 const a=b.dataset?.action; if(a&&a in ACTION_SOUND){ if(ACTION_SOUND[a]) sound(ACTION_SOUND[a]); return; }
 if(b.type==='submit') return; // the saved result plays its own sound
 sound('tap');
},true);
document.addEventListener('change',e=>{
 const t=e.target; if(t.matches?.('input[type=range]')) return sound('tap',true,Number(t.value)); // live volume preview, even while sound is off
 if(t.matches?.('select,input[type=checkbox],input[type=radio],input[type=date],input[type=time],input[type=file]')) sound('tick');
},true);
$('#modal')?.addEventListener('cancel',()=>sound('soft')); // Escape closes the dialog
// Typing: every keystroke that changes a text, number, date or search field ticks softly; Tab/Shift+Tab ticks as focus moves.
document.addEventListener('input',e=>{const t=e.target; if(t.matches?.('textarea,input')&&!t.matches('[type=range],[type=checkbox],[type=radio],[type=file],[type=button],[type=submit],[type=reset],[type=color]')) sound('type');},true);
document.addEventListener('keydown',e=>{ if(e.key==='Tab'&&!e.ctrlKey&&!e.altKey&&!e.metaKey) sound('tick'); },true);
async function refresh() { S=await call('state');week ||= S.settings.lastWeek;H=await call('hours',week);review=await call('review',week);status=await call('weekStatus',week);document.body.classList.toggle('reduced',S.settings.reducedMotion);window.Backgrounds?.sync(S.settings); }
async function saved(command,payload,message,tone) { $('#save-state').textContent='Saving…';try{const v=await call(command,payload);await refresh();$('#save-state').textContent='Saved locally';if(message)toast(message);saveSound(command,payload,tone,v);return v;}catch(e){$('#save-state').textContent='Not saved, see message';throw e;} }
function options(values,current) {return values.map(v=>`<option ${v===current?'selected':''}>${esc(v)}</option>`).join('');}
function formFooter(label='Save locally', extra='') {return `<p class="form-error" role="alert"></p><div class="actions">${extra}<button type="button" data-action="close-modal">Cancel</button><button class="primary" type="submit">${label}</button></div>`;}
function modal(html) { const m=$('#modal');m.innerHTML=html;if(!m.open)m.showModal(); m.querySelector('input,select,button.primary')?.focus(); }
function confirmModal(title, body, label) {
  return new Promise(resolve=>{
    modal(`<form id="confirm-form"><h2>${esc(title)}</h2><p class="muted">${body}</p><div class="actions"><button type="button" data-action="close-modal">Cancel</button><button class="primary" type="submit">${esc(label)}</button></div></form>`);
    const m=$('#modal'), done=v=>{m.removeEventListener('close',onClose);resolve(v);}, onClose=()=>done(false);
    m.addEventListener('close',onClose);
    $('#confirm-form').addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();m.removeEventListener('close',onClose);m.close();resolve(true);},{once:true});
  });
}
function hideDrawer(){selected=null;$('#drawer').hidden=true;$('#app').classList.remove('with-drawer');}
const weekNeeds = () => S.needs.filter(n=>monday(n.date)===week);
const employeeName = id => S.employees.find(e=>e.id===id)?.name || 'Former employee';
const slotsFor = needId => S.slots.filter(s=>s.needId===needId);
const assignmentFor = slotId => S.assignments.find(a=>a.slotId===slotId);
const sortNeeds = list => [...list].sort((a,b)=>a.date.localeCompare(b.date)||CATEGORIES.indexOf(a.category)-CATEGORIES.indexOf(b.category)||a.start.localeCompare(b.start));

function focusKey(){
  const act=document.activeElement;
  if($('#modal')?.open||!act||act===document.body) return act===document.body&&mode==='schedule'&&lastNeed?'need:'+lastNeed:null;
  const card=act.closest?.('.need');
  if(card) return 'need:'+card.dataset.id;
  if(act.closest?.('#drawer')&&mode==='schedule') return 'need:'+(selected||lastNeed);
  if(act.dataset?.action) return 'a:'+act.dataset.action+'|'+(act.dataset.id||'');
  return act.id?'#'+act.id:null;
}
function restoreFocus(key){
  if(!key) return;
  if(key.startsWith('need:')){
    const id=key.slice(5);
    let target=[...document.querySelectorAll('.board .need')].find(c=>c.dataset.id===id);
    if(!target){ // the need is gone (removed, moved, or the day changed): land on the nearest card instead of the page body
      const days=[...document.querySelectorAll('.board .day')];
      target=(days.find(d=>d.contains(document.activeElement))||days.find(d=>d.querySelector('.need')))?.querySelector('.need')||document.querySelector('.board .need')||document.querySelector('[data-action="new-need"]');
    }
    target?.focus({preventScroll:true});
  } else if(key.startsWith('a:')){
    const [action,id]=key.slice(2).split('|');
    (document.querySelector(`[data-action="${action}"][data-id="${id}"]`)||(!id&&document.querySelector(`[data-action="${action}"]`)))?.focus({preventScroll:true});
  } else document.getElementById(key.slice(1))?.focus({preventScroll:true});
}
function viewSnapshot(){return {week,focusDay,selected,boardScroll:$('.board')?.scrollLeft||0,pageScroll:window.scrollY};}
function saveView(now){
  if(mode!=='schedule'||!S) return;
  clearTimeout(viewTimer);
  const go=()=>call('settings',{lastView:viewSnapshot()}).catch(()=>{});
  if(now) go(); else viewTimer=setTimeout(go,300);
}
function restoreView(){
  const v=S.settings.lastView;
  if(!v||v.week!==week) return;
  focusDay=v.focusDay&&monday(v.focusDay)===week?v.focusDay:'';
  selected=S.needs.some(n=>n.id===v.selected&&monday(n.date)===week)?v.selected:null;
  pendingScroll={left:v.boardScroll,top:v.pageScroll};
}
async function render() {
  hideStats();
  const focusBefore=focusKey();
  const scroll=$('.board')?.scrollLeft||0, pageScroll=window.scrollY;
  $('#app').classList.toggle('with-drawer',!!selected&&mode==='schedule');
  $('#app').classList.toggle('overview-view',mode==='schedule'&&overview());
  document.body.classList.toggle('home-page',mode==='home'); // the home screen is only the burger: one screen, no scrolling
  $('#drawer').hidden=!(selected&&mode==='schedule');
  document.body.classList.toggle('board-fs',boardFull&&mode==='schedule');
  document.querySelectorAll('header nav button,#settings-nav').forEach(b=>b.classList.toggle('current',b.dataset.mode===mode||(b.dataset.mode==='roster'&&['profile','import'].includes(mode))||(b.dataset.mode==='tools'&&(['tool-pdf','tool-ico','tool-filee'].includes(mode)||mode.startsWith('craft-')))||(b.dataset.mode==='schedule'&&mode==='review')));
  if(mode==='home') home();
  const locked=lkGuarded(mode)&&!(await lockInfo()).unlocked; // Employee Database password (lock.js)
  if(locked) lockPage(LK);
  if(mode==='schedule'){ board(); window.QxQ?.paintBoard?.(); paintTrace(); paintHighlight(); }
  if(mode==='roster'&&!locked) roster();
  if(mode==='profile'&&!locked) employeeProfile();
  if(mode==='review') reviewPage();
  if(mode==='settings') settings();
  if(mode==='import'&&!locked) importPage();
  if(mode==='shopper') shopperPage();
  if(mode==='blendex') blendexPage();
  if(mode==='sales') salesPage();
  if(mode==='foodsafety') foodSafetyPage();
  if(mode==='ordering') orderingPage();
  if(mode==='forecast') forecastPage();
  if(mode==='study') studyPage();
  if(mode==='wip') wipPage();
  if(mode==='tools') toolsHub();
  if(mode==='tool-pdf') pdfPage();
  if(mode==='tool-ico') icoPage();
  if(mode==='tool-filee') fileePage();
  if(mode.startsWith('craft-')) craftPage(mode.slice(6));
  placeCrafts();
  if($('.board')) $('.board').scrollLeft=scroll;
  window.scrollTo(0,lastMode===mode?pageScroll:0);
  lastMode=mode;
  if(mode==='schedule'){ fitBoard(); statsLookups(); }
  if(pendingScroll&&mode==='schedule'){ if($('.board')) $('.board').scrollLeft=pendingScroll.left; window.scrollTo(0,pendingScroll.top); pendingScroll=null; }
  if(selected&&mode==='schedule') await drawer();
  if(mode==='schedule') restoreFocus(focusBefore);
  if(pad.reenterAt&&Date.now()-pad.reenterAt<2500&&selected&&mode==='schedule'&&!$('#modal').open){pad.reenterAt=0;padFocusDrawer();}
  saveView();
  if(mode==='profile'&&!locked&&tab==='Availability') await availabilityPreview();
  if(mode==='profile'&&!locked&&tab==='Overview') await overviewLive();
  if(mode==='settings') await recoveryList();
  if(mode==='settings') await lockSettingsPanel();
  if(mode==='settings'&&typeof updatesSettingsPanel==='function') await updatesSettingsPanel();
}

// ---------- Main Menu ----------
// The burger (ui/vendor/brioche-menu.js): hover it and the toppings lift apart, click one to open its page. Toppings run
// top to bottom; one without a page yet ("go" left out) opens the work-in-progress page.
// The main menu is a burger built in this order, top to bottom; each topping opens one section. The buns have no
// label, so they are part of the burger but not menu entries.
const BURGER_MENU=[
 {kind:'crown',label:''},
 {kind:'mayo',label:'Scheduling',note:'Decide who works when',go:'schedule'},
 {kind:'lettuce',label:'Employee Database',note:'Everything employee related is here',go:'roster'},
 {kind:'pickle',label:'Secret Shopper Tracker',note:'Track shop performances for the store and employees',go:'shopper'},
 {kind:'tomato',label:'Blendex Tracker',note:'See how you compare to the rest',go:'blendex'},
 {kind:'cheddar',label:'COGS Tracker',note:'Easily track food waste'},
 {kind:'beef',label:'Sales/Labor Statistics',note:'See when and where we need more or less people',go:'sales'},
 {kind:'mushroom',label:'Food Safety Tracker',note:'Scores, misses and trends from your audits',go:'foodsafety'},
 {kind:'dicedOnion',label:'Study/Promotional Material',note:'Study, quiz and promotional resources',go:'study'},
 {kind:'mustard',label:'Ordering',note:'Build the truck order from the order guide',go:'ordering'},
 {kind:'ketchup',label:'Extra Tools',note:'A little help never hurt',go:'tools'},
 {kind:'heel',label:''},
];
let burger=null, burgerHost=null, wipItem=null;
function home(){
 $('#app').innerHTML=`<div class="burger-home"><div id="burger-slot" class="burger-slot"></div></div>`;
 mountBurger($('#burger-slot'));
}
// The burger is built once (its textures take a moment to bake) and moved back into each new home screen.
function mountBurger(slot){
 if(!burgerHost){
  const host=document.createElement('nav');host.className='burger-menu';host.setAttribute('aria-label','Main menu');
  burger=window.BriocheMenu?.mount?.(host,{items:BURGER_MENU,onSelect:openTopping,reduced:()=>!!S?.settings?.reducedMotion})||null;
  if(burger) burgerHost=host;
 }
 if(burgerHost){slot.appendChild(burgerHost);return;}
 // No WebGL 2: the same toppings as a plain list.
 slot.innerHTML=`<nav class="burger-fallback" aria-label="Main menu">${BURGER_MENU.map((m,i)=>m.label?`<button class="mode" data-action="topping" data-id="${i}"><h2>${esc(m.label)}</h2><p>${esc(m.note)}</p></button>`:'').join('')}</nav>`;
}
async function openTopping(i){
 const m=BURGER_MENU[i]; if(!m||!m.label) return;
 sound('tick');
 if(m.go) await navigate(m.go);
 else {wipItem=m;await navigate('wip');}
}
function wipPage(){
 const m=wipItem||{label:'This page',note:''};
 $('#app').innerHTML=`<div class="wip-page"><div class="eyebrow">Work in progress</div><h1>${esc(m.label)}</h1>${m.note?`<p class="muted">${esc(m.note)}</p>`:''}<p>This page is still a work in progress. Check back later.</p><button class="primary" data-action="home">← Return to main menu</button></div>`;
}
// Every section as a card: shown in Settings so they can still be picked from there.
const modesHtml=()=>`<div class="modes"><button class="mode" data-action="schedule"><span class="mode-icon"><svg class="clock-ico line-ico" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/></svg></span><h2>Scheduling <span aria-hidden="true">↗</span></h2><p>Decide who suffers when.<br>Hope they show up.</p></button><button class="mode" data-action="roster"><span class="mode-icon"><svg class="clock-ico line-ico" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.3 3.3 0 0 1 0 6.6"/><path d="M18 14.8c2 .7 3.2 2.5 3.5 5.2"/></svg></span><h2>Employee Database <span aria-hidden="true">↗</span></h2><p>Everyone you employ,<br>and the hours they'd rather not.</p></button><button class="mode" data-action="shopper"><span class="mode-icon"><svg class="clock-ico line-ico" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/><path d="M8 10.5l1.8 1.8L13.2 9"/></svg></span><h2>Secret Shopper <span aria-hidden="true">↗</span></h2><p>Who earned a bonus<br>on the one day someone was watching.</p></button><button class="mode" data-action="blendex"><span class="mode-icon"><svg class="clock-ico line-ico" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4"/><path d="M17 6h3a3 3 0 0 1-3 4"/></svg></span><h2>Blendex <span aria-hidden="true">↗</span></h2><p>Where Shirley ranks,<br>monthly and weekly, for better or worse.</p></button><button class="mode" data-action="study"><span class="mode-icon"><svg class="clock-ico line-ico" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M3 5.5c2.8-1.2 5.8-1 9 1 3.2-2 6.2-2.2 9-1V19c-2.8-1.2-5.8-1-9 1-3.2-2-6.2-2.2-9-1z"/><path d="M12 6.5V20"/></svg></span><h2>Study Mode <span aria-hidden="true">↗</span></h2><p>Quizzes, checklists and audits,<br>so the exam can't surprise you twice.</p></button><button class="mode" data-action="tools"><span class="mode-icon"><svg class="clock-ico line-ico" viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0 5 5L21 12.6 12.6 21a2.1 2.1 0 0 1-3-3L18 9.6"/><path d="M14.7 6.3 9 12"/><path d="M3 3l4 4"/><path d="M6 3 3 6l3 3 3-3"/></svg></span><h2>Extra Tools <span aria-hidden="true">↗</span></h2><p>Office apps and 98 small tools,<br>none of which will fix Saturday.</p></button></div>`;
function statusText(){
  const parts=[];
  if(status.reviewedAt) parts.push(status.changedSinceReview?'changed since local review':'reviewed locally');
  if(status.exportedAt) parts.push(status.changedSinceExport?'changed since export':'exported');
  return parts.length?' · '+parts.join(' · '):'';
}

// ---------- Allocated hours (synced in the background from the hours site; cached for offline use) ----------
let HRS=null;
const hoursWeek=()=>HRS?.weeks?.[week]||null;
const syncedLabel=iso=>iso?new Date(iso).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
const plannedHours=()=>weekNeeds().reduce((sum,n)=>sum+(H.needs[n.id]||0)*n.count,0);
// Allocated = Target + Prep + Closing (confirmed by the manager), per day and for the week.
// Target hours already include the prep and closing hours (the guide lists them only to show how target is made up).
// The guide adds 1 hour on truck delivery days and 1 hour on boil-out days; those weekdays come from the Auto-generate shift rules.
const extraDays=()=>{const g=S?.settings?.salesGen||{};return{truck:Array.isArray(g.truckDays)?g.truckDays:[1,4],boil:Array.isArray(g.boilDays)?g.boilDays:[]};};
const wkday=date=>(new Date(date+'T12:00:00').getDay()+6)%7;
const allocExtra=d=>{const x=extraDays(),i=wkday(d.date);return{truck:x.truck.includes(i)?1:0,boil:x.boil.includes(i)?1:0};};
const allocDay=d=>{const e=allocExtra(d);return (d.target||0)+e.truck+e.boil;};
const allocWeek=w=>{const a={target:0,prep:0,closing:0,truck:0,boil:0};for(const d of w.days){if(d.target==null)continue;const e=allocExtra(d);a.target+=d.target||0;a.prep+=d.prep||0;a.closing+=d.closing||0;a.truck+=e.truck;a.boil+=e.boil;}a.total=a.target+a.truck+a.boil;return a;};
function dayAlloc(day){const d=hoursWeek()?.days.find(x=>x.date===day);return d&&d.target!=null?` · ${fmt(allocDay(d))} h allocated`:'';}
function hoursStripHtml(){
 if(!HRS) return '<div id="hours-strip" class="hours-strip" hidden></div>';
 const w=hoursWeek(), failed=HRS.lastAttempt&&!HRS.lastAttempt.ok, store=HRS.stores.find(x=>x.code===HRS.storeCode);
 const options=`<label class="hours-store">Store<select id="hours-store" aria-label="Store for allocated hours">${HRS.storeCode?'':'<option value="">Choose your store…</option>'}${HRS.stores.map(x=>`<option value="${esc(x.code)}" ${x.code===HRS.storeCode?'selected':''}>${esc(x.label)}</option>`).join('')}</select></label>`;
 let body;
 if(!HRS.stores.length) body=`<span><strong>Allocated hours</strong> · not synced yet${failed?` — ${esc(HRS.lastAttempt.error)}`:''}</span>`;
 else if(!HRS.storeCode) body=`<span><strong>Allocated hours</strong> · choose your store to see its hours</span>${options}`;
 else if(!w) body=`<span><strong>Allocated hours</strong> · ${esc(store?.label||'')} · none published for this week</span>${options}`;
 else {
  const a=allocWeek(w), total=a.total, planned=plannedHours(), diff=planned-total;
  const adds=[a.truck?`${fmt(a.truck)} truck`:'',a.boil?`${fmt(a.boil)} boil-out`:''].filter(Boolean);
  body=`<span><strong>Allocated hours</strong> · ${esc(w.label)} · ${fmt(total)} h this week (${fmt(a.target)} target${adds.length?` + ${adds.join(' + ')}`:''}; target already covers ${fmt(a.prep)} prep + ${fmt(a.closing)} closing)${planned?` · planned ${fmt(planned)} h (${fmt(Math.abs(diff))} h ${diff>0?'over':'under'})`:''}</span>${options}`;
 }
 const canSync=HRS.canSync!==false;
 if(!HRS.stores.length&&!canSync) body=`<span><strong>Allocated hours</strong> · upload this week's Team Labor Guide (.xlsx) to see them</span>`;
 const when=!canSync?(HRS.lastSuccess?`Uploaded ${syncedLabel(w?.syncedAt||HRS.lastSuccess)}`:''):failed?`Offline — showing hours synced ${syncedLabel(HRS.lastSuccess)||'never'}`:`Synced ${syncedLabel(w?.syncedAt||HRS.lastSuccess)||'never'}`;
 return `<div id="hours-strip" class="hours-strip" role="status">${body}${when?`<span class="muted">${esc(when)}</span>`:''}${canSync?'<button type="button" class="tiny" data-hours="sync" aria-label="Sync allocated hours now">Sync now</button>':''}<button type="button" class="tiny" data-hours="upload" title="Use the Team Labor Guide .xlsx when syncing is not available" aria-label="Upload the Team Labor Guide workbook">Upload .xlsx</button></div>`;
}
// Internet is required: if the hours site cannot be reached, a blocking screen offers Retry. Nothing is closed or changed underneath, so no data is lost.
function paintGate(){
 const blocked=!!(HRS?.checked&&HRS.lastAttempt&&!HRS.lastAttempt.ok&&HRS.lastAttempt.network);
 let gate=$('#offline-gate');
 for(const el of [$('header'),$('#app'),$('aside')]) if(el) el.inert=blocked;
 if(!blocked){ gate?.remove(); return; }
 if(!gate){
  gate=document.createElement('div');gate.id='offline-gate';gate.setAttribute('role','alertdialog');gate.setAttribute('aria-modal','true');gate.setAttribute('aria-labelledby','gate-title');gate.setAttribute('aria-describedby','gate-body');
  document.body.append(gate);
 }
 const retrying=gate.dataset.busy==='1';
 gate.innerHTML=`<div class="gate-card"><div class="eyebrow">No connection</div><h1 id="gate-title">Internet connection required</h1><p id="gate-body" class="muted">BurgerBoss needs to reach the allocated-hours site (${esc(HRS.site)}) each time it opens. Check this device's internet connection, then try again. Your schedule and employee records are safe on this device and will be exactly as you left them.</p><p class="subtle">${esc(HRS.lastAttempt.error)}${HRS.lastAttempt.detail?` (${esc(HRS.lastAttempt.detail)})`:''}</p><button id="gate-retry" class="primary" data-hours="retry" ${retrying?'disabled':''}>${retrying?'Checking…':'Try again'}</button> <button type="button" data-hours="upload" ${retrying?'disabled':''}>Upload the labor guide (.xlsx)</button></div>`;
 if(!gate.contains(document.activeElement)) $('#gate-retry')?.focus();
}
function paintHours(){
 paintGate();
 const strip=$('#hours-strip'); if(strip&&mode==='schedule') strip.outerHTML=hoursStripHtml();
 document.querySelectorAll('.alloc[data-day]').forEach(el=>{el.textContent=dayAlloc(el.dataset.day);});
}
async function loadHours(){try{HRS=await call('hoursState');paintHours();}catch{/* allocated hours are optional */}}
window.genie.onHours?.(view=>{HRS=view;paintHours();if(mode==='forecast')forecastPage();});
// Full screen. Desktop: a remembered setting (the window itself is controlled by the app; F11 also toggles it). Web: the browser's Fullscreen API,
// which must be started by a click and cannot be remembered or restored at launch. iOS: nothing to offer, so the option is hidden.
const isDesktop=()=>!window.genie.platform;
const webFullscreenOk=()=>window.genie.platform==='web'&&!!document.fullscreenEnabled;
function fullscreenControl(s){
 if(isDesktop()) return `<h2>Display</h2><label class="check"><input name="fullscreen" type="checkbox" ${s.fullscreen!==false?'checked':''}>Open BurgerBoss full screen (F11 or Esc also leaves it)</label>`;
 if(webFullscreenOk()) return `<h2>Display</h2><div class="row"><button type="button" data-action="web-fullscreen">${document.fullscreenElement?'Leave full screen':'Enter full screen'}</button></div>`;
 return '';
}
window.genie.onFullscreen?.(on=>{ if(S?.settings) S.settings.fullscreen=on; const box=document.querySelector('#settings-form [name="fullscreen"]'); if(box) box.checked=on; });
document.addEventListener('fullscreenchange',()=>{ const b=document.querySelector('[data-action="web-fullscreen"]'); if(b) b.textContent=document.fullscreenElement?'Leave full screen':'Enter full screen'; });
document.addEventListener('change',e=>{ // the desktop checkbox takes effect straight away; Save preferences keeps it too
 if(e.target.name==='fullscreen'&&e.target.form?.id==='settings-form'&&isDesktop()) call('settings',{fullscreen:e.target.checked}).catch(err=>toast(err.message));
});
document.addEventListener('click',e=>{
 if(!e.target.closest?.('[data-action="web-fullscreen"]')) return;
 (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(err=>toast(err.message));
});
// Esc leaves full screen on desktop, but only when it has nothing else to close (dialogs, the side drawer and drags handle Esc first).
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||!isDesktop()||S?.settings?.fullscreen===false||$('#modal')?.open||selected||drag?.active||(boardFull&&mode==='schedule')) return;
 call('settings',{fullscreen:false}).catch(err=>toast(err.message));
});
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-hours="sync"],[data-hours="retry"],[data-hours="upload"]'); if(!b||b.disabled) return;
 if(b.dataset.hours==='upload'){
  try{const view=await call('hoursImportOpen');if(!view)return;HRS=view;paintHours();if(mode==='forecast')forecastPage();const w=hoursWeek();sound('success');toast(`Allocated hours loaded from the workbook (${HRS.stores.length} stores${w?` · ${w.label}`:''}).${HRS.storeCode?'':' Choose your store to see its hours.'}`);}
  catch(err){toast(`Could not read that workbook: ${err.message}`);sound('attention');}
  return;
 }
 if(b.dataset.hours==='retry'){const gate=$('#offline-gate');gate.dataset.busy='1';paintGate();try{HRS=await call('hoursSync');}catch(err){toast(err.message);}gate.dataset.busy='0';paintHours();return;}
 b.disabled=true;b.textContent='Syncing…';
 try{HRS=await call('hoursSync');paintHours();if(mode==='forecast')forecastPage();sound(HRS.lastAttempt?.ok?'success':'attention');toast(HRS.lastAttempt?.ok?'Allocated hours updated.':`Could not update allocated hours: ${HRS.lastAttempt?.error||'unknown error'} Showing the last synced hours.`);}
 catch(err){toast(err.message);paintHours();sound('attention');}
});
document.addEventListener('change',async e=>{
 if(e.target.id!=='hours-store') return;
 try{HRS=await call('hoursStore',{code:e.target.value||null});paintHours();if(mode==='forecast')forecastPage();if(mode==='settings')toast('Default store saved.');sound('success');}catch(err){toast(err.message);sound('attention');}
});

// ---------- Shift Needs board ----------
let fillState={week:null,complete:null};
function board(){
 const needs=weekNeeds(), slots=S.slots.filter(s=>needs.some(n=>n.id===s.needId)), assigned=S.assignments.filter(a=>slots.some(s=>s.id===a.slotId));
 const planned=needs.reduce((sum,n)=>sum+H.needs[n.id]*n.count,0), actual=assigned.reduce((sum,a)=>sum+H.needs[a.needId],0);
 const blocking=review.filter(r=>r.hard.length).length, reviewing=review.filter(r=>!r.hard.length&&r.review.length).length;
 const complete=slots.length&&assigned.length===slots.length;
 // Gold confetti (Originkit) the moment this week's last open slot is filled; not when a full week is merely opened.
 const celebrate=complete&&fillState.week===week&&fillState.complete===false; fillState={week,complete:!!complete};
 if(celebrate&&typeof Originkit!=='undefined') setTimeout(()=>Originkit.confetti(),250);
 $('#app').innerHTML=`<div class="row between"><div><div class="eyebrow">Scheduling / Local draft${esc(statusText())}</div><h1>Your week, a slow-motion series of compromises.</h1><span class="muted">Define the coverage. Then pick whoever hasn’t quit yet.</span></div><div class="row head-actions"><button type="button" data-export-open title="Save this week for Teamworx (a hand-off for a Claude agent) or as an image you can style">⇩ Export</button><button data-action="auto-generate" title="Make open Shift Needs from projected sales and the hours you have. Nobody is assigned.">✦ Auto-generate</button><button data-action="reuse">⧉ Reuse Shift Needs</button><button class="primary" data-action="new-need">＋ Add Shift Need</button></div></div>
 <div class="toolbar row between" data-ok-glide><div class="row"><button aria-label="Previous week" data-action="week-prev">←</button><label class="row week-label">Week of <input aria-label="Schedule week" id="week-date" type="date" value="${week}"></label><button aria-label="Next week" data-action="week-next">→</button></div><div class="row"><select id="focus-day" aria-label="Board view"><option value="">Whole week</option>${Array.from({length:7},(_,i)=>`<option value="${plus(week,i)}" ${focusDay===plus(week,i)?'selected':''}>${DAYS[i]} focus</option>`).join('')}</select><button data-action="toggle-view" aria-pressed="${overview()}" title="Overview fits every shift on screen; Detailed gives each card more room">${S.settings.boardView==='detail'?'▦ Fit week on screen':'☰ Detailed view'}</button>${focusDay?'':`<button data-action="toggle-full" aria-pressed="${boardFull}" title="Show the whole week full screen (Esc leaves it)">⛶ Full screen</button>`}<button type="button" class="hl-btn" data-hl-open aria-haspopup="dialog" aria-expanded="false" title="Highlight shifts by role, status, part of day or time">◎ Highlight</button><button data-action="undo" ${S.canUndo?'':'disabled'}>↶ Undo</button><button data-action="save-template" ${needs.length?'':'disabled'}>Save as template</button><button class="danger" data-action="clear-week" ${needs.length?'':'disabled'} title="Remove every Shift Need and assignment from this week">Clear week</button><button data-action="review">Review schedule</button></div></div>
 ${hoursStripHtml()}
 <div class="metrics"><div class="metric"><strong>${assigned.length} / ${slots.length}</strong><span>Slots filled</span></div><div class="metric"><strong>${slots.length-assigned.length}</strong><span>Still to fill</span></div><div class="metric"><strong>${fmt(planned)} h</strong><span>Planned coverage</span></div>${hoursWeek()?`<div class="metric"><strong>${fmt(allocWeek(hoursWeek()).total)} h</strong><span>Allocated hours</span></div>`:''}<div class="metric"><strong>${fmt(actual)} h</strong><span>Assigned shift spans</span></div><div class="metric ${blocking?'bad':''}"><strong>${blocking}</strong><span>Blocking conflicts</span></div><div class="metric"><strong>${reviewing}</strong><span>Assignments with review items</span></div></div>
 ${stCoverageNotice()}
 ${complete?`<p class="notice ${blocking?'bad':''}">${blocking?`Every slot has a name, but ${blocking} assignment${blocking===1?' has':'s have'} a blocking conflict. Open Review to resolve ${blocking===1?'it':'them'}.`:'Every slot is filled. Open Review for a final local check before exporting.'}</p>`:''}
 ${needs.length?'':`<div class="empty"><p>No Shift Needs for this week yet.<br>Add one with <strong>＋ Add Shift Need</strong>, or use <strong>Reuse Shift Needs</strong> to apply a template or copy another week.</p><div class="empty-actions"><button class="primary" data-action="use-standard">Use the standard week</button>${!S.employees.length&&!S.needs.length?'<button class="quiet" data-action="demo">Try a fictional three-person roster</button>':''}</div></div>`}
 ${teamBox()}
 <div class="board ${focusDay?'focused focus-groups':''} ${boardFull?'fs':''} ${overview()||(boardFull&&!focusDay)?'overview':''}">${Array.from({length:7},(_,i)=>{
 const day=plus(week,i);if(focusDay&&focusDay!==day)return '';
 const dayNeeds=sortNeeds(needs.filter(n=>n.date===day));
 const daySlots=dayNeeds.reduce((s,n)=>s+n.count,0), dayFilled=dayNeeds.reduce((s,n)=>s+slotsFor(n.id).filter(x=>assignmentFor(x.id)).length,0);
 let previous='';
 return `<section class="day" aria-label="${DAYS[i]}">${typeof salesLyHtml==='function'?salesLyHtml(day):''}<div class="day-title"><span class="day-name"><strong>${DAYS[i]}</strong><button type="button" class="day-info" data-action="day-info" data-id="${day}" aria-label="Who is off or unavailable on ${DAYS[i]}" title="Who is off or unavailable">i</button></span><span class="day-right"><time>${dateLabel(day)}</time>${focusDay?`<button type="button" class="tiny fs-btn" data-action="toggle-full" aria-pressed="${boardFull}" title="${boardFull?'Leave full screen (Esc)':'Show this day full screen'}">${boardFull?'✕ Exit full screen':'⛶ Full screen'}</button>`:''}</span></div><div class="day-total row between"><span>${fmt(dayNeeds.reduce((sum,n)=>sum+H.needs[n.id]*n.count,0))} h needed · ${dayFilled}/${daySlots}<span class="alloc" data-day="${day}">${esc(dayAlloc(day))}</span></span>${dayNeeds.length?`<button class="tiny quiet" data-action="copy-day" data-id="${day}" aria-label="Copy ${DAYS[i]}'s Shift Needs to other days">Copy</button>`:''}</div>${window.Sales?.dayHtml?.(day)||''}${(()=>{
  const card=(n,grouped)=>{
   const category=!grouped&&n.category!==previous?`<div class="category-label">${n.category}</div>`:'';previous=n.category;
   const ns=slotsFor(n.id),filled=ns.filter(s=>assignmentFor(s.id)).length;
   const rows=review.filter(r=>r.needId===n.id), hard=rows.some(r=>r.hard.length), rev=rows.some(r=>!r.hard.length&&r.review.length&&!r.acknowledged);
   const state=hard?'blocked':filled===n.count?'filled':filled?'partial':'';
   return `${category}<button class="need ${state} ${selected===n.id?'selected':''}" data-action="select-need" data-id="${n.id}" title="${esc(range(n)+' · '+n.category+' · '+n.role+(n.note?' · '+n.note:''))}" aria-label="${DAYS[i]} ${range(n)} ${n.category} ${esc(n.role)}, ${filled} of ${n.count} filled${hard?', blocking conflict':''}"><span class="need-time">${range(n)}</span><span class="need-role">${grouped?'':n.category+' · '}${esc(n.role)}${n.note?' · '+esc(n.note):''}</span>${(t=>t?`<span class="need-sales">${t}</span>`:'')(window.Sales?.needText?.(n))}${ns.map(slot=>{const a=assignmentFor(slot.id);const row=a&&rows.find(r=>r.slotId===slot.id),bad=row?.hard.length,ov=row?.overridden?.length;const ce=a&&S.employees.find(x=>x.id===a.employeeId);return `<span class="slot ${a?'filled':''} ${ce&&aboveCrew(ce)?'collar':''} ${bad?'bad':''} ${ov?'overridden':''}" ${a?`data-emp="${a.employeeId}"`:''} ${ov?`title="${esc(row.overridden.join(' '))}"`:''}>${a?(bad?'⛔ ':ov?'⚑ ':'✓ ')+esc(employeeName(a.employeeId)):'＋ Unfilled'}</span>`;}).join('')}<span class="need-status ${hard?'bad':''}">${filled} of ${n.count} filled${hard?' · ⛔ Conflict':rev?' · ⚠ Review':''}</span></button>`;};
  // Single-day focus: three columns side by side (Opening / Mid-Shift / Closing), grouped by each need's category.
  if(focusDay) return `<div class="groups">${CATEGORIES.map(cat=>{const list=dayNeeds.filter(n=>n.category===cat);return `<div class="group" data-group="${cat}"><div class="group-head"><strong>${GROUP_LABEL[cat]||cat}</strong><span>${fmt(list.reduce((sum,n)=>sum+H.needs[n.id]*n.count,0))} h · ${list.reduce((sum,n)=>sum+slotsFor(n.id).filter(x=>assignmentFor(x.id)).length,0)}/${list.reduce((sum,n)=>sum+n.count,0)}</span></div>${list.map(n=>card(n,true)).join('')||'<p class="group-empty">Nothing here.</p>'}</div>`;}).join('')}</div>`;
  return dayNeeds.map(n=>card(n,false)).join('');
 })()}<button class="add-day" data-action="new-need" data-id="${day}">＋ Shift Need</button></section>`;
 }).join('')}</div>${boardFull?fsStrip():''}<p class="subtle">Shift spans include all scheduled time; no breaks are deducted. Legal rules are not yet verified. This is a local draft, and exporting does not publish to Teamworx.</p>`;
}
// ---------- Team box: drag a name onto a shift ----------
let teamOpen=true;
// Home store: blank means the current (default) store. Workers from another store stay out of the Team box until they are loaned for the week.
const storeLabel=code=>HRS?.stores?.find(x=>x.code===code)?.label||code||'';
const atHome=e=>!e.homeStore||!HRS?.storeCode||e.homeStore===HRS.storeCode;
const loanedIds=()=>S.settings.loanWorkers?.[week]||[];
function teamPeople(){
 const loaned=new Set(loanedIds()), active=S.employees.filter(e=>e.active!==false);
 return {active,away:active.some(e=>!atHome(e)&&!loaned.has(e.id)),people:active.filter(e=>atHome(e)||loaned.has(e.id)).sort((a,b)=>a.name.localeCompare(b.name))};
}
// Anyone whose role ranks above Crew (Settings role list, lowest to highest) gets a shirt collar on their name bubble.
const topRole=e=>{const r=S.settings.roles||[];return [...(e.roles||[])].sort((x,y)=>r.indexOf(y)-r.indexOf(x))[0]||'';};
const aboveCrew=e=>{const r=S.settings.roles||[],base=Math.max(0,r.indexOf('Crew'));return (e.roles||[]).some(x=>r.indexOf(x)>base);};
const chipHtml=e=>{const h=H.employees[e.id]||0, loan=!atHome(e), lead=aboveCrew(e);return `<button type="button" class="chip${loan?' loan':''}${lead?' collar':''}" data-emp="${e.id}" aria-label="${esc(e.name)}${lead?`, ${esc(topRole(e))}`:''}${loan?`, loaned from ${esc(storeLabel(e.homeStore))}`:''}, ${fmt(h)} hours this week. Drag onto a shift to assign. Keyboard: select a shift and use the Fill this need panel." title="${loan?`On loan from ${esc(storeLabel(e.homeStore))}. `:''}Drag onto a shift">${esc(e.name)}<small>${loan?'loan · ':''}${fmt(h)} h</small></button>`;};
function teamBox(){
 const {active,away,people}=teamPeople();
 const chips=people.map(chipHtml).join('');
 const loanBtn=active.some(e=>!atHome(e))?`<button type="button" class="loan-btn" data-action="loan-worker">Loan Worker</button>`:'';
 return `<details class="team-box" id="team-box" ${teamOpen?'open':''}><summary><strong>Team</strong><span class="subtle">${people.length} on the roster · drag a name onto a shift to assign it. Shifts turn red where they can't work.</span></summary>${people.length?`<div class="team-chips">${chips}</div>`:'<p class="empty">Nobody on the roster yet. Add people in Employee Database, if you must.</p>'}${loanBtn?`<div class="loan-row">${loanBtn}<span class="subtle">${away?'Staff whose home store is elsewhere are hidden until you loan them.':'Everyone from other stores is on loan this week.'}</span></div>`:''}</details>`;
}
// Full-screen day: the same people as the Team box, laid along the bottom so they can be dragged onto Unfilled slots without leaving the screen.
function fsStrip(){
 const {people}=teamPeople();
 const exit=focusDay?'':`<button type="button" class="tiny fs-btn" data-action="toggle-full" title="Leave full screen (Esc)">✕ Exit full screen</button>`;
 return `<div class="fs-strip" role="group" aria-label="Team"><div class="fs-strip-top"><span class="fs-strip-hint">Drag a name onto an Unfilled slot. Rest on one for two seconds to see their numbers.</span><button type="button" class="tiny hl-btn" data-hl-open aria-haspopup="dialog" aria-expanded="false" title="Highlight shifts by role, status, part of day or time">◎ Highlight</button>${exit}</div><div class="fs-strip-chips">${people.map(chipHtml).join('')||'<span class="subtle">Nobody on the roster yet.</span>'}</div></div>`;
}
function loanModal(){
 const loaned=new Set(loanedIds()), list=S.employees.filter(e=>e.active!==false&&!atHome(e)).sort((a,b)=>a.name.localeCompare(b.name));
 modal(`<div class="eyebrow">Borrowed help</div><h2>Loan Worker</h2><p class="muted">People whose home store is not ${esc(storeLabel(HRS?.storeCode))}. Loaned workers join the Team box for the week of ${dateLabel(week)}.</p><div class="loan-list">${list.map(e=>`<div class="loan-item row between"><span><strong>${esc(e.name)}</strong><br><small class="subtle">Home: ${esc(storeLabel(e.homeStore))}</small></span><button type="button" data-action="loan-toggle" data-id="${e.id}">${loaned.has(e.id)?'Return':'Loan'}</button></div>`).join('')||'<p class="empty">Nobody has another home store.</p>'}</div><div class="actions"><button type="button" class="primary" data-action="close-modal">Done</button></div>`);
}
document.addEventListener('toggle',e=>{if(e.target.id==='team-box')teamOpen=e.target.open;},true);
const drag={pending:null,active:null,raf:0};
// Full screen: click a name bubble to trace every shift that person already has, in a laser red. Click again or Esc to clear.
let traceEmp=null;
function paintTrace(announce){
 if(!boardFull||mode!=='schedule') traceEmp=null;
 document.body.classList.toggle('tracing',!!traceEmp);
 for(const el of document.querySelectorAll('.trace,.traced,.tracing-chip')) el.classList.remove('trace','traced','tracing-chip');
 if(!traceEmp) return;
 const id=CSS.escape(traceEmp), slots=[...document.querySelectorAll(`.board .slot[data-emp="${id}"]`)];
 for(const sl of slots){ sl.classList.add('trace'); sl.closest('.need')?.classList.add('traced'); }
 for(const c of document.querySelectorAll(`.chip[data-emp="${id}"]`)) c.classList.add('tracing-chip');
 if(announce){
  const n=slots.length, when=focusDay?`on ${dayName(focusDay)}`:'this week', name=employeeName(traceEmp);
  toast(n?`${name}: ${n} shift${n===1?'':'s'} ${when}${focusDay?'':` (${fmt(H.employees[traceEmp]||0)} h)`}. Click the name again or press Esc to clear.`:`${name} isn't scheduled ${when} yet.`);
  sound('tick');
 }
}
document.addEventListener('click',e=>{
 const c=e.target.closest?.('.chip[data-emp]');
 if(!c||!boardFull||mode!=='schedule') return;
 traceEmp=traceEmp===c.dataset.emp?null:c.dataset.emp;
 paintTrace(!!traceEmp);
});
// ---------- Highlight shifts by filter ----------
// The Highlight button opens a small panel of filters. Shifts that match glow like a highlighter and the rest dim.
// Within a group any choice matches (Shift Lead or Team Lead); across groups every group must match (Shift Lead and open).
const HL={status:new Set(),roles:new Set(),parts:new Set(),timeOn:false,timeMode:'after',at:'18:00'};
const HL_STATUS=[['open','Open spots'],['filled','Fully filled'],['conflict','Conflicts']];
const HL_TIME=[['after','Working after'],['startAfter','Starting at or after'],['startBefore','Starting before'],['endBy','Done by']];
const hlActive=()=>HL.status.size||HL.roles.size||HL.parts.size||HL.timeOn;
const hlMin=t=>{const[h,m]=String(t||'0:0').split(':').map(Number);return h*60+(m||0);};
function hlMatch(n){
 if(HL.status.size){
  const filled=slotsFor(n.id).filter(x=>assignmentFor(x.id)).length;
  const conflict=!!document.querySelector(`.board .need.blocked[data-id="${CSS.escape(n.id)}"]`);
  if(!((HL.status.has('open')&&filled<n.count)||(HL.status.has('filled')&&filled>=n.count)||(HL.status.has('conflict')&&conflict))) return false;
 }
 if(HL.roles.size&&!HL.roles.has(n.role)&&!slotsFor(n.id).some(x=>{const a=assignmentFor(x.id);return a&&(S.employees.find(e=>e.id===a.employeeId)?.roles||[]).some(r=>HL.roles.has(r));})) return false;
 if(HL.parts.size&&!HL.parts.has(n.category)) return false;
 if(HL.timeOn){
  const start=hlMin(n.start); let end=hlMin(n.end); if(n.nextDay||end<=start) end+=1440;
  const t=hlMin(HL.at);
  const ok=HL.timeMode==='after'?end>t:HL.timeMode==='startAfter'?start>=t:HL.timeMode==='startBefore'?start<t:end<=t;
  if(!ok) return false;
 }
 return true;
}
function hlSummary(){
 const shown=weekNeeds().filter(n=>!focusDay||n.date===focusDay), hit=shown.filter(hlMatch);
 return {n:hit.length,slots:hit.reduce((s,n)=>s+n.count,0),hours:hit.reduce((s,n)=>s+(H.needs[n.id]||0)*n.count,0),of:shown.length,ids:new Set(hit.map(n=>n.id))};
}
function paintHighlight(){
 const on=mode==='schedule'&&hlActive();
 document.body.classList.toggle('highlighting',!!on);
 for(const el of document.querySelectorAll('.need.hl')) el.classList.remove('hl');
 const sum=on?hlSummary():null;
 if(sum) for(const el of document.querySelectorAll('.board .need[data-id]')) if(sum.ids.has(el.dataset.id)) el.classList.add('hl');
 for(const b of document.querySelectorAll('[data-hl-open]')){
  b.classList.toggle('on',!!on); b.setAttribute('aria-expanded',$('#hl-pop')?'true':'false');
  b.textContent=on?`◎ Highlight · ${sum.n}`:'◎ Highlight';
 }
 const c=$('#hl-count'); if(c) c.textContent=!on?'Choose what to highlight.':sum.n?`${sum.n} of ${sum.of} shift${sum.of===1?'':'s'} · ${sum.slots} spot${sum.slots===1?'':'s'} · ${fmt(sum.hours)} h`:`Nothing ${focusDay?'on '+dayName(focusDay):'this week'} matches.`;
}
function highlightPanel(){
 const roles=[...new Set([...(S.settings.roles||[]),...weekNeeds().map(n=>n.role)])].filter(Boolean);
 const chip=(group,v,label)=>`<button type="button" class="hl-chip" data-hl="${group}" data-v="${esc(v)}" aria-pressed="${HL[group].has(v)}">${esc(label)}</button>`;
 return `<div class="hl-head"><strong id="hl-title">Highlight shifts</strong><span id="hl-count" class="muted" role="status"></span></div>
 <fieldset><legend>Status</legend><div class="hl-chips">${HL_STATUS.map(([v,l])=>chip('status',v,l)).join('')}</div></fieldset>
 <fieldset><legend>Role <span class="subtle">· the shift’s role or anyone working it</span></legend><div class="hl-chips">${roles.map(r=>chip('roles',r,r)).join('')||'<span class="subtle">No roles yet.</span>'}</div></fieldset>
 <fieldset><legend>Part of day</legend><div class="hl-chips">${CATEGORIES.map(c=>chip('parts',c,c)).join('')}</div></fieldset>
 <fieldset><legend>Time</legend><div class="hl-time"><label class="check"><input type="checkbox" id="hl-time-on" ${HL.timeOn?'checked':''}>Only shifts</label><select id="hl-time-mode" aria-label="Which time to compare">${HL_TIME.map(([v,l])=>`<option value="${v}" ${HL.timeMode===v?'selected':''}>${l.toLowerCase()}</option>`).join('')}</select><input id="hl-time-at" type="time" step="900" value="${esc(HL.at)}" aria-label="Time"></div></fieldset>
 <div class="hl-actions"><button type="button" class="quiet" data-hl-clear>Clear</button><button type="button" class="primary" data-hl-done>Done</button></div>`;
}
function placeHighlight(pop,btn){
 const r=btn.getBoundingClientRect(), w=pop.offsetWidth, h=pop.offsetHeight, pad=12;
 let left=Math.min(Math.max(pad,r.right-w),innerWidth-w-pad), top=r.bottom+8;
 if(top+h>innerHeight-pad) top=Math.max(pad,r.top-h-8);
 pop.style.left=left+'px'; pop.style.top=top+'px';
}
let hlOpener=null;
function openHighlight(btn){
 closeHighlight();
 const pop=document.createElement('div'); pop.id='hl-pop'; pop.className='hl-pop'; pop.setAttribute('role','dialog'); pop.setAttribute('aria-labelledby','hl-title');
 pop.innerHTML=highlightPanel(); document.body.append(pop); hlOpener=btn;
 placeHighlight(pop,btn); paintHighlight();
 pop.querySelector('.hl-chip,input,select')?.focus();
}
function closeHighlight(refocus){
 const pop=$('#hl-pop'); if(!pop) return; pop.remove(); paintHighlight();
 if(refocus&&hlOpener?.isConnected) hlOpener.focus(); else if(refocus) document.querySelector('[data-hl-open]')?.focus();
 hlOpener=null;
}
function clearHighlight(){
 HL.status.clear();HL.roles.clear();HL.parts.clear();HL.timeOn=false;
 const pop=$('#hl-pop'); if(pop){for(const c of pop.querySelectorAll('.hl-chip')) c.setAttribute('aria-pressed','false'); const t=$('#hl-time-on'); if(t) t.checked=false;}
 paintHighlight();
}
document.addEventListener('click',e=>{
 const open=e.target.closest?.('[data-hl-open]');
 if(open){ if($('#hl-pop')) closeHighlight(); else { openHighlight(open); sound('tick'); } return; }
 const pop=$('#hl-pop'); if(!pop) return;
 if(!pop.contains(e.target)){ closeHighlight(); return; }
 const c=e.target.closest('.hl-chip');
 if(c){ const set=HL[c.dataset.hl], v=c.dataset.v; set.has(v)?set.delete(v):set.add(v); c.setAttribute('aria-pressed',set.has(v)); paintHighlight(); sound(set.has(v)?'tap':'soft'); return; }
 if(e.target.closest('[data-hl-clear]')){ clearHighlight(); sound('soft'); return; }
 if(e.target.closest('[data-hl-done]')) closeHighlight(true);
});
document.addEventListener('input',e=>{
 if(!e.target.closest?.('#hl-pop')) return;
 if(e.target.id==='hl-time-on') HL.timeOn=e.target.checked;
 if(e.target.id==='hl-time-mode'){ HL.timeMode=e.target.value; HL.timeOn=true; }
 if(e.target.id==='hl-time-at'&&e.target.value){ HL.at=e.target.value; HL.timeOn=true; }
 const t=$('#hl-time-on'); if(t) t.checked=HL.timeOn;
 paintHighlight();
});
addEventListener('resize',()=>{const pop=$('#hl-pop'),b=hlOpener?.isConnected?hlOpener:document.querySelector('[data-hl-open]'); if(pop&&b) placeHighlight(pop,b);});
const DRAG_HOLD=260, DRAG_SLOP=6, TOUCH_SLOP=10;
document.addEventListener('pointerdown',e=>{
 const chip=e.target.closest?.('.chip[data-emp]');
 if(!chip||mode!=='schedule'||(e.pointerType==='mouse'&&e.button!==0)||$('#modal').open||drag.active) return;
 clearTimeout(drag.pending?.timer);
 const p=drag.pending={id:chip.dataset.emp,sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,pointerId:e.pointerId,touch:e.pointerType!=='mouse',timer:0};
 // Touch needs a short press so a swipe over the Team box still scrolls the page.
 if(p.touch) p.timer=setTimeout(()=>{if(drag.pending===p) dragStart(p);},DRAG_HOLD);
});
document.addEventListener('pointermove',e=>{
 const a=drag.active;
 if(a){ if(e.pointerId===a.pointerId) dragMove(e.clientX,e.clientY); return; }
 const p=drag.pending; if(!p||e.pointerId!==p.pointerId) return;
 p.x=e.clientX;p.y=e.clientY;
 const far=Math.hypot(p.x-p.sx,p.y-p.sy);
 if(p.touch){ if(far>TOUCH_SLOP){clearTimeout(p.timer);drag.pending=null;} }
 else if(far>DRAG_SLOP) dragStart(p);
});
document.addEventListener('pointerup',e=>{
 if(drag.active){ if(e.pointerId===drag.active.pointerId) dragEnd(true); return; }
 if(drag.pending&&e.pointerId===drag.pending.pointerId){clearTimeout(drag.pending.timer);drag.pending=null;}
});
document.addEventListener('pointercancel',e=>{
 if(drag.active){ if(e.pointerId===drag.active.pointerId) dragEnd(false); return; }
 if(drag.pending){clearTimeout(drag.pending.timer);drag.pending=null;}
});
document.addEventListener('touchmove',e=>{ if(drag.active&&e.cancelable) e.preventDefault(); },{passive:false});
document.addEventListener('contextmenu',e=>{ if(drag.active||e.target.closest?.('.chip')) e.preventDefault(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&drag.active){e.stopImmediatePropagation();dragEnd(false);} });
function dragStart(p){
 clearTimeout(p.timer);drag.pending=null;
 const ghost=document.createElement('div');ghost.className='drag-ghost';ghost.textContent=employeeName(p.id);document.body.append(ghost);
 hideStats();const a=drag.active={id:p.id,pointerId:p.pointerId,ghost,x:p.x,y:p.y,hover:null,fit:null,left:false};
 document.body.classList.add('dragging');
 if(navigator.vibrate) try{navigator.vibrate(15);}catch{}
 sound('tick');
 dragMove(p.x,p.y);
 call('employeeFit',{employeeId:p.id,week}).then(f=>{if(drag.active===a){a.fit=f;dragPaint(a);dragHover(a.x,a.y);}}).catch(()=>{});
 if(!drag.raf) drag.raf=requestAnimationFrame(dragLoop);
}
function dragPaint(a){
 for(const el of document.querySelectorAll('.board .need')){
  const f=a.fit?.[el.dataset.id], full=slotsFor(el.dataset.id).every(s=>assignmentFor(s.id));
  el.classList.toggle('drop-blocked',!!f?.blocked.length);
  el.classList.toggle('drop-conflict',!!f&&!f.blocked.length&&!!f.overridable.length);
  el.classList.toggle('drop-ok',!!a.fit&&!f&&!full);
  el.classList.toggle('drop-full',full);
 }
}
function dragHover(x,y){
 const a=drag.active; if(!a) return;
 a.x=x;a.y=y;
 const under=document.elementFromPoint(x,y), need=under?.closest?.('.board .need')||null;
 if(a.hover!==need){a.hover?.classList.remove('drop-hover');need?.classList.add('drop-hover');a.hover=need;if(need)sound('tick');}
 const bad=need&&(need.classList.contains('drop-conflict')||need.classList.contains('drop-blocked'));
 a.ghost.classList.toggle('bad',!!bad);
 if(!under?.closest?.('.team-box,.fs-strip')) a.left=true;
}
function dragMove(x,y){
 const a=drag.active; if(!a) return;
 a.ghost.style.left=x+'px';a.ghost.style.top=y+'px';
 dragHover(x,y);
}
function dragLoop(){ // edge auto-scroll so far-away days stay reachable, including on a phone
 const a=drag.active; if(!a){drag.raf=0;return;}
 let moved=false;
 const b=$('.board');
 if(b&&b.scrollWidth>b.clientWidth+1){const r=b.getBoundingClientRect();if(a.y>=r.top-40&&a.y<=r.bottom+40){if(a.x<r.left+48){b.scrollLeft-=14;moved=true;}else if(a.x>r.right-48){b.scrollLeft+=14;moved=true;}}}
 if(b&&b.scrollHeight>b.clientHeight+1&&getComputedStyle(b).overflowY!=='visible'){const r=b.getBoundingClientRect();if(a.x>=r.left&&a.x<=r.right){if(a.y<r.top+40&&a.y>r.top-10){b.scrollTop-=12;moved=true;}else if(a.y>r.bottom-40&&a.y<r.bottom+10){b.scrollTop+=12;moved=true;}}}
 if(boardFull){/* the full-screen day is its own window: nothing behind it should scroll */}
 else if(a.left&&a.y<48){window.scrollBy(0,-14);moved=true;}
 else if(a.y>innerHeight-64){window.scrollBy(0,14);moved=true;}
 if(moved) dragHover(a.x,a.y);
 drag.raf=requestAnimationFrame(dragLoop);
}
function dragEnd(drop){
 const a=drag.active; if(!a) return;
 drag.active=null;cancelAnimationFrame(drag.raf);drag.raf=0;
 const needId=drop&&a.hover?.dataset.id;
 a.ghost.remove();document.body.classList.remove('dragging');
 for(const el of document.querySelectorAll('.board .need')) el.classList.remove('drop-ok','drop-conflict','drop-blocked','drop-full','drop-hover');
 // The pointer was released over a card: swallow the click that would otherwise open it.
 const swallow=ev=>{ev.stopPropagation();ev.preventDefault();};
 window.addEventListener('click',swallow,{capture:true,once:true});setTimeout(()=>window.removeEventListener('click',swallow,true),400);
 if(needId) dropOn(a.id,needId,a.fit).catch(err=>{toast(err.message);sound('attention');});
 else if(drop) sound('soft');
}
async function dropOn(employeeId,needId,fitMap){
 const n=S.needs.find(x=>x.id===needId); if(!n) return;
 const name=employeeName(employeeId), slot=slotsFor(needId).find(s=>!assignmentFor(s.id)), where=`${dayName(n.date)} ${range(n)}`;
 if(!slot){toast(`${where} already has everyone it asked for. Raise the headcount or remove someone first.`);sound('attention');return;}
 const fit=(fitMap||await call('employeeFit',{employeeId,week}))[needId]||{overridable:[],blocked:[]};
 if(fit.blocked.length){toast(`${name} can’t take ${where}: ${fit.blocked.join(' ')}`);sound('attention');return;}
 if(fit.overridable.length){overrideModal(employeeId,slot.id,n,fit.overridable);sound('attention');return;}
 const c=await saved('assign',{slotId:slot.id,employeeId,acknowledge:true},null);
 await render();sound('success');
 const notes=(c.review||[]).filter(t=>!/^(Jurisdiction|Store time zone)/.test(t));
 toast(`${name} is on ${where}.${notes.length?` Review note: ${notes[0]}${notes.length>1?` (+${notes.length-1} more)`:''}`:''} Undo is available.`);
}
// ---------- Summary card: rest on a name for two seconds and their numbers drop out ----------
// Works on the Team box, the full-screen strip and any assigned name on the board. Mouse only; touch keeps its press-and-drag.
var statsTip=null,statsTimer=0,statsFor=null,statsShop=null,statsShopAt=0,statsShare={};
const STATS_DELAY=2000;
function hideStats(){
 clearTimeout(statsTimer);statsTimer=0;statsFor=null;
 if(statsTip){statsTip.remove();statsTip=null;}
}
// The lookups start as soon as the mouse lands on a name (and the shop scores are warmed when the board draws), so the card has real numbers the moment the two seconds are up.
function statsLookups(id){
 if(!statsShop||Date.now()-statsShopAt>300000){const p=statsShop=call('shopperState',{view:{kind:'all'}}).catch(()=>{if(statsShop===p)statsShop=null;return null;});statsShopAt=Date.now();}
 if(!id) return [statsShop,null];
 const k=id+'|'+week, c=statsShare[k];
 if(!c||Date.now()-c.t>30000){const p=call('availabilityShare',{employeeId:id,week}).catch(()=>{if(statsShare[k]?.p===p)delete statsShare[k];return null;});statsShare[k]={t:Date.now(),p};}
 return [statsShop,statsShare[k].p];
}
function showStats(el){
 const id=el.dataset.emp, e=S.employees.find(x=>x.id===id);
 if(!e||!el.isConnected||statsFor!==el||drag.active||$('#modal').open) return;
 const rated=S.stats.map(s=>e.ratings?.[s.id]).filter(n=>n!=null), overall=rated.length?Math.round(10*rated.reduce((a,b)=>a+b,0)/rated.length):null;
 const age=ageText(e), ab=g=>{const v=groupAverage(e,g);return v==null?'—':fmt(v)+'<small>/10</small>';}, strikes=strikeCount(e);
 const cell=(label,value,key='')=>`<div class="stat-cell"><span class="stat-label">${label}</span><strong class="stat-value" ${key?`data-k="${key}"`:''}>${value}</strong></div>`;
 const tip=document.createElement('div');
 tip.className='stat-tip';tip.setAttribute('role','tooltip');
 tip.innerHTML=`<div class="stat-head"><strong>${esc(e.name)}</strong><span>${(e.roles||[]).map(esc).join(' · ')||'No role yet'}</span></div><div class="stat-grid">${cell('Overall',overall==null?'Unrated':overall+'<small>/100</small>')}${cell('Age',age==null?'—':String(age))}${cell('Shop average','…','shop')}${cell('Opening',ab('Opening'))}${cell('Mid-shift',ab('Mid-Shift'))}${cell('Closing',ab('Closing'))}${cell('Availability','…','avail')}${cell('Food Safety',e.foodSafetyCertified?'Certified':'Not certified')}${cell('Strikes',strikes?`${strikes} of 3`:'None')}</div>`;
 document.body.append(tip);statsTip=tip;
 const r=el.getBoundingClientRect(), w=tip.offsetWidth, h=tip.offsetHeight;
 const below=r.bottom+6+h<=innerHeight-4;
 tip.style.left=Math.max(6,Math.min(r.left,innerWidth-w-6))+'px';
 tip.style.top=Math.max(6,below?r.bottom+6:r.top-6-h)+'px';
 const [shopP,shareP]=statsLookups(id);
 const put=(key,html)=>{if(statsTip!==tip)return;const v=tip.querySelector(`[data-k="${key}"]`);if(v)v.innerHTML=html;};
 shopP.then(sh=>{
  if(!sh){put('shop','—');return;}
  const k=x=>String(x||'').toLowerCase().replace(/\s+/g,' ').trim();
  const p=sh.report.people.find(x=>x.employeeId===id)||sh.report.people.find(x=>k(x.name)===k(e.name));
  put('shop',p&&p.average!=null?String(Number(p.average.toFixed(1))):'—');
 });
 shareP.then(sh=>put('avail',!sh||sh.percent==null?'Unknown':sh.percent+'<small>%</small>'));
}
document.addEventListener('pointerover',e=>{
 if(e.pointerType!=='mouse'||mode!=='schedule') return;
 const el=e.target.closest?.('[data-emp]');
 if(el&&el===statsFor) return;
 hideStats();
 if(!el||drag.active||drag.pending) return;
 statsFor=el;statsTimer=setTimeout(()=>showStats(el),STATS_DELAY);
 statsLookups(el.dataset.emp);
});
document.addEventListener('pointerdown',hideStats,true);
document.addEventListener('scroll',hideStats,true);
document.addEventListener('keydown',hideStats,true);
document.documentElement.addEventListener('mouseleave',hideStats);
function overrideModal(employeeId,slotId,n,items){
 modal(`<form id="override-form" class="override-form" data-slot="${slotId}" data-emp="${employeeId}"><div class="eyebrow">Warning</div><h2>⚠ ${esc(employeeName(employeeId))} can’t work this one</h2><p class="muted">${longDate(n.date)} · ${range(n)} · ${n.category} · ${esc(n.role)}</p><div class="why">${items.map(i=>`<div class="why-item"><strong>${esc(i.kind)}</strong><ul>${i.reasons.map(r=>`<li>${esc(r)}</li>`).join('')}</ul></div>`).join('')}</div><p class="subtle">Assign them anyway only if you have already sorted it out with them. The override stays flagged on the Review page.</p>${items.map(i=>`<label class="check override-check"><input type="checkbox" name="ov" value="${esc(i.kind)}">Override ${esc(i.kind)}</label>`).join('')}<p class="form-error" role="alert"></p><div class="actions"><button type="button" data-action="close-modal">Cancel</button><button class="primary" type="submit" disabled>Assign anyway</button></div></form>`);
}
document.addEventListener('change',e=>{
 const f=e.target.closest?.('#override-form'); if(!f) return;
 f.querySelector('button.primary').disabled=![...f.querySelectorAll('input[name=ov]')].every(c=>c.checked);
});
async function dayInfo(day){
 const r=await call('dayReport',{day});
 const sec=(title,list,row)=>list.length?`<section class="dayinfo-sec"><h3>${title}<span class="count">${list.length}</span></h3><ul>${list.map(row).join('')}</ul></section>`:'';
 const none=!(r.off.length||r.unavailable.length||r.limited.length||r.unknown.length);
 modal(`<div class="dayinfo"><div class="eyebrow">Who’s missing in action</div><h2>${longDate(day)}</h2><p class="muted">Store hours ${esc(r.open)} – ${esc(r.close)}. Pending and Approved request-offs both count.</p>
 ${sec('Requested off',r.off,x=>`<li><strong>${esc(x.name)}</strong><span>${esc(x.detail)}</span><em class="pill ${x.status==='Approved'?'approved':''}">${esc(x.status)}</em>${x.note?`<small>“${esc(x.note)}”</small>`:''}</li>`)}
 ${sec('Can’t work',r.unavailable,x=>`<li><strong>${esc(x.name)}</strong><span>${esc(x.detail)}</span></li>`)}
 ${sec('Limited hours',r.limited,x=>`<li><strong>${esc(x.name)}</strong><span>${esc(x.detail)}</span></li>`)}
 ${sec('No availability on file',r.unknown,x=>`<li><strong>${esc(x.name)}</strong><span>Not entered yet</span></li>`)}
 ${none?'<p class="empty">Nobody is off, limited or unaccounted for. Enjoy it while it lasts.</p>':''}
 <div class="actions"><button type="button" class="primary" data-action="close-modal">Close</button></div></div>`);
}
function needModal(existing){
 const n=existing||{date:week,start:'08:00',end:'16:00',category:'Opening',role:'Crew',count:1};
 const hasAssignments=n.id&&S.assignments.some(a=>a.needId===n.id);
 modal(`<form id="need-form" data-id="${n.id||''}"><div class="eyebrow">Another shift</div><h2>${n.id?'Edit':'Create'} a Shift Need</h2><p class="muted">Define the shift first. The universe won’t care who works it.</p><div class="form-grid"><label>Date<input name="date" type="date" required value="${n.date}"></label><label>People needed<input name="count" type="number" min="1" max="30" required value="${n.count}"></label><label>Start<input name="start" type="time" required value="${n.start}"></label><label>End<input name="end" type="time" required value="${n.end}"></label><label class="check full"><input name="nextDay" type="checkbox" ${n.nextDay?'checked':''}>Ends the next day</label><label>Category<select name="category">${options(CATEGORIES,n.category)}</select></label><label>Required role<select name="role">${options(S.settings.roles.includes(n.role)?S.settings.roles:[...S.settings.roles,n.role],n.role)}</select></label><label class="full">Station, task focus or short note (optional)<input name="note" maxlength="180" value="${esc(n.note)}"></label></div>${n.id?'<p class="notice">Existing assignments are kept and rechecked when you save. Nobody is removed automatically.</p>':''}${formFooter('Save Shift Need', n.id?`<button type="button" class="danger" data-action="delete-need" data-id="${n.id}" ${hasAssignments?'disabled title="Remove assigned employees first"':''}>Delete</button><span class="spacer"></span>`:'')}</form>`);
}
async function drawer(){
 const n=S.needs.find(n=>n.id===selected);if(!n){hideDrawer();return;}
 const candidates=await call('candidates',selected);
 const slots=slotsFor(n.id),empty=slots.find(s=>!assignmentFor(s.id));
 const rows=review.filter(r=>r.needId===n.id);
 $('#drawer').innerHTML=`<div class="row between"><span class="eyebrow">Fill this need</span><button class="quiet" aria-label="Close employee selection" data-action="close-drawer">✕</button></div><h2>${range(n)}</h2><p class="muted">${longDate(n.date)} · ${n.category} · ${esc(n.role)} · ${fmt(H.needs[n.id])} h${n.note?'<br>'+esc(n.note):''}</p>${window.QxQ?.drawerNote?.(n)||''}<div class="row"><button data-action="edit-need" data-id="${n.id}">Edit Shift Need</button><button data-action="time-wheel" data-id="${n.id}">⏱ Adjust times</button></div>
 ${slots.map(s=>{const a=assignmentFor(s.id);if(!a)return '';const r=rows.find(x=>x.slotId===s.id);const name=employeeName(a.employeeId);return `<div class="assigned ${r?.hard.length?'bad':''}"><div class="row between"><strong>${esc(name)}</strong><span class="subtle">Slot ${s.ordinal+1}</span></div>${r?.hard.length?`<ul>${r.hard.map(h=>`<li>⛔ ${esc(h)}</li>`).join('')}</ul>`:''}${r?.overridden?.length?`<ul>${r.overridden.map(h=>`<li class="warn">⚑ ${esc(h)}</li>`).join('')}</ul>`:''}<div class="row"><button data-action="move" data-id="${s.id}" aria-label="Move or swap ${esc(name)}">Move or swap</button><button data-action="remove" data-id="${s.id}" aria-label="Remove assignment for ${esc(name)}">Remove</button></div></div>`;}).join('')}
 ${empty?`<p class="notice">Review items can be acknowledged for a draft. Blocking conflicts cannot be bypassed.</p>${!candidates.length?'<p class="empty">Add an employee in Employee Database to begin.</p>':''}${candidates.map(c=>`<article class="candidate ${c.status==='Blocked'?'is-blocked':''}"><div class="row between"><h3>${esc(c.name)}</h3><span class="badge ${c.status==='Blocked'?'blocked':c.status==='Eligible'?'ok':''}">${c.status==='Blocked'?'⛔':c.status==='Eligible'?'✓':'⚠'} ${c.status}</span></div><div class="subtle">${fmt(c.currentHours)} h → <strong>${fmt(c.projectedHours)} h</strong> this week${c.relevantMastery?` · ${n.category} skills ${c.relevantMastery}/10`:''}</div>${window.QxQ?.candidateNote?.(c.name,n)||''}<ul>${c.notes.map(t=>`<li class="good">${esc(t)}</li>`).join('')}${c.hard.map(t=>`<li class="bad">${esc(t)}</li>`).join('')}${c.review.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>${c.status==='Needs review'?`<label class="check"><input type="checkbox" data-ack="${c.employeeId}">I reviewed these items; keep assignment as a draft.</label>`:''}<button class="${c.hard.length?'':'primary'}" data-action="assign" data-id="${c.employeeId}" data-slot="${empty.id}" ${c.hard.length?'disabled':''}>${c.hard.length?'Unavailable':'Assign to slot '+(empty.ordinal+1)}</button></article>`).join('')}`:'<p class="notice">All slots filled. Review any outstanding issues before calling this schedule complete.</p>'}`;
}
async function moveModal(slotId){
 const a=assignmentFor(slotId), from=S.needs.find(n=>n.id===a.needId), list=await call('moveOptions',slotId);
 modal(`<form id="move-form" data-slot="${slotId}"><div class="eyebrow">Move or swap</div><h2>${esc(employeeName(a.employeeId))}</h2><p class="muted">Currently ${longDate(from.date)} · ${range(from)} · ${esc(from.role)}. Swaps check both people and both shifts before anything changes.</p>${list.length?`<div class="option-list">${list.map(o=>`<label class="option ${o.hard.length?'is-blocked':''}"><input type="radio" name="to" value="${o.slotId}" ${o.hard.length?'disabled':''}><span><strong>${dayName(o.date)} ${dateLabel(o.date)} · ${range(o)}</strong><br><span class="subtle">${o.category} · ${esc(o.role)} · ${o.kind==='swap'?'Swap with '+esc(o.with):'Move to open slot '+(o.ordinal+1)}</span>${o.hard.length?`<br><span class="bad">⛔ ${o.hard.map(esc).join(' ')}</span>`:o.review.length?`<br><span class="subtle">⚠ ${o.review.length} review item${o.review.length===1?'':'s'}: ${o.review.map(esc).join(' · ')}</span>`:''}</span></label>`).join('')}</div><label class="check"><input type="checkbox" name="acknowledge">I reviewed any listed items; keep the change as a draft.</label>`:'<p class="empty">There are no other slots in this week.</p>'}${formFooter('Save change')}</form>`);
}

// ---------- Reuse: templates and copying ----------
let reuse={};
function reuseModal(preset={}){
 reuse={kind:preset.kind||(S.templates.length?'template':'week'),templateId:preset.templateId||(S.templates.find(t=>!t.builtIn)||S.templates[0])?.id||'',sourceWeek:plus(week,-7),day:preset.day||plus(week,0),days:[],mode:'merge',copyAssignments:false,preview:null,...preset};
 drawReuse();
}
function reuseInput(){
 const source=reuse.kind==='template'?{kind:'template',id:reuse.templateId}:reuse.kind==='week'?{kind:'week',week:monday(reuse.sourceWeek)}:{kind:'day',day:reuse.day};
 return {source,targetWeek:week,targetDays:reuse.days,mode:reuse.mode,copyAssignments:reuse.kind!=='template'&&reuse.copyAssignments};
}
function drawReuse(){
 const p=reuse.preview, list=(title,items,cls='',extra=()=> '')=>items.length?`<h3 class="${cls}">${title} (${items.length})</h3><ul class="plan">${items.map(x=>`<li>${x.date?dayName(x.date).slice(0,3)+' '+dateLabel(x.date)+' · ':''}${x.start?range(x)+' · '+x.category+' · '+esc(x.role):''}${x.name?esc(x.name)+(x.start?'':''):''}${extra(x)}</li>`).join('')}</ul>`:'';
 const weekDays=Array.from({length:7},(_,i)=>plus(week,i));
 modal(`<form id="reuse-form"><div class="eyebrow">Reuse Shift Needs · Week of ${dateLabel(week)}</div><h2>Bring in needs you already know.</h2>
 <fieldset class="segmented" aria-label="Copy from"><label><input type="radio" name="kind" value="template" ${reuse.kind==='template'?'checked':''} ${S.templates.length?'':'disabled'}>A template</label><label><input type="radio" name="kind" value="week" ${reuse.kind==='week'?'checked':''}>Another week</label><label><input type="radio" name="kind" value="day" ${reuse.kind==='day'?'checked':''}>One day → other days</label></fieldset>
 ${reuse.kind==='template'?(S.templates.length?`<label>Template<select name="templateId">${S.templates.map(t=>`<option value="${t.id}" ${t.id===reuse.templateId?'selected':''}>${esc(t.name)} · ${t.needs.length} needs</option>`).join('')}</select></label>${S.templates.find(t=>t.id===reuse.templateId)?.builtIn?'<p class="subtle">Every day: 2 openers 8 am–4 pm · 1 mid 11 am–4 pm · 2 closers 4–10:30 pm · 2 closers 5–10:30 pm · 1 Back of House closer 7:30–10:30 pm · 1 mid 5:30–9 pm.</p>':`<button type="button" class="quiet danger tiny" data-action="delete-template" data-id="${reuse.templateId}">Delete this template</button>`}`:'<p class="empty">No templates yet. Use “Save as template” on a week you like.</p>'):''}
 ${reuse.kind==='week'?`<label>Copy the Shift Needs from the week of<input type="date" name="sourceWeek" value="${reuse.sourceWeek}"></label>`:''}
 ${reuse.kind==='day'?`<label>Copy this day<select name="day">${weekDays.map(d=>`<option value="${d}" ${d===reuse.day?'selected':''}>${dayName(d)} ${dateLabel(d)}</option>`).join('')}</select></label><fieldset class="days" aria-label="Copy to"><legend>To these days</legend>${weekDays.filter(d=>d!==reuse.day).map(d=>`<label class="check"><input type="checkbox" name="days" value="${d}" ${reuse.days.includes(d)?'checked':''}>${dayName(d).slice(0,3)} ${dateLabel(d)}</label>`).join('')}</fieldset>`:''}
 <fieldset class="segmented" aria-label="When needs already exist"><label><input type="radio" name="mode" value="merge" ${reuse.mode==='merge'?'checked':''}>Merge: add only what is missing</label><label><input type="radio" name="mode" value="replace" ${reuse.mode==='replace'?'checked':''}>Replace: remove unassigned needs that are not in the source</label></fieldset>
 ${reuse.kind!=='template'?`<label class="check"><input type="checkbox" name="copyAssignments" ${reuse.copyAssignments?'checked':''}>Also copy employee assignments (each one is rechecked; conflicts are left unfilled)</label>`:'<p class="subtle">Templates hold Shift Needs only, never employee assignments.</p>'}
 <div class="actions"><button type="button" data-action="reuse-preview">Preview changes</button></div>
 ${p?`<div class="preview-box">${p.changes?'':'<p class="notice">Nothing would change: these Shift Needs are already in place.</p>'}${list('Will add',p.add,'good')}${list('Will increase headcount',p.increase,'',x=>` · ${x.count} → ${x.to}`)}${list('Will reduce headcount (unassigned slots only)',p.reduce,'',x=>` · ${x.count} → ${x.to}`)}${list('Will remove (no one assigned)',p.remove,'bad')}${list('Kept because employees are assigned',p.keep)}${list('Already present, skipped',p.present,'subtle')}${list('Will copy assignment',p.assign,'good',x=>` · ${esc(x.name)}${x.review.length?' · ⚠ needs review':''}`)}${list('Assignments not copied',p.skippedAssignments,'bad',x=>` · ${esc(x.name)}: ${x.reasons.map(esc).join(' ')}`)}</div>`:''}
 ${formFooter('Apply changes')}</form>`);
 const submit=$('#reuse-form button[type=submit]'); submit.disabled=!p||!p.changes;
}
function readReuse(){
 const f=$('#reuse-form'); if(!f) return;
 const d=new FormData(f);
 const kind=d.get('kind')||reuse.kind;
 const changed=kind!==reuse.kind;
 Object.assign(reuse,{kind,templateId:d.get('templateId')??reuse.templateId,sourceWeek:d.get('sourceWeek')??reuse.sourceWeek,day:d.get('day')??reuse.day,days:changed?[]:d.getAll('days'),mode:d.get('mode')||'merge',copyAssignments:!!d.get('copyAssignments'),preview:null});
 reuse.days=reuse.days.filter(x=>x!==reuse.day);
}
function templateModal(){
 modal(`<form id="template-form"><div class="eyebrow">Save as template</div><h2>Keep this week’s Shift Needs for reuse.</h2><p class="muted">${weekNeeds().length} Shift Needs, by weekday. Employee assignments are not saved in templates. Changing a template later never rewrites weeks you already scheduled.</p><label>Template name<input name="name" required maxlength="80" placeholder="My week"></label>${S.templates.some(t=>!t.builtIn)?`<label>Or replace an existing template<select name="replace"><option value="">— Save as a new template —</option>${S.templates.filter(t=>!t.builtIn).map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label>`:''}${formFooter('Save template')}</form>`);
}

// ---------- Employee Database ----------
function missingInfo(e){
 const m=[];
 if(!e.birthday)m.push('birthday');if(!e.hireDate)m.push('hire date');if(!e.roles?.length)m.push('role');if(!e.availability?.length)m.push('availability');
 return m;
}
function roster(){
 const list=S.employees.filter(e=>showArchived||e.active!==false).sort((a,b)=>a.name.localeCompare(b.name));
 const archived=S.employees.filter(e=>e.active===false).length;
 $('#app').innerHTML=`<div class="row between"><div><div class="eyebrow">Employee Database</div><h1>Meet your doomed team.</h1><p class="muted">Availability, experience, and other things people will ignore anyway.</p></div><div class="row"><button class="quiet" data-action="template-download">Get import template</button><button class="quiet" data-action="employees-export" data-id="xlsx" ${S.employees.length?'':'disabled title="Nobody to export yet"'}>⇩ Export Excel</button><button class="quiet" data-action="employees-export" data-id="csv" ${S.employees.length?'':'disabled title="Nobody to export yet"'}>⇩ Export CSV</button><button data-action="import-start">⇪ Import from Excel, CSV, PDF or ZIP</button><button class="primary" data-action="new-employee">＋ Add employee</button>${LK&&LK.configured&&!LK.unsupported?'<button class="quiet" data-action="lk-lock">🔒 Lock</button>':''}</div></div><div class="row"><input type="search" id="roster-search" aria-label="Search roster" placeholder="Search by name, role or ID"><label class="check inline"><input type="checkbox" id="show-archived" ${showArchived?'checked':''}>Show archived (${archived})</label></div><section class="panel work-systems"><h2>Get a file from your work systems</h2><p class="muted">Sign in on the site in your own browser, export the employee list (or availability and time-off) as Excel or CSV, or save employee reports as PDFs (a zip of many is fine), then use Import. Your password never goes through BurgerBoss.</p><div class="row"><button class="quiet" data-action="open-site" data-site="teamworx">Open Teamworx ↗</button><button class="quiet" data-action="open-site" data-site="netchef">Open Net-Chef ↗</button></div></section><div class="roster">${list.map(e=>{const m=missingInfo(e);return `<button class="person ${e.active===false?'archived':''}" data-action="profile" data-id="${e.id}" data-search="${esc((e.name+' '+(e.roles||[]).join(' ')+' '+(e.sourceId||'')).toLowerCase())}">${Avatar.tile(e)||`<span class="avatar">${esc(initials(e.name))}</span>`}<strong>${esc(e.name)}</strong><p class="muted">${esc((e.roles||[]).join(' · ')||'No role yet')}${e.active===false?' · Archived':''}${e.sourceId?' · ID '+esc(e.sourceId):''}</p><span class="subtle">${m.length?'⚠ Missing '+m.join(', '):'View profile →'}</span>${stRosterBadges(e)}${strikeCount(e)?`<span class="badge blocked">${strikeCount(e)} of 3 strikes</span>`:''}</button>`;}).join('')||'<div class="empty">Start with one employee, or import your roster from Excel or CSV.<br>Enter the details you know; missing information stays visible.</div>'}</div>${S.imports.length?`<p class="subtle">Last import ${stamp(S.imports[0].at)} · ${S.imports[0].created} added · ${S.imports[0].updated} updated · ${S.imports[0].unchanged} unchanged · ${S.imports[0].skipped} skipped</p>`:''}`;
 Avatar.hydrate($('#app'));
}
function windowsText(list){ if(list==null) return ''; if(!list.length) return 'off'; return list.map(w=>`${w.start}-${w.end}${w.nextDay?'+1':''}`).join(', '); }
function windowsLabel(list){ if(list==null) return 'Unknown'; if(!list.length) return 'Unavailable'; return list.map(w=>`${timeLabel(w.start)}–${timeLabel(w.end)}${w.nextDay?' +1':''}`).join(', '); }
function parseWindows(v,allowOff=true){
 v=String(v||'').trim();
 if(!v) return null;
 if(v.toLowerCase()==='off'){ if(!allowOff) throw Error('Enter time windows like 08:00-13:00.'); return []; }
 return v.split(',').map(part=>{const m=part.trim().match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})(\s*\+1)?$/);if(!m)throw Error('Use HH:MM-HH:MM windows (24-hour), “off”, or leave a day blank.');const pad=t=>t.padStart(5,'0');return {start:pad(m[1]),end:pad(m[2]),nextDay:!!m[3]};});
}
function currentVersion(e,day=today()){ return [...(e.availability||[])].filter(v=>v.effective<=day).sort((a,b)=>b.effective.localeCompare(a.effective))[0]; }
function employeeProfile(){
 const e=profile?S.employees.find(e=>e.id===profile):{name:'',roles:[S.settings.roles[0]],active:true,ratings:{},availability:[],requests:[],exceptions:[]};
 if(!e){mode='roster';roster();return;}
 $('#app').innerHTML=`<div class="profile"><button class="quiet" data-action="roster">← Roster</button><div class="profile-identity"><div class="row between"><div class="row">${Avatar.tile(e,96)||`<span class="avatar">${esc(initials(e.name)||'+')}</span>`}<div><div class="eyebrow">Employee profile${e.active===false?' · Archived':''}</div><h1>${esc(e.name)||'New employee'}</h1></div></div>${e.id?`<span class="subtle">${esc((e.roles||[]).join(' · '))}${e.sourceId?' · ID '+esc(e.sourceId):''}</span>`:''}</div><div class="tabs" data-ok-shuttle="profile-tabs" role="tablist">${['Overview','Vitals','Avatar','Availability','Request Offs','Mastery','Write-ups'].map(t=>`<button role="tab" aria-selected="${tab===t}" class="${tab===t?'active':''}" data-action="tab" data-id="${t}" ${!e.id&&t!=='Vitals'?'disabled':''}>${t}${t==='Write-ups'&&strikeCount(e)?` <span class="strike-pip">${strikeCount(e)}</span>`:''}</button>`).join('')}</div></div>${affected?.length&&affected.employeeId===e.id?`<div class="notice bad"><strong>${affected.length} existing assignment${affected.length===1?' now conflicts':'s now conflict'} with this change.</strong> They were kept, not removed. <ul>${affected.map(a=>`<li>${longDate(a.date)} · ${timeLabel(a.start)}–${timeLabel(a.end)} · ${esc(a.role)} — ${a.hard.map(esc).join(' ')}</li>`).join('')}</ul><button data-action="go-week" data-id="${monday(affected[0].date)}">Open that week’s review</button></div>`:''}<section role="tabpanel" class="panel" id="profile-content"></section></div>`;
 const container=$('#profile-content');
 if(tab==='Overview')container.innerHTML=overviewTab(e);
 if(tab==='Write-ups')container.innerHTML=writeUpsTab(e);
 if(tab==='Vitals')container.innerHTML=vitals(e);
 if(tab==='Mastery')container.innerHTML=masteryTab(e);
 if(tab==='Availability')container.innerHTML=availabilityTab(e);
 if(tab==='Request Offs'){container.innerHTML=requestsTab(e);otherRequests();}
 if(tab==='Avatar'&&e.id)Avatar.mount(container,e,async av=>{const x=structuredClone(S.employees.find(p=>p.id===e.id));if(av)x.avatar=av;else delete x.avatar;await saved('saveEmployee',x,av?'Avatar saved.':'Avatar removed.');await render();});
 Avatar.hydrate($('#app'));
}

// ---------- Employee profile: Overview and Write-ups ----------
const strikeCount=e=>(e.strikes||[]).filter(Boolean).length;
const ageText=e=>{
 if(!e.birthday||/^--/.test(e.birthday)) return null;
 const b=e.birthday.split('-').map(Number),t=today().split('-').map(Number);
 let age=t[0]-b[0]; if(t[1]<b[1]||(t[1]===b[1]&&t[2]<b[2])) age--;
 return age>=0&&age<130?age:null;
};
const groupAverage=(e,group)=>{const v=S.stats.filter(s=>s.group===group).map(s=>e.ratings?.[s.id]).filter(n=>n!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
const tile=(label,value,sub='',id='')=>`<div class="ov-tile"><span class="ov-label">${label}</span><strong class="ov-value" ${id?`id="${id}"`:''}>${value}</strong><small class="ov-sub" ${id?`id="${id}-sub"`:''}>${sub}</small></div>`;
function overviewTab(e){
 const rated=S.stats.map(s=>e.ratings?.[s.id]).filter(n=>n!=null), overall=rated.length?Math.round(10*rated.reduce((a,b)=>a+b,0)/rated.length):null;
 const age=ageText(e), ability=g=>{const v=groupAverage(e,g);return v==null?['—','Unrated']:[fmt(v)+'<small>/10</small>',v>=7?'Strong':v>=5?'Capable':'Developing'];};
 const [o,m,c]=['Opening','Mid-Shift','Closing'].map(ability), strikes=strikeCount(e);
 return `<div class="ov-top"><div class="ov-hero">${tile('Overall',overall==null?'Unrated':overall+'<small>/100</small>',rated.length?`${rated.length} of 25 stats rated${rated.length<25?' · Provisional':''}`:'Rate skills on the Mastery tab')}${tile('Age',age==null?'Unknown':String(age),age==null?'Add a birthday with a year':'years old')}${tile('Shop average','…','Checking the secret shopper scores','ov-shop')}</div>
 <div class="ov-abilities">${tile('Opening ability',o[0],o[1])}${tile('Mid-shift ability',m[0],m[1])}${tile('Closing ability',c[0],c[1])}${tile('Availability','…','Share of the week','ov-avail')}</div></div>
 <div class="ov-foot"><span class="subtle">${(e.roles||[]).map(esc).join(' · ')||'No role yet'}${e.hireDate?' · Hired '+longDate(e.hireDate):''}${stBadges(e)}</span><button type="button" class="quiet ${strikes?'ov-strikes':''}" data-action="tab" data-id="Write-ups">${strikes?`${strikes} of 3 strikes · Open write-ups`:'No strikes · Open write-ups'}</button></div>`;
}
// The numbers that need another look-up (secret shopper scores and the week's availability) fill in after the page is drawn.
async function overviewLive(){
 const id=profile,e=S.employees.find(x=>x.id===id); if(!e) return;
 const put=(key,html,sub)=>{if(profile!==id||tab!=='Overview')return;const v=$('#'+key),s=$('#'+key+'-sub');if(v)v.innerHTML=html;if(s)s.textContent=sub;};
 try{
  const share=await call('availabilityShare',{employeeId:id,week});
  put('ov-avail',share.percent==null?'Unknown':share.percent+'<small>%</small>',share.percent==null?'No availability entered yet':`${fmt(share.hours)} of 168 h · week of ${dateLabel(week)}`);
 }catch(err){put('ov-avail','—',err.message);}
 try{
  const sh=await call('shopperState',{view:{kind:'all'}});
  const key=x=>String(x||'').toLowerCase().replace(/\s+/g,' ').trim();
  const p=sh.report.people.find(x=>x.employeeId===id)||sh.report.people.find(x=>key(x.name)===key(e.name));
  put('ov-shop',p&&p.average!=null?String(Number(p.average.toFixed(1))):'—',p&&p.average!=null?`${p.shops} secret shop${p.shops===1?'':'s'} · all time`:sh.hasData?'Not on any scored shop yet':'No secret shopper data');
 }catch{put('ov-shop','—','Secret shopper unavailable');}
}
function writeUpsTab(e){
 const strikes=e.strikes||[false,false,false],list=[...(e.writeUps||[])].sort((a,b)=>b.date.localeCompare(a.date));
 return `<h2>Write-ups</h2><p class="muted">Three strikes, and you know how this ends. A strike stays lit until you click it again, even after this profile is closed.</p>
 <div class="strike-row" role="group" aria-label="Strikes">${strikes.map((on,i)=>`<button type="button" class="strike ${on?'on':''}" data-action="strike" data-id="${i}" aria-pressed="${on}"><span class="strike-n">${i+1}</span><span class="strike-t">Strike ${i+1}</span><small>${on?'Marked · click to clear':'Click to mark'}</small></button>`).join('')}</div>
 <form id="writeup-form"><h3>Document a write-up</h3><div class="form-grid"><label>Date<input name="date" type="date" required value="${today()}"></label><label>What happened (short title)<input name="title" maxlength="120" placeholder="Late three times this week"></label><label class="full">Notes<textarea name="note" required rows="4" maxlength="5000" placeholder="Details, what was said, who witnessed it."></textarea></label></div><p class="form-error" role="alert"></p><button class="primary">Add write-up</button></form>
 <h3>On record (${list.length})</h3>${list.length?list.map(w=>`<div class="request writeup"><div class="row between"><span><strong>${longDate(w.date)}</strong>${w.title?' · '+esc(w.title):''}</span><button type="button" class="danger tiny" data-action="delete-writeup" data-id="${esc(w.id)}">Delete</button></div><p class="writeup-note">${esc(w.note)}</p></div>`).join(''):'<p class="subtle">Nothing written up. Either a model employee or a lenient manager.</p>'}`;
}
function vitals(e){
 const roles=[...new Set([...S.settings.roles,...(e.roles||[])])];
 return `<form id="employee-form"><div class="form-grid"><label class="full">Name<input name="name" required maxlength="120" value="${esc(e.name)}"></label><label>Hire Date<input name="hireDate" type="date" value="${e.hireDate||''}"></label><label>Birthday / Date of Birth<input name="birthday" inputmode="numeric" maxlength="10" placeholder="MM/DD or MM/DD/YYYY" value="${esc(birthdayText(e.birthday))}"><small class="subtle">A year is optional. Without one, age stays unknown.</small></label><label>Position Role<select name="role">${options(roles,e.roles?.[0]||'')}</select></label><label>Employee ID from source system (optional)<input name="sourceId" maxlength="64" value="${esc(e.sourceId||'')}"></label><fieldset class="full days"><legend>Additional qualified roles (optional)</legend>${roles.map(r=>`<label class="check"><input type="checkbox" name="extraRoles" value="${esc(r)}" ${(e.roles||[]).slice(1).includes(r)?'checked':''}>${esc(r)}</label>`).join('')}</fieldset><label>Home store<select name="homeStore">${homeStoreOptions(e.homeStore)}</select><small class="subtle">Staff from another store stay off the schedule's Team box until you click Loan Worker.</small></label><span></span><label>Target weekly hours (optional)<input name="targetHours" type="number" min="0" max="168" step="0.5" value="${e.targetHours??''}"></label><label>Manager-defined maximum hours (optional)<input name="maxHours" type="number" min="0" max="168" step="0.5" value="${e.maxHours??''}"></label><label>Employment end date (optional)<input name="endDate" type="date" value="${e.endDate||''}"></label><span></span><label class="check full"><input name="foodSafetyCertified" type="checkbox" ${e.foodSafetyCertified?'checked':''}>Food Safety certified (the schedule warns when an open hour has no certified person on)</label><label class="check full"><input name="active" type="checkbox" ${e.active!==false?'checked':''}>Active employee (unchecking archives; past assignments are kept)</label><label class="check full"><input name="externalHoursKnown" type="checkbox" ${e.externalHoursKnown?'checked':''}>Confirmed no work at other stores for these drafts</label></div><p class="subtle">Missing dates are allowed for later completion and produce review items. Roles are separate from mastery. Higher roles in the list can also cover lower-role shifts. Target and maximum hours are business preferences, not legal limits.</p><p class="form-error" role="alert"></p>${e.id?autosaveFooter('Save now'):'<button class="primary">Save employee</button>'}</form>`;
}
function masteryTab(e){
 const rated=S.stats.map(s=>e.ratings?.[s.id]).filter(n=>n!=null), score=rated.length?Math.round(10*rated.reduce((a,b)=>a+b,0)/rated.length):null;
 return `<form id="mastery-form"><div class="row between"><div><div class="eyebrow">Overall mastery</div><div class="overall">${score===null?'Unrated':score+'<small>/100</small>'}</div><p class="subtle">${rated.length} of 25 stats rated${rated.length&&rated.length<25?' · Provisional':''}</p></div><p class="muted">Every skill gets a number. Blank means Unrated.</p></div><div class="stats">${['Opening','Mid-Shift','Closing','Miscellaneous'].map(g=>{const group=S.stats.filter(s=>s.group===g),values=group.map(s=>e.ratings?.[s.id]).filter(n=>n!=null);return `<section><h3>${g}</h3><small>${values.length?fmt(values.reduce((a,b)=>a+b,0)/values.length)+'/10 average':'Unrated'}</small>${group.map(s=>{const v=e.ratings?.[s.id];return `<div class="stat"><label for="${s.id}">${s.name}</label><span class="bar" aria-hidden="true">${Array.from({length:10},(_,i)=>`<i class="${v!=null&&i<v?'on':''}"></i>`).join('')}</span><input id="${s.id}" name="${s.id}" type="number" min="1" max="10" step="1" placeholder="—" value="${v??''}"></div>`;}).join('')}</section>`;}).join('')}</div><p class="subtle">1–2 Guidance · 3–4 Developing · 5–6 Capable · 7–8 Strong · 9–10 Highly proficient. Equal weights; only rated skills contribute to a provisional score. Mastery stays on this PC and is never included in schedule exports.</p><p class="form-error" role="alert"></p>${autosaveFooter('Save now')}</form>`;
}
function availabilityTab(e){
 const now=today(), current=currentVersion(e,now);
 const versions=[...(e.availability||[])].sort((a,b)=>b.effective.localeCompare(a.effective));
 const editing=editingVersion?versions.find(v=>v.effective===editingVersion):null;
 const seed=editing||current||versions.at(-1);
 const typeLabel={add:'Extra available hours',replace:'Replaces availability',remove:'Removes available hours'};
 availabilityDay ||= week;
 return `<div class="row between"><h2>Availability over time</h2></div><p class="muted">A new effective date preserves earlier availability. Blank means Unknown, never “available all day”.</p>
 <div class="preview-day"><label class="row">Effective on<input type="date" id="availability-day" value="${availabilityDay}"></label><div id="availability-result" class="subtle">Loading…</div></div>
 <h3>Recurring weekly versions</h3>${versions.length?versions.map(v=>{const label=v===current?'Current':v.effective>now?'Starts '+dateLabel(v.effective):'Earlier';return `<div class="version ${v===current?'current':''}"><div class="row between"><strong>Effective ${longDate(v.effective)}</strong><span class="badge ${v===current?'ok':''}">${label}</span></div><div class="week-grid">${[1,2,3,4,5,6,0].map((d,i)=>`<span><b>${DAYS[i].slice(0,3)}</b> ${esc(windowsLabel(v.days[d]))}</span>`).join('')}</div><div class="row">${v.effective>now?`<button type="button" data-action="edit-version" data-id="${v.effective}">Edit</button><button type="button" class="danger" data-action="delete-version" data-id="${v.effective}">Cancel this change</button>`:`<button type="button" data-action="edit-version" data-id="${v.effective}">Start a new version from this</button>`}</div></div>`;}).join(''):'<p class="empty">No availability entered yet. Until it is, this employee needs review for every shift.</p>'}
 <form id="availability-form" data-editing="${editing?.effective>now?editing.effective:''}"><h3>${editing&&editing.effective>now?'Edit the change starting '+longDate(editing.effective):'Add a new availability version'}</h3><label>Effective date<input name="effective" required type="date" value="${editing&&editing.effective>now?editing.effective:plus(week,0)}"></label><p class="subtle">Use 24-hour windows, separated by commas: 08:00-13:00, 16:00-21:00. Add +1 after an overnight end, e.g. 20:00-02:00+1. Enter “off” for unavailable all day. Leave blank for Unknown.</p><div class="form-grid">${[1,2,3,4,5,6,0].map((d,i)=>`<label>${DAYS[i]}<input name="day-${d}" placeholder="Unknown, or windows / off" value="${esc(windowsText(seed?.days?.[d]))}"></label>`).join('')}</div><p class="form-error" role="alert"></p><div class="row"><button class="primary">${editing&&editing.effective>now?'Save changes':'Add availability version'}</button>${editing?'<button type="button" data-action="cancel-edit-version">Cancel</button>':''}</div></form>
 <h3>Date-specific exceptions</h3><p class="subtle">Precedence: weekly version → replacements → extra hours → removals → time off. A temporary opening never cancels approved time off.</p>${(e.exceptions||[]).length?(e.exceptions||[]).map((x,i)=>`<div class="request row between"><span><strong>${typeLabel[x.type]}</strong> · ${x.from===x.through?longDate(x.from):longDate(x.from)+' – '+longDate(x.through)}<br><small>${esc(windowsLabel(x.intervals))}${x.note?' · '+esc(x.note):''}</small></span><button type="button" class="danger" data-action="delete-exception" data-id="${i}">Delete</button></div>`).join(''):'<p class="subtle">No exceptions.</p>'}
 <form id="exception-form"><h3>Add an exception</h3><div class="form-grid"><label class="full">Type<select name="type"><option value="add">Add extra available hours (e.g. school break)</option><option value="replace">Replace availability for these dates</option><option value="remove">Remove available hours</option></select></label><label>From<input name="from" type="date" required value="${week}"></label><label>Through<input name="through" type="date" required value="${week}"></label><label class="full">Time windows<input name="windows" placeholder="08:00-22:00 (for Replace, “off” means unavailable)"></label><label class="full">Note (optional)<input name="note" maxlength="120"></label></div><p class="form-error" role="alert"></p><button class="primary">Add exception</button></form>`;
}
async function availabilityPreview(){
 const box=$('#availability-result'); if(!box||!profile) return;
 try{
  const r=await call('availabilityOn',{employeeId:profile,day:$('#availability-day').value});
  const typeLabel={add:'extra hours',replace:'replacement',remove:'removed hours'};
  box.innerHTML=`<strong>${dayName(r.day)}: ${r.unknown&&!r.windows.length?'Unknown':r.windows.length?r.windows.map(esc).join(', '):'Unavailable'}</strong>${r.reason?` · ${esc(r.reason)}`:''}<br>${r.version?'Weekly version from '+longDate(r.version):'No weekly version applies'}${r.exceptions.length?' · plus '+r.exceptions.map(x=>typeLabel[x.type]).join(', '):''}${r.requests.filter(q=>['Approved','Pending'].includes(q.status)).map(q=>` · ${q.status} time off ${q.fullDay?'all day':timeLabel(q.start)+'–'+timeLabel(q.end)}`).join('')}`;
 }catch(e){box.textContent=e.message;}
}
function groupedRequests(e){
 const groups=new Map();
 (e.requests||[]).forEach((r,i)=>{const k=r.groupId||'single-'+i;if(!groups.has(k))groups.set(k,{key:k,items:[]});groups.get(k).items.push({...r,index:i});});
 return [...groups.values()].map(g=>({...g,first:g.items[0],from:g.items.map(x=>x.date).sort()[0],through:g.items.map(x=>x.date).sort().at(-1)})).sort((a,b)=>b.from.localeCompare(a.from));
}
// Request status as a dot that opens into Approve / Pending / Deny (Originkit Status Dot Picker, ui/originkit.js).
const REQ_STATUS=[{value:'Approved',label:'Approved',color:'#1D9A4A',icon:'check'},{value:'Pending',label:'Pending',color:'#E0A400',icon:'clock'},{value:'Denied',label:'Denied',color:'#D21033',icon:'cross'}];
function requestsTab(e){
 const others=day=>S.employees.filter(x=>x.id!==e.id).flatMap(x=>(x.requests||[]).filter(r=>r.date===day&&!['Cancelled'].includes(r.status))).length;
 return `<h2>Request Offs</h2><p class="subtle">Under the current store policy Pending and Approved requests both block assignments; Denied and Cancelled do not. Requests are separate from availability.</p>${groupedRequests(e).map(g=>{const r=g.first;const n=g.items.reduce((s,x)=>s+others(x.date),0);return `<div class="request"><div class="row between"><span><strong>${g.from===g.through?longDate(g.from):longDate(g.from)+' – '+longDate(g.through)}</strong> · ${r.fullDay?'All day':timeLabel(r.start)+'–'+timeLabel(r.end)}${r.nextDay&&!r.fullDay?' +1':''}<br><small>${r.status==='Cancelled'?`<span class="badge muted-badge">${r.status}</span>`:`<span data-ok-sdp="${r.status}" data-ok-sdp-options='${esc(JSON.stringify(REQ_STATUS))}' data-ok-sdp-attrs='${esc(JSON.stringify({'data-action':'request-status','data-id':g.key}))}'><span class="badge">${r.status}</span></span> <b class="req-status">${r.status}</b>`} ${r.note?esc(r.note)+' · ':''}${n?`${n} other request${n===1?'':'s'} on ${g.items.length>1?'these dates':'this date'}`:'No one else requested this'}</small></span><span class="row">${(r.status==='Cancelled'?['Approved','Pending','Denied']:['Cancelled']).map(st=>`<button type="button" class="tiny" data-action="request-status" data-id="${esc(g.key)}" data-status="${st}">${{Approved:'Approve',Pending:'Mark pending',Denied:'Deny',Cancelled:'Cancel'}[st]}</button>`).join('')}</span></div></div>`;}).join('')||'<p class="subtle">No requests recorded.</p>'}
 <form id="request-form"><h3>Record a request</h3><div class="form-grid"><label>From<input name="date" id="request-date" required type="date" value="${week}"></label><label>Through (optional, for several days)<input name="through" id="request-through" type="date"></label><label>Start<input name="start" id="request-start" required type="time" value="08:00"></label><label>End<input name="end" id="request-end" required type="time" value="16:00"></label><label class="check"><input name="fullDay" id="request-full" type="checkbox">Full day</label><label class="check"><input name="nextDay" type="checkbox">Ends next day</label><label>Status<select name="status">${options(['Pending','Approved','Denied','Cancelled'],'Pending')}</select></label><label>Note (optional)<input name="note" maxlength="200"></label></div><div id="other-requests" class="notice"></div><p class="form-error" role="alert"></p><button class="primary">Save request</button></form>`;
}
function otherRequests(){
 const box=$('#other-requests'); if(!box) return;
 const from=$('#request-date').value, through=$('#request-through').value||from;
 if(!from){box.textContent='Choose a date to see other requests.';return;}
 const full=$('#request-full').checked,start=full?'00:00':$('#request-start').value,end=full?'24:00':$('#request-end').value;
 const days=[];for(let d=from;d<=through&&days.length<31;d=plus(d,1))days.push(d);
 const others=S.employees.filter(e=>e.id!==profile);
 box.innerHTML='<strong>Other requests on '+(days.length>1?'these dates':'this date')+'</strong>'+days.map(day=>{
  const list=others.flatMap(e=>(e.requests||[]).filter(r=>r.date===day||(r.nextDay&&plus(r.date,1)===day)).map(r=>({name:e.name,...r})));
  const needs=S.needs.filter(n=>n.date===day), slots=needs.reduce((s,n)=>s+n.count,0);
  const lines=list.map(r=>{const rs=r.fullDay?'00:00':r.start, re=r.fullDay||r.nextDay?'24:00':r.end;const overlap=full||r.fullDay||(r.date===day?(rs<end&&re>start):r.end>start);return `${esc(r.name)} · ${r.fullDay?'Full day':timeLabel(r.start)+'–'+timeLabel(r.end)} · ${r.status}${overlap?' · <b>overlaps</b>':''}`;});
  return `<div class="day-requests"><b>${dayName(day).slice(0,3)} ${dateLabel(day)}</b>${slots?` · ${slots} slot${slots===1?'':'s'} needed that day`:''}<br>${lines.join('<br>')||'No other requests.'}</div>`;
 }).join('')+(days.length===31?'<p class="subtle">Showing the first 31 days.</p>':'');
}

// ---------- Import ----------
async function importStart(){
 const r=await call('importOpen'); if(!r) return;
 imp={token:r.token,fileName:r.fileName,plan:r.plan,options:{sheet:r.plan.sheet,headerRow:r.plan.headerRow,mapping:r.plan.mapping,dateOrder:'MDY',blanksErase:false,skipErrors:false,choices:{}},error:null,summary:null};
 hideDrawer();mode='import';await render();
}
async function importUpdate(patch){
 Object.assign(imp.options,patch);
 try{imp.plan=await call('importPreview',{token:imp.token,options:imp.options});imp.error=null;}catch(e){imp.error=e.message;}
 await render();
}
function errorTotal(p){return p.summary.error+p.advanced.summary.error;}
function changeTotal(p){return p.summary.create+p.summary.update+p.advanced.summary.create+p.advanced.summary.update;}
function importLabel(p){const parts=[];const e=p.summary.create+p.summary.update;if(e||p.hasEmployeeSheet)parts.push(`${e} employee${e===1?'':'s'}`);const a=p.advanced.summary.create+p.advanced.summary.update;if(a)parts.push(`${a} availability / time-off row${a===1?'':'s'}`);return 'Import '+(parts.join(' and ')||'nothing');}
function containsText(p){const c=p.contains,parts=[];if(c.employees)parts.push('employee fields'+(c.mastery?', mastery scores':''));if(c.availability)parts.push('weekly availability');if(c.exceptions)parts.push('availability exceptions');if(c.requests)parts.push('time-off requests');return `This file contains: ${parts.join(', ')||'nothing recognised'}. ${c.availability&&c.exceptions&&c.requests?'':'Anything not in the file stays as entered here. '}${p.advanced.sheets.some(s=>s.byName)?'Teamworx availability files have no Employee IDs, so they are matched to employees by name; extra sheets in a workbook are joined by Employee ID only.':'Extra sheets are joined to employees by Employee ID only.'}`;}
function advancedPreview(p){
 const label={create:'New',update:'Update',unchanged:'No change',error:'Error'};
 return p.advanced.sheets.map(sh=>`<section class="panel"><h2>${esc(sh.label)} · sheet “${esc(sh.name)}”</h2><div class="metrics"><div class="metric"><strong>${sh.summary.create}</strong><span>New</span></div><div class="metric"><strong>${sh.summary.update}</strong><span>Updates</span></div><div class="metric"><strong>${sh.summary.unchanged}</strong><span>Already up to date</span></div><div class="metric ${sh.summary.error?'bad':''}"><strong>${sh.summary.error}</strong><span>Rows with errors</span></div></div><table class="import-rows"><thead><tr><th>Row</th><th>Employee</th><th>Result</th><th>Details</th></tr></thead><tbody>${sh.rows.slice(0,400).map(r=>`<tr class="${r.action}"><td>${r.row}</td><td><strong>${esc(r.name)}</strong>${r.sourceId?`<br><small>ID ${esc(r.sourceId)}</small>`:''}</td><td><span class="badge ${r.action==='error'?'blocked':r.action==='create'||r.action==='update'?'ok':''}">${label[r.action]}</span></td><td>${r.errors.map(x=>`<div class="bad">⛔ ${esc(x)}</div>`).join('')}${r.changes.map(c=>`<div>${esc(c)}</div>`).join('')}${r.warnings.map(x=>`<div class="warn">⚠ ${esc(x)}</div>`).join('')}</td></tr>`).join('')}</tbody></table>${sh.rows.length>400?`<p class="subtle">Showing the first 400 of ${sh.rows.length} rows; all rows are included in the import.</p>`:''}</section>`).join('');
}
function advancedDone(s){
 const a=s.advanced;if(!a)return '';
 const names={availability:'Weekly availability',exceptions:'Availability exceptions',requests:'Time-off requests'};
 const lines=Object.entries(a).filter(([,v])=>v.created+v.updated+v.unchanged).map(([k,v])=>`${names[k]}: ${v.created} added, ${v.updated} updated, ${v.unchanged} already up to date`);
 return lines.length?`<p class="notice">${lines.map(esc).join(' · ')}</p>`:'';
}
function importPage(){
 if(!imp){mode='roster';roster();return;}
 if(imp.summary){const s=imp.summary;$('#app').innerHTML=`<div class="profile"><div class="eyebrow">Import complete · ${esc(imp.fileName)}</div><h1>Your roster is current. It won’t last.</h1><div class="metrics"><div class="metric"><strong>${s.created}</strong><span>Added</span></div><div class="metric"><strong>${s.updated}</strong><span>Updated</span></div><div class="metric"><strong>${s.unchanged}</strong><span>Already up to date</span></div><div class="metric"><strong>${s.skipped}</strong><span>Skipped</span></div></div>${advancedDone(s)}${s.newRoles.length?`<p class="notice">New roles added to your role list: ${s.newRoles.map(esc).join(', ')}.</p>`:''}<p class="muted">Nobody was deleted or archived. Locally entered mastery, availability and requests were kept. Employees with missing scheduling details show ⚠ in the roster.</p><div class="row"><button class="primary" data-action="roster">Open Employee Database</button><button data-action="import-start">Import another file</button></div></div>`;return;}
 const p=imp.plan, o=imp.options;
 const fieldOptions=current=>`<option value="ignore">— Ignore —</option><optgroup label="Employee">${p.fields.filter(f=>f.group==='Employee').map(f=>`<option value="${f.key}" ${f.key===current?'selected':''}>${esc(f.label)}</option>`).join('')}</optgroup><optgroup label="Mastery (only imported when mapped)">${p.fields.filter(f=>f.group==='Mastery').map(f=>`<option value="${f.key}" ${f.key===current?'selected':''}>${esc(f.label)}</option>`).join('')}</optgroup>`;
 const actionLabel={create:'New',update:'Update',unchanged:'No change',match:'Possible match',skip:'Skipped',error:'Error'};
 const shown=p.rows.slice(0,400);
 $('#app').innerHTML=`<div class="row between"><div><div class="eyebrow">Employee Database / Import · ${esc(imp.fileName)}</div><h1>Look closely. It’s still going to go wrong.</h1><p class="muted">Nothing is saved until you choose Import. Matching uses Employee IDs, never names alone.</p></div><div class="row"><button class="quiet" data-action="template-download">Get import template</button><button data-action="import-cancel">Cancel import</button></div></div>
 <div class="import-grid"><section class="panel"><h2>1 · Source</h2>${p.sheets.length>1?`<label>Worksheet<select id="imp-sheet">${p.sheets.map(n=>`<option ${n===p.sheet?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`:''}<label>Header row<select id="imp-header">${p.preview.map((r,i)=>`<option value="${i}" ${i===p.headerRow?'selected':''}>Row ${i+1}: ${esc(r.filter(Boolean).slice(0,4).join(' · ').slice(0,70))}</option>`).join('')}</select></label><label>Dates like 03/04/2005 mean<select id="imp-dates"><option value="MDY" ${o.dateOrder==='MDY'?'selected':''}>Month/Day/Year (US)</option><option value="DMY" ${o.dateOrder==='DMY'?'selected':''}>Day/Month/Year</option></select></label><label class="check"><input type="checkbox" id="imp-erase" ${o.blanksErase?'checked':''}>Blank cells erase saved values (off: blanks keep what is saved)</label>${p.notes.map(n=>`<p class="notice">${esc(n)}</p>`).join('')}<p class="subtle">${containsText(p)}</p></section>
 ${p.hasEmployeeSheet?`<section class="panel"><h2>2 · Columns</h2><table class="mapping"><thead><tr><th>Column in file</th><th>Examples</th><th>Imports as</th></tr></thead><tbody>${p.columns.map(c=>`<tr><td>${esc(c.header)}</td><td class="subtle">${c.sample.map(esc).join(' · ')}</td><td><select data-map="${c.index}" aria-label="Field for ${esc(c.header)}">${fieldOptions(p.mapping[c.index])}</select></td></tr>`).join('')}</tbody></table></section>`:''}</div>
 ${imp.error?`<p class="form-error">${esc(imp.error)}</p>`:''}
 ${p.hasEmployeeSheet?`<section class="panel"><h2>3 · Preview</h2><div class="metrics"><div class="metric"><strong>${p.summary.create}</strong><span>New employees</span></div><div class="metric"><strong>${p.summary.update}</strong><span>Updates</span></div><div class="metric"><strong>${p.summary.unchanged}</strong><span>Already up to date</span></div><div class="metric"><strong>${p.summary.match}</strong><span>Need your decision</span></div><div class="metric ${p.summary.error?'bad':''}"><strong>${p.summary.error}</strong><span>Rows with errors</span></div></div>
 <table class="import-rows"><thead><tr><th>Row</th><th>Employee</th><th>Result</th><th>Details</th></tr></thead><tbody>${shown.map(r=>`<tr class="${r.action}"><td>${r.row}</td><td><strong>${esc(r.name)}</strong>${r.sourceId?`<br><small>ID ${esc(r.sourceId)}</small>`:''}</td><td><span class="badge ${r.action==='error'?'blocked':r.action==='create'||r.action==='update'?'ok':''}">${actionLabel[r.action]}</span>${r.action==='match'||(o.choices[r.row]&&o.choices[r.row]!=='skip'&&r.action!=='error')||(o.choices[r.row]==='skip'&&S.employees.some(e=>e.name.toLowerCase()===r.name.toLowerCase()))?`<select data-choice="${r.row}" aria-label="Decision for row ${r.row}"><option value="skip" ${o.choices[r.row]==='skip'||!o.choices[r.row]?'selected':''}>Skip this row</option><option value="create" ${o.choices[r.row]==='create'?'selected':''}>Add as a different person</option>${(r.matches.length?r.matches:S.employees.filter(e=>e.name.toLowerCase()===r.name.toLowerCase()).map(e=>({id:e.id,name:e.name,sourceId:e.sourceId,hireDate:e.hireDate}))).map(m=>`<option value="link:${m.id}" ${o.choices[r.row]==='link:'+m.id?'selected':''}>Update ${esc(m.name)}${m.sourceId?' (ID '+esc(m.sourceId)+')':''}${m.hireDate?' · hired '+m.hireDate:''}</option>`).join('')}</select>`:r.action!=='error'?`<label class="check tiny-check"><input type="checkbox" data-skip="${r.row}" ${o.choices[r.row]==='skip'?'checked':''}>Skip</label>`:''}</td><td>${r.errors.map(x=>`<div class="bad">⛔ ${esc(x)}</div>`).join('')}${(r.positions||[]).filter(x=>x.role&&x.how!=='exact').map(x=>`<div class="${x.how==='cleaned'?'':'warn'}">Position “${esc(x.raw)}” → <strong>${esc(x.role)}</strong>${x.how==='alias'?' (known alternate title)':x.how==='fuzzy'?' (closest match — please check)':''}</div>`).join('')}${r.action==='match'?`<div>An employee with this name already exists. Choose whether this row is the same person.</div>`:''}${r.changes.length&&r.action!=='create'?r.changes.map(c=>`<div>${esc(c.label)}: ${esc(c.from)} → <strong>${esc(c.to)}</strong></div>`).join(''):''}${r.action==='create'?`<div class="subtle">${r.changes.map(c=>esc(c.label)).join(', ')}</div>`:''}${r.warnings.map(x=>`<div class="warn">⚠ ${esc(x)}</div>`).join('')}${r.missing.length&&r.action!=='error'?`<div class="subtle">Missing for reliable scheduling: ${r.missing.join(', ')}</div>`:''}</td></tr>`).join('')}</tbody></table>${p.rows.length>shown.length?`<p class="subtle">Showing the first ${shown.length} of ${p.rows.length} rows; all rows are included in the import.</p>`:''}${p.rows.length?'':'<p class="empty">No data rows were found below the header row.</p>'}</section>`:''}
 ${advancedPreview(p)}
 <div class="row between sticky-actions"><label class="check"><input type="checkbox" id="imp-skip-errors" ${o.skipErrors?'checked':''} ${errorTotal(p)?'':'disabled'}>Skip the ${errorTotal(p)} row${errorTotal(p)===1?'':'s'} with errors and import the rest</label><button class="primary" data-action="import-apply" ${(errorTotal(p)&&!o.skipErrors)||!changeTotal(p)||imp.error?'disabled':''}>${importLabel(p)}</button></div>`;
}

// ---------- Review ----------
function reviewPage(){
 const needs=sortNeeds(weekNeeds()), days=Array.from({length:7},(_,i)=>plus(week,i));
 const unfilled=review.filter(r=>r.label==='Unfilled').length, blocking=review.filter(r=>r.hard.length), pending=blocking.filter(r=>r.hard.some(h=>/Pending/.test(h))).length;
 const assignedIds=[...new Set(S.assignments.filter(a=>needs.some(n=>n.id===a.needId)).map(a=>a.employeeId))];
 const people=S.employees.filter(e=>assignedIds.includes(e.id)||e.active!==false).sort((a,b)=>a.name.localeCompare(b.name));
 const incomplete=S.employees.filter(e=>e.active!==false&&missingInfo(e).length);
 const rowsSorted=[...review].sort((a,b)=>(b.hard.length?2:b.label==='Unfilled'?1:0)-(a.hard.length?2:a.label==='Unfilled'?1:0)||a.date.localeCompare(b.date));
 const cell=(e,day)=>S.assignments.filter(a=>a.employeeId===e.id).map(a=>S.needs.find(n=>n.id===a.needId)).filter(n=>n&&n.date===day).map(n=>`<div class="mini ${review.find(r=>r.needId===n.id&&r.label===e.name)?.hard.length?'bad':''}">${timeLabel(n.start)}–${timeLabel(n.end)}<br><small>${esc(n.role)}</small></div>`).join('');
 $('#app').innerHTML=`<div class="row between"><div><div class="eyebrow">Review / ${dateLabel(week)} – ${dateLabel(plus(week,6))}</div><h1>One last look at the week before it ruins you.</h1></div><div class="row"><button data-action="schedule">Back to Shift Needs</button><button data-action="mark-reviewed">Mark reviewed locally</button><button data-action="export" data-id="xlsx">Export Excel</button><button data-action="export" data-id="csv">Export CSV</button></div></div>
 <div class="status-line"><span>✓ Saved locally</span><span>${status.reviewedAt?(status.changedSinceReview?'⚠ Changed since local review ('+stamp(status.reviewedAt)+')':'✓ Reviewed locally '+stamp(status.reviewedAt)):'○ Not reviewed yet'}</span><span>${status.exportedAt?(status.changedSinceExport?'⚠ Changed since export ('+stamp(status.exportedAt)+')':'✓ Exported '+stamp(status.exportedAt)):'○ Not exported'}</span><span>○ Not published to Teamworx — enter the exported schedule there yourself</span></div>
 <div class="metrics"><div class="metric"><strong>${unfilled}</strong><span>Unfilled slots</span></div><div class="metric ${blocking.length?'bad':''}"><strong>${blocking.length}</strong><span>Blocking conflicts</span></div><div class="metric"><strong>${pending}</strong><span>Pending requests affecting assignments</span></div><div class="metric"><strong>${incomplete.length}</strong><span>Employees missing scheduling info</span></div></div>
 <p class="notice">${!blocking.length&&!unfilled&&review.length?'No blocking conflicts found under the configured checks. ':''}Legal rules for New York have not been verified, so every assignment keeps a rule-review item. This is a local draft; exporting does not publish to Teamworx.</p>
 <h2>Daily coverage</h2><div class="coverage">${days.map(d=>{const dn=needs.filter(n=>n.date===d), total=dn.reduce((s,n)=>s+n.count,0), filled=dn.reduce((s,n)=>s+slotsFor(n.id).filter(x=>assignmentFor(x.id)).length,0);return `<div class="cov ${total&&filled===total?'done':''}"><strong>${DAYS[days.indexOf(d)].slice(0,3)} ${dateLabel(d)}</strong><span>${filled}/${total} slots</span><span class="subtle">${fmt(dn.reduce((s,n)=>s+H.needs[n.id]*n.count,0))} h planned</span></div>`;}).join('')}</div>
 <h2>Shift Needs and issues</h2><table><thead><tr><th>Date / shift</th><th>Employee</th><th>Items</th></tr></thead><tbody>${rowsSorted.map(r=>{const n=S.needs.find(n=>n.id===r.needId);return `<tr class="${r.hard.length?'bad-row':''}"><td>${dayName(r.date).slice(0,3)} ${dateLabel(r.date)}<br>${range(n)} · ${esc(n.role)}</td><td>${r.label==='Unfilled'?'<span class="badge">Unfilled</span>':esc(r.label)}</td><td>${r.hard.map(h=>`<div class="bad">⛔ ${esc(h)}</div>`).join('')}${r.review.map(h=>`<div>⚠ ${esc(h)}</div>`).join('')||(r.label==='Unfilled'?'No assignment yet':'')}</td></tr>`;}).join('')||'<tr><td colspan="3">No Shift Needs this week.</td></tr>'}</tbody></table>
 <h2>Employee by day</h2><p class="subtle">The same chaos, sorted by employee. The real work still happens on the Shift Needs board.</p><div class="grid-wrap"><table class="by-day"><thead><tr><th>Employee</th>${days.map((d,i)=>`<th>${DAYS[i].slice(0,3)}<br><small>${dateLabel(d)}</small></th>`).join('')}<th>Hours</th></tr></thead><tbody>${people.map(e=>{const h=H.employees[e.id]||0;const warn=e.maxHours!=null&&h>e.maxHours?`⚠ over ${e.maxHours} h max`:e.targetHours!=null&&h<e.targetHours?`below ${e.targetHours} h target`:'';return `<tr><td>${esc(e.name)}${e.active===false?' <small>(archived)</small>':''}</td>${days.map(d=>`<td>${cell(e,d)}</td>`).join('')}<td><strong>${fmt(h)} h</strong>${warn?`<br><small class="${warn.startsWith('⚠')?'bad':'subtle'}">${warn}</small>`:''}</td></tr>`;}).join('')}</tbody></table></div><p class="subtle">Scheduled shift spans within this Monday–Sunday week. Breaks are not deducted; hours at other stores are not included.</p>
 ${incomplete.length?`<h2>Employees missing scheduling information</h2><ul>${incomplete.map(e=>`<li><button class="link" data-action="profile" data-id="${e.id}">${esc(e.name)}</button> — missing ${missingInfo(e).join(', ')}</li>`).join('')}</ul>`:''}`;
}

// ---------- Settings ----------
function settings(){
 const s=S.settings;
 $('#app').innerHTML=`<div class="profile"><div class="eyebrow">Preferences</div><h1>Quiet down. Nobody was listening anyway.</h1><section class="panel settings-sections"><h2>All sections</h2>${modesHtml()}</section><form id="settings-form" class="panel"><h2>Sound and motion</h2><label class="check"><input name="sound" type="checkbox" ${s.sound?'checked':''}>Enable glass-tapping sounds</label><label>Volume<input name="volume" type="range" min="0" max="1" step="0.05" value="${s.volume}"></label><div class="row"><button type="button" data-action="sound-preview" data-id="tap">Preview tap</button><button type="button" data-action="sound-preview" data-id="success">Preview assignment</button><button type="button" data-action="sound-preview" data-id="attention">Preview attention</button><button type="button" data-action="sound-preview" data-id="happy">Preview good stat</button><button type="button" data-action="sound-preview" data-id="womp">Preview bad stat</button></div><label class="check"><input name="reducedMotion" type="checkbox" ${s.reducedMotion?'checked':''}>Reduce motion</label><h2>Controller and time wheel</h2><label class="check"><input name="padVibration" type="checkbox" ${s.padVibration===false?'':'checked'}>Controller vibration</label><label>Time wheel step<select name="wheelStep">${[5,10,15,30].map(m=>`<option value="${m}" ${(s.wheelStep||15)===m?'selected':''}>${m} minutes</option>`).join('')}</select></label>${fullscreenControl(s)}<h2>Board and backups</h2><label>Open BurgerBoss on<select name="startScreen">${[['home','Main menu'],['schedule','Scheduling'],['roster','Employee Database']].map(([v,l])=>`<option value="${v}" ${(s.startScreen||'home')===v?'selected':''}>${l}</option>`).join('')}</select></label><label>Shift Needs board layout<select name="boardView">${[['overview','Whole week at a glance'],['detail','Day by day']].map(([v,l])=>`<option value="${v}" ${(s.boardView||'overview')===v?'selected':''}>${l}</option>`).join('')}</select></label><label>Recovery copies to keep (made each time BurgerBoss opens)<select name="recoveryKeep">${[3,7,14,30].map(n=>`<option value="${n}" ${(s.recoveryKeep||7)===n?'selected':''}>${n}</option>`).join('')}</select></label><h2>Allocated hours</h2><p class="subtle">Allocated hours are updated every time BurgerBoss opens, and an internet connection is required to reach the hours site.</p>${HRS?.stores?.length?`<label>Default store<select id="hours-store" aria-label="Default store for allocated hours">${HRS.storeCode?'':'<option value="">Choose your store…</option>'}${HRS.stores.map(x=>`<option value="${esc(x.code)}" ${x.code===HRS.storeCode?'selected':''}>${esc(x.label)}</option>`).join('')}</select></label>`:'<p class="subtle">The list of stores appears here after the first successful sync.</p>'}<h2>Store</h2><p>${esc(s.jurisdiction)} · ${esc(s.timeZone)}<br>Monday–Sunday · Store hours ${timeLabel(s.open)}–${timeLabel(s.close)}</p><label>Role names (one per line, lowest to highest; a higher role can cover a lower-role shift)<textarea name="roles" rows="6">${esc(s.roles.join('\n'))}</textarea></label><p class="notice">New York and federal labor rules have not been verified. Missing rules remain visible on draft assignments. This version does not certify compliance.</p><p class="form-error" role="alert"></p><button class="primary">Save preferences</button></form>
 ${window.Sales?.settingsHtml?.()||''}
 <section class="panel"><h2>Backup and restore</h2><p class="subtle">Records are stored privately inside the BurgerBoss app on this device. SQLite and local recovery copies are not encrypted; protect your device with a passcode. A recovery copy is made each time BurgerBoss opens (the last ${s.recoveryKeep||7} are kept). Portable encrypted backups are not implemented.</p><div class="row"><button type="button" data-action="backup">Save local backup…</button><button type="button" data-action="restore-file">Restore from a backup file…</button></div><h3>Recovery copies</h3><div id="recovery-list" class="subtle">Loading…</div></section>
 <section class="panel" id="lk-settings"></section>
 <section class="panel" id="up-settings"></section>
 <section class="panel danger-zone" aria-labelledby="danger-title"><h2 id="danger-title">Danger zone</h2><p>Permanently remove every employee from BurgerBoss. You will be asked to type a confirmation, and you can save a backup first.</p><button type="button" class="danger" data-action="wipe-employees" ${S.employees.length?'':'disabled'}>Delete all employee data…</button>${S.employees.length?'':'<p class="subtle">There are no employees to delete.</p>'}</section></div>`;
}
async function recoveryList(){
 const box=$('#recovery-list'); if(!box) return;
 try{
  recovery=await call('recoveryList');
  box.innerHTML=recovery.length?recovery.map(r=>`<div class="request row between"><span><strong>${new Date(r.at).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</strong> · ${r.kind}<br><small>${r.info?`${r.info.employees} employees · ${r.info.needs} Shift Needs · ${r.info.assignments} assignments`:esc(r.error)}</small></span><button type="button" data-action="restore-copy" data-id="${esc(r.name)}" ${r.info?'':'disabled'}>Restore</button></div>`).join(''):'No recovery copies yet.';
 }catch(e){box.textContent=e.message;}
}
const WIPE_PHRASE='DELETE ALL EMPLOYEES';
function wipeModal(){
 const sum=f=>S.employees.reduce((n,e)=>n+f(e),0), plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
 const rated=sum(e=>Object.keys(e.ratings||{}).length), assigned=S.assignments.length;
 modal(`<form id="wipe-form" class="wipe"><div class="eyebrow bad">Danger zone</div><h2>Delete all employee data?</h2>
 <p class="muted">This removes <strong>${plural(S.employees.length,'employee')}</strong> (active and archived) together with everything stored on them:</p>
 <ul><li>profile details: names, roles, hire dates, birthdays, target and maximum hours</li><li>${plural(sum(e=>(e.availability||[]).length),'recurring availability version')}</li><li>${plural(sum(e=>(e.exceptions||[]).length),'availability exception')}</li><li>${plural(sum(e=>(e.requests||[]).length),'request-off')}</li><li>${plural(rated,'mastery rating')}</li></ul>
 <p class="muted"><strong>Assignments:</strong> all ${plural(assigned,'assignment')} are removed too, so every slot becomes unfilled. Your Shift Needs, templates, roles and settings are kept. Undo history is cleared.</p>
 <p class="muted">A safety copy of everything is saved automatically first and shows up under Recovery copies (“Before deleting all employees”), so this can be reversed with Restore.</p>
 <label class="check"><input name="backup" type="checkbox" checked>Also save a backup file I choose before deleting (recommended)</label>
 <label>Type <strong>${WIPE_PHRASE}</strong> to confirm<input id="wipe-confirm" name="confirm" autocomplete="off" spellcheck="false"></label>
 <p class="form-error" role="alert"></p><div class="actions"><button type="button" data-action="close-modal">Cancel</button><button class="danger" id="wipe-go" type="submit" disabled>Delete all employee data</button></div></form>`);
 $('#wipe-confirm').focus();
}
async function wipeEmployees(f,data){
 if(data.confirm!==WIPE_PHRASE) throw Error(`Type ${WIPE_PHRASE} exactly to confirm.`);
 if(data.backup&&!await call('backup')) throw Error('No backup was saved, so nothing was deleted. Choose a file name, or untick the backup box.');
 const r=await call('deleteAllEmployees',{confirm:data.confirm});
 $('#modal').close();hideDrawer();profile=null;imp=null;affected=null;await refresh();mode='settings';await render();
 sound('soft');toast(`Deleted ${r.employees} employees and ${r.assignments} assignments. Restore from Recovery copies to undo.`);
}
async function restore(payload){
 const label=payload.name?'this recovery copy':'a backup file you choose';
 if(!await confirmModal('Restore from backup?',`Your current employees and schedules will be replaced with ${label}. A safety copy of your current data is saved first and appears in Recovery copies, so this can be reversed.`,'Restore')) return;
 const info=await call('restore',payload);
 if(!info) return;
 hideDrawer();imp=null;await refresh();mode='home';await render();
 sound('success');toast(`Restored: ${info.employees} employees, ${info.needs} Shift Needs, ${info.assignments} assignments.`);
}


// ---------- Fit the whole week on screen ----------
function fitBoard(){
 const b=$('.board'); if(!b) return;
 fitText(b,true);
 if(b.classList.contains('overview')||b.classList.contains('focus-groups')){
  const focus=b.classList.contains('focus-groups'), full=b.classList.contains('fs');
  b.style.maxHeight='';b.classList.remove('dense-1','dense-2','dense-3','dense-4','dense-5');
  // Stacked into one column (a phone), the week reads down the page; a short scroll box inside the page would hide most of it.
  const stacked=!full&&!focus&&getComputedStyle(b).gridTemplateColumns.trim().split(/\s+/).length<2;
  if(!stacked){
  // Single-day focus gets the whole window below the sticky header, so every shift of the day fits without scrolling.
  const headH=document.querySelector('header')?.offsetHeight||0;
  const strip=full?$('.fs-strip'):null, stripH=strip?strip.offsetHeight:0;
  b.style.setProperty('--strip-h',stripH+'px');document.documentElement.style.setProperty('--strip-h',stripH+'px');
  const room=full?window.innerHeight-stripH:focus?Math.max(260,window.innerHeight-headH-12):Math.max(260,window.innerHeight-(b.getBoundingClientRect().top+window.scrollY)-16);
  b.style.maxHeight=room+'px';
  b.style.scrollMarginTop=(headH+6)+'px';
  for(let level=1;level<=(focus?5:3)&&b.scrollHeight>b.clientHeight+1;level++){b.classList.remove('dense-'+(level-1));b.classList.add('dense-'+level);}
  if(focus&&!full&&scrollToBoard){scrollToBoard=false;b.scrollIntoView({block:'start'});}
  }
 }
 fitText(b);
 if(window.ResizeObserver){
  boardWidth=b.clientWidth;
  boardObserver?.disconnect();
  boardObserver=new ResizeObserver(()=>{if(b.isConnected&&b.clientWidth!==boardWidth){boardWidth=b.clientWidth;fitText(b);}});
  boardObserver.observe(b);
 }
}
// Shrink any board text that would be wider than its box (never below 7px) so times, roles and names are not cut off.
var boardObserver=null,boardWidth=0;
const FIT_TEXT='.need-time,.need-role,.need-status,.slot,.category-label,.add-day';
const FIT_ROWS='.day-title,.day-total';
function fitText(b,reset){
 const els=[...b.querySelectorAll(FIT_TEXT)], rows=[...b.querySelectorAll(FIT_ROWS)];
 for(const el of els){el.style.fontSize='';el.style.whiteSpace='';el.style.overflow='';el.style.overflowWrap='';el.removeAttribute('title');}
 for(const row of rows) row.style.zoom='';
 if(reset) return;
 for(const row of rows){
  let z=1;
  while(z>0.6&&row.scrollWidth>row.clientWidth+0.5){z-=0.04;row.style.zoom=z.toFixed(2);}
 }
 for(const el of els){
  if(el.scrollWidth<=el.clientWidth+0.5) continue;
  let size=parseFloat(getComputedStyle(el).fontSize);
  while(size>7&&el.scrollWidth>el.clientWidth+0.5){size-=0.5;el.style.fontSize=size+'px';}
  if(el.scrollWidth>el.clientWidth+0.5){
   // Still too wide at the smallest size: let it wrap onto a second line rather than cutting it off.
   el.style.whiteSpace='normal';el.style.overflow='visible';el.style.overflowWrap='anywhere';el.style.fontSize='8.5px';
   if(el.classList.contains('slot'))el.title=el.textContent.trim();
  }
 }
}
window.addEventListener('resize',()=>{if(mode==='schedule')fitBoard();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#hl-pop')){closeHighlight(true);return;}if(e.key==='Escape'&&boardFull&&mode==='schedule'&&hlActive()&&!$('#modal')?.open&&!selected){clearHighlight();return;}if(e.key==='Escape'&&boardFull&&mode==='schedule'&&traceEmp&&!$('#modal')?.open&&!selected){traceEmp=null;paintTrace();return;}if(e.key==='Escape'&&boardFull&&mode==='schedule'&&!$('#modal')?.open&&!selected){boardFull=false;scrollToBoard=!!focusDay;render();}});
function moveCard(el,key){
 const grouped=el.closest('.group');
 if(grouped&&(key==='ArrowLeft'||key==='ArrowRight')){
  const cols=[...grouped.parentElement.querySelectorAll('.group')],ci=cols.indexOf(grouped),step=key==='ArrowRight'?1:-1;
  const pos=[...grouped.querySelectorAll('.need')].indexOf(el);
  for(let i=ci+step;i>=0&&i<cols.length;i+=step){const l=cols[i].querySelectorAll('.need');if(l.length) return l[Math.min(pos,l.length-1)];}
  return null;
 }
 const days=[...document.querySelectorAll('.board .day')].map(d=>[...d.querySelectorAll('.need')]);
 const di=days.findIndex(d=>d.includes(el)); if(di<0) return null;
 const ci=days[di].indexOf(el);
 if(key==='ArrowDown') return days[di][ci+1]||null;
 if(key==='ArrowUp') return days[di][ci-1]||null;
 const step=key==='ArrowRight'?1:-1;
 for(let i=di+step;i>=0&&i<days.length;i+=step) if(days[i].length) return days[i][Math.min(ci,days[i].length-1)];
 return null;
}

// ---------- Time wheel: move up and down to change a shift's start, end, or both ----------
const wheelUnit=()=>S?.settings?.wheelStep||15;
const WHEEL_FIELDS=['start','end','both'], WHEEL_LABEL={start:'Start',end:'End',both:'Whole shift'};
const toMin=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
const toHM=m=>`${String(Math.floor(m/60)%24).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
const minLabel=m=>timeLabel(toHM(m))+(m>=1440?' +1':'');
function wheelApply(field,delta,w=wheel){
 let s=w.start,e=w.end;
 if(field==='start'){s+=delta;if(s<0||s>1440-wheelUnit())return null;if(e<=s)e=s+wheelUnit();if(e>s+1440)e=s+1440;}
 else if(field==='end'){e+=delta;if(e<=s||e>s+1440)return null;}
 else{s+=delta;e+=delta;if(s<0||s>1440-wheelUnit())return null;}
 return {start:s,end:e};
}
function wheelText(field,k){
 const r=k?wheelApply(field,wheelUnit()*k):{start:wheel.start,end:wheel.end};
 if(!r) return '';
 return field==='start'?minLabel(r.start):field==='end'?minLabel(r.end):`${minLabel(r.start)} – ${minLabel(r.end)}`;
}
function wheelModal(needId){
 const n=S.needs.find(x=>x.id===needId); if(!n) return;
 const start=toMin(n.start); let end=toMin(n.end)+(n.nextDay?1440:0); if(end<=start) end+=1440;
 wheel={id:n.id,start,end,field:'start'};
 const assigned=S.assignments.filter(a=>a.needId===n.id).length;
 modal(`<form id="wheel-form"><div class="eyebrow">Adjust times</div><h2>${dayName(n.date)} ${dateLabel(n.date)} · ${n.category} · ${esc(n.role)}</h2><p class="muted">Move up and down to change the time. Left and right choose Start, End, or the Whole shift.${assigned?` ${assigned} assigned ${assigned===1?'person is':'people are'} kept and rechecked.`:''}</p><div class="wheel-cols">${WHEEL_FIELDS.map(f=>`<div class="wheel-col" data-field="${f}"><button type="button" class="wheel-head" data-action="wheel-pick" data-id="${f}">${WHEEL_LABEL[f]}</button><button type="button" class="tiny" data-action="wheel-step" data-field="${f}" data-id="1" aria-label="${WHEEL_LABEL[f]} ${wheelUnit()} minutes later">▲</button><div class="wheel-rows" role="spinbutton" aria-label="${WHEEL_LABEL[f]}">${[2,1,0,-1,-2].map(k=>`<div class="wheel-row k${Math.abs(k)}" data-k="${k}"></div>`).join('')}</div><button type="button" class="tiny" data-action="wheel-step" data-field="${f}" data-id="-1" aria-label="${WHEEL_LABEL[f]} ${wheelUnit()} minutes earlier">▼</button></div>`).join('')}</div><p id="wheel-summary" class="subtle" aria-live="polite"></p>${formFooter('Save times')}</form>`);
 paintWheel();
}
function paintWheel(){
 document.querySelectorAll('#wheel-form .wheel-col').forEach(col=>{
  const f=col.dataset.field; col.classList.toggle('active',f===wheel.field);
  col.querySelectorAll('.wheel-row').forEach(r=>{r.textContent=wheelText(f,Number(r.dataset.k));});
 });
 const hrs=(wheel.end-wheel.start)/60;
 $('#wheel-summary').textContent=`${minLabel(wheel.start)} – ${minLabel(wheel.end)} · ${fmt(hrs)} h · ${wheelUnit()}-minute steps`;
}
function wheelStep(dir,units=1){
 const r=wheelApply(wheel.field,dir*wheelUnit()*units);
 if(!r) return false;
 Object.assign(wheel,r);paintWheel();sound('tick');padBuzz(30,.15);
 return true;
}
function wheelField(dir){
 const i=WHEEL_FIELDS.indexOf(wheel.field);
 wheel.field=WHEEL_FIELDS[Math.max(0,Math.min(WHEEL_FIELDS.length-1,i+dir))];paintWheel();sound('tick');
}

// ---------- Events ----------
async function navigate(next){if(!await leaveGuard())return;if(!(next==='schedule'&&pendingScroll))hideDrawer();mode=next;affected=null;await render();}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>navigate(b.dataset.mode));
$('#home').onclick=()=>navigate('home');
document.addEventListener('click',async event=>{const b=event.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action,id=b.dataset.id;try{
 if(a==='undo-field'){await undoField();return;}
 if(!b.closest('#modal,#employee-form,#mastery-form')&&!await leaveGuard())return;
 if(['home','schedule','roster','settings','review','tools','shopper','blendex','forecast','study','sales','foodsafety','ordering'].includes(a))await navigate(a);
 if(a==='topping'){await openTopping(Number(id));return;}
 if(a==='tool-pdf'||a==='tool-ico')await navigate(a);
 if(a==='tool-delphi'){openDelphi(id);await navigate('craft-delphitools');}
 if(a==='tool-craft')await navigate('craft-'+id);
 if(a==='tool-native')await navigate('tool-'+id);
 if(a==='tool-fav')toggleFavTool(b.dataset.key);
 if(a==='demo'){await saved('demo',null,'Fictional roster added.');await navigate('schedule');}
 if(a==='new-need')needModal({date:id||week,start:'08:00',end:'16:00',count:1,role:S.settings.roles[0],category:'Opening'});
 if(a==='edit-need')needModal(S.needs.find(n=>n.id===id));
 if(a==='delete-need'){$('#modal').close();await saved('deleteNeed',id,'Shift Need deleted. Undo is available.');if(selected===id)hideDrawer();await render();}
 if(a==='select-need'){selected=id;await render();sound();}
 if(a==='day-info')await dayInfo(id);
 if(a==='close-drawer'){hideDrawer();await render();}
 if(a==='close-modal')$('#modal').close();
 if(a==='loan-worker')loanModal();
 if(a==='loan-toggle'){const cur=new Set(loanedIds());cur.has(id)?cur.delete(id):cur.add(id);await saved('settings',{loanWorkers:{...(S.settings.loanWorkers||{}),[week]:[...cur]}},null,'tick');loanModal();await render();}
 if(a==='toggle-full'){boardFull=!boardFull;scrollToBoard=!boardFull&&!!focusDay;await render();sound('tick');return;}
 if(a==='toggle-view'){await saved('settings',{boardView:S.settings.boardView==='detail'?'overview':'detail'},null,'tick');await render();}
 if(a==='time-wheel')wheelModal(id);
 if(a==='wheel-pick'&&wheel){wheel.field=id;paintWheel();}
 if(a==='wheel-step'&&wheel){wheel.field=b.dataset.field;wheelStep(Number(id));}
 if(a==='assign'){const ack=$(`[data-ack="${id}"]`);await saved('assign',{slotId:b.dataset.slot,employeeId:id,acknowledge:ack?.checked||false},'Assigned and saved locally.');await render();sound('success');}
 if(a==='remove'){await saved('remove',id,'Assignment removed. Undo is available.');await render();}
 if(a==='move')await moveModal(id);
 if(a==='undo'){await saved('undo',null,'Last change undone.');await render();}
 if(a==='use-standard'){reuseModal({kind:'template',templateId:'standard-week'});$('#reuse-form [data-action="reuse-preview"]')?.click();}
 if(a==='reuse')reuseModal();
 if(a==='copy-day')reuseModal({kind:'day',day:id});
 if(a==='reuse-preview'){readReuse();try{reuse.preview=await call('previewCopy',reuseInput());drawReuse();}catch(e){drawReuse();$('#reuse-form .form-error').textContent=e.message;}}
 if(a==='delete-template'){if(await confirmModal('Delete template?','Weeks that already used this template keep their Shift Needs.','Delete template')){await saved('deleteTemplate',id,'Template deleted.');await render();}}
 if(a==='save-template')templateModal();
 if(a==='clear-week'){const wn=weekNeeds(), ids=new Set(wn.map(n=>n.id)), people=S.assignments.filter(x=>ids.has(x.needId)).length;if(!wn.length)return;const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;if(await confirmModal('Clear the whole week?',`This deletes ${plural(wn.length,'Shift Need')} and ${plural(people,'assignment')} for the week of ${longDate(week)}. Your employee roster is not touched. Undo brings it all back, in case you panic.`,'Clear week')){hideDrawer();const r=await saved('clearWeek',week,null);toast(`Week cleared: ${plural(r.needs,'Shift Need')} and ${plural(r.assignments,'assignment')} gone. Undo is available.`);await render();}}
 if(a==='week-prev'||a==='week-next'){week=plus(week,a==='week-prev'?-7:7);focusDay='';hideDrawer();await saved('settings',{lastWeek:week});await render();}
 if(a==='go-week'){week=id;affected=null;await saved('settings',{lastWeek:week});await navigate('review');}
 if(a==='new-employee'||a==='profile'){auto.history=[];profile=id||null;tab=id?'Overview':'Vitals';editingVersion=null;availabilityDay=null;affected=null;await navigate('profile');}
 if(a==='tab'){tab=id;editingVersion=null;await render();}
 if(a==='strike'){const e=structuredClone(S.employees.find(x=>x.id===profile));const i=Number(id),on=!(e.strikes||[false,false,false])[i];e.strikes=[...(e.strikes||[false,false,false])];e.strikes[i]=on;await saved('saveEmployee',e,on?`Strike ${i+1} marked.`:`Strike ${i+1} cleared.`,on?'attention':'soft');await render();}
 if(a==='delete-writeup'){const e=structuredClone(S.employees.find(x=>x.id===profile));e.writeUps=(e.writeUps||[]).filter(w=>w.id!==id);await saved('saveEmployee',e,'Write-up deleted.','soft');await render();}
 if(a==='edit-version'){editingVersion=id;await render();$('#availability-form')?.scrollIntoView({block:'start'});}
 if(a==='cancel-edit-version'){editingVersion=null;await render();}
 if(a==='delete-version'){const e=structuredClone(S.employees.find(e=>e.id===profile));e.availability=e.availability.filter(v=>v.effective!==id);await saveProfile(e,'Future availability change cancelled.');}
 if(a==='delete-exception'){const e=structuredClone(S.employees.find(e=>e.id===profile));e.exceptions.splice(Number(id),1);await saveProfile(e,'Exception deleted. Assignments rechecked.');}
 if(a==='request-status'){const e=structuredClone(S.employees.find(e=>e.id===profile));e.requests.forEach((r,i)=>{if((r.groupId||'single-'+i)===id)r.status=b.dataset.status;});await saveProfile(e,`Request marked ${b.dataset.status}. Assignments rechecked.`);}
 if(a==='sound-preview')sound(id||'tap',true);
 if(a==='wipe-employees')wipeModal();
 if(a==='backup'&&await call('backup')){toast('Local backup saved.');sound('success');}
 if(a==='restore-copy')await restore({name:id});
 if(a==='restore-file')await restore({});
 if(a==='export'){const r=await call('export',{week,format:id});if(r){status=r;await render();sound('success');toast(`Schedule exported locally as ${id==='xlsx'?'Excel':'CSV'}. It has not been published to Teamworx.`);}}
 if(a==='mark-reviewed'){status=await call('markReviewed',week);await render();toast(review.some(r=>r.hard.length)?'Marked reviewed locally — blocking conflicts remain visible.':'Marked reviewed locally.');}
 if(a==='import-start')await importStart();
 if(a==='open-site'){try{await call('openSite',{site:b.dataset.site});}catch(e){toast(e.message);}}
 if(a==='import-cancel'){imp=null;await navigate('roster');}
 if(a==='import-apply'){b.disabled=true;$('#save-state').textContent='Importing…';try{imp.summary=await call('importApply',{token:imp.token,options:{...imp.options,fingerprint:imp.plan.fingerprint}});await refresh();$('#save-state').textContent='Saved locally';sound('success');}catch(e){imp.error=e.message;$('#save-state').textContent='Not saved, see message';}await render();}
 if(a==='template-download'&&await call('importTemplate')){toast('Import template saved.');sound('success');}
 if(a==='employees-export'){const r=await call('employeesExport',{format:id});if(r){sound('success');toast(`Exported ${r.count} employee${r.count===1?'':'s'} to ${r.format==='xlsx'?'Excel':'CSV'}. It has birthdays and write-ups in it, so keep it somewhere sensible.`);}}
}catch(e){toast(e.message);sound('attention');}});
// ---------- Field-level autosave (existing employees: Vitals and Mastery) ----------
const FORM_FIELDS={ 'employee-form':['name','hireDate','birthday','endDate','sourceId','roles','active','externalHoursKnown','maxHours','targetHours','homeStore','foodSafetyCertified'], 'mastery-form':['ratings'] };
const auto={timer:null,pending:null,error:null,history:[],inflight:null};
function autosaveFooter(label){return `<div class="row autosave-row"><span class="subtle" id="autosave-note">Changes save automatically as you go.</span><button type="button" class="quiet" data-action="undo-field" id="undo-field" ${auto.history.length?'':'disabled'}>↶ Undo last change</button><button class="quiet">${label}</button></div>`;}
function homeStoreOptions(cur){
 const stores=HRS?.stores||[], known=!cur||stores.some(x=>x.code===cur);
 const here=stores.find(x=>x.code===HRS?.storeCode);
 return `<option value="">${here?`Current store (${esc(here.label)})`:'Current store'}</option>${known?'':`<option value="${esc(cur)}" selected>${esc(cur)}</option>`}${stores.map(x=>`<option value="${esc(x.code)}" ${x.code===cur?'selected':''}>${esc(x.label)}</option>`).join('')}`;
}
const birthdayText=v=>/^--\d{2}-\d{2}$/.test(v||'')?`${v.slice(2,4)}/${v.slice(5)}`:(v||'');
function formPayload(f){
 const fd=new FormData(f), data=Object.fromEntries(fd), existing=S.employees.find(e=>e.id===profile);
 if(f.id==='employee-form'){
  const roles=[data.role,...fd.getAll('extraRoles').filter(r=>r!==data.role)];const num=v=>v===''?null:Number(v);
  return {...(existing||{ratings:{},availability:[],exceptions:[],requests:[]}),id:profile||undefined,name:data.name,hireDate:data.hireDate||null,birthday:data.birthday.trim()||null,endDate:data.endDate||null,sourceId:data.sourceId.trim()||undefined,homeStore:data.homeStore||undefined,roles,active:!!data.active,externalHoursKnown:!!data.externalHoursKnown,foodSafetyCertified:!!data.foodSafetyCertified||undefined,maxHours:num(data.maxHours),targetHours:num(data.targetHours)};
 }
 const e=structuredClone(existing);e.ratings=Object.fromEntries(S.stats.map(s=>[s.id,data[s.id]===''?null:Number(data[s.id])]));return e;
}
function pickFields(record,keys){return Object.fromEntries(keys.map(k=>[k,record?.[k]===undefined?undefined:structuredClone(record[k])]));}
function syncMastery(f){
 const vals={};S.stats.forEach(s=>{const v=f.elements[s.id]?.value;vals[s.id]=v===''||v==null?null:Number(v);});
 const rated=Object.values(vals).filter(n=>n!=null), score=rated.length?Math.round(10*rated.reduce((a,b)=>a+b,0)/rated.length):null;
 const overall=f.querySelector('.overall');if(!overall)return;
 overall.innerHTML=score===null?'Unrated':score+'<small>/100</small>';
 overall.nextElementSibling.textContent=`${rated.length} of 25 stats rated${rated.length&&rated.length<25?' · Provisional':''}`;
 f.querySelectorAll('.stat').forEach(div=>{const v=vals[div.querySelector('input').name];div.querySelectorAll('.bar i').forEach((i,idx)=>i.classList.toggle('on',v!=null&&idx<v));});
 f.querySelectorAll('.stats section').forEach(sec=>{const group=sec.querySelector('h3').textContent;const values=S.stats.filter(s=>s.group===group).map(s=>vals[s.id]).filter(n=>n!=null);sec.querySelector('small').textContent=values.length?fmt(values.reduce((a,b)=>a+b,0)/values.length)+'/10 average':'Unrated';});
}
function markDirty(f){
 auto.pending=f.id;clearTimeout(auto.timer);
 $('#save-state').textContent='Unsaved changes…';
 auto.timer=setTimeout(()=>{runAutosave();},700);
}
async function runAutosave(){
 clearTimeout(auto.timer);auto.timer=null;
 if(auto.inflight) await auto.inflight;
 const id=auto.pending;if(!id)return;
 const f=document.getElementById(id);auto.pending=null;
 if(!f||!profile)return;
 auto.inflight=(async()=>{
  const before=S.employees.find(e=>e.id===profile), keys=FORM_FIELDS[id], err=f.querySelector('.form-error');
  $('#save-state').textContent='Saving…';
  try{
   const v=await call('saveEmployee',formPayload(f));
   auto.error=null;if(err)err.textContent='';
   auto.history.push({id:profile,keys,fields:pickFields(before,keys)});if(auto.history.length>50)auto.history.shift();
   await refresh();
   $('#save-state').textContent='Saved locally';
   const undo=$('#undo-field');if(undo)undo.disabled=false;
   const h1=$('.profile h1');if(h1&&id==='employee-form')h1.textContent=v.name||'New employee';
   if(v.affected?.length){affected=Object.assign(v.affected,{employeeId:v.id});sound('attention');await rerenderKeepingField();}else sound('success'); // autosave confirmation
  }catch(e){
   if(!auto.error)sound('attention');auto.error=e.message;
   if(err)err.textContent=`Not saved: ${e.message} The last saved values are kept until this is fixed.`;
   $('#save-state').textContent='Not saved, see message';
  }
 })();
 await auto.inflight;auto.inflight=null;
}
async function rerenderKeepingField(){
 const a=document.activeElement, name=a?.name, pos=a?.selectionStart;
 await render();
 const el=name&&document.querySelector(`#profile-content [name="${name}"]`);
 if(el){el.focus({preventScroll:true});try{if(pos!=null)el.setSelectionRange(pos,pos);}catch{}}
}
async function flushAutosave(){ if(auto.pending||auto.timer) await runAutosave(); else if(auto.inflight) await auto.inflight; return !auto.error; }
// Unsaved invalid input is the only thing a manager can lose by leaving; ask before discarding it.
async function leaveGuard(){
 await flushAutosave();
 if(!auto.error) return true;
 const leave=await confirmModal('Leave without saving?',`${esc(auto.error)}<br>These changes could not be saved. The last saved values are kept.`,'Discard changes');
 if(leave) auto.error=null;
 return leave;
}
async function undoField(){
 await flushAutosave();
 const entry=auto.history.pop();if(!entry||entry.id!==profile){auto.history=[];return;}
 const current=structuredClone(S.employees.find(e=>e.id===profile));
 for(const k of entry.keys){ if(entry.fields[k]===undefined) delete current[k]; else current[k]=entry.fields[k]; }
 auto.error=null;
 await saved('saveEmployee',current,'Last change undone.','soft');
 await render();
}
async function saveProfile(e,message){const v=await saved('saveEmployee',e,message);affected=v.affected?.length?Object.assign(v.affected,{employeeId:v.id}):null;if(affected)sound('attention');await render();return v;}
document.addEventListener('change',async event=>{const t=event.target;try{
 if(t.id==='week-date'&&t.value){week=monday(t.value);focusDay='';hideDrawer();await saved('settings',{lastWeek:week});await render();}
 if(t.id==='focus-day'){focusDay=t.value;if(!focusDay)boardFull=false;scrollToBoard=!!focusDay;await render();}
 if(t.id==='show-archived'){showArchived=t.checked;await render();}
 if(['request-date','request-through','request-start','request-end','request-full'].includes(t.id))otherRequests();
 if(t.id==='availability-day'){availabilityDay=t.value;await availabilityPreview();}
 if(t.closest('#reuse-form')&&t.type!=='submit'){const name=t.name,value=t.value;readReuse();drawReuse();($(`#reuse-form [name="${name}"][value="${CSS.escape(value)}"]`)||$(`#reuse-form [name="${name}"]`))?.focus();}
 if(imp&&mode==='import'){
  if(t.id==='imp-sheet')await importUpdate({sheet:t.value,headerRow:undefined,mapping:undefined,choices:{}});
  if(t.id==='imp-header')await importUpdate({headerRow:Number(t.value),mapping:undefined,choices:{}});
  if(t.id==='imp-dates')await importUpdate({dateOrder:t.value});
  if(t.id==='imp-erase')await importUpdate({blanksErase:t.checked});
  if(t.id==='imp-skip-errors'){imp.options.skipErrors=t.checked;await render();}
  if(t.dataset.map!=null){const m={...imp.plan.mapping};if(t.value==='ignore')delete m[t.dataset.map];else{for(const k of Object.keys(m))if(m[k]===t.value)delete m[k];m[t.dataset.map]=t.value;}await importUpdate({mapping:m});}
  if(t.dataset.choice){await importUpdate({choices:{...imp.options.choices,[t.dataset.choice]:t.value}});}
  if(t.dataset.skip){const c={...imp.options.choices};if(t.checked)c[t.dataset.skip]='skip';else delete c[t.dataset.skip];await importUpdate({choices:c});}
 }
}catch(e){toast(e.message);sound('attention');}});
document.addEventListener('input',e=>{
 if(e.target.id==='wipe-confirm'){const go=$('#wipe-go');if(go)go.disabled=e.target.value!==WIPE_PHRASE;return;}
 const f=e.target.form;
 if(f&&(f.id==='employee-form'||f.id==='mastery-form')){if(f.id==='mastery-form')syncMastery(f);if(profile&&S.employees.some(x=>x.id===profile))markDirty(f);}
if(e.target.id==='roster-search')document.querySelectorAll('[data-search]').forEach(el=>el.hidden=!el.dataset.search.includes(e.target.value.toLowerCase()));});
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&mode==='profile'&&['Vitals','Mastery'].includes(tab)&&auto.history.length&&!$('#modal').open){
  const t=document.activeElement;
  // Text fields keep the browser's own undo (the revert is autosaved); everything else undoes the last saved change.
  if(!(t?.tagName==='TEXTAREA'||(t?.tagName==='INPUT'&&!['checkbox','radio','button','submit'].includes(t.type)))){e.preventDefault();undoField().catch(err=>toast(err.message));return;}
 }
 if($('#modal').open&&$('#wheel-form')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  const k={ArrowUp:()=>wheelStep(1,e.shiftKey?4:1),ArrowDown:()=>wheelStep(-1,e.shiftKey?4:1),ArrowLeft:()=>wheelField(-1),ArrowRight:()=>wheelField(1)}[e.key];
  if(k&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();k();return;}
 }
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&e.target.classList?.contains('need')){
  // Cards sit in day columns: Up/Down walk a day in order, Left/Right jump to the nearest card in the next day with needs.
  const target=moveCard(e.target,e.key);
  e.preventDefault();
  if(target){target.focus();target.scrollIntoView({block:'nearest',inline:'nearest'});sound('tick');}
  return;
 }
 if(e.key==='Escape'&&!$('#modal').open&&selected){hideDrawer();render();sound('soft');}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&S?.canUndo&&mode==='schedule'){e.preventDefault();saved('undo',null,'Last change undone.').then(render).catch(err=>toast(err.message));}
});
document.addEventListener('wheel',e=>{const col=e.target.closest?.('#wheel-form .wheel-col');if(!col||!wheel)return;e.preventDefault();wheel.field=col.dataset.field;wheelStep(e.deltaY<0?1:-1);},{passive:false});
document.addEventListener('submit',async event=>{event.preventDefault();const f=event.target;if(f.id==='confirm-form'||f.id?.startsWith('sh-')||f.id?.startsWith('sl-')||f.id?.startsWith('st-')||f.id?.startsWith('lk-')||f.id?.startsWith('sg-')||f.id==='up-form')return;const fd=new FormData(f),data=Object.fromEntries(fd);const error=f.querySelector('.form-error');if(error)error.textContent='';try{
 if(f.id==='wipe-form'){await wipeEmployees(f,data);return;}
 if(f.id==='need-form'){await saved('saveNeed',{...(S.needs.find(n=>n.id===f.dataset.id)||{}),...data,id:f.dataset.id||undefined,count:Number(data.count),nextDay:!!data.nextDay},'Shift Need saved.');$('#modal').close();mode='schedule';}
 if(f.id==='override-form'){const kinds=[...f.querySelectorAll('input[name=ov]')];if(!kinds.every(c=>c.checked))throw Error('Tick every override box to confirm.');await saved('assign',{slotId:f.dataset.slot,employeeId:f.dataset.emp,acknowledge:true,override:kinds.map(c=>c.value)},`${employeeName(f.dataset.emp)} assigned with an override. It stays flagged on the Review page.`);$('#modal').close();sound('success');}
 if(f.id==='wheel-form'){const end=wheel.end>=1440?wheel.end-1440:wheel.end;await saved('retime',{needId:wheel.id,start:toHM(wheel.start),end:toHM(end),nextDay:wheel.end>=1440},'Times changed. Undo is available.','success');$('#modal').close();wheel=null;sound('success');}
 if(f.id==='move-form'){if(!data.to)throw Error('Choose where to move this employee.');await saved('move',{slotId:f.dataset.slot,toSlotId:data.to,acknowledge:!!data.acknowledge},'Assignment changed. Undo is available.');$('#modal').close();sound('success');}
 if(f.id==='reuse-form'){readReuse();const r=await saved('applyCopy',reuseInput(),'Shift Needs updated. Undo is available.');$('#modal').close();toast(`${r.add.length} added${r.remove.length?`, ${r.remove.length} removed`:''}${r.assign.length?`, ${r.assign.length} assignments copied`:''}. Undo is available.`);sound('success');}
 if(f.id==='template-form'){const replaceId=data.replace||undefined;const name=replaceId&&!data.name.trim()?S.templates.find(t=>t.id===replaceId).name:data.name;await saved('saveTemplate',{id:replaceId,name,week},'Template saved. Existing weeks are unchanged.');$('#modal').close();}
 if(f.id==='employee-form'){clearTimeout(auto.timer);auto.pending=null;auto.error=null;const e=await saved('saveEmployee',formPayload(f),'Employee saved.');profile=e.id;affected=e.affected?.length?Object.assign(e.affected,{employeeId:e.id}):null;}
 if(f.id==='mastery-form'){clearTimeout(auto.timer);auto.pending=null;auto.error=null;await saved('saveEmployee',formPayload(f),'Mastery saved locally.');}
 if(f.id==='writeup-form'){const e=structuredClone(S.employees.find(e=>e.id===profile));e.writeUps=[...(e.writeUps||[]),{date:data.date,title:data.title.trim(),note:data.note.trim()}];await saved('saveEmployee',e,'Write-up saved.');}
 if(f.id==='availability-form'){const e=structuredClone(S.employees.find(e=>e.id===profile));const days={};for(const d of [0,1,2,3,4,5,6])days[d]=parseWindows(data['day-'+d]);if(Object.values(days).every(v=>v===null))throw Error('Enter at least one day, or “off”.');const original=f.dataset.editing;if(original)e.availability=e.availability.filter(v=>v.effective!==original);if(!original&&e.availability.some(v=>v.effective===data.effective))throw Error('A version already starts on this date. Edit it, or choose another date.');e.availability.push({effective:data.effective,days});editingVersion=null;await saveProfile(e,'Availability saved. Existing assignments rechecked.');return;}
 if(f.id==='exception-form'){const e=structuredClone(S.employees.find(e=>e.id===profile));const intervals=parseWindows(data.windows,data.type==='replace');if(intervals===null&&data.type!=='replace')throw Error('Enter the time windows for this exception.');e.exceptions.push({type:data.type,from:data.from,through:data.through,intervals:intervals||[],note:data.note.trim()||undefined});await saveProfile(e,'Exception saved. Assignments rechecked.');return;}
 if(f.id==='request-form'){const e=structuredClone(S.employees.find(e=>e.id===profile));const through=data.through||data.date;if(through<data.date)throw Error('“Through” must be on or after the first date.');const days=[];for(let d=data.date;d<=through;d=plus(d,1)){days.push(d);if(days.length>62)throw Error('Record up to 62 days at a time.');}const groupId=days.length>1?(crypto.randomUUID?.()||`g${Date.now()}${Math.random().toString(36).slice(2)}`):undefined;for(const d of days)e.requests.push({date:d,start:data.fullDay?'00:00':data.start,end:data.fullDay?'00:00':data.end,nextDay:!!data.fullDay||!!data.nextDay,fullDay:!!data.fullDay,status:data.status,note:data.note.trim()||undefined,groupId});await saveProfile(e,'Request saved. Existing assignments rechecked.');return;}
 if(f.id==='settings-form'){const roles=[...new Set(data.roles.split('\n').map(r=>r.trim()).filter(Boolean))];await saved('settings',{sound:!!data.sound,volume:Number(data.volume),reducedMotion:!!data.reducedMotion,roles,startScreen:data.startScreen,boardView:data.boardView,padVibration:!!data.padVibration,wheelStep:Number(data.wheelStep),recoveryKeep:Number(data.recoveryKeep),...(isDesktop()?{fullscreen:!!data.fullscreen}:{})},'Preferences saved.');}
 await render();
}catch(e){if(error)error.textContent=e.message;else toast(e.message);sound('attention');}});
document.addEventListener('scroll',()=>saveView(),true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){saveView(true);if(auto.pending)runAutosave();}});
window.addEventListener('pagehide',()=>{saveView(true);if(auto.pending)runAutosave();});
document.addEventListener('focusin',e=>{const c=e.target.closest?.('.need');if(c)lastNeed=c.dataset.id;});

// ---------- Xbox controller (Gamepad API) ----------
// Left stick = virtual mouse cursor (A clicks it; right stick scrolls). D-pad = move the highlight between boxes and cards (never the cursor).
// A acts on whichever you used last: after the stick it clicks the cursor, after the D-pad it presses the highlighted item.
// B back · X remove assignment · Y adjust times · LB undo · LT/RT week · View layout
const pad={connected:false,raf:0,keys:{},chain:Promise.resolve(),hint:'',reenterAt:0,input:'dpad',t:0};
const DEAD=.55, REPEAT_FIRST=380, REPEAT_NEXT=110, CURSOR_DEAD=.15, CURSOR_SPEED=1100, SCROLL_SPEED=1200;
const padCursorEl=document.getElementById('pad-cursor');
const cur={x:Math.round(innerWidth/2),y:Math.round(innerHeight/2),visible:false,el:null};
const CLICKABLE='button,a[href],input,select,textarea,label,summary,[role=tab],[data-action]';
const stickCurve=(v,dead)=>{const m=Math.abs(v);return m<dead?0:Math.sign(v)*((m-dead)/(1-dead))**2;};
function padCursorEnsure(){ // the open dialog sits in the top layer, so the cursor lives inside it while it is open
 const c=padCursorEl, host=$('#modal').open?$('#modal'):document.body;
 if(c.parentNode!==host) host.appendChild(c);
 return c;
}
function padCursorPaint(){
 const c=padCursorEnsure(); c.hidden=!cur.visible; if(!cur.visible) return;
 c.style.transform=`translate(${cur.x}px,${cur.y}px)`;
 const el=document.elementFromPoint(cur.x,cur.y), t=el?.closest?.(CLICKABLE);
 const hot=t&&!t.disabled?t:null;
 if(cur.el!==hot){cur.el?.classList.remove('pad-hover');hot?.classList.add('pad-hover');cur.el=hot;}
}
function padCursorHide(){cur.visible=false;cur.el?.classList.remove('pad-hover');cur.el=null;padCursorEl.hidden=true;}
function padCursorMove(dx,dy){
 cur.x=Math.max(0,Math.min(innerWidth-2,cur.x+dx));cur.y=Math.max(0,Math.min(innerHeight-2,cur.y+dy));
 if(!cur.visible){cur.visible=true;pad.hint='';}
 pad.input='cursor';
}
function padScroll(dy){
 let el=document.elementFromPoint(cur.x,cur.y);
 while(el&&el!==document.body&&el!==document.documentElement){const o=getComputedStyle(el).overflowY;if((o==='auto'||o==='scroll')&&el.scrollHeight>el.clientHeight+1){el.scrollTop+=dy;return;}el=el.parentElement;}
 if(!$('#modal').open) window.scrollBy(0,dy);
}
function padCycleSelect(sel){ // a native drop-down would open outside the page where the controller cannot reach it, so A steps to the next option
 if(!sel.options.length) return;
 sel.selectedIndex=(sel.selectedIndex+1)%sel.options.length;sel.focus({preventScroll:true});
 sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}));sound('tick');
}
function padClickAt(){
 const el=document.elementFromPoint(cur.x,cur.y), t=el?.closest?.(CLICKABLE);
 if(!t||t.disabled) return;
 if(t.tagName==='SELECT') return padCycleSelect(t);
 if(t.tagName==='INPUT'&&t.type==='range'){
  const r=t.getBoundingClientRect(), f=Math.max(0,Math.min(1,(cur.x-r.left)/(r.width||1))), min=Number(t.min||0), max=Number(t.max||100), step=Number(t.step||1);
  t.value=String(Number((Math.round((min+f*(max-min))/step)*step).toFixed(4)));t.focus({preventScroll:true});
  t.dispatchEvent(new Event('input',{bubbles:true}));t.dispatchEvent(new Event('change',{bubbles:true}));return;
 }
 if(t.tagName==='INPUT'&&['date','time'].includes(t.type)){t.focus({preventScroll:true});try{t.showPicker?.();}catch{}return;}
 if(t.tagName==='TEXTAREA'||(t.tagName==='INPUT'&&!['checkbox','radio','button','submit'].includes(t.type))){t.focus({preventScroll:true});return;}
 t.focus?.({preventScroll:true});t.click();
}
function padBuzz(ms=40,mag=.25){ if(!pad.connected||S?.settings?.padVibration===false) return; try{const g=[...navigator.getGamepads()].find(x=>x?.connected);g?.vibrationActuator?.playEffect('dual-rumble',{duration:ms,strongMagnitude:mag,weakMagnitude:mag});}catch{} }
const focusables=root=>[...root.querySelectorAll('button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),a[href]')].filter(el=>el.getClientRects().length&&!el.closest('[hidden]')&&!el.hidden);
function padWalk(root,dir){
 const list=focusables(root); if(!list.length) return;
 const i=list.indexOf(document.activeElement);
 const next=i<0?list[0]:list[Math.max(0,Math.min(list.length-1,i+dir))];
 next.focus();next.scrollIntoView({block:'nearest',inline:'nearest'});sound('tick');
}
function padPress(){
 const el=document.activeElement; if(!el||el===document.body) return;
 if(el.tagName==='SELECT') return padCycleSelect(el);
 if(el.tagName==='INPUT'&&['date','time'].includes(el.type)){try{el.showPicker?.();}catch{}return;}
 if(el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!['checkbox','radio','button','submit'].includes(el.type))) return;
 el.click();
}
function padFocusDrawer(){
 const t=$('#drawer .candidate button.primary:not(:disabled)')||$('#drawer [data-action="remove"]')||$('#drawer [data-action="edit-need"]');
 t?.focus({preventScroll:true});
}
function padNeedId(){
 const c=document.activeElement?.closest?.('.need');
 return c?.dataset.id||selected||lastNeed;
}
function padHint(ctx){
 if(pad.hint===ctx) return; pad.hint=ctx;
 const k=(b,t)=>`<span><kbd>${b}</kbd> ${t}</span>`;
 const text={
  wheel:k('Left stick','Cursor')+k('D-pad ▲▼','Change time')+k('D-pad ◀▶','Start / End / Whole')+k('LB RB','±1 h')+k('A','Click / Save')+k('B','Cancel'),
  modal:k('Left stick','Cursor')+k('A','Click')+k('D-pad','Highlight')+k('B','Close'),
  drawer:k('Left stick','Cursor')+k('A','Click')+k('D-pad','Highlight')+k('X','Remove')+k('Y','Times')+k('LB','Undo')+k('B','Back'),
  board:k('Left stick','Cursor')+k('A','Click')+k('D-pad','Highlight')+k('Right stick','Scroll')+k('X','Remove')+k('Y','Times')+k('LB','Undo')+k('LT RT','Week')+k('View','Layout'),
  other:k('Left stick','Cursor')+k('A','Click')+k('D-pad','Highlight')+k('Right stick','Scroll')+k('B','Back')
 }[ctx];
 $('#pad-hint').innerHTML=text;
}
function padContext(){
 if($('#modal').open) return $('#wheel-form')?'wheel':'modal';
 if(mode==='schedule') return document.activeElement?.closest?.('#drawer')?'drawer':'board';
 return 'other';
}
// Every controller button makes a glass sound: the action plays its own, otherwise B = soft, D-pad/stick = tick (an edge bump), anything else = tap.
async function padDo(k){
 const before=lastSound;
 try{ await padAction(k); }
 finally{ if(S&&lastSound===before) sound(k==='B'?'soft':['up','down','left','right'].includes(k)?'tick':'tap'); }
}
async function padAction(k){
 if(!S) return;
 document.body.classList.add('pad-active');
 const dir={up:-1,left:-1,down:1,right:1}[k], ctx=padContext();
 if(dir) pad.input='dpad';
 if(k==='A'&&pad.input==='cursor'){padClickAt();return;}
 if(ctx==='wheel'){
  if(k==='up'||k==='rup') wheelStep(1); else if(k==='down'||k==='rdown') wheelStep(-1);
  else if(k==='left'||k==='right') wheelField(dir);
  else if(k==='LB') wheelStep(-1,4); else if(k==='RB') wheelStep(1,4);
  else if(k==='A') $('#wheel-form').requestSubmit();
  else if(k==='B'){sound('soft');$('#modal').close();}
  return;
 }
 if(ctx==='modal'){
  if(dir) padWalk($('#modal'),dir); else if(k==='A') padPress(); else if(k==='B'){sound('soft');$('#modal').close();}
  return;
 }
 if(mode!=='schedule'){
  if(dir) padWalk(document.body,dir);
  else if(k==='A') padPress();
  else if(k==='B'&&mode!=='home'&&mode!=='import') await navigate({profile:'roster',review:'schedule'}[mode]||'home');
  return;
 }
 // Scheduling board
 const needId=padNeedId();
 if(k==='VIEW'){await saved('settings',{boardView:S.settings.boardView==='detail'?'overview':'detail'},null,'tick');await render();return;}
 if(k==='LB'){if(S.canUndo){await saved('undo',null,'Last change undone.');await render();sound('soft');}return;}
 if(k==='LT'||k==='RT'){week=plus(week,k==='LT'?-7:7);focusDay='';hideDrawer();await saved('settings',{lastWeek:week});await render();sound('tick');return;}
 if(k==='Y'){if(needId){pad.input='dpad';wheelModal(needId);}return;}
 if(k==='X'){
  const slot=needId&&slotsFor(needId).filter(s=>assignmentFor(s.id)).at(-1);
  if(!slot){toast('Nothing assigned here to remove.');return;}
  pad.reenterAt=Date.now();
  await saved('remove',slot.id,'Assignment removed. Undo is available.');await render();sound('soft');padBuzz();return;
 }
 if(ctx==='drawer'){
  if(dir) padWalk($('#drawer'),dir);
  else if(k==='A'){pad.reenterAt=Date.now();padPress();}
  else if(k==='B'){hideDrawer();await render();sound('soft');}
  return;
 }
 // On the board itself
 const card=document.activeElement?.closest?.('.need');
 if(dir&&!card){const t=(lastNeed&&[...document.querySelectorAll('.board .need')].find(c=>c.dataset.id===lastNeed))||document.querySelector('.board .need');if(t){t.focus();t.scrollIntoView({block:'nearest',inline:'nearest'});sound('tick');}return;}
 if(dir){const t=moveCard(card,{up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[k]);if(t){t.focus();t.scrollIntoView({block:'nearest',inline:'nearest'});sound('tick');padBuzz(15,.1);}return;}
 if(k==='A'){
  if(!card){document.querySelector('.board .need')?.focus();return;}
  selected=card.dataset.id;await render();sound();padFocusDrawer();return;
 }
 if(k==='B'&&selected){hideDrawer();await render();sound('soft');}
}
function padFrame(gp,now){
 const dt=Math.min(.05,Math.max(0,((now||0)-(pad.t||now||0))/1000));pad.t=now;
 const b=i=>!!gp.buttons[i]?.pressed, wheelOpen=!!$('#wheel-form'), ry=gp.axes[3]||0;
 // D-pad and buttons only: the left stick drives the cursor below and never the highlight.
 const down={up:b(12),down:b(13),left:b(14),right:b(15),A:b(0),B:b(1),X:b(2),Y:b(3),LB:b(4),RB:b(5),LT:b(6),RT:b(7),VIEW:b(8),rup:wheelOpen&&ry<-DEAD,rdown:wheelOpen&&ry>DEAD};
 for(const k in down){
  const st=pad.keys[k]||(pad.keys[k]={on:false,next:0});
  if(!down[k]){st.on=false;continue;}
  const repeats=['up','down','left','right','rup','rdown'].includes(k)||(wheelOpen&&(k==='LB'||k==='RB'));
  let fire=false;
  if(!st.on){st.on=true;st.next=now+REPEAT_FIRST;fire=true;}
  else if(repeats&&now>=st.next){st.next=now+REPEAT_NEXT;fire=true;}
  if(fire) pad.chain=pad.chain.then(()=>padDo(k)).catch(e=>{toast(e.message);sound('attention');});
 }
 const dx=stickCurve(gp.axes[0]||0,CURSOR_DEAD), dy=stickCurve(gp.axes[1]||0,CURSOR_DEAD);
 if(dx||dy) padCursorMove(dx*CURSOR_SPEED*dt,dy*CURSOR_SPEED*dt);
 if(!wheelOpen){const sy=stickCurve(ry,CURSOR_DEAD);if(sy) padScroll(sy*SCROLL_SPEED*dt);}
 padCursorPaint();
 padHint(padContext());
}
function padPoll(now){
 const gp=[...(navigator.getGamepads?.()||[])].find(g=>g&&g.connected);
 if(gp&&S) padFrame(gp,now);
 pad.raf=pad.connected?requestAnimationFrame(padPoll):0;
}
function padStart(){
 if(pad.connected) return;
 pad.connected=true;$('#pad-hint').hidden=false;pad.hint='';pad.t=0;
 if(!pad.raf) pad.raf=requestAnimationFrame(padPoll);
}
function padStop(){
 if([...(navigator.getGamepads?.()||[])].some(g=>g?.connected)) return;
 pad.connected=false;$('#pad-hint').hidden=true;document.body.classList.remove('pad-active');padCursorHide();
}
window.addEventListener('gamepadconnected',e=>{padStart();sound('success');toast(`Controller connected: ${e.gamepad.id.replace(/\(.*$/,'').trim()||'gamepad'}. Left stick moves the cursor, A clicks, D-pad moves the highlight.`);});
window.addEventListener('gamepaddisconnected',()=>{sound('soft');padStop();});
document.addEventListener('pointerdown',e=>{if(e.isTrusted){document.body.classList.remove('pad-active');padCursorHide();}});
// Start-up loader (Originkit Hairline Loader): the red sheet in index.html counts up with the real start-up steps, then parts.
const bootLoader=typeof Originkit!=='undefined'?Originkit.loader($('#ok-loader')):($('#ok-loader')?.remove(),null);
(async()=>{try{await refresh();bootLoader?.step(0.7);restoreView();if(['schedule','roster'].includes(S.settings.startScreen))mode=S.settings.startScreen;await render();bootLoader?.done();loadHours();if(typeof loadSalesDaily==='function')loadSalesDaily();if([...(navigator.getGamepads?.()||[])].some(g=>g?.connected))padStart();}catch(e){bootLoader?.done();$('#app').textContent='Could not load local records. '+e.message;}})();

// Close app (desktop only): lives in the top bar; asks first because the window is full screen and has no title bar.
if(isDesktop()){
 const closeBtn=$('#close-app-nav'); closeBtn.hidden=false;
 closeBtn.onclick=async()=>{
  if(!await confirmModal('Close BurgerBoss?','Your schedule is saved locally. The app will close.','Close app')) return;
  try{await flushAutosave();}catch{}
  sound('soft'); call('quitApp').catch(err=>toast(err.message));
 };
}

// ---------- Menu: the bar stays folded behind the ☰ button until it is clicked ----------
function setMenu(open){
 const h=$('header'), t=$('#menu-toggle'); if(!h||!t) return;
 h.classList.toggle('open',open); t.setAttribute('aria-expanded',String(open)); t.setAttribute('aria-label',open?'Close menu':'Open menu');
}
document.addEventListener('click',e=>{
 if(e.target.closest('#menu-toggle')){setMenu(!$('header').classList.contains('open'));return;}
 if(!$('header')?.classList.contains('open')) return;
 // Any choice in the menu, or a click anywhere else, folds it again.
 if(!e.target.closest('#menu-panel')||e.target.closest('button')) setMenu(false);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('header')?.classList.contains('open')){setMenu(false);$('#menu-toggle')?.focus();}});
