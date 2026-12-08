/* Swift Swing — renderer + engine + UI */
'use strict';

const $ = (s) => document.querySelector(s);
function qsa(s) { return Array.from(document.querySelectorAll(s)); }

// ---------------- RNG / shuffle ----------------
const rand = () => {
  try { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] / 4294967296; }
  catch (e) { return Math.random(); }
};
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------- SVG pose renderer ----------------
const GROUND = 164, HEAD_R = 9, KB_R = 13;
const INK = '#f8fafc', AMBER = '#fbbf24', CYAN = '#f8fafc'; // CYAN kept as a name; arrows now draw in white/ink

function asLimbs(v) { // accept both [[x,y,...]] (v2) and [x,y,...] (v3 bare flat) limb lists
  if (!v || !v.length) return [];
  return Array.isArray(v[0]) ? v : [v];
}

function limb(pts) { // pts: flat [x1,y1,x2,y2,(x3,y3)] joint coordinates
  let d = '';
  for (let i = 0; i + 1 < pts.length; i += 2) d += (d ? ' L ' : 'M ') + pts[i] + ' ' + pts[i + 1];
  return d;
}
// Attribute values for the arrow's head triangle. Shared by the string renderer
// and the DOM rig so the two can never compute a different head.
function arrowHeadAttrs(tipX, tipY, angleDeg) {
  const L = 9, sp = 0.42, a = (angleDeg * Math.PI) / 180;
  const x1 = tipX + L * Math.cos(a + Math.PI - sp), y1 = tipY + L * Math.sin(a + Math.PI - sp);
  const x2 = tipX + L * Math.cos(a + Math.PI + sp), y2 = tipY + L * Math.sin(a + Math.PI + sp);
  return { points: `${tipX},${tipY} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`, fill: CYAN };
}
function arrowHead(tipX, tipY, angleDeg) {
  const a = arrowHeadAttrs(tipX, tipY, angleDeg);
  return `<polygon points="${a.points}" fill="${a.fill}"/>`;
}
function pointOnArrow(ar, u) { // point at fraction u (0..1) along the arrow curve
  if (ar.from) {
    const fx = ar.from[0], fy = ar.from[1], cx = ar.ctrl[0], cy = ar.ctrl[1], tx = ar.to[0], ty = ar.to[1];
    const v = 1 - u;
    return [v * v * fx + 2 * v * u * cx + u * u * tx, v * v * fy + 2 * v * u * cy + u * u * ty];
  }
  const n = (ar.d || '').match(/-?[0-9.]+/g); // single-segment line path
  if (n && n.length === 4) return [n[0] + (n[2] - n[0]) * u, n[1] + (n[3] - n[1]) * u];
  return null;
}
// The dashes crawl along the curve AND an blue comet rides the path once per
// rep cycle in phase with the motion, so the bell's route reads as movement
// without the arrow looking like a static decoration.
function arrowSvg(ar, now, repPhase) {
  const flow = -((now / 34) % 13); // 13 = dash period (6 + 7); dashes advance along the path
  const d = ar.d || `M ${ar.from[0]} ${ar.from[1]} Q ${ar.ctrl[0]} ${ar.ctrl[1]} ${ar.to[0]} ${ar.to[1]}`;
  let head;
  if (ar.d) {
    const m = ar.d.match(/(-?[0-9.]+)\s+(-?[0-9.]+)\s*$/);
    head = arrowHead(+m[1], +m[2], ar.headAngle != null ? ar.headAngle : -90);
  } else {
    const ang = (Math.atan2(ar.to[1] - ar.ctrl[1], ar.to[0] - ar.ctrl[0]) * 180) / Math.PI;
    head = arrowHead(ar.to[0], ar.to[1], ang);
  }
  let s = `<path class="kb-arrow" d="${d}" fill="none" stroke="${CYAN}" stroke-width="3" stroke-dasharray="6 7" stroke-dashoffset="${flow}" opacity=".85"/>` + head;
  const p = pointOnArrow(ar, repPhase == null ? 0 : repPhase);
  if (p) s += `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="${AMBER}" opacity=".22"/><circle cx="${p[0]}" cy="${p[1]}" r="2.8" fill="${AMBER}" opacity=".95"/>`;
  return s;
}
function kbSvg(x, y) {
  const hy = y - KB_R;
  return `<rect x="${x - 7}" y="${hy - 11}" width="14" height="13" rx="5.5" fill="${AMBER}"/>` +
    `<circle cx="${x}" cy="${y}" r="${KB_R}" fill="${AMBER}"/>` +
    `<circle cx="${x - 4.5}" cy="${y - 4.5}" r="3.6" fill="#fde68a" opacity=".75"/>`;
}
function personSvg(p) {
  const g = [];
  // back limbs (lighter)
  asLimbs(p.legsB).forEach((l) => g.push(`<path d="${limb(l)}" stroke="${INK}" stroke-opacity=".38" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`));
  asLimbs(p.armsB).forEach((a) => g.push(`<path d="${limb(a)}" stroke="${INK}" stroke-opacity=".38" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`));
  // spine + head
  const s = p.spine;
  g.push(`<line x1="${s[0][0]}" y1="${s[0][1]}" x2="${s[1][0]}" y2="${s[1][1]}" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`);
  g.push(`<circle cx="${p.head[0]}" cy="${p.head[1]}" r="${HEAD_R}" fill="${INK}"/>`);
  // front limbs
  asLimbs(p.legsF).forEach((l) => g.push(`<path d="${limb(l)}" stroke="${INK}" stroke-width="5.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`));
  asLimbs(p.armsF).forEach((a) => g.push(`<path d="${limb(a)}" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`));
  return g.join('');
}
function shadowSvg(frame) { // grounding hint: grows and darkens as the hips sink toward the floor
  const hipY = frame.spine[1][1];
  const low = Math.max(0, Math.min(1, (hipY - 100) / 50)); // 0 standing … 1 deep/laid
  return `<ellipse cx="${frame.spine[1][0]}" cy="${GROUND + 2}" rx="${30 + 7 * low}" ry="${4.5 + 1.5 * low}" fill="#000" opacity="${0.16 + 0.15 * low}"/>`;
}
function renderPose(frame, ex, front, mirror, now, repPhase, ghosts) {
  const parts = [];
  parts.push(`<line x1="12" y1="${GROUND + 3}" x2="208" y2="${GROUND + 3}" stroke="#4a3a22" stroke-width="3" stroke-linecap="round"/>`);
  if (ex && !front && ex.box) { // side-view box (step-up platform from the side)
    const b = ex.box;
    parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="5" fill="#332a1a" stroke="#5c4a2a" stroke-width="2"/>`);
  } else if (ex && front && ex.boxFront) { // box as seen from the front
    const b = ex.boxFront;
    parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="5" fill="#332a1a" stroke="#5c4a2a" stroke-width="2"/>`);
  }
  parts.push(shadowSvg(frame));
  if (!front) // arrows are side-view coordinates only
    ((ex && ex.arrows) || []).forEach((ar) => parts.push(arrowSvg(ar, now, repPhase)));
  parts.push(personSvg(frame));
  if (frame.kb) // ghost bells lag the moving bell, tracing its path
    (ghosts || []).forEach((g) => parts.push(`<circle cx="${g[0]}" cy="${g[1]}" r="${KB_R}" fill="${AMBER}" opacity="${g[2]}"/>`));
  if (frame.kb) parts.push(kbSvg(frame.kb[0], frame.kb[1]));
  const body = parts.join('');
  // LEFT-side reps mirror the side view (base side pose shows the right side)
  const out = mirror ? `<g transform="translate(220 0) scale(-1 1)">${body}</g>` : body;
  return `<svg viewBox="0 0 220 180" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${out}</svg>`;
}

// Side + front views side by side (falls back to a single side figure when an
// exercise has no posesFront). Labels make it obvious which angle is which.
function renderPair(sideFrame, frontFrame, ex, mirror, now, repPhase, sideGhosts, frontGhosts) {
  if (!frontFrame) return renderPose(sideFrame, ex, false, mirror, now, repPhase, sideGhosts);
  const col = (svg, label) => `<div class="art-col">${svg}<span class="art-label">${label}</span></div>`;
  return `<div class="art-pair">${col(renderPose(sideFrame, ex, false, mirror, now, repPhase, sideGhosts), 'side')}${col(renderPose(frontFrame, ex, true, false, now, null, frontGhosts), 'front')}</div>`;
}

// ---------------- animated figure rig (reuse nodes, don't re-parse) ----------------
// renderPair above stays the source of truth for one-off figures (library cards,
// the next-up preview, the offline PNG tools). It is what makes the animation
// expensive: every frame rebuilds ~4KB of HTML and ~33 elements only to throw
// them away 30x a second. But a view's element structure is CONSTANT for a given
// exercise — same keyframe count, same limb shapes, bell in every frame or none —
// so the tree is built once and thereafter only attribute VALUES change.
// test-render.mjs asserts rig output is attribute-for-attribute identical to the
// string renderer across all 28 exercises.
const SVG_NS = 'http://www.w3.org/2000/svg';
function setAttrs(el, attrs) { for (const k in attrs) el.setAttribute(k, attrs[k]); }
function svgEl(tag, attrs) { const el = document.createElementNS(SVG_NS, tag); setAttrs(el, attrs); return el; }
// Old stub-DOM harnesses have no createElementNS; paintArt falls back to strings
// for those instead of throwing.
const hasSvgDom = () => typeof document !== 'undefined' && typeof document.createElementNS === 'function';

function buildArrowRig(ar) {
  const d = ar.d || `M ${ar.from[0]} ${ar.from[1]} Q ${ar.ctrl[0]} ${ar.ctrl[1]} ${ar.to[0]} ${ar.to[1]}`;
  const path = svgEl('path', { class: 'kb-arrow', d, fill: 'none', stroke: CYAN, 'stroke-width': 3, 'stroke-dasharray': '6 7', opacity: '.85' });
  let headAttrs;
  if (ar.d) {
    const m = ar.d.match(/(-?[0-9.]+)\s+(-?[0-9.]+)\s*$/);
    headAttrs = arrowHeadAttrs(+m[1], +m[2], ar.headAngle != null ? ar.headAngle : -90);
  } else {
    const ang = (Math.atan2(ar.to[1] - ar.ctrl[1], ar.to[0] - ar.ctrl[0]) * 180) / Math.PI;
    headAttrs = arrowHeadAttrs(ar.to[0], ar.to[1], ang);
  }
  const head = svgEl('polygon', headAttrs);
  const c1 = svgEl('circle', { r: 5, fill: AMBER, opacity: '.22' });
  const c2 = svgEl('circle', { r: 2.8, fill: AMBER, opacity: '.95' });
  return { ar, path, head, c1, c2 };
}

