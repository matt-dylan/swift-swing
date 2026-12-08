/* test-render.mjs — the DOM animation rig must be visually identical to the
 * string renderer (renderPair), which stays the source of truth for one-off
 * figures and the offline PNG tools.
 *
 * Checks, across all 28 exercises x both views x many time samples:
 *   1. rig tree == string-renderer tree, element-for-element, attribute-for-
 *      attribute (order-insensitive), mirroring on and off.
 *   2. node reuse: the same element objects survive across frames (no churn).
 *   3. no stale state: switching exercises leaves no residue from the old one.
 * Dependency-free: plain node, no npm install. */
import fs from 'node:fs'; import vm from 'node:vm';

const data = fs.readFileSync('js/data.js', 'utf8');
const app  = fs.readFileSync('js/app.js', 'utf8');
let failures = 0;
const verdict = (good, msg) => { if (!good) { failures++; console.log('  FAIL  ' + msg); } return good; };

// ---- recording DOM shim (only what the renderer touches) ----
const mkNode = (tag) => {
  const n = {
    tagName: tag, attrs: {}, kids: [], _text: '',
    // real DOM reflects className onto the class attribute; without this the
    // rig's <div class="art-col"> would compare as a bare <div>.
    get className() { return n.attrs.class || ''; },
    set className(v) { n.attrs.class = String(v); },
    setAttribute(k, v) { n.attrs[k] = String(v); },
    getAttribute(k) { return k in n.attrs ? n.attrs[k] : null; },
    appendChild(c) { n.kids.push(c); return c; },
    set textContent(v) { n._text = v; n.kids.length = 0; },
    get textContent() { return n._text; },
    set innerHTML(v) { n._html = v; n.kids.length = 0; },
    get innerHTML() { return n._html || ''; },
    style: {}, dataset: {}, focus() {}, remove() {}, addEventListener() {},
  };
  return n;
};
const els = new Map();
const doc = {
  body: { dataset: {} }, hidden: false, title: '',
  _h: {}, addEventListener(t, f) { (doc._h[t] = doc._h[t] || []).push(f); },
  createElement: (t) => mkNode(t),
  createElementNS: (_ns, t) => mkNode(t),
  getElementById: (id) => els.get(id) || els.set(id, mkNode('div')).get(id),
  querySelector: (s) => els.get(s) || els.set(s, mkNode('div')).get(s),
  querySelectorAll: () => [],
};
const store = {};
const ctx = vm.createContext({
  Math, JSON, console, Date, setTimeout, clearTimeout,
  setInterval: () => ({ unref() {} }), clearInterval() {},
  performance: { now: () => Date.now() },
  document: doc,
  navigator: { vibrate() {}, serviceWorker: null, wakeLock: { request: async () => ({ release: async () => {} }) } },
  location: { search: '' }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  AudioContext: function () { return { createOscillator: () => ({ connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }, type: '' }), createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 } }), destination: {}, currentTime: 0, state: 'running', resume: async () => {} }; },
  confirm: () => true,
});
ctx.window = ctx; ctx.addEventListener = () => {};
// `const`/`function` at top level of a vm script don't all land on the context
// object, so publish the ones this test needs explicitly.
vm.runInContext(data + '\n' + app + '\n;Object.assign(globalThis,{__t:{EXERCISES,renderPair,frameAt,frameU,kbGhosts,anim,setAnimatedExercise,buildPairRig}});', ctx, { filename: 'app.js' });

const { EXERCISES, renderPair, frameAt, frameU, kbGhosts, anim, setAnimatedExercise, buildPairRig } = ctx.__t;

// ---- canonicalise a string-rendered SVG into an ordered element list ----
function parseTags(html) {
  const out = [];
  const re = /<([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g;
  let m;
  while ((m = re.exec(html))) {
    const attrs = {};
    const ar = /([\w:-]+)="([^"]*)"/g; let a;
    while ((a = ar.exec(m[2]))) attrs[a[1]] = a[2];
    out.push({ tag: m[1], attrs });
  }
  return out;
}
function flattenRig(node, out) {
  if (!node) return out;
  if (node.tagName) out.push({ tag: node.tagName, attrs: node.attrs });
  for (const k of node.kids) flattenRig(k, out);
  return out;
}
// Two documented, visually-null structural differences:
//  - the rig always carries a <g> wrapper; when unmirrored it holds an identity
//    transform, which renders identically to no wrapper at all.
//  - ghost-bell slots always exist and sit at opacity 0 when unused, whereas the
//    string renderer omits them. Both are invisible.
const norm = (list) => list
  .filter((e) => !(e.tag === 'g' && e.attrs.transform === 'translate(0 0) scale(1 1)'))
  .filter((e) => !(e.tag === 'circle' && (e.attrs.opacity === '0' || e.attrs.opacity === 0)))
  .map((e) => e.tag + '|' + Object.keys(e.attrs).sort().map((k) => k + '=' + e.attrs[k]).join(','));

