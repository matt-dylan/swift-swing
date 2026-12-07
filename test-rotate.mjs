import fs from 'node:fs'; import vm from 'node:vm';
const data = fs.readFileSync('js/data.js','utf8');
const app  = fs.readFileSync('js/app.js','utf8');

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


// ---- boot ----
(doc._h.DOMContentLoaded||[]).forEach(f=>f());
const K = ctx.__kb;
if(!K){ console.log('FAIL: no __kb'); process.exit(1); }

let failures = 0;
const check = (name, cond, extra='') => {
  console.log(`  ${cond?'OK  ':'FAIL'} ${name}${extra?'  ('+extra+')':''}`);
  if(!cond) failures++;
};

console.log('\n--- 1. recencyWeights: floor / ramp / horizon / unseen ---');
vm.runInContext(`history.length = 0;`, ctx);
vm.runInContext(`history.push(
  { ts: Date.now(), exIds: ['fresh'] },
  { ts: Date.now() - 3*86400000, exIds: ['mid'] },
  { ts: Date.now() - 20*86400000, exIds: ['old'] },
  { ts: Date.now(), minutes: 5 },
  { ts: Date.now() - 86400000, exIds: ['fresh'] }
);`, ctx);
const wts = vm.runInContext('recencyWeights(Date.now())', ctx);
check('done today -> floor ~0.3', Math.abs(wts.fresh - 0.3) < 0.002, 'w='+(wts.fresh||0).toFixed(4));
check('3 days ago -> 0.51 on the ramp', Math.abs(wts.mid - 0.51) < 0.002, 'w='+(wts.mid||0).toFixed(4));
check('20 days ago -> full weight 1', wts.old === 1, 'w='+wts.old);
check('unseen exercise weighs 1', vm.runInContext("weightOf(recencyWeights(Date.now()), {id:'never'})", ctx) === 1);
check('entry without exIds is ignored', Object.keys(wts).length === 3, 'keys='+Object.keys(wts).join(','));

console.log('\n--- 2. weightedShuffle stays a permutation ---');
const perm = vm.runInContext(`(() => {
  const out = [];
  for (let t = 0; t < 50; t++) {
    const r = weightedShuffle(EXERCISES, (e) => (e.id === 'swing' ? 0.01 : 1));
    const ids = r.map(e => e.id).sort().join(',');
    if (ids !== EXERCISES.map(e => e.id).sort().join(',')) out.push('set-mismatch@'+t);
    if (new Set(r.map(e=>e.id)).size !== r.length) out.push('dup@'+t);
  }
  return out;
})()`, ctx);
check('50 shuffles of the whole library: every item exactly once', perm.length === 0, perm.join(' '));

console.log('\n--- 3. deal frequency follows weights (400 deals, a=0.3 b=c=1) ---');
const stat = vm.runInContext(`(() => {
  const pool = [
    { id: 'a', name: 'A', groups: ['full'], unilateral: false },
    { id: 'b', name: 'B', groups: ['full'], unilateral: false },
    { id: 'c', name: 'C', groups: ['full'], unilateral: false }
  ];
  const w = { a: 0.3, b: 1, c: 1 };
  const cnt = { a: 0, b: 0, c: 0 };
  let badLen = 0;
  for (let i = 0; i < 400; i++) {
    const it = dealItems(1, pool, w);
    if (it.length !== 1) badLen++;
    cnt[it[0].ex.id]++;
  }
  return { cnt, badLen };
})()`, ctx);
console.log('  first picks: a=' + stat.cnt.a + ' b=' + stat.cnt.b + ' c=' + stat.cnt.c + '  (expected ~52 / ~174 / ~174)');
check('weighted-down exercise picked far less', stat.cnt.a < 90);
check('unweighted exercises dominate', stat.cnt.b > 130 && stat.cnt.c > 130);
check('deal length respected', stat.badLen === 0);

console.log('\n--- 4. live session records exIds; weights then apply ---');
vm.runInContext('history.length = 0;', ctx);
K.set({ group: 'full', mode: 'intervals', durationMin: 20, workSec: 40, restSec: 20 });
K.start();
const W = vm.runInContext('W', ctx);
for (let i = 0; i < 12; i++) K.skip(); // land on several work blocks -> W.seen fills
const seen = W.seen.slice();
console.log('  seen during session: ' + seen.join(', '));
check('seen recorded several exercises', seen.length >= 3, 'n=' + seen.length);
check('seen has no duplicates', new Set(seen).size === seen.length);
const allReal = vm.runInContext(`(() => { const ids = new Set(EXERCISES.map(e=>e.id)); return ${JSON.stringify(seen)}.every(id => ids.has(id)); })()`, ctx);
check('seen ids all exist in EXERCISES', allReal);
const savedSeen = JSON.parse(store['kb-active-workout-v1']).seen;
check('crash-save carries seen', Array.isArray(savedSeen) && savedSeen.join(',') === seen.join(','));
K.stop(); // finishWorkout(false) — entry is written either way
const h0 = vm.runInContext('history[0]', ctx);
check('history entry carries exIds', Array.isArray(h0.exIds) && h0.exIds.join(',') === seen.join(','));
const w2 = vm.runInContext('recencyWeights(Date.now())', ctx);
check('just-done exercises now weigh ~floor', seen.every(id => Math.abs(w2[id] - 0.3) < 0.01));
const seq = vm.runInContext('buildSequence().blocks.filter(b=>b.type==="work").map(b=>b.ex.id)', ctx);
check('next session still deals a full sequence', seq.length >= 5, 'n=' + seq.length);

console.log('\n--- 5. legacy save (no seen) resumes cleanly ---');
K.set({ group: 'full', mode: 'intervals', durationMin: 20, workSec: 40, restSec: 20 });
K.start();
for (let i = 0; i < 6; i++) K.skip();
const legacy = JSON.parse(store['kb-active-workout-v1']);
delete legacy.seen;
store['kb-active-workout-v1'] = JSON.stringify(legacy);
vm.runInContext('resumeWorkout(loadWorkoutSave())', ctx);
const Wr = vm.runInContext('W', ctx);
check('legacy save resumes', !!Wr && Wr.idx >= 0);
check('resumed seen is a fresh array', Wr && Array.isArray(Wr.seen) && Wr.seen.length <= 1, Wr ? 'seen='+JSON.stringify(Wr.seen) : '');

console.log(failures === 0 ? '\nALL ROTATION CHECKS PASSED' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