// One view (side or front). Mirrors renderPose element-for-element, in order.
function buildPoseRig(ex, front, tpl) {
  const svg = svgEl('svg', { viewBox: '0 0 220 180', role: 'img', 'aria-hidden': 'true', xmlns: SVG_NS });
  const grp = svgEl('g', { transform: 'translate(0 0) scale(1 1)' }); // identity until a left-side rep mirrors it
  svg.appendChild(grp);
  grp.appendChild(svgEl('line', { x1: 12, y1: GROUND + 3, x2: 208, y2: GROUND + 3, stroke: '#4a3a22', 'stroke-width': 3, 'stroke-linecap': 'round' }));
  const box = front ? (ex && ex.boxFront) : (ex && ex.box);
  if (box) grp.appendChild(svgEl('rect', { x: box.x, y: box.y, width: box.w, height: box.h, rx: 5, fill: '#332a1a', stroke: '#5c4a2a', 'stroke-width': 2 }));
  const shadow = svgEl('ellipse', { cy: GROUND + 2, fill: '#000' });
  grp.appendChild(shadow);
  const arrows = [];
  if (!front) for (const ar of ((ex && ex.arrows) || [])) { // side-view coordinates only
    const r = buildArrowRig(ar); arrows.push(r);
    grp.appendChild(r.path); grp.appendChild(r.head); grp.appendChild(r.c1); grp.appendChild(r.c2);
  }
  const limbEls = (list, w, op) => list.map((l) => {
    const a = { d: limb(l), stroke: INK, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': w };
    if (op) a['stroke-opacity'] = op;
    return svgEl('path', a);
  });
  const back = limbEls(asLimbs(tpl.legsB), 5, '.38').concat(limbEls(asLimbs(tpl.armsB), 4.5, '.38'));
  back.forEach((p) => grp.appendChild(p));
  const spine = svgEl('line', { stroke: INK, 'stroke-width': 6, 'stroke-linecap': 'round' }); grp.appendChild(spine);
  const head = svgEl('circle', { r: HEAD_R, fill: INK }); grp.appendChild(head);
  const frontLimbs = limbEls(asLimbs(tpl.legsF), 5.5).concat(limbEls(asLimbs(tpl.armsF), 5));
  frontLimbs.forEach((p) => grp.appendChild(p));
  // Ghost bells lag the moving bell. Count varies 0..2 per frame, so both slots
  // always exist and unused ones sit at opacity 0 rather than being removed.
  const hasKb = !!(tpl && tpl.kb);
  const ghosts = hasKb ? [svgEl('circle', { r: KB_R, fill: AMBER, opacity: 0 }), svgEl('circle', { r: KB_R, fill: AMBER, opacity: 0 })] : [];
  ghosts.forEach((c) => grp.appendChild(c));
  let kbRect = null, kbBall = null, kbShine = null;
  if (hasKb) {
    kbRect = svgEl('rect', { width: 14, height: 13, rx: 5.5, fill: AMBER });
    kbBall = svgEl('circle', { r: KB_R, fill: AMBER });
    kbShine = svgEl('circle', { r: 3.6, fill: '#fde68a', opacity: '.75' });
    grp.appendChild(kbRect); grp.appendChild(kbBall); grp.appendChild(kbShine);
  }
  const applyLimbs = (els, src) => {
    const L = asLimbs(src);
    for (let i = 0; i < els.length; i++) if (L[i]) els[i].setAttribute('d', limb(L[i]));
  };
  return {
    svg,
    setMirror(m) { setAttrs(grp, { transform: m ? 'translate(220 0) scale(-1 1)' : 'translate(0 0) scale(1 1)' }); },
    set(frame, now, repPhase, gh) {
      const hipY = frame.spine[1][1];
      const low = Math.max(0, Math.min(1, (hipY - 100) / 50)); // 0 standing … 1 deep/laid
      setAttrs(shadow, { cx: frame.spine[1][0], rx: 30 + 7 * low, ry: 4.5 + 1.5 * low, opacity: 0.16 + 0.15 * low });
      for (const a of arrows) {
        setAttrs(a.path, { 'stroke-dashoffset': -((now / 34) % 13) }); // 13 = dash period (6 + 7)
        const p = pointOnArrow(a.ar, repPhase == null ? 0 : repPhase);
        // No resolvable point -> hide the comet rather than leave it parked on the
        // previous frame's position (the string renderer omits it entirely).
        if (p) { setAttrs(a.c1, { cx: p[0], cy: p[1], opacity: '.22' }); setAttrs(a.c2, { cx: p[0], cy: p[1], opacity: '.95' }); }
        else { a.c1.setAttribute('opacity', 0); a.c2.setAttribute('opacity', 0); }
      }
      applyLimbs(back.slice(0, asLimbs(frame.legsB).length), frame.legsB);
      applyLimbs(back.slice(asLimbs(frame.legsB).length), frame.armsB);
      setAttrs(spine, { x1: frame.spine[0][0], y1: frame.spine[0][1], x2: frame.spine[1][0], y2: frame.spine[1][1] });
      setAttrs(head, { cx: frame.head[0], cy: frame.head[1] });
      applyLimbs(frontLimbs.slice(0, asLimbs(frame.legsF).length), frame.legsF);
      applyLimbs(frontLimbs.slice(asLimbs(frame.legsF).length), frame.armsF);
      if (!hasKb) return;
      const g = gh || [];
      for (let i = 0; i < ghosts.length; i++) {
        if (g[i]) setAttrs(ghosts[i], { cx: g[i][0], cy: g[i][1], opacity: g[i][2] });
        else ghosts[i].setAttribute('opacity', 0);
      }
      const k = frame.kb;
      if (!k) return;
      setAttrs(kbRect, { x: k[0] - 7, y: k[1] - KB_R - 11 });
      setAttrs(kbBall, { cx: k[0], cy: k[1] });
      setAttrs(kbShine, { cx: k[0] - 4.5, cy: k[1] - 4.5 });
    }
  };
}

// Side + front as live nodes, matching renderPair's layout.
function buildPairRig(ex) {
  const side = buildPoseRig(ex, false, ex.poses[0]);
  const ff = ex.posesFront && ex.posesFront.length ? ex.posesFront[0] : null;
  if (!ff) { // no front view: a single figure, no wrapper — same as renderPair
    return { el: side.svg, set(sf, mirror, now, repPhase, sg) { side.setMirror(mirror); side.set(sf, now, repPhase, sg); } };
  }
  const front = buildPoseRig(ex, true, ff);
  const wrap = document.createElement('div');
  wrap.className = 'art-pair';
  const col = (rig, label) => {
    const c = document.createElement('div');
    c.className = 'art-col';
    c.appendChild(rig.svg);
    const s = document.createElement('span');
    s.className = 'art-label'; s.textContent = label;
    c.appendChild(s);
    wrap.appendChild(c);
    return rig;
  };
  col(side, 'side'); col(front, 'front');
  return {
    el: wrap,
    set(sf, ff2, mirror, now, repPhase, sg, fg) {
      side.setMirror(mirror); side.set(sf, now, repPhase, sg);
      if (ff2) front.set(ff2, now, null, fg);
    }
  };
}

// One rig per host element, rebuilt when the exercise changes.
let artRig = null;
function paintArt(host, ex, sf, ff, mirror, now, repPhase, sg, fg) {
  if (!hasSvgDom()) { host.innerHTML = renderPair(sf, ff, ex, mirror, now, repPhase, sg, fg); return; }
  if (!artRig || artRig.host !== host || artRig.ex !== ex) {
    const rig = buildPairRig(ex);
    host.textContent = '';
    host.appendChild(rig.el);
    artRig = { host, ex, rig };
  }
  artRig.rig.set(sf, ff, mirror, now, repPhase, sg, fg);
}

// ---------------- pose animation (keyframe morphing) ----------------
// Limbs are rigid: a bone swings about its parent joint, it never stretches.
// Lerping joint coords directly slides the elbow/knee straight across the
// shoulder/hip, so the limb collapses to nothing halfway through a rep and then
// inflates again (the "rubber arm" — up to 95% of a bone's length vanishing for
// a few frames). Rotating about the parent instead keeps every bone exactly its
// authored length at every u, and still lands precisely on both keyframes.
function arcLimb(a, b, u) {
  const LA = asLimbs(a), LB = asLimbs(b);
  return LA.map((pts, li) => {
    const src = LB[li] || pts;
    const out = pts.slice();
    out[0] = pts[0] + (src[0] - pts[0]) * u;   // root joint (shoulder/hip) still tracks
    out[1] = pts[1] + (src[1] - pts[1]) * u;
    for (let i = 2; i < pts.length && i < src.length; i += 2) {
      const px = out[i - 2], py = out[i - 1]; // parent joint, already resolved
      const ra = Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
      const rb = Math.hypot(src[i] - src[i - 2], src[i + 1] - src[i - 1]);
      if (ra < 1e-3 && rb < 1e-3) continue;   // degenerate bone: leave it alone
      const L = ra + (rb - ra) * u;
      const a1 = Math.atan2(pts[i + 1] - pts[i - 1], pts[i] - pts[i - 2]);
      const b1 = Math.atan2(src[i + 1] - src[i - 1], src[i] - src[i - 2]);
      let d = b1 - a1;
      while (d > Math.PI) d -= 2 * Math.PI;   // sweep the short way round
      while (d < -Math.PI) d += 2 * Math.PI;
      const ang = a1 + d * u;
      out[i] = px + L * Math.cos(ang);
      out[i + 1] = py + L * Math.sin(ang);
    }
    return out;
  });
}
function lerpPose(A, B, u) {
  const L = (p1, p2) => [p1[0] + (p2[0] - p1[0]) * u, p1[1] + (p2[1] - p1[1]) * u];
  const limbL = (a, b) => arcLimb(a, b, u); // rigid bones, not rubber ones
  return {
    head: L(A.head, B.head),
    spine: [L(A.spine[0], B.spine[0]), L(A.spine[1], B.spine[1])],
    armsF: limbL(A.armsF, B.armsF), armsB: limbL(A.armsB, B.armsB),
    legsF: limbL(A.legsF, B.legsF), legsB: limbL(A.legsB, B.legsB),
    kb: (A.kb && B.kb) ? L(A.kb, B.kb) : null
  };
}
// One fluid motion, no pauses: t sweeps the whole path A -> ... -> last -> A
// at constant velocity (ping-pong). No easing, no holds anywhere — the bell
// flows through every keyframe at the same speed and only reverses direction
// at the two ends of the path. At ~30fps the reversal lands in a single frame,
// so the motion keeps flowing through the turnaround instead of hanging or
// growing a dwell. Per-exercise `seg` in data.js = ms per keyframe interval.
function pathU(frames, now, ex) {
  const n = frames.length;
  if (n < 2) return 0;
  const seg = (ex && ex.seg) || 850;
  const cyc = (n - 1) * 2 * seg;
  const t = ((now - anim.t0) % cyc + cyc) % cyc;
  let p = t / seg;                      // linear path position, 0 .. 2(n-1)
  if (p > n - 1) p = 2 * (n - 1) - p;   // ping-pong: A ... last -> A
  // Real reps are not metronomes. A light sinusoidal warp eases the bell out of
  // the bottom and lets it settle at the top (~2:1 fast-to-slow) while the
  // middle of the rep keeps moving. Velocity never reaches zero, so there is
  // still no dwell or freeze at the turnarounds.
  const q = p / (n - 1);                             // 0..1 along the path
  const a = 0.3;
  return (q - a * Math.sin(2 * Math.PI * q) / (2 * Math.PI)) * (n - 1);
}
// The bell is carried, not flown. When a hand is on the bell at both ends of a
// keyframe pair, the bell rides in that hand: we track the wrist and the
// hand->bell offset instead of lerping the bell across the screen on a chord.
// Without this, an arcing arm (arcLimb) would drag the bell off the fingers.
function gripSlot(A, B, slot) {
  if (!A.kb || !B.kb) return null;
  const at = (f) => {
    const ls = asLimbs(slot ? f.armsB : f.armsF);
    if (!ls.length) return null;
    const e = ls[0], w = [e[e.length - 2], e[e.length - 1]];
    const d = Math.hypot(w[0] - f.kb[0], w[1] - f.kb[1]);
    return d <= 20 ? { w, off: [f.kb[0] - w[0], f.kb[1] - w[1]] } : null;
  };
  const a = at(A), b = at(B);
  return a && b ? { aw: a.w, ao: a.off, bw: b.w, bo: b.off } : null;
}
function seatBell(f, g, u) {
  if (!g) return f;
  const L = (p1, p2) => p1 + (p2 - p1) * u;
  f.kb = [L(g.aw[0], g.bw[0]) + L(g.ao[0], g.bo[0]), L(g.aw[1], g.bw[1]) + L(g.ao[1], g.bo[1])];
  return f;
}
function frameAt(frames, now, ex) {
  const n = frames.length;
  if (n < 2) return frames[0];
  const s = pathU(frames, now, ex);     // fractional keyframe index 0..n-1
  const i = Math.min(n - 2, Math.floor(s));
  const u = s - i, A = frames[i], B = frames[i + 1];
  return seatBell(lerpPose(A, B, u), gripSlot(A, B, 0) || gripSlot(A, B, 1), u);
}
// Fractional keyframe position (0..n-1, ping-ponged) in 0..1 — used to place
// the arrow comet in the same phase as the motion.
function frameU(frames, now, ex) { return pathU(frames, now, ex) / (frames.length - 1); }

// REMOVED: rigidify() — the old patch that rescaled "drifting" bones toward a
// per-exercise median. It predated the rig (js/data.js v5): hand-typed poses
// really did wobble, but rig output is rigid by construction, and rigidify
// could not tell a rigid 3D bone seen at an angle (legitimate foreshortening,
// especially in the front view) from drift. Running it on v5 data stretched
// 188 limb coordinates and pulled wrists off the bell handle in 5 front-view
// frames (swing, sumo-row). If hand-authored poses ever return, this needs
// rebuilding around 3D bone length, not 2D projection length.
const anim = { ex: null, side: null, t0: 0 };
function setAnimatedExercise(ex, side) {
  if (anim.ex !== ex || anim.side !== side) { anim.ex = ex; anim.side = side; anim.t0 = performance.now(); }
}
// Two short look-backs of the same motion: while the bell moves they render as
// fading ghosts behind it (its path visible); on a held frame they coincide
// with the bell and are skipped, so static moves stay clean.
function kbGhosts(frames, cur, now, ex) {
  const out = [];
  if (!cur.kb) return out;
  [[100, 0.15], [200, 0.08]].forEach(([dt, o]) => {
    const g = frameAt(frames, now - dt, ex);
    if (g.kb && Math.abs(g.kb[0] - cur.kb[0]) + Math.abs(g.kb[1] - cur.kb[1]) > 4) out.push([g.kb[0], g.kb[1], o]);
  });
  return out;
}
let lastDraw = 0; // performance.now() timebase of the last drawn frame
let animRaf = 0;  // handle of the pose-animation chain; 0 = not running
let staticEx = null; // reduced-motion: the exercise the held static frame was drawn for
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch (e) { return false; }
}
// Draws ONE pose frame. Deliberately does NOT reschedule itself: the rAF chain is
// owned by startAnimLoop/stopAnimLoop below, and tick() calls this directly as a
// catch-up draw. Keeping scheduling out of the draw path is what stops a stale
// frame from spawning a brand-new chain every time the fallback fires.
function drawFrame(now) {
  if (!W || W.paused || !document.body.dataset.screen) return;
  const ex = W.animEx;
  if (!ex || !ex.poses.length) return;
  if (reducedMotion()) { // accessibility: hold one mid-rep frame instead of animating
    if (staticEx !== ex) {
      staticEx = ex;
      const t = anim.t0 + ((ex.seg || 850) * 0.5);
      const sf = frameAt(ex.poses, t, ex);
      const ff = ex.posesFront ? frameAt(ex.posesFront, t, ex) : null;
      paintArt($('#exercise-art'), ex, sf, ff, anim.side === 'L', t, frameU(ex.poses, t, ex));
    }
    return;
  }
  if (now - lastDraw < 33) return; // ~30fps cap
  lastDraw = now;
  const sf = frameAt(ex.poses, now, ex);
  const ff = ex.posesFront ? frameAt(ex.posesFront, now, ex) : null;
  const mirror = anim.side === 'L'; // base side pose shows the RIGHT side
  paintArt($('#exercise-art'), ex, sf, ff, mirror, now, frameU(ex.poses, now, ex),
    kbGhosts(ex.poses, sf, now, ex), ff ? kbGhosts(ex.posesFront, ff, now, ex) : []);
}
function animLoop(now) {
  animRaf = requestAnimationFrame(animLoop);
  drawFrame(now);
}
// Idempotent by design: a second call while the chain is live is a no-op, so the
// chain can never stack. Pair with stopAnimLoop() on teardown/hidden.
function startAnimLoop() {
  if (animRaf) return;
  lastDraw = 0; // let the first frame draw immediately
  animRaf = requestAnimationFrame(animLoop);
}
function stopAnimLoop() {
  if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; }
}

