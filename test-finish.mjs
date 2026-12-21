import fs from 'node:fs'; import vm from 'node:vm';
const data = fs.readFileSync('js/data.js','utf8');
const app  = fs.readFileSync('js/app.js','utf8');

// Count verdicts so this script can exit non-zero on any failure.
let failures = 0;
const verdict = (good) => { if(!good) failures++; return good ? 'OK' : 'FAIL'; };

// --- minimal DOM/localStorage mock ---
const mkEl = () => { const e = {

  style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){}},
  children:[], textContent:'', innerHTML:'', value:'', checked:false,
  addEventListener(){}, appendChild(c){e.children.push(c)}, insertBefore(){},
  querySelector(){return mkEl()}, querySelectorAll(){return []}, focus(){}, remove(){},
  get parentNode(){ if(!e._p) e._p=mkEl(); return e._p },
  insertBefore(){}, setAttribute(){}, removeAttribute(){}, cloneNode(){return mkEl()} };
  return e; };
const els = new Map();
const store = {};
const doc = {
  body:{ dataset:{} }, hidden:false, title:'',
  _h:{}, addEventListener(t,f){(doc._h[t]=doc._h[t]||[]).push(f)}, createElement:mkEl,
  getElementById:(id)=>els.get(id)||els.set(id,mkEl()).get(id),
  querySelector:(s)=>els.get(s)||els.set(s,mkEl()).get(s),
  querySelectorAll:()=>[],
};
const ctx = vm.createContext({
  Math, JSON, console, Date, setTimeout, clearTimeout,
  setInterval:(f,ms)=>({unref(){}}), clearInterval(){},
  performance:{now:()=>Date.now()},
  document:doc,
  navigator:{ vibrate(){}, serviceWorker:null, wakeLock:{request:async()=>({release:async()=>{}})} },
  location:{ search:'' },
  requestAnimationFrame:()=>0,
  localStorage:{ getItem:k=>k in store?store[k]:null, setItem:(k,v)=>{store[k]=String(v)}, removeItem:k=>{delete store[k]} },
  AudioContext:function(){ return { createOscillator:()=>({connect(){},start(){},stop(){},frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){},value:0},type:''}), createGain:()=>({connect(){},gain:{setValueAtTime(){},exponentialRampToValueAtTime(){},value:0}}), destination:{}, currentTime:0, state:'running', resume:async()=>{} }; },
  confirm:()=>true,
});
ctx.window = ctx;
ctx.addEventListener = ()=>{};
ctx.window = ctx;
ctx.addEventListener = ()=>{};
vm.runInContext(data + '\n' + app, ctx, {filename:'app.js'});
const kb = ctx.window ? ctx.window.__kb : null;
console.log('loaded app.js in vm; __kb hooks:', kb ? Object.keys(kb).join(',') : 'MISSING');

// ---- boot + finish/repeat smoke test ----
(doc._h.DOMContentLoaded||[]).forEach(f=>f());
const K = ctx.__kb;
if(!K){ console.log('FAIL: no __kb'); process.exit(1); }

// seed a fake history entry like an old completed workout (no groupId/mode)
const oldEntry = { ts: Date.now(), group: 'Lower Body', minutes: 25, workSec: 30, restSec: 15, doneCount: 12, total: 14, completed: true };
store['kb.history.v1'] = JSON.stringify([oldEntry]);
vm.runInContext('history = JSON.parse(localStorage.getItem("kb.history.v1"))', ctx);
vm.runInContext('refreshRepeat()', ctx);
console.log('repeat btn after boot:', JSON.stringify(els.get('#btn-repeat').innerHTML));

// complete a workout via the real path
K.set({ group:'full', mode:'interval', durationMin:15, workSec:40, restSec:20 });
K.start();
vm.runInContext('finishWorkout(true)', ctx);
console.log('screen after finish:', doc.body.dataset.screen === '' ? '(dataset cleared)' : doc.body.dataset.screen);
// showScreen toggles .active — check which section got it via the classList mock: els don't track it, so check innerHTML pieces
console.log('finish stats html:', els.get('#finish-stats').innerHTML.replace(/\s+/g,' ').slice(0,160));
console.log('finish streak:', els.get('#finish-streak').textContent);
const hist2 = JSON.parse(store['kb.history.v1']);
console.log('new entry has groupId/mode:', hist2[0].groupId, hist2[0].mode);

// repeat last: restore settings from the NEW entry, then check settings + workout start
K.set({ group:'core', mode:'emom', durationMin:40, workSec:60, restSec:20 }); // change things away first
vm.runInContext('repeatLast()', ctx);
const s = JSON.parse(store['kb.settings.v1']);
console.log('settings after repeat:', s.group, s.mode, s.durationMin+'min', s.workSec+'s/'+s.restSec+'s');
const W2 = vm.runInContext('W', ctx);
console.log('workout started:', !!W2, 'blocks:', W2 ? W2.blocks.length : 0);

// stopped path still returns to setup (no finish screen)
vm.runInContext('finishWorkout(false)', ctx);
vm.runInContext('refreshRepeat()', ctx);
const hist3 = JSON.parse(store['kb.history.v1']);
console.log('stopped entry completed flag:', hist3[0].completed, '| history len:', hist3.length);

