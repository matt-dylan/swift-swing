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

// ---- boot + exercise the new behaviour ----
(doc._h.DOMContentLoaded||[]).forEach(f=>f());
const K = ctx.__kb;
if(!K){ console.log('FAIL: no __kb'); process.exit(1); }

K.set({ group:'full', mode:'intervals', durationMin:20, workSec:40, restSec:20, level:0 });
K.start();
const W = vm.runInContext('W', ctx); // top-level `let` lives in the context's lexical scope
const seq = W.blocks.map(b=>b.type==='work'?('W:'+b.ex.id+(b.side||'')):b.type);
console.log('\nsequence ('+seq.length+' blocks):');
console.log('  '+seq.join(' → '));

const type = i => W.blocks[i].type;
const findRests = () => W.blocks.map((b,i)=>b.type==='rest'?i:-1).filter(i=>i>=0);

// Count verdicts so this script can exit non-zero on any failure. test-skip
// and test-finish both printed OK/FAIL but always exited 0, which is how the
// ready-block bug below stayed hidden from anything gating on the exit code.
let failures = 0;
const verdict = (good) => { if(!good) failures++; return good ? 'OK' : 'FAIL'; };

console.log('\n--- SKIP (expect: advance to the next block) ---');
let wi = W.blocks.findIndex((b,i)=>i>0 && b.type==='work');
let ok=0, tot=0;
for(let pass=0; pass<6; pass++){
  const before=W.idx, bt=type(before);
  K.skip();
  const after=W.idx, at=type(after);
  tot++;
  // The ready block opens the sequence, so the very first skip is
  // ready->work; every skip after that flips between work and rest.
  const good = (bt==='ready' && at==='work') ||
               (bt==='work' && at==='rest') ||
               (bt==='rest' && at==='work');
  if(good) ok++;
  console.log(`  pass${pass}: idx ${before}(${bt}) -> ${after}(${at})  ${verdict(good)}`);
}
console.log(`  skip correctness: ${ok}/${tot}`);

console.log('\n--- REDO (expect: move backwards to an earlier exercise) ---');
// walk forward to a mid-workout work block first
while(W.idx < 5) K.skip();
const mid = W.idx;
K.redo();
const back = W.idx;
console.log(`  at idx ${mid}(${type(mid)}) -> redo -> idx ${back}(${type(back)})`);
console.log(`  moved backwards: ${verdict(back < mid)}`);
// the exercise reached should be an earlier work block
const targetEx = W.blocks[back].type==='work' ? W.blocks[back].ex.id
  : (W.blocks[back+1] && W.blocks[back+1].ex ? W.blocks[back+1].ex.id : '?');
console.log(`  redo target exercise: ${targetEx}`);

console.log('\n--- PERSISTENCE (save -> load round trip) ---');
const raw = store['kb-active-workout-v1'];
console.log('  localStorage has save:', raw ? 'YES ('+raw.length+' bytes)' : 'NO');
if(raw){
  const s = JSON.parse(raw);
  console.log('  saved idx/doneCount/totalWork:', s.idx, s.doneCount, s.blocks.filter(b=>b.type==='work').length);
  console.log('  exercises stored by id:', s.blocks.filter(b=>b.exId).slice(0,3).map(b=>b.exId).join(', '));
  const reloaded = vm.runInContext('loadWorkoutSave()', ctx);
  console.log('  loadWorkoutSave() re-resolved:', reloaded ? 'YES' : 'NO');
  if(reloaded){
    const realEx = reloaded.blocks.filter(b=>b.type==='work').every(b=>b.ex && b.ex.id);
    console.log('  every work block has a live EXERCISES object:', verdict(realEx));
    console.log('  block count preserved:', verdict(reloaded.blocks.length===W.blocks.length));
  }
  // stale-id resilience
  const bad = JSON.parse(raw); bad.blocks[1].exId='no-such-exercise';
  store['kb-active-workout-v1']=JSON.stringify(bad);
  console.log('  stale exercise id is rejected:', verdict(vm.runInContext('loadWorkoutSave()', ctx)===null));
  store['kb-active-workout-v1']=raw;
}

console.log(failures === 0 ? '\nall skip/redo/persistence checks passed'
                           : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