// ---------------- audio (Web Audio bell) ----------------
let actx = null;
let pendingCue = null; // { nodes, fireWallMs } — the transition sound armed for the upcoming boundary
function audio() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function bell(freq, when, dur, vol) {
  const ctx = audio(), t = ctx.currentTime + when;
  const nodes = [];
  [[1, 1], [2.76, 0.38], [5.4, 0.16]].forEach(([m, g]) => {
    const o = ctx.createOscillator(), gn = ctx.createGain();
    nodes.push(o);
    o.type = 'sine'; o.frequency.value = freq * m;
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * g), t + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  });
  return nodes;
}
// base = seconds from NOW to start the cue (0 = immediately; used to pre-schedule
// transitions on Web Audio's clock so they land exactly on the wall-clock boundary)
function chime(kind, base = 0) {
  if (!settings.sound) return [];
  let nodes = [];
  try {
    if (kind === 'ready') nodes = bell(660, base, 0.28, 0.3);
    else if (kind === 'end') nodes = bell(1567.98, base, 0.85, 0.38).concat(bell(2093, base + 0.09, 0.6, 0.28)); // crisp high bell ring — end of the ready countdown
    else if (kind === 'endWork') nodes = bell(1567.98, base, 0.5, 0.35).concat(bell(2093, base + 0.08, 0.5, 0.32), bell(2637, base + 0.16, 0.7, 0.3)); // three-note lift — end of an exercise
    else if (kind === 'endRest') nodes = bell(1046.5, base, 1.5, 0.45).concat(bell(1567.98, base + 0.02, 0.9, 0.16)); // warm gong — end of a rest
    else if (kind === 'finish') { // bright high arpeggio C6 → E6 → G6 held — unmistakably "workout over"
      nodes = bell(1046.5, base, 0.9, 0.5).concat(bell(1318.5, base + 0.32, 0.9, 0.5), bell(1567.98, base + 0.64, 1.8, 0.55));
    }
    else if (kind === 'stop') nodes = bell(330, base, 0.5, 0.35);
    else if (kind === 'count') nodes = bell(987.8, base, 0.14, 0.42);   // final-3-seconds beep
  } catch (e) { /* audio unavailable */ }
  const dbg = window.__kb && window.__kb.log;
  if (dbg) { if (dbg.length > 200) dbg.splice(0, dbg.length - 200); dbg.push(kind); } // bounded: a session rings hundreds of cues
  return nodes;
}
function buzz(pattern) { if (settings.haptics && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) {} } }

// Pre-schedule the NEXT phase's sound sample-accurately: Web Audio's clock keeps running
// even when setInterval is jittery/throttled, so the cue lands exactly on b.endsAt.
function cancelNodes(nodes) { for (const n of nodes) { try { n.stop(0); } catch (e) {} } }
function dropPendingCue(force) {
  if (!pendingCue) return;
  // Within ~60ms of its fire time it is already ringing — let it finish instead of clipping it.
  if (force || pendingCue.fireWallMs - Date.now() > 60) cancelNodes(pendingCue.nodes);
  pendingCue = null;
}
function scheduleTransition(b) {
  dropPendingCue(false);
  if (!settings.sound || !b.endsAt) return;
  try {
    const delay = Math.max(0, (b.endsAt - Date.now()) / 1000);
    let kind;
    if (W.idx + 1 >= W.blocks.length) kind = 'finish'; // last block ends → workout-over arpeggio at exactly T=0
    else if (b.type === 'work') kind = 'endWork'; // end of an exercise
    else if (b.type === 'rest') kind = 'endRest'; // end of a rest
    else kind = 'end'; // end of the ready countdown
    const nodes = chime(kind, delay);
    if (nodes && nodes.length) pendingCue = { nodes, fireWallMs: b.endsAt };
  } catch (e) { /* audio unavailable */ }
}
function cancelScheduled() { dropPendingCue(true); stopSpeech(); } // pause/stop: silence whatever is coming up next

