import fs from 'node:fs';
import vm from 'node:vm'; import { writeFileSync } from 'node:fs';

const data = fs.readFileSync('js/data.js', 'utf8');
const app  = fs.readFileSync('js/app.js', 'utf8');

function slice(src, startMarker, endMarker) {
  const i = src.indexOf(startMarker);
  const j = src.indexOf(endMarker, i);
  if (i < 0 || j < 0) throw new Error('marker not found: ' + startMarker);
  return src.slice(i, j);
}

// exact engine code as shipped, plus a mock clock owner
// arcLimb lives between arrowSvg and lerpPose and is required by lerpPose —
// without it the rigidity checks never actually ran (arcLimb was undefined).
const engine = slice(app, 'function asLimbs', 'function arrowSvg')
             + slice(app, 'function arcLimb', 'const anim = {')
             + 'const anim = { t0: 0 };\n';

const code = data + '\n' + engine + `
;(function() {
  const Dt = 16.7;
  const fail = [];
  const bothViews = (ex) => [];

  for (const ex of EXERCISES) {
    const nf = ex.posesFront ? ex.posesFront.length : null;
    if (nf !== null && nf !== ex.poses.length) {
      console.log('MISMATCH ' + ex.id + ': side ' + ex.poses.length + ' vs front ' + nf);
      fail.push('frame count mismatch ' + ex.id);
    }
    for (const [label, frames] of [['side', ex.poses], ['front', ex.posesFront || null]]) {
      if (!frames) continue;
      const n = frames.length;
      if (n < 2) { console.log('STATIC ' + ex.id + '/' + label); continue; }

      const seg = ex.seg || 850;
      const cyc = (n - 1) * 2 * seg;
      const steps = Math.ceil((2.4 * cyc) / Dt);

      let maxHold = 0, hold = 0, snap = '';
      let maxV = 0, jump = 0, prevV = null, prevK = null, prevPath = null;

      for (let i = 0; i < steps; i++) {
        const f = frameAt(frames, i * Dt, ex);
        const fl = (a) => Array.isArray(a[0]) ? a.flat() : a;
        const s = JSON.stringify([f.kb, f.head, f.spine, fl(f.armsF), fl(f.armsB), fl(f.legsF), fl(f.legsB)]);
        hold = (s === snap) ? hold + 1 : 0;
        snap = s;
        if (hold > maxHold) maxHold = hold;
        if (f.kb && prevK) {
          const v = Math.hypot(f.kb[0] - prevK[0], f.kb[1] - prevK[1]) / Dt;
          if (v > maxV) maxV = v;
          if (prevV !== null && Math.abs(v - prevV) > jump) jump = Math.abs(v - prevV);
          prevV = v;
          prevK = f.kb;
        }
        const u = frameU(frames, i * Dt, ex);
        if (prevPath !== null) {
          const du = Math.abs(u - prevPath);
          if (du > 0.30) { fail.push(ex.id + '/' + label + ' u-jump ' + du.toFixed(2)); console.log('U-JUMP ' + ex.id + '/' + label + ' ' + du.toFixed(3)); }
        }
        prevPath = u;
      }
      if (maxHold >= 3) {
        fail.push('HOLD ' + ex.id + '/' + label + ' ' + maxHold + ' identical samples (~' + (maxHold * Dt).toFixed(0) + 'ms)');
        console.log('HOLD ' + ex.id + '/' + label + ' ' + maxHold + ' identical samples');
      }

      const f0 = frameAt(frames, 0, ex), fC = frameAt(frames, cyc, ex);
      const seam = Math.hypot(fC.kb[0] - f0.kb[0], fC.kb[1] - f0.kb[1]);
      if (seam > 0.01) { fail.push('SEAM ' + ex.id + '/' + label + ' ' + seam.toFixed(2)); console.log('SEAM ' + ex.id + '/' + label + ' ' + seam.toFixed(2)); }
    }
  }

  // Squat to Press: BOTH wrists must be on the bell's handle in every keyframe, both views.
  // The rig puts wrists ON THE HANDLE (GRIP=(0,17,0) in poses.py), which renders ~19px
  // above the ball centre, so a correct grip measures up to ~20px from the centre. A
  // genuinely detached hand (hanging arm is ~38px+, or below the bell) fails. The old
  // 15px-from-centre threshold predated the rig data, when hands sat AT the ball
  // centre — it was flagging correct handle grips as failures.
  const th = EXERCISES.find((e) => e.id === 'thruster');
  console.log('--- Squat to Press hand-on-bell check ---');
  const flat = (a) => (Array.isArray(a[0]) ? a.flat() : a);
  for (const [label, frames] of [['side', th.poses], ['front', th.posesFront]]) {
    frames.forEach((f, i) => {
      const aF = flat(f.armsF), aB = flat(f.armsB);
      const dF = Math.hypot(aF[4] - f.kb[0], aF[5] - f.kb[1]);
      const dB = Math.hypot(aB[4] - f.kb[0], aB[5] - f.kb[1]);
      // The wrist sits on the handle ~16.5 units from the ball centre -- ABOVE it
      // while the bell hangs (rack, hang) and BELOW it once the bell is locked out
      // overhead, because the bell continues the arm line.  So the check is
      // distance-based: on the handle ring, neither detached nor inside the ball.
      const bad = Math.max(dF, dB) > 24 || Math.min(dF, dB) < 6;
      if (bad) fail.push('THRUSTER hand off bell ' + label + ' K' + i);
      console.log('  ' + label + ' K' + i + ': hands->bell ' + dF.toFixed(1) + 'px / ' + dB.toFixed(1) + 'px ' + (bad ? 'OFF BELL' : 'ok'));
    });
  }
  console.log(fail.length ? ('FAILURES: ' + fail.join(' | ')) : 'ALL CHECKS PASSED');
  globalThis.__verifyFail = fail;
})();
`;

import fs2 from 'node:fs';
const sandbox = { console: { log: (...a) => { line += a.join(' ') + '\n'; } } }; let line = '';
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
writeFileSync('verify-report.txt', line);
// The report used to be file-only while the process always exited 0 — a failing
// run read as a pass. Surface failures on stdout and set the exit code.
const vfail = sandbox.__verifyFail || [];
if (vfail.length) {
  console.log('verify-anim: ' + vfail.length + ' FAILURE(S): ' + vfail.join(' | '));
  console.log('  full report: verify-report.txt');
  process.exit(1);
}
console.log('verify-anim: ALL CHECKS PASSED (report: verify-report.txt)');
