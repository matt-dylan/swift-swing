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
  setInterval:(f,ms)=>({unref(){}}), clearInterval(){}, cancelAnimationFrame:()=>{},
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
const body = () => els.get('#lib-body');
const html = () => body().innerHTML || '';
const cards = () => (html().match(/class="lib-card"/g) || []).length;
const R = (s) => vm.runInContext(s, ctx);

console.log('\n--- 1. list view: all exercises, side+front previews ---');
R('lib.group="all"; lib.level=0; lib.ex=null; renderLibrary()');
const N = R('EXERCISES.length'); // derive from the data so adding a move can't break this
check(N+' cards rendered', cards() === N, 'n='+cards());
// every exercise renders side + front, except single-view moves (side-plank)
check('2 views per exercise (minus single-view moves)', (html().match(/<svg/g)||[]).length === N*2 - 1, 'n='+(html().match(/<svg/g)||[]).length);
check('count line shows '+N+' of '+N, html().includes(N+' of '+N+' exercises'));
check('names present', html().includes('Turkish Get-Up') && html().includes('Kettlebell Swing'));
check('level + group + L/R tags rendered', html().includes('L2 Intermediate') && html().includes('Full Body') && html().includes('>L/R<'));

console.log('\n--- 2. filters ---');
const upperN = R('EXERCISES.filter(e=>e.groups.includes("upper")).length');
R('lib.group="upper"; renderLibrary()');
check('upper filter shows only upper moves', cards() === upperN && !html().includes('Turkish Get-Up'), 'n='+cards()+' expected '+upperN);
R('lib.group="all"; lib.level=2; renderLibrary()');
check('level-2 filter', cards() === R('EXERCISES.filter(e=>e.level===2).length'), 'n='+cards());
R('lib.level=3; renderLibrary()');
check('level-3 filter', cards() === R('EXERCISES.filter(e=>e.level===3).length'), 'n='+cards());
R('lib.group="core"; lib.level=1; renderLibrary()');
const coreL1 = R('EXERCISES.filter(e=>e.groups.includes("core")&&e.level===1).length');
check('combined filter', cards() === coreL1, 'n='+cards()+' expected '+coreL1);
if (coreL1 === 0) check('empty state message', html().includes('No exercises match'));

console.log('\n--- 3. detail view (unilateral) ---');
R('lib.group="all"; lib.level=0; lib.ex=EXERCISES.find(e=>e.id==="tgu"); lib.mirror=false; renderLibrary()');
check('name + cue + back button', html().includes('Turkish Get-Up') && html().includes('eyes on the bell as you roll') && html().includes('lib-back'));
check('animation container present', html().includes('id="lib-art"'));
check('side toggle chips for L/R move', html().includes('Right side') && html().includes('Left side'));
check('right side active by default', html().includes('lib-side active" data-side="R"'));
check('no crash starting the anim loop', true, 'lib.raf='+R('lib.raf'));

console.log('\n--- 4. mirror toggle state ---');
R('lib.mirror=true; renderLibrary()');
check('left side active when mirrored', html().includes('lib-side active" data-side="L"'));
check('bilateral note present', html().includes('deals Left then Right'));

console.log('\n--- 5. bilateral detail has no side toggle ---');
R('lib.ex=EXERCISES.find(e=>e.id==="swing"); renderLibrary()');
check('no side chips for swing', !html().includes('lib-side-row'));
check('name shown', html().includes('Kettlebell Swing'));

console.log('\n--- 6. back to list ---');
R('lib.ex=null; renderLibrary()');
check('list restored', cards() === N, 'n='+cards());
check('detail artifacts gone', !html().includes('lib-back') && !html().includes('lib-art"'));

console.log('\n--- 7. index.html wiring ---');
const page = fs.readFileSync('index.html', 'utf8');
check('library tab button present', page.includes('data-tab="library"'));
check('library screen section present', page.includes('id="screen-library"') && page.includes('id="lib-body"'));
check('share button in finish screen', page.includes('btn-finish-share'));

console.log('\n--- 8. accessibility + finish wiring ---');
check('Escape listener registered at boot', (doc._h.keydown || []).length >= 1);
check('reducedMotion() false without matchMedia', R('reducedMotion()') === false);
ctx.matchMedia = () => ({ matches: true });
check('reducedMotion() true when emulated', R('reducedMotion()') === true);
R('lib.ex=EXERCISES.find(e=>e.id==="swing"); renderLibrary()'); // must not crash under reduced motion
check('renderLibrary survives reduced-motion', true);
delete ctx.matchMedia;
check('reducedMotion() false again after restore', R('reducedMotion()') === false);
R('renderFinish({ts:Date.now(),group:"Full Body",mode:"interval",minutes:27,doneCount:24,total:24,completed:true,exIds:[]})');
check('renderFinish records lastFinish for the share card', R('lastFinish && lastFinish.minutes') === 27);
check('finish stats rendered', (els.get('#finish-stats').innerHTML || '').includes('27'));

console.log(failures === 0 ? '\nALL LIBRARY CHECKS PASSED' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