// ---------------- voice (Web Speech TTS) ----------------
function speak(text, warm) {
  if (!settings.voice || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    if (warm) { // iOS unlocks TTS only from a user gesture — say an empty word at zero volume
      const w = new SpeechSynthesisUtterance(''); w.volume = 0; window.speechSynthesis.speak(w); return;
    }
    window.speechSynthesis.cancel(); // never stack announcements
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  } catch (e) { /* TTS unavailable — bells still carry the workout */ }
}
function stopSpeech() {
  try { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
}

// ---------------- settings & history ----------------
const LS_SET = 'kb.settings.v1', LS_HIST = 'kb.history.v1';
function loadLS(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
let settings = Object.assign(
  { weightLb: 35, sound: true, haptics: true, voice: true, group: 'full', durationMin: 30, workSec: 40, restSec: 20, level: 0, mode: 'interval' },
  loadLS(LS_SET) || {}
);
let history = Array.isArray(loadLS(LS_HIST)) ? loadLS(LS_HIST) : [];
function saveSettings() { try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch (e) {} }
function saveHistory() { try { localStorage.setItem(LS_HIST, JSON.stringify(history.slice(0, 200))); } catch (e) {} }

// ---------------- workout generation ----------------
const READY_SECS = 5;
function poolFor(group) {
  // Full Body = a mix of EVERYTHING (all tagged full-body moves plus everything else)
  return group === 'full' ? EXERCISES.slice() : EXERCISES.filter((e) => e.groups.includes(group));
}
function roundCount(T, w, r) { return Math.max(1, Math.floor((T + r) / (w + r))); }

// ---------------- exercise rotation ----------------
// Every session records which exercises it hit (history[].exIds, via W.seen).
// When dealing a new session, moves done recently are weighed down so
// consecutive sessions lean on fresher ones: linear ramp from ROT_FLOOR right
// after a session up to full weight after ROT_HORIZON_DAYS. Entries from
// before rotation tracking have no exIds and simply weigh nothing.
const ROT_HORIZON_DAYS = 10;
const ROT_FLOOR = 0.3;
function recencyWeights(now) {
  const dayMs = 86400000;
  const lastDone = {}; // exId -> ts of the most recent session containing it (history is newest-first)
  for (const h of history) {
    if (!Array.isArray(h.exIds)) continue;
    for (const id of h.exIds) if (!(id in lastDone)) lastDone[id] = h.ts;
  }
  const w = {};
  for (const id in lastDone) {
    const days = (now - lastDone[id]) / dayMs;
    w[id] = days >= ROT_HORIZON_DAYS ? 1 : ROT_FLOOR + (1 - ROT_FLOOR) * Math.max(0, days) / ROT_HORIZON_DAYS;
  }
  return w;
}
function weightOf(w, ex) { const x = w && w[ex.id]; return x > 0 ? x : 1; }
// Efraimidis–Spirakis weighted sampling without replacement: key = u^(1/weight),
// taken largest-first, so P(item lands first) = its weight / total weight.
// Returns DEAL ORDER — index 0 is the most likely first pick; consume from the front.
function weightedShuffle(arr, w) {
  const keyed = arr.map((x) => ({ x, k: Math.pow(rand(), 1 / weightOf(w, x)) }));
  keyed.sort((a, b) => b.k - a.k);
  return keyed.map((o) => o.x);
}

// Deal items from a weighted-shuffled deck. Unilateral moves come out as
// back-to-back L/R pairs so both sides get worked before moving on. If a pair
// doesn't fit into the remaining slots, the move is skipped (never dealt solo)
// and the deck keeps dealing; any shortfall is padded with non-unilateral
// moves at the end so the requested slot count is always filled.
function dealItems(count, pool, weights) {
  if (weights === undefined) weights = recencyWeights(Date.now());
  const items = [];
  let deck = weightedShuffle(pool, weights);
  let guard = 0;
  while (items.length < count && guard++ < 500) {
    if (!deck.length) {
      const prev = items[items.length - 1];
      deck = weightedShuffle(pool.filter((e) => !prev || e.id !== prev.ex.id), weights);
      if (!deck.length) deck = pool.slice();
    }
    const ex = deck.shift(); // weightedShuffle returns deal order — highest weight first
    if (ex.unilateral) {
      if (items.length + 2 <= count) {
        const first = rand() < 0.5 ? 'L' : 'R';
        items.push({ ex, side: first });
        items.push({ ex, side: first === 'L' ? 'R' : 'L' });
      } else {
        continue; // pair doesn't fit — skip and keep dealing
      }
    } else {
      items.push({ ex, side: null });
    }
  }
  // Top up any shortfall with non-unilateral moves so the slot count is filled.
  const supplements = weightedShuffle(pool.filter((e) => !e.unilateral), weights);
  for (let i = 0; items.length < count && i < supplements.length; i++) {
    items.push({ ex: supplements[i], side: null });
  }
  // Last resort: pool has no non-unilateral moves at all — pad with the first
  // unilateral solo (side shown honestly as one side only).
  while (items.length < count) {
    const unl = pool.filter((e) => e.unilateral);
    items.push({ ex: unl[0] || pool[0], side: 'L' });
  }
  return items;
}

// Full-body mode: the last exercise in the session is always a full-body move.
// A trailing non-full-body move is swapped for a non-unilateral full-body move (a
// trailing L/R pair is dropped whole so no orphaned side survives). In EMOM the
// same set repeats, so the swap is applied to the set itself.
function ensureFullBodyLast(items, pool, weights) {
  if (!items || !items.length) return;
  const last = items[items.length - 1];
  if (last.ex.groups.includes('full')) return; // already full-body
  const prev = items[items.length - 2];
  const drop = prev && prev.ex.id === last.ex.id && prev.side !== last.side ? 2 : 1;
  const removed = items.splice(items.length - drop, drop);
  const used = new Set(items.map((it) => it.ex.id));
  const fullNoUnl = (e) => e.groups.includes('full') && !e.unilateral;
  // freshest eligible full-body move first (weights may be undefined → all 1)
  const cands = pool.filter(fullNoUnl).sort((a, b) => weightOf(weights, b) - weightOf(weights, a));
  const pick = cands.filter((e) => !used.has(e.id))[0] || cands[0];
  if (pick) items.push({ ex: pick, side: null });
  else items.push(...removed); // no non-unilateral full-body move available — keep the original list
}

// EMOM plan: ONE fixed set of K moves runs every minute; whatever seconds are
// left in the minute after the set is your rest. workSec = active seconds/min.
function emomPlan(workSec) {
  const active = Math.min(50, Math.max(12, workSec));
  const K = Math.max(3, Math.min(6, Math.round(active / 10))); // moves in the set (an L/R pair counts as two)
  const slice = Math.max(6, Math.floor(active / K));           // seconds per move within a minute
  return { K, slice, restLeft: Math.max(5, 60 - K * slice) };  // leftover in the minute = your rest
}

function buildSequence() {
  const pool = poolFor(settings.group);
  const weights = recencyWeights(Date.now()); // one weight map per session, shared by every deal below

  // --- EMOM: same set of moves every minute; leftover seconds in each minute are rest ---
  if (settings.mode === 'emom') {
    const M = Math.max(1, Math.round(settings.durationMin));
    const plan = emomPlan(settings.workSec);
    const set = dealItems(plan.K, pool, weights); // dealt once — the same circuit repeats every minute
    if (settings.group === 'full') ensureFullBodyLast(set, pool, weights);
    const blocks = [];
    for (let m = 1; m <= M; m++) {
      let slot = 0;
      set.forEach((it) => { slot++; blocks.push({ type: 'work', emom: true, ex: it.ex, side: it.side, secs: plan.slice, minute: m, slot }); });
      if (m < M) blocks.push({ type: 'rest', emom: true, secs: plan.restLeft, minute: m }); // no trailing rest on the final minute
    }
    return { blocks, T: (M - 1) * 60 + plan.K * plan.slice, emom: { minutes: M, ...plan } };
  }

  // --- Interval mode: fit items (mirror pairs stay together) into the total time ---
  const T = settings.durationMin * 60, w = Math.max(5, settings.workSec), r = Math.max(1, settings.restSec);
  const targetN = roundCount(T, w, r);
  const cand = dealItems(targetN + Math.ceil(targetN / 2) + 2, pool, weights);

  const items = [];
  let k = 0; // items taken so far
  for (let i = 0; i < cand.length && k < targetN * 2; i++) {
    const it = cand[i];
    const usedNow = k === 0 ? 0 : k * w + (k - 1) * r;
    const isPair = it.ex.unilateral && cand[i + 1] && cand[i + 1].ex.id === it.ex.id && cand[i + 1].side !== it.side;
    if (isPair) {
      const costPair = k === 0 ? 2 * w + r : 2 * (w + r);
      if (usedNow + costPair <= T) { items.push(it, cand[i + 1]); i++; k += 2; continue; }
      break; // don't split a pair — end the session here
    }
    const cost = k === 0 ? w : w + r;
    if (usedNow + cost <= T) { items.push(it); k++; } else break;
  }
  if (!items.length && cand.length) items.push(cand[0]); // at least one exercise, always

  // Full-body mode: the last exercise is always a full-body move
  if (settings.group === 'full') ensureFullBodyLast(items, pool, weights);

  k = items.length; // recompute — the swap may have changed the item count
  const rem = Math.max(0, T - (k * w + Math.max(0, k - 1) * r));
  const blocks = [];
  for (let i = 0; i < items.length; i++) {
    let secs = w + (i === items.length - 1 ? rem : 0); // leftover becomes a finisher push
    blocks.push({ type: 'work', ex: items[i].ex, side: items[i].side, secs });
    if (i < items.length - 1) blocks.push({ type: 'rest', secs: r });
  }
  return { blocks, T };
}

// ---------------- engine ----------------
let W = null; // active workout state
let tickTimer = 0; // armed only while a workout is live — see startTick/stopTick
// Tight tick so the countdown and phase transitions stay within ~50ms of their
// wall-clock times. Armed with the workout and cleared on finish rather than at
// module load: tick() early-returns without a workout, so a permanently-running
// 20Hz timer bought nothing and kept the process from ever going idle.
function startTick() { if (!tickTimer) tickTimer = setInterval(tick, 50); }
function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; } }

function fmtClock(secs) {
  secs = Math.max(0, Math.round(secs));
  const m = Math.floor(secs / 60), s = secs % 60;
  return m + ':' + String(s).padStart(2, '0');
}

// ---------------- in-progress workout persistence ----------------
// A refresh, an OS memory kill or a closed tab used to wipe the session. The
// live workout is mirrored into localStorage so it can be picked up again.
// Blocks hold references to EXERCISES objects, so they are stored by id and
// re-resolved on load (a save that outlived an exercise removal is discarded).
const WSAVE_KEY = 'kb-active-workout-v1';

function saveWorkout() {
  if (!W) return;
  try {
    const b = W.blocks[W.idx];
    const remain = b ? Math.max(0, (W.paused ? W.frozenRemain : (b.endsAt - Date.now()) / 1000)) : 0;
    const payload = {
      v: 1, savedAt: Date.now(), idx: W.idx, doneCount: W.doneCount, T: W.T,
      emomMeta: W.emomMeta || null, frozenRemain: remain, seen: W.seen || [],
      blocks: W.blocks.map((x) => ({
        type: x.type, secs: x.secs,
        exId: x.ex ? x.ex.id : null, side: x.side || null,
        minute: x.minute, slot: x.slot
      }))
    };
    localStorage.setItem(WSAVE_KEY, JSON.stringify(payload));
  } catch (e) { /* storage full / private mode — never break the workout */ }
}

function clearWorkoutSave() {
  try { localStorage.removeItem(WSAVE_KEY); } catch (e) {}
}