// ---- SWAP checks ----
K.set({ group:'full', mode:'interval', durationMin:20, workSec:40, restSec:20 });
K.start();
vm.runInContext('advanceTo(W.blocks.findIndex(b => b.type === "work"), Date.now())', ctx);
const idsBefore = vm.runInContext('JSON.stringify(W.blocks.filter(b => b.type === "work").map(b => b.ex.id))', ctx);
const sidesBefore = vm.runInContext('JSON.stringify(W.blocks.map(b => b.side || null))', ctx);
const curId = vm.runInContext('W.blocks[W.idx].ex.id', ctx);
const curUni = vm.runInContext('!!W.blocks[W.idx].ex.unilateral', ctx);
K.swap();
const idsAfter = vm.runInContext('JSON.stringify(W.blocks.filter(b => b.type === "work").map(b => b.ex.id))', ctx);
const sidesAfter = vm.runInContext('JSON.stringify(W.blocks.map(b => b.side || null))', ctx);
const newId = vm.runInContext('W.blocks[W.idx].ex.id', ctx);
const newUni = vm.runInContext('!!W.blocks[W.idx].ex.unilateral', ctx);
const a = JSON.parse(idsBefore), b2 = JSON.parse(idsAfter);
console.log('swap changed current:', curId, '->', newId, verdict(newId !== curId));
console.log('unilateral shape kept:', curUni, '->', newUni, verdict(curUni === newUni));
console.log('only the swapped id changed:', verdict(a.every((id, i) => id === b2[i] || id === curId)));
console.log('changed count:', a.filter((id, i) => id !== b2[i]).length, '(1 = bilateral, 2 = unilateral pair)');
console.log('sides untouched:', verdict(sidesBefore === sidesAfter));
const stale = vm.runInContext('W.blocks.slice(W.idx).filter(x => x.type === "work" && x.ex.id === ' + JSON.stringify(curId) + ').length', ctx);
console.log('no stale occurrences left:', verdict(stale === 0));

// swap restarts the exercise timer: the incoming move gets the full work period
vm.runInContext('W.blocks[W.idx].endsAt = Date.now() + 2500; W.lastBeep = 2;', ctx); // 37.5s already gone
const secsNow = vm.runInContext('W.blocks[W.idx].secs', ctx);
const tBefore = Date.now();
K.swap();
const tAfter = JSON.parse(vm.runInContext('JSON.stringify({left: W.blocks[W.idx].endsAt - Date.now(), secs: W.blocks[W.idx].secs, beep: W.lastBeep})', ctx));
console.log('swap restarts timer:', Math.round(tAfter.left) + 'ms left of ' + (tAfter.secs * 1000) + 'ms',
  verdict(Math.abs(tAfter.left - secsNow * 1000) < 400 && tAfter.secs === secsNow && tAfter.beep === 0));

// ...and also while paused (the restart is stored as the frozen remainder)
vm.runInContext('W.blocks[W.idx].endsAt = Date.now() + 1500; pauseToggle()', ctx);
const pausedBefore = vm.runInContext('W.paused', ctx);
K.swap();
const restarted = JSON.parse(vm.runInContext('JSON.stringify({paused: W.paused, frozen: W.frozenRemain, secs: W.blocks[W.idx].secs})', ctx));
console.log('swap while paused restarts timer:', restarted.frozen + 'ms frozen of ' + (restarted.secs * 1000) + 'ms',
  verdict(pausedBefore === true && restarted.paused === true && restarted.frozen === restarted.secs * 1000));
vm.runInContext('pauseToggle()', ctx); // resume for the rest of the suite

// swap button disabled outside work blocks
vm.runInContext('onPhaseStart(W.blocks.find(x => x.type === "rest"))', ctx);
console.log('swap disabled during rest:', verdict(els.get('#btn-swap').disabled === true));

// ---- safety acknowledgement gate ----
// A fresh install must see the safety notice before a workout can start; the
// acknowledgement is remembered in settings (persisted to localStorage).
vm.runInContext('delete settings.ackAt; saveSettings(); window.__spyRan = 0; ensureAck(function(){ window.__spyRan++; });', ctx);
const gated = JSON.parse(vm.runInContext('JSON.stringify({ran: window.__spyRan, pending: !!ackPending, saved: !!JSON.parse(localStorage.getItem("kb.settings.v1")).ackAt})', ctx));
console.log('first run: start is gated until acknowledged:', verdict(gated.ran === 0 && gated.pending === true && gated.saved === false));
vm.runInContext('acknowledgeSafety()', ctx);
const afterAck = JSON.parse(vm.runInContext('JSON.stringify({ran: window.__spyRan, pending: ackPending, ackAt: settings.ackAt || 0, saved: !!JSON.parse(localStorage.getItem("kb.settings.v1")).ackAt})', ctx));
console.log('after "I understand": pending action runs once and the ack is saved:', verdict(afterAck.ran === 1 && afterAck.pending === null && afterAck.ackAt > 0 && afterAck.saved === true));
vm.runInContext('window.__spyRan = 0; ensureAck(function(){ window.__spyRan++; });', ctx);
console.log('later starts skip the gate:', verdict(vm.runInContext('window.__spyRan', ctx) === 1));
console.log('legal screen: open/close returns to the caller screen:', (() => {
  const r = vm.runInContext('(function(){ openLegal("screen-settings"); var inLegal = document.getElementById("screen-legal").classList && true; closeLegal(); return legalReturn === "screen-settings"; })()', ctx);
  return verdict(r === true);
})());

// ---- VOICE checks (mock has no speechSynthesis — must no-op, not crash) ----
vm.runInContext('settings.voice = true; speak("Up next: curl")', ctx);
vm.runInContext('stopSpeech()', ctx);
console.log('speak()/stopSpeech() without TTS engine: no crash OK');
vm.runInContext('finishWorkout(false)', ctx);
console.log(failures === 0 ? '\nALL SMOKE CHECKS RAN'
                           : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