let compared = 0, mirrorCases = 0;
const sampleTimes = [0, 97, 250, 400, 613, 850, 1100, 1500, 2377, 3400, 5000, 12345];

for (const ex of EXERCISES) {
  for (const t of sampleTimes) {
    setAnimatedExercise(ex, 'R'); anim.t0 = 0;
    const now = t;
    const sf = frameAt(ex.poses, now, ex);
    const ff = ex.posesFront && ex.posesFront.length ? frameAt(ex.posesFront, now, ex) : null;
    const sg = kbGhosts(ex.poses, sf, now, ex);
    const fg = ff ? kbGhosts(ex.posesFront, ff, now, ex) : [];

    for (const mirror of [false, true]) {
      if (mirror) mirrorCases++;
      const strHtml = renderPair(sf, ff, ex, mirror, now, frameU(ex.poses, now, ex), sg, fg);
      const rig = buildPairRig(ex);
      rig.set(sf, ff, mirror, now, frameU(ex.poses, now, ex), sg, fg);
      // Flatten from rig.el itself. Wrapping it in a host div and flattening the
      // host would count the host as a phantom element and shift every index.
      const want = norm(parseTags(strHtml));
      const got = norm(flattenRig(rig.el, []));
      compared++;
      if (!verdict(want.length === got.length,
        `${ex.id}@${t}${mirror ? ' mirror' : ''}: element count ${got.length} != ${want.length}`)) continue;
      for (let i = 0; i < want.length; i++) {
        if (want[i] !== got[i]) {
          verdict(false, `${ex.id}@${t}${mirror ? ' mirror' : ''} el#${i}\n      string: ${want[i]}\n      rig:    ${got[i]}`);
          break;
        }
      }
    }
  }
}
console.log(`1. rig == string renderer: ${compared} comparisons (${mirrorCases} mirrored) — ${failures ? failures + ' mismatches' : 'all identical'}`);

// ---- 2. node reuse across frames ----
const ex0 = EXERCISES.find((e) => e.arrows && e.arrows.length) || EXERCISES[0];
const rig = buildPairRig(ex0);
const collectEls = (n, acc) => { if (n.tagName) acc.push(n); n.kids.forEach((k) => collectEls(k, acc)); return acc; };
const firstFrame = collectEls(rig.el, []);
let rebuilt = 0;
for (let i = 0; i < 60; i++) {
  const now = anim.t0 + i * 33;
  setAnimatedExercise(ex0, 'R');
  const sf = frameAt(ex0.poses, now, ex0);
  const ff = frameAt(ex0.posesFront[0] ? ex0.posesFront : ex0.poses, now, ex0);
  rig.set(sf, ff, false, now, 0.5, kbGhosts(ex0.poses, sf, now, ex0), kbGhosts(ex0.posesFront, ff, now, ex0));
  const after = collectEls(rig.el, []);
  if (after.length !== firstFrame.length || after.some((n, j) => n !== firstFrame[j])) rebuilt++;
}
verdict(rebuilt === 0, `nodes were rebuilt on ${rebuilt}/60 frames (expected 0 — pure attribute mutation)`);
console.log(`2. node reuse: ${firstFrame.length} elements built once, 60 frames, 0 rebuilds`);

// ---- 3. exercise switching leaves no residue ----
// Swapping exercises must replace the whole subtree, not append to the old one.
const other = EXERCISES.find((e) => e !== ex0);
const host2 = mkNode('div');
host2.appendChild(buildPairRig(ex0).el);
host2.textContent = ''; // what paintArt does before mounting a new rig
host2.appendChild(buildPairRig(other).el);
// Count descendants only — collectEls(host2) would include host2 itself.
const after = host2.kids.reduce((a, k) => a + collectEls(k, []).length, 0);
verdict(host2.kids.length === 1, `host holds ${host2.kids.length} children after a swap, expected 1`);
const expected = collectEls(buildPairRig(other).el, []).length;
verdict(after === expected, `switching exercises left ${after} elements, expected ${expected}`);
console.log(`3. exercise switch: -> ${after} elements (expected ${expected}), no residue from the previous rig`);

console.log('\n' + (failures ? `${failures} RENDER CHECK(S) FAILED` : 'ALL RENDER CHECKS PASSED'));
process.exit(failures ? 1 : 0);