function loadWorkoutSave() {
  try {
    const raw = localStorage.getItem(WSAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.v !== 1 || !Array.isArray(s.blocks) || !s.blocks.length) return null;
    const blocks = s.blocks.map((x) => {
      const out = { type: x.type, secs: x.secs, minute: x.minute, slot: x.slot, side: x.side || null, ex: null };
      if (x.exId) {
        const ex = EXERCISES.find((e) => e.id === x.exId);
        if (!ex) return null; // stale save references a removed exercise
        out.ex = ex;
      } else if (x.type === 'work') return null; // a work block must have an exercise
      return out;
    });
    if (blocks.some((x) => x === null)) return null;
    s.blocks = blocks;
    s.idx = Math.max(0, Math.min(s.idx, blocks.length - 1));
    s.frozenRemain = Math.max(0, s.frozenRemain || 0);
    return s;
  } catch (e) { return null; }
}

function resumeWorkout(s) {
  audio(); // unlock on the user gesture that tapped Resume
  W = {
    blocks: s.blocks, T: s.T, idx: -1, paused: false,
    frozenRemain: 0, doneCount: s.doneCount || 0, emomMeta: s.emomMeta || null,
    seen: Array.isArray(s.seen) ? s.seen : [] // saves from before rotation tracking just start empty
  };
  document.body.dataset.screen = 'workout';
  showScreen('screen-workout');
  acquireWake();
  // Deliberately NOT arming the tick/animation chain here: a resumed session
  // comes back PAUSED, and both do nothing while paused. pauseToggle() arms them
  // the moment the user actually taps Resume.
  // Come back PAUSED on the block you left, with the seconds that were on the
  // clock. Dropping you mid-rep after an unknown gap would be worse than a tap.
  W.idx = s.idx;
  const b = W.blocks[W.idx];
  W.quiet = true;
  onPhaseStart(b); // repaint name/figure/side without firing chimes
  W.quiet = false;
  cancelScheduled();
  W.paused = true;
  W.frozenRemain = s.frozenRemain;
  W.pauseAt = Date.now();
  b.endsAt = Date.now() + s.frozenRemain * 1000;
  $('#btn-pause').textContent = 'Resume';
  $('#big-countdown').textContent = fmtClock(s.frozenRemain);
  saveWorkout();
}

function maybeOfferResume() {
  const card = $('#resume-card');
  if (!card) return;
  const s = loadWorkoutSave();
  if (!s) { card.style.display = 'none'; return; }
  const total = s.blocks.filter((x) => x.type === 'work').length;
  const done = s.doneCount || 0;
  let remain = s.frozenRemain;
  for (let i = s.idx; i < s.blocks.length; i++) remain += (i > s.idx ? s.blocks[i].secs : 0);
  const mins = Math.round(remain / 60);
  $('#resume-info').textContent =
    `You were on exercise ${Math.min(done + 1, total)} of ${total}, about ${mins} min left. ` +
    `Resume picks up paused so you can get set first.`;
  card.style.display = '';
  $('#btn-resume').onclick = () => { resumeWorkout(s); card.style.display = 'none'; };
  $('#btn-discard').onclick = () => { clearWorkoutSave(); card.style.display = 'none'; };
}

function startWorkout() {
  if (W) return;
  audio(); // unlock on user gesture
  speak('', true); // warm up TTS inside the gesture (iOS requirement)
  const { blocks, T, emom } = buildSequence();
  W = {
    blocks: [{ type: 'ready', secs: READY_SECS }, ...blocks],
    T, idx: -1, paused: false, frozenRemain: 0, doneCount: 0, emomMeta: emom || null,
    seen: [] // exercises this session actually lands on — recorded for cross-session rotation
  };
  document.body.dataset.screen = 'workout';
  showScreen('screen-workout');
  acquireWake();
  startTick();
  startAnimLoop();
  advanceTo(0, Date.now());
}

function advanceTo(i, now) {
  W.idx = i;
  const b = W.blocks[i];
  b.endsAt = (now || Date.now()) + b.secs * 1000;
  W.lastBeep = 0; W.lastTick = null;
  onPhaseStart(b);
  scheduleTransition(b); // the sound for THIS block's end is armed now, fires exactly on time
  saveWorkout();
}

// ---------------- skip / redo ----------------
// Both leave the block structure untouched — they only move the playhead, so the
// remaining sequence still ends on its pre-scheduled finisher chime.
function jumpToBlock(i, opts) {
  if (!W || i < 0 || i >= W.blocks.length) return;
  // leaving paused: the new block should run, so clear the paused state first
  if (W.paused) { W.paused = false; $('#btn-pause').textContent = 'Pause'; }
  cancelScheduled();
  // Audibly announce the landing with the same cue that normally opens that kind
  // of period: the warm gong (end of a rest) ushers in an exercise, the three-note
  // lift (end of an exercise) ushers in a rest.
  const dst = W.blocks[i];
  if (dst.type === 'work') chime('endRest');
  else if (dst.type === 'rest') chime('endWork');
  advanceTo(i, Date.now());
  if (opts && opts.keepPaused) { /* reserved */ }
}

// Skip: jump forward to the next REST period. When you are already resting,
// skipping the rest is the useful move, so it jumps to the next exercise.
function skipForward() {
  if (!W) return;
  const from = W.idx, b = W.blocks[from];
  let target = -1;
  if (b && (b.type === 'rest' || b.type === 'ready')) {
    target = from + 1; // resting (or counting down) → skip straight into the next exercise
  } else {
    for (let i = from + 1; i < W.blocks.length; i++) if (W.blocks[i].type === 'rest') { target = i; break; }
    if (target < 0) target = W.blocks.length - 1; // no rest left — jump to the final block
  }
  if (target >= 0 && target < W.blocks.length) jumpToBlock(target);
}

// Redo: go back to the PREVIOUS exercise, entering on the rest period that
// precedes it so you get a breather and then it runs again.
function redoPrevious() {
  if (!W) return;
  let prevWork = -1;
  for (let i = W.idx - 1; i >= 1; i--) if (W.blocks[i].type === 'work') { prevWork = i; break; }
  if (prevWork < 0) return;
  // the rest block immediately before that exercise, if there is one
  const target = prevWork > 0 && W.blocks[prevWork - 1].type === 'rest' ? prevWork - 1 : prevWork;
  jumpToBlock(target);
}

function nextWorkBlock(fromIdx) {
  for (let i = fromIdx; i < W.blocks.length; i++) if (W.blocks[i].type === 'work') return W.blocks[i];
  return null;
}

function sideLabel(side) { return side === 'L' ? 'LEFT' : side === 'R' ? 'RIGHT' : ''; }
function setSideDisplay(side) {
  const badge = $('#ex-side');
  badge.textContent = sideLabel(side);
  badge.style.display = side ? '' : 'none';
}

// Replace the current exercise with a random different move from the same pool,
// keeping the shape of the deal: unilateral moves swap for other unilateral moves,
// and every future occurrence of the swapped id (L/R partner, EMOM repeats) follows.
function swapCurrent() {
  if (!W) return;
  const b = W.blocks[W.idx];
  if (!b || b.type !== 'work' || !b.ex) return;
  const pool = poolFor(settings.group).filter((e) => e.id !== b.ex.id);
  if (!pool.length) return;
  const oldId = b.ex.id;
  // unilateral ↔ unilateral, bilateral ↔ bilateral, so the L/R pairing rule of the deck always holds
  let cands = b.ex.unilateral ? pool.filter((e) => e.unilateral) : pool.filter((e) => !e.unilateral);
  if (!cands.length) cands = pool; // tiny pools: shape beats variety
  // prefer a move that isn't already coming up later, to keep the workout feeling fresh
  const futureIds = new Set();
  for (let i = W.idx + 1; i < W.blocks.length; i++) { const x = W.blocks[i]; if (x.type === 'work' && x.ex) futureIds.add(x.ex.id); }
  const fresh = cands.filter((e) => !futureIds.has(e.id));
  if (fresh.length) cands = fresh;
  const pick = cands[Math.floor(rand() * cands.length)];
  for (let i = W.idx; i < W.blocks.length; i++) {
    const x = W.blocks[i];
    if (x.type === 'work' && x.ex && x.ex.id === oldId) x.ex = pick; // NOTE: compare against oldId, not b.ex — b.ex is replaced on the first pass
  }
  chime('ready'); buzz([60]); // "got it" confirmation over the swap
  W.quiet = true; onPhaseStart(b); W.quiet = false; // repaint the card without the work-start buzz
  saveWorkout();
}

function onPhaseStart(b) {
  const quiet = !!(W && W.quiet); // suppressed while repainting a restored workout
  const swapBtn = $('#btn-swap'); if (swapBtn) swapBtn.disabled = b.type !== 'work'; // swap only makes sense mid-exercise
  const phaseEl = $('#phase-banner'), cd = $('#big-countdown');
  if (b.type === 'ready') {
    if (!quiet) { chime('ready'); buzz([60]); }
    phaseEl.textContent = 'GET READY'; phaseEl.className = 'phase-banner rest';
    cd.classList.remove('rest-mode');
    const first = nextWorkBlock(1);
    $('#ex-name').textContent = first ? (first.ex.name + (first.side ? ' — ' + sideLabel(first.side) : '')) : '';
    $('#ex-cue').textContent = 'Grab your kettlebell and get into position…';
    setSideDisplay(first && first.side);
    W.animEx = first ? first.ex : null;
    if (W.animEx) setAnimatedExercise(first.ex, first.side);
    if (!quiet) speak('Get ready: ' + first.ex.name + (first.side ? ', ' + sideLabel(first.side).toLowerCase() + ' side' : ''));
    $('#ex-index').textContent = '';
  } else if (b.type === 'work') {
    if (b.ex && W.seen && !W.seen.includes(b.ex.id)) W.seen.push(b.ex.id); // for rotation: this move was hit this session
    if (!quiet) buzz([90]); // work ding pre-scheduled at the exact boundary
    phaseEl.textContent = b.emom ? 'EMOM' : 'WORK'; phaseEl.className = 'phase-banner work';
    cd.classList.remove('rest-mode');
    const totalWork = W.blocks.filter((x) => x.type === 'work').length;
    const num = W.doneCount + 1;
    $('#ex-index').textContent = (b.emom && W.emomMeta) ? `MIN ${b.minute}/${W.emomMeta.minutes} · MOVE ${b.slot}/${W.emomMeta.K}` : `${num} / ${totalWork}`;
    $('#ex-name').textContent = b.ex.name + (b.side ? ' — ' + sideLabel(b.side) : '');
    $('#ex-cue').textContent = b.ex.cue;
    setSideDisplay(b.side);
    W.animEx = b.ex;
    setAnimatedExercise(b.ex, b.side);
    document.title = `${b.secs}s · ${b.ex.name}${b.side ? ' (' + b.side + ')' : ''} — Swift Swing`;
  } else { // rest → show the NEXT exercise big so you can get ready
    if (!quiet) buzz([45, 40, 45]); // rest bong pre-scheduled at the exact boundary
    phaseEl.textContent = 'REST'; phaseEl.className = 'phase-banner rest';
    cd.classList.add('rest-mode');
    const nw = W.blocks[W.idx + 1]; // the next block is always an upcoming work block
    if (b.emom && W.emomMeta) {
      // EMOM rest inside a minute → preview the whole set that repeats next minute
      const coming = W.blocks.filter((x) => x.type === 'work' && x.minute === b.minute + 1);
      $('#ex-name').textContent = `NEXT MINUTE · ${W.emomMeta.K} MOVES`;
      $('#ex-cue').textContent = coming.map((x) => x.ex.name + (x.side ? ' (' + x.side + ')' : '')).join('  →  ');
      setSideDisplay(null);
      W.animEx = coming.length ? coming[0].ex : null;
    } else if (nw && nw.type === 'work') {
      $('#ex-name').textContent = 'UP NEXT: ' + nw.ex.name + (nw.side ? ' — ' + sideLabel(nw.side) : '');
      $('#ex-cue').textContent = nw.ex.cue;
      setSideDisplay(nw.side);
      W.animEx = nw.ex;
      setAnimatedExercise(nw.ex, nw.side);
      if (!quiet) speak('Up next: ' + nw.ex.name + (nw.side ? ', ' + sideLabel(nw.side).toLowerCase() + ' side' : ''));
    } else {
      $('#ex-name').textContent = 'Rest';
      $('#ex-cue').textContent = 'Breathe. You’re almost done.';
      setSideDisplay(null);
      W.animEx = null;
    }
    $('#ex-index').textContent = '';
    document.title = `Rest — Swift Swing`;
  }
  // small next-up preview (hidden during rest, where the main card already shows it)
  const nw2 = b.type === 'rest' ? null : nextWorkBlock(W.idx + 1);
  if (nw2 && nw2.type === 'work') {
    $('#next-name').textContent = nw2.ex.name + (nw2.side ? ' (' + nw2.side + ')' : '');
    $('#next-art').innerHTML = renderPair(nw2.ex.poses[0], nw2.ex.posesFront ? nw2.ex.posesFront[0] : null, nw2.ex, false, 0);
    $('#next-card').style.display = '';
  } else {
    if (b.type === 'ready') {
      const f = nextWorkBlock(1);
      $('#next-card').style.display = '';
      if (f) { $('#next-name').textContent = f.ex.name + (f.side ? ' (' + f.side + ')' : ''); $('#next-art').innerHTML = renderPair(f.ex.poses[0], f.ex.posesFront ? f.ex.posesFront[0] : null, f.ex, false, 0); }
    } else {
      $('#next-card').style.display = 'none';
      $('#next-name').textContent = '';
      $('#next-art').innerHTML = '';
    }
  }
}

function tick() {
  if (!W || W.paused) return;
  const b = W.blocks[W.idx];
  const remainMs = b.endsAt - Date.now();
  // countdown display
  const secs = Math.max(0, Math.ceil(remainMs / 1000));
  $('#big-countdown').textContent = b.type === 'ready' ? String(secs) : (secs < 60 ? String(secs) : fmtClock(secs));

  // final-3-seconds beeps on work AND rest blocks alike (each EMOM move slice too) — so you hear the boundary coming from both sides
  if ((b.type === 'work' || b.type === 'rest') && secs <= 3 && secs >= 1 && W.lastBeep !== secs) {
    W.lastBeep = secs; chime('count'); buzz([25]);
  }
  // Catch-up draw for when rAF is throttled but the page is still on screen.
  // drawFrame() only — never animLoop() — so this cannot spawn a second chain.
  // Both sides are performance.now(): lastDraw is a rAF timestamp, and comparing
  // it against Date.now() (epoch ms) was always true, so this fired every tick.
  if (!W.paused && !document.hidden && performance.now() - lastDraw > 400) drawFrame(performance.now());
  // progress bar over full session incl. ready
  let pos = 0;
  for (let i = 0; i < W.idx; i++) pos += W.blocks[i].secs;
  pos += Math.min(b.secs, b.secs - remainMs / 1000);
  const total = W.blocks.reduce((s2, x) => s2 + x.secs, 0);
  $('#session-progress').style.width = Math.min(100, (pos / total) * 100).toFixed(2) + '%';
  $('#time-remaining').textContent = fmtClock(Math.max(0, (total - pos)));

  // mirror progress to storage every 2s so a crash/refresh can't lose the session
  if (Date.now() - (W.lastSave || 0) > 2000) { W.lastSave = Date.now(); saveWorkout(); }

  if (remainMs <= 0) {
    if (b.type === 'work') W.doneCount++;
    if (W.idx >= W.blocks.length - 1) return finishWorkout(true);
    advanceTo(W.idx + 1, Date.now());
  }
}

function pauseToggle() {
  if (!W) return;
  const btn = $('#btn-pause');
  if (W.paused) {
    const b = W.blocks[W.idx];
    b.endsAt = Date.now() + W.frozenRemain;
    anim.t0 += Date.now() - (W.pauseAt || Date.now()); // resume pose animation in place
    W.paused = false;
    btn.textContent = 'Pause';
    startTick();
    startAnimLoop();
    scheduleTransition(b); // re-arm the next cue against the new endsAt
    saveWorkout();
  } else {
    const b = W.blocks[W.idx];
    W.frozenRemain = Math.max(0, b.endsAt - Date.now());
    W.pauseAt = Date.now();
    W.paused = true;
    btn.textContent = 'Resume';
    stopAnimLoop(); // frozen figure: nothing to draw, so park the chain
    cancelScheduled(); // silence anything armed while paused
    saveWorkout();
  }
}

function finishWorkout(completed) {
  if (!W) return;
  clearWorkoutSave(); // session ended — nothing to resume
  const entry = {
    ts: Date.now(),
    group: (GROUPS.find((g) => g.id === settings.group) || {}).label,
    groupId: settings.group, mode: settings.mode, // so “Repeat last workout” can restore the exact setup
    minutes: Math.round(W.T / 60),
    workSec: settings.workSec, restSec: settings.restSec,
    doneCount: W.doneCount,
    total: W.blocks.filter((x) => x.type === 'work').length,
    completed: !!completed,
    exIds: (W.seen || []).slice() // feeds exercise rotation across sessions
  };
  history.unshift(entry); saveHistory();
  if (!completed) { cancelScheduled(); chime('stop'); } // completed → the high arpeggio already rang exactly at T=0 (pre-scheduled)
  W = null;
  stopTick();
  stopAnimLoop();
  document.title = 'Swift Swing';
  document.body.dataset.screen = '';
  if (completed) {
    renderFinish(entry);
    showScreen('screen-finish');
  } else {
    showScreen('screen-setup');
  }
  renderHistory();
  refreshRepeat();
}

// ---------------- finish summary & streaks ----------------
// Consecutive days (ending today, or yesterday if today isn't done yet) with at least one completed session.
function currentStreak() {
  const key = (d) => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  const days = new Set();
  history.forEach((h) => { if (h.completed) days.add(key(new Date(h.ts))); });
  const cur = new Date();
  if (!days.has(key(cur))) cur.setDate(cur.getDate() - 1);
  let n = 0;
  while (days.has(key(cur))) { n++; cur.setDate(cur.getDate() - 1); }
  return n;
}
let lastFinish = null; // most recent completed session — feeds the share card
function renderFinish(h) {
  lastFinish = h;
  $('#finish-stats').innerHTML = `
    <div class="stat-card"><div class="num">${h.minutes}</div><div class="lbl">Minutes</div></div>
    <div class="stat-card"><div class="num">${h.doneCount}<span class="of-total">/${h.total}</span></div><div class="lbl">Exercises</div></div>
    <div class="stat-card"><div class="num small-num">${h.group}</div><div class="lbl">${h.mode === 'emom' ? 'EMOM' : 'Intervals'}</div></div>`;
  const n = currentStreak();
  $('#finish-streak').textContent =
    n > 1 ? `🔥 ${n}-day streak — keep it rolling` : '🔥 Day 1 of your streak — see you tomorrow';
}

// ---------------- share card ----------------
// A 1080x1080 PNG of the finish summary, drawn on a canvas: brand glyph,
// minutes / exercises / streak, date and setup. Shared via the Web Share API
// where available (phones), plain download everywhere else.
function buildShareCard(h) {
  const S = 1080;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const c = cv.getContext('2d');
  const font = (w, px) => w + ' ' + px + 'px -apple-system, "Segoe UI", system-ui, sans-serif';
  c.fillStyle = '#14110c'; c.fillRect(0, 0, S, S);
  const glow = c.createRadialGradient(S / 2, 250, 60, S / 2, 250, 700);
  glow.addColorStop(0, 'rgba(251,191,36,.18)'); glow.addColorStop(1, 'rgba(251,191,36,0)');
  c.fillStyle = glow; c.fillRect(0, 0, S, S);
  c.strokeStyle = '#33291a'; c.lineWidth = 3; c.strokeRect(30, 30, S - 60, S - 60);
  // kettlebell glyph: handle arc over the body
  c.strokeStyle = '#fbbf24'; c.lineWidth = 18; c.lineCap = 'round';
  c.beginPath(); c.arc(S / 2, 268, 48, Math.PI, 2 * Math.PI); c.stroke();
  c.fillStyle = '#fbbf24';
  c.beginPath(); c.arc(S / 2, 310, 64, 0, 2 * Math.PI); c.fill();
  c.textAlign = 'center';
  c.fillStyle = '#fbbf24'; c.font = font(800, 46);
  c.fillText('SWIFT SWING', S / 2, 490);
  c.fillStyle = '#f8fafc'; c.font = font(800, 72);
  c.fillText('Workout complete', S / 2, 580);
  const n = currentStreak();
  [[250, String(h.minutes), 'MINUTES'], [540, h.doneCount + '/' + h.total, 'EXERCISES'], [830, String(n), 'DAY STREAK']]
    .forEach(([x, big, lbl]) => {
      c.fillStyle = '#f8fafc'; c.font = font(800, big.length > 3 ? 72 : 100);
      c.fillText(big, x, 768);
      c.fillStyle = '#b3a284'; c.font = font(700, 30);
      c.fillText(lbl, x, 828);
    });
  c.strokeStyle = '#33291a'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(240, 892); c.lineTo(S - 240, 892); c.stroke();
  const dateStr = new Date(h.ts).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  c.fillStyle = '#b3a284'; c.font = font(600, 36);
  c.fillText(dateStr + '  ·  ' + h.group + '  ·  ' + (h.mode === 'emom' ? 'EMOM' : 'Intervals'), S / 2, 966);
  c.fillStyle = '#5c4a2a'; c.font = font(600, 28);
  c.fillText('Randomized kettlebell intervals · works offline', S / 2, 1022);
  return cv;
}

async function shareCard() {
  const h = lastFinish || history[0];
  if (!h) return;
  let blob = null;
  try { blob = await new Promise((res) => buildShareCard(h).toBlob(res, 'image/png')); } catch (e) { return; }
  if (!blob) return;
  const text = 'Finished a ' + h.minutes + '-minute ' + h.group + ' kettlebell workout — ' + h.doneCount + ' exercises.';
  try {
    if (typeof navigator !== 'undefined' && navigator.canShare) {
      const file = new File([blob], 'swift-swing.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Swift Swing', text });
        return;
      }
    }
  } catch (e) { if (e && e.name === 'AbortError') return; } // user cancelled the share sheet
  const a = document.createElement('a'); // fallback: plain download
  a.href = URL.createObjectURL(blob);
  a.download = 'swift-swing-' + new Date(h.ts).toISOString().slice(0, 10) + '.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------------- repeat last workout ----------------
function refreshRepeat() {
  const btn = $('#btn-repeat');
  if (!btn) return;
  const last = history[0];
  if (!last) { btn.style.display = 'none'; return; }
  btn.style.display = '';
  btn.innerHTML = `🔁 Repeat last workout<div class="repeat-sub">${last.group} · ${last.minutes} min · ${last.mode === 'emom' ? 'EMOM' : 'Intervals'} · ${last.workSec}s / ${last.restSec}s</div>`;
}
function repeatLast() {
  const last = history[0];
  if (!last || W) return;
  audio(); // unlock on the user gesture that tapped Repeat
  if (last.groupId) settings.group = last.groupId;
  else { const g = GROUPS.find((x) => x.label === last.group); if (g) settings.group = g.id; } // older entries lack groupId
  if (last.mode) settings.mode = last.mode;
  if (last.minutes) settings.durationMin = last.minutes;
  if (last.workSec) settings.workSec = last.workSec;
  if (last.restSec) settings.restSec = last.restSec;
  saveSettings(); syncChips(); applyModeUI(); refreshSummary();
  startWorkout();
}

// ---------------- wake lock ----------------
let wakeLock = null;
async function acquireWake() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
}
// Park the pose-animation chain while the tab is hidden: rAF is throttled to a
// standstill there anyway, and a stale-frame fallback would otherwise keep
// rendering into a page nobody can see. Phase timing is untouched — tick() keeps
// running, so blocks still advance against their wall-clock endsAt.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopAnimLoop(); return; }
  if (W) { acquireWake(); if (!W.paused) startAnimLoop(); }
});

// ---------------- UI: screens & tabs ----------------
function showScreen(id) {
  qsa('.screen').forEach((s) => s.classList.remove('active'));
  $('#' + id).classList.add('active');
}
qsa('#tabbar button').forEach((btn) => btn.addEventListener('click', () => {
  if (W && btn.dataset.tab !== 'setup') return; // don't leave mid-workout by accident
  qsa('#tabbar button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  const map = { setup: 'screen-setup', history: 'screen-history', settings: 'screen-settings', library: 'screen-library' };
  if (btn.dataset.tab === 'history') renderHistory();
  if (btn.dataset.tab !== 'library') stopLibAnim(); // leaving the library freezes its animation loop
  showScreen(map[btn.dataset.tab]);
  if (btn.dataset.tab === 'library') renderLibrary(); // after showScreen, so the loop starts on a visible screen
}));

// ---------------- UI: chips ----------------
function buildChips(containerId, options, valueKey, opts) {
  const el = $('#' + containerId);
  el.innerHTML = '';
  const customState = {}; // per-container flag
  options.forEach((o) => {
    const c = document.createElement('button');
    c.className = 'chip' + (opts && opts.small ? ' small' : '');
    c.textContent = o.label;
    c.dataset.val = String(o.value);
    c.addEventListener('click', () => {
      if (customState.active) { customState.active = false; }
      settings[valueKey] = o.value; saveSettings(); syncChips(); refreshSummary();
    });
    el.appendChild(c);
  });
  if (opts && opts.custom) {
    const c = document.createElement('button');
    c.className = 'chip small'; c.textContent = '+ Custom';
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = opts.custom.min; inp.max = opts.custom.max;
    inp.placeholder = 'sec/min';
    inp.style.display = 'none';
    inp.addEventListener('change', () => {
      let v = parseInt(inp.value, 10);
      if (isNaN(v)) return;
      v = Math.min(opts.custom.max, Math.max(opts.custom.min, v));
      settings[valueKey] = v; customState.active = true; saveSettings(); syncChips(); refreshSummary();
    });
    c.addEventListener('click', () => {
      inp.style.display = inp.style.display === 'none' ? '' : 'none';
      if (inp.style.display !== 'none') inp.focus();
    });
    el.appendChild(c); el.appendChild(inp);
  }
}

// ---------------- UI: chips sync ----------------
function syncChips() {
  const groups = [
    ['#group-grid', settings.group],
    ['#mode-chips', String(settings.mode)],
    ['#duration-chips', String(settings.durationMin)],
    ['#work-chips', String(settings.workSec)],
    ['#rest-chips', String(settings.restSec)],
    ['#weight-chips', String(settings.weightLb)]
  ];
  groups.forEach(([sel, val]) => {
    qsa(sel + ' .chip').forEach((c) => c.classList.toggle('active', c.dataset.val === String(val)));
  });
}

// ---------------- UI: build setup screen ----------------
function buildSetup() {
  const gg = $('#group-grid');
  GROUPS.forEach((g) => {
    const b = document.createElement('button');
    b.className = 'chip'; b.textContent = g.label; b.dataset.val = g.id;
    b.addEventListener('click', () => { settings.group = g.id; saveSettings(); syncChips(); refreshSummary(); });
    gg.appendChild(b);
  });

  buildChips('duration-chips', [15, 20, 30, 40].map((v) => ({ label: v + ' min', value: v })), 'durationMin');
  // duration custom handled separately (minutes):
  const dc = $('#duration-chips');
  const dcBtn = document.createElement('button');
  dcBtn.className = 'chip'; dcBtn.textContent = '+ Custom';
  const dcInp = document.createElement('input');
  dcInp.type = 'number'; dcInp.min = 1; dcInp.max = 90; dcInp.placeholder = 'min'; dcInp.style.display = 'none';
  dcInp.addEventListener('change', () => {
    let v = parseInt(dcInp.value, 10); if (isNaN(v)) return;
    settings.durationMin = Math.min(90, Math.max(1, v)); saveSettings(); syncChips(); refreshSummary();
  });
  dcBtn.addEventListener('click', () => { dcInp.style.display = dcInp.style.display === 'none' ? '' : 'none'; if (dcInp.style.display !== 'none') dcInp.focus(); });
  dc.appendChild(dcBtn); dc.appendChild(dcInp);

  buildChips('work-chips', [20, 30, 40, 60].map((v) => ({ label: v + 's', value: v })), 'workSec', { custom: { min: 5, max: 300 }, small: true });
  buildChips('rest-chips', [10, 15, 20, 30, 45, 60].map((v) => ({ label: v + 's', value: v })), 'restSec', { custom: { min: 5, max: 300 }, small: true });

  // mode chips (Interval vs EMOM); extra listener keeps work/rest rows in sync
  buildChips('mode-chips', [{ label: 'Interval', value: 'interval' },  { label: 'EMOM', value: 'emom' }], 'mode', { small: true });
  qsa('#mode-chips .chip').forEach((c) => c.addEventListener('click', () => applyModeUI()));

  // weight chips on settings screen
  const wc = $('#weight-chips');
  [26, 35, 44, 53, 70].forEach((v) => {
    const b = document.createElement('button');
    b.className = 'chip small'; b.textContent = v + ' lb'; b.dataset.val = String(v);
    b.addEventListener('click', () => { settings.weightLb = v; saveSettings(); syncChips(); updateWeightChip(); });
    wc.appendChild(b);
  });
  const wBtn = document.createElement('button');
  wBtn.className = 'chip small'; wBtn.textContent = '+ Custom';
  const wInp = document.createElement('input');
  wInp.type = 'number'; wInp.min = 10; wInp.max = 200; wInp.placeholder = 'lb'; wInp.style.display = 'none';
  wInp.addEventListener('change', () => {
    let v = parseInt(wInp.value, 10); if (isNaN(v)) return;
    settings.weightLb = Math.min(200, Math.max(10, v)); saveSettings(); syncChips(); updateWeightChip();
  });
  wBtn.addEventListener('click', () => { wInp.style.display = wInp.style.display === 'none' ? '' : 'none'; if (wInp.style.display !== 'none') wInp.focus(); });
  wc.appendChild(wBtn); wc.appendChild(wInp);

  $('#btn-start').addEventListener('click', () => startWorkout());
  $('#btn-repeat').addEventListener('click', () => repeatLast());
  $('#btn-finish-repeat').addEventListener('click', () => { if (!W) startWorkout(); }); // settings are already the ones just used
  $('#btn-finish-done').addEventListener('click', () => showScreen('screen-setup'));
  const fsb = $('#btn-finish-share');
  if (fsb) fsb.addEventListener('click', shareCard);
  $('#btn-pause').addEventListener('click', pauseToggle);
  $('#btn-stop').addEventListener('click', () => { if (W && confirm('Stop this workout?')) finishWorkout(false); });
  $('#btn-skip').addEventListener('click', () => skipForward());
  $('#btn-redo').addEventListener('click', () => redoPrevious());
  $('#btn-swap').addEventListener('click', () => swapCurrent());

  // belt-and-braces: flush the live session on every way a page can go away
  window.addEventListener('pagehide', saveWorkout);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveWorkout(); });
  const muteBtn = $('#btn-mute-workout');
  muteBtn.addEventListener('click', () => { settings.sound = !settings.sound; saveSettings(); syncSoundUI(); });
  $('#btn-sound-toggle').addEventListener('click', () => { settings.sound = !settings.sound; saveSettings(); syncSoundUI(); });

  // toggles
  const os = $('#opt-sound'), oh = $('#opt-haptics'), ov = $('#opt-voice');
  os.checked = !!settings.sound; oh.checked = !!settings.haptics;
  if (ov) { ov.checked = settings.voice !== false; ov.addEventListener('change', () => { settings.voice = ov.checked; saveSettings(); if (!ov.checked) stopSpeech(); }); };
  os.addEventListener('change', () => { settings.sound = os.checked; saveSettings(); syncSoundUI(); });
  oh.addEventListener('change', () => { settings.haptics = oh.checked; saveSettings(); });

  $('#btn-clear-history').addEventListener('click', () => {
    if (confirm('Delete all workout history?')) { history = []; saveHistory(); renderHistory(); refreshRepeat(); }
  });
}

function updateWeightChip() {
  const chip = $('#kb-weight-chip');
  if (chip) chip.textContent = settings.weightLb + ' lb';
}
function syncSoundUI() {
  $('#btn-sound-toggle').textContent = settings.sound ? '🔔' : '🔕';
  $('#opt-sound').checked = !!settings.sound;
  const mb = $('#btn-mute-workout');
  if (mb) mb.textContent = settings.sound ? 'Mute' : 'Unmute';
}

function refreshSummary() {
  const pool = poolFor(settings.group).length;
  const gl = (GROUPS.find((g) => g.id === settings.group) || {}).label;
  if (settings.mode === 'emom') {
    const M = Math.max(1, Math.round(settings.durationMin));
    const plan = emomPlan(settings.workSec);
    $('#workout-summary').innerHTML =
      `<b>${M}</b> minutes · one set of <b>${plan.K} moves</b> every minute (~<b>${plan.slice}s</b> each) — the leftover seconds in each minute are your rest`;
  } else {
    const T = settings.durationMin * 60, w = settings.workSec, r = settings.restSec;
    const n = roundCount(T, w, r);
    $('#workout-summary').innerHTML =
      `<b>${n}</b> exercises · <b>${w}s</b> on / <b>${r}s</b> rest · pool of <b>${pool}</b> ${gl} moves` +
      (settings.group === 'full' ? ' — mixes every group so nothing gets skipped' : '') +
      (n > pool ? ' — new random order each session, moves recycle after a full shuffle' : '');
  }
  updateWeightChip();
}

function applyModeUI() {
  // EMOM uses the WORK seconds as "active seconds per minute"; rest is automatic (leftover in each minute)
  const colRest = $('#col-rest');
  if (colRest) {
    const emom = settings.mode === 'emom';
    colRest.classList.toggle('dimmed', emom);
    colRest.querySelectorAll('.chip, input').forEach((el) => el.disabled = emom);
  }
  const wl = $('#work-label');
  if (wl) wl.textContent = settings.mode === 'emom' ? 'Active sec / minute' : 'Work (sec)';
}

// ---------------- history ----------------
function renderHistory() {
  const totalMin = history.reduce((s2, h) => s2 + (h.completed ? h.minutes : Math.round(h.minutes * h.doneCount / Math.max(1, h.total))), 0);
  const completed = history.filter((h) => h.completed).length;
  const streak = currentStreak();
  $('#history-stats').innerHTML = `
    <div class="stat-card"><div class="num">${history.length}</div><div class="lbl">Sessions</div></div>
    <div class="stat-card"><div class="num">${completed}</div><div class="lbl">Completed</div></div>
    <div class="stat-card"><div class="num">${totalMin}m</div><div class="lbl">Total time</div></div>
    <div class="stat-card"><div class="num">🔥${streak}</div><div class="lbl">Streak</div></div>`;
  const ul = $('#history-list');
  if (!history.length) { ul.innerHTML = '<li style="color:var(--muted)">No workouts yet — your completed sessions will show up here.</li>'; return; }
  ul.innerHTML = history.slice(0, 30).map((h) => {
    const d = new Date(h.ts);
    const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' +
      d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return `<li><div class="h-date">${dateStr}</div>
      <div class="h-main">${h.group} — ${h.completed ? h.minutes : Math.round(h.minutes * h.doneCount / Math.max(1, h.total)) + (h.completed ? '' : ' min (stopped)')}</div>
      ${h.workSec}s on / ${h.restSec}s rest · ${h.doneCount}/${h.total} exercises</li>`;
  }).join('');
}

// ---------------- exercise library ----------------
// A browsable reference (Moves tab): filter by muscle group and level, tap a
// card for the big animated side+front figure with its cue. It runs its own
// rAF loop, independent of workouts — the tabbar is hidden mid-workout, so
// the two loops can never run at the same time.
const lib = { group: 'all', level: 0, ex: null, mirror: false, raf: 0, last: 0, staticFor: null, lastId: null };
const GROUP_TAG = { full: 'Full Body', upper: 'Upper', lower: 'Lower', core: 'Core' };
const LEVEL_NAME = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' };

function libPool() {
  return EXERCISES.filter((e) =>
    (lib.group === 'all' || e.groups.includes(lib.group)) &&
    (!lib.level || e.level === lib.level));
}

function stopLibAnim() { if (lib.raf) { cancelAnimationFrame(lib.raf); lib.raf = 0; } }

function startLibAnim() {
  stopLibAnim();
  lib.staticFor = null;
  setAnimatedExercise(lib.ex, lib.mirror ? 'L' : 'R'); // resets anim.t0 — the loop's time base
  const step = (now) => {
    lib.raf = requestAnimationFrame(step);
    const e = lib.ex, el = $('#lib-art');
    if (!e || !el) return;
    if (reducedMotion()) { // accessibility: one static mid-rep frame, no motion
      if (lib.staticFor !== e) {
        lib.staticFor = e;
        const t = anim.t0 + ((e.seg || 850) * 0.5);
        const sf = frameAt(e.poses, t, e);
        const ff = e.posesFront ? frameAt(e.posesFront, t, e) : null;
        paintArt(el, e, sf, ff, lib.mirror, t, frameU(e.poses, t, e));
      }
      return;
    }
    if (now - lib.last < 33) return; // ~30fps cap, same as the workout loop
    lib.last = now;
    const sf = frameAt(e.poses, now, e);
    const ff = e.posesFront ? frameAt(e.posesFront, now, e) : null;
    paintArt(el, e, sf, ff, lib.mirror, now, frameU(e.poses, now, e),
      kbGhosts(e.poses, sf, now, e), ff ? kbGhosts(e.posesFront, ff, now, e) : []);
  };
  lib.raf = requestAnimationFrame(step);
}

function libCardHtml(e) {
  const ff = e.posesFront ? e.posesFront[0] : null;
  const tags = ['L' + e.level + ' ' + (LEVEL_NAME[e.level] || ''), ...e.groups.map((g) => GROUP_TAG[g] || g), ...(e.unilateral ? ['L/R'] : [])];
  return `<button class="lib-card" data-id="${e.id}">` +
    `<div class="lib-art-mini">${renderPair(e.poses[0], ff, e, false, 0, 0)}</div>` +
    `<div class="lib-card-name">${e.name}</div>` +
    `<div class="lib-card-meta">${tags.map((t) => `<span class="lib-tag">${t}</span>`).join('')}</div></button>`;
}

function libListHtml() {
  const chip = (cls, val, label, active) =>
    `<button class="chip small ${cls}${active ? ' active' : ''}" data-val="${val}">${label}</button>`;
  const pool = libPool();
  const levels = [[0, 'All'], [1, '1 · ' + LEVEL_NAME[1]], [2, '2 · ' + LEVEL_NAME[2]], [3, '3 · ' + LEVEL_NAME[3]]];
  return `<div class="section-title">Muscle group</div>
  <div class="chip-row">${[['all', 'All'], ...GROUPS.map((g) => [g.id, GROUP_TAG[g.id] || g.label])]
    .map(([v, l]) => chip('lib-f-group', v, l, lib.group === v)).join('')}</div>
  <div class="section-title">Level</div>
  <div class="chip-row">${levels.map(([v, l]) => chip('lib-f-level', v, l, lib.level === v)).join('')}</div>
  <div class="lib-count">${pool.length} of ${EXERCISES.length} exercises</div>
  <div class="lib-grid">${pool.map(libCardHtml).join('') || '<p class="lib-empty">No exercises match — widen the filters.</p>'}</div>`;
}

function libDetailHtml(e) {
  const tags = [`Level ${e.level} · ${LEVEL_NAME[e.level] || ''}`, ...e.groups.map((g) => GROUP_TAG[g] || g)];
  return `<button class="lib-back" id="lib-back">← All exercises</button>
  <h1 class="ex-name lib-detail-name">${e.name}${e.unilateral ? ' <span class="lib-lr">L / R</span>' : ''}</h1>
  <div class="chip-row lib-detail-tags">${tags.map((t) => `<span class="lib-tag">${t}</span>`).join('')}</div>
  <p class="ex-cue">${e.cue}</p>
  <div id="lib-art" class="lib-art"></div>` +
  (e.unilateral ? `<div class="chip-row lib-side-row">
    <button class="chip small lib-side${lib.mirror ? '' : ' active'}" data-side="R">Right side</button>
    <button class="chip small lib-side${lib.mirror ? ' active' : ''}" data-side="L">Left side</button>
  </div>
  <p class="lib-note">Both sides — in a workout the app deals Left then Right back to back.</p>` : '');
}

function renderLibrary() {
  const body = $('#lib-body');
  if (!body) return;
  stopLibAnim();
  body.innerHTML = lib.ex ? libDetailHtml(lib.ex) : libListHtml();
  if (lib.ex) {
    const back = $('#lib-back');
    if (back) {
      back.addEventListener('click', () => { lib.ex = null; lib.mirror = false; renderLibrary(); focusLibCard(); });
      if (back.focus) back.focus(); // keyboard/AT users land inside the detail view
    }
    qsa('#lib-body .lib-side').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.side === 'L';
      if (m === lib.mirror) return;
      lib.mirror = m;
      setAnimatedExercise(lib.ex, m ? 'L' : 'R'); // restarts the cycle on the chosen side
      qsa('#lib-body .lib-side').forEach((x) => x.classList.toggle('active', (x.dataset.side === 'L') === lib.mirror));
    }));
    startLibAnim();
  } else {
    qsa('#lib-body .lib-f-group').forEach((b) => b.addEventListener('click', () => { lib.group = b.dataset.val; renderLibrary(); }));
    qsa('#lib-body .lib-f-level').forEach((b) => b.addEventListener('click', () => { lib.level = +b.dataset.val; renderLibrary(); }));
    qsa('#lib-body .lib-card').forEach((el) => el.addEventListener('click', () => {
      const e = EXERCISES.find((x) => x.id === el.dataset.id);
      if (!e) return;
      lib.lastId = e.id;
      lib.ex = e; lib.mirror = false; renderLibrary();
    }));
  }
}

function focusLibCard() {
  if (!lib.lastId) return;
  const card = document.querySelector('.lib-card[data-id="' + lib.lastId + '"]');
  if (card && card.focus) card.focus(); // return focus to the card that was opened
}

// Escape closes the detail view — registered once at boot
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || !lib.ex) return;
  const scr = document.getElementById('screen-library');
  if (!scr || !scr.classList.contains || !scr.classList.contains('active')) return;
  lib.ex = null; lib.mirror = false; renderLibrary(); focusLibCard();
});

// ---------------- service worker ----------------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// ---------------- boot ----------------
document.addEventListener('DOMContentLoaded', () => {
  buildSetup();
  syncChips();
  refreshSummary();
  renderHistory();
  refreshRepeat();
  syncSoundUI();
  updateWeightChip();
  applyModeUI();
  maybeOfferResume();
  // The pose-animation chain is armed per-workout (startWorkout/resumeWorkout),
  // not at boot — an always-on rAF kept the main thread waking 60x/second on the
  // setup screen to draw nothing.
  // debug hooks for automated testing
  window.__kb = {
    set: (o) => { Object.assign(settings, o); applyModeUI(); refreshSummary(); },
    start: () => startWorkout(),
    stop: () => W && finishWorkout(false),
    state: () => W ? { idx: W.idx, paused: W.paused } : null,
    skip: () => skipForward(),
    redo: () => redoPrevious(),
    swap: () => swapCurrent(),
    saved: () => loadWorkoutSave(),
    log: []
  };
});
