// Reads the camera, finds the player's body and turns it into game moves.
// Everything runs on this device. No picture is ever sent anywhere.
import * as THREE from 'three';
import { clamp, lerp } from './engine.js';
import { PunchReader } from './punch.js';

export const input = { steer: 0, crouch: 0, armsUp: false, pace: 0, steps: 0, punches: 0, punch: null, hop: 0, guard: false, hands: null, shift: 0, near: 1, stick: { x: 0, y: 0 }, ptr: null, side: 1, live: null, jump: 0, swing: null, tap: 0, cam: false };
const keys = {}, touch = { steer: 0, crouch: 0, swipeT: 0 };
export const cam = { lock: false, on: false, seen: false, ready: false, legs: false, hint: '' };
let pose, video, busy = false, last = 0, base = null, hold = 0, raw = null, stepSide = 0, stepT = [], jumpAt = 0, swingAt = 0, prevW = {}, punchR = new PunchReader(), hopAt = 0, bob = 0, overAt = { l: 0, r: 0 }, bodyVy = 0, prevY = 0, lastT = 0, seenAt = 0, view;

export async function startCamera(videoEl, viewCanvas) {
  video = videoEl; view = viewCanvas;
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'Unavailable' });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
  video.srcObject = stream; await video.play();
  if (!pose) {
    if (!window.Pose) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'pose/pose.js'; s.onload = ok; s.onerror = () => no(new Error('tracker file missing')); document.head.append(s); });
    pose = new window.Pose({ locateFile: f => new URL('pose/' + f, document.baseURI).href });
    pose.setOptions({ modelComplexity: 0, smoothLandmarks: true, enableSegmentation: false, minDetectionConfidence: .55, minTrackingConfidence: .5 });
    pose.onResults(onPose);
  }
  await pose.send({ image: video });
  cam.on = input.cam = true; recalibrate();
}
export function stopCamera() { video?.srcObject?.getTracks().forEach(t => t.stop()); if (video) video.srcObject = null; cam.on = cam.ready = cam.seen = input.cam = false; input.live = null; raw = null; }
export function recalibrate() { base = null; hold = 0; cam.ready = false; stepT = []; punchR.reset(); input.shift = 0; input.near = 1; }
export function pump(now) { // call every frame; samples about 18 times a second
  if (!cam.on || busy || now - last < 52 || video.readyState < 2) return;
  busy = true; last = now; pose.send({ image: video }).catch(() => { }).finally(() => busy = false);
}

const D = (o, w, a, b, k) => { const A = w[a], B = w[b]; o[k].lerp(new THREE.Vector3(B.x - A.x, A.y - B.y, (A.z - B.z) * .8).normalize(), .55).normalize(); };
export function onPose(r) {
  const now = performance.now() / 1000, L = r.poseLandmarks; draw(L);
  if (!L || Math.min(L[11].visibility, L[12].visibility) < .5) { if (now - seenAt > .7) { cam.seen = false; cam.hint = 'Step into view'; raw = null; } return; }
  seenAt = now; cam.seen = true;
  const dt = clamp(now - lastT, .02, .3); lastT = now;
  const asp = (r.image?.width || 640) / (r.image?.height || 480), P = i => ({ x: L[i].x * asp, y: L[i].y, v: L[i].visibility }), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const ls = P(11), rs = P(12), sh = mid(ls, rs), lh = P(23), rh = P(24), hipsOK = Math.min(lh.v, rh.v) > .5 && Math.max(lh.y, rh.y) < 1.02, hp = mid(lh, rh), lk = P(25), rk = P(26);
  cam.legs = Math.min(lk.v, rk.v) > .5 && Math.max(lk.y, rk.y) < 1;
  const T = Math.max(hipsOK ? Math.hypot(sh.x - hp.x, sh.y - hp.y) : 0, Math.abs(ls.x - rs.x) * 1.25);
  // stand still for a moment: that becomes "neutral"
  if (!base) { base = { x: sh.x, y: sh.y, T, hy: hp.y }; hold = 0; }
  if (!cam.ready) {
    if (Math.hypot(sh.x - base.x, sh.y - base.y) > .06 * base.T + .01) { base = { x: sh.x, y: sh.y, T, hy: hp.y }; hold = 0; } else hold += dt;
    cam.hint = T > .5 ? 'Step back a little' : !hipsOK ? 'Step back so I can see your hips' : 'Good. Stand still...'; cam.hold = clamp(hold / 1.1);
    if (hold > 1.1 && T <= .62) cam.ready = true;
  }
  // lean and side-step (image left is the player's right)
  const lean = hipsOK ? Math.atan2(hp.x - sh.x, Math.max(.02, hp.y - sh.y)) : Math.atan2(rs.y - ls.y, Math.max(.02, ls.x - rs.x)), shift = (base.x - sh.x) / base.T;
  const st = clamp(lean / .26 + shift * .7, -1, 1);
  const dy = (sh.y - base.y) / base.T, hdy = hipsOK ? (hp.y - base.hy) / base.T : dy;
  bodyVy = lerp(bodyVy, (sh.y - prevY) / base.T / dt, .7); prevY = sh.y;
  const cr = clamp((Math.min(dy, hipsOK ? hdy + .25 : dy) - .12) / .42);
  if (cam.ready && Math.abs(dy) < .1) { base.y = lerp(base.y, sh.y, .02); base.hy = lerp(base.hy, hp.y, .02); if (!cam.lock) { base.x = lerp(base.x, sh.x, .004); base.T = lerp(base.T, T, .004); } }
  input.shift = lerp(input.shift, shift, .5); input.near = lerp(input.near, clamp(T / base.T, .6, 1.8), .25);
  if (cam.ready && dy < -.055 && bodyVy < -.18 && now - hopAt > .3) { hopAt = now; input.hop = now; }
  if (cam.ready && dy < -.13 && hdy < -.07 && bodyVy < -.25 && now - jumpAt > .7) { jumpAt = now; input.jump = now; }
  // arms
  if (cam.ready) { const p = punchR.update(L, asp, base.T, now); if (p) { input.punch = { ...p, t: now }; input.punches++; } }
  input.hands = { l: { x: (sh.x - P(15).x) / base.T, y: (sh.y - P(15).y) / base.T, v: P(15).v }, r: { x: (sh.x - P(16).x) / base.T, y: (sh.y - P(16).y) / base.T, v: P(16).v } };
  input.guard = ['l', 'r'].every(s => { const h = input.hands[s]; return h.y > -.4 && h.y < .75 && Math.abs(h.x) < .55; });
  const nose = P(0), W = { l: P(15), r: P(16) }; raw = { steer: Math.abs(st) < .12 ? 0 : st, crouch: cr, armsUp: W.l.y < nose.y - .08 * T && W.r.y < nose.y - .08 * T && Math.min(W.l.v, W.r.v) > .35 };
  for (const s of ['l', 'r']) {
    const w = W[s], q = prevW[s]; if (w.v < .3) { prevW[s] = null; continue; } if (w.y < nose.y - .1 * base.T) overAt[s] = now;
    if (q) { const vx = ((w.x - q.x) - (sh.x - q.sx)) / base.T / dt, vy = (w.y - q.y) / base.T / dt, sp = Math.hypot(vx, vy); if (sp > 4.6 && now - swingAt > .5 && cam.ready) { swingAt = now; input.swing = { t: now, over: now - overAt[s] < .35 && vy > 1.5, dir: -Math.sign(vx), power: clamp((sp - 3) / 9), cam: true }; } }
    prevW[s] = { x: w.x, y: w.y, sx: sh.x };
  }
  // running on the spot: knees if visible, otherwise the bounce of the shoulders
  const before = stepSide;
  if (cam.legs) { const la = P(27), ra = P(28), k = (rk.y - lk.y + (Math.min(la.v, ra.v) > .5 ? (ra.y - la.y) * .6 : 0)) / base.T; if (k > .08) stepSide = 1; else if (k < -.08) stepSide = -1; }
  else { bob = lerp(bob, sh.y, .3); const b = (sh.y - bob) / base.T; if (b > .018) stepSide = 1; else if (b < -.018) stepSide = -1; }
  if (stepSide !== before && before && cam.ready) { stepT.push(now); input.steps++; }
  // copy the arms and torso on to the character
  const w = r.poseWorldLandmarks; if (w) {
    const o = input.live ||= { lua: new THREE.Vector3(1, -1, 0), lfa: new THREE.Vector3(0, -1, 0), rua: new THREE.Vector3(-1, -1, 0), rfa: new THREE.Vector3(0, -1, 0), chest: new THREE.Quaternion(), vis: {} };
    D(o, w, 11, 13, 'lua'); D(o, w, 13, 15, 'lfa'); D(o, w, 12, 14, 'rua'); D(o, w, 14, 16, 'rfa');
    o.vis = { lua: L[13].visibility, lfa: L[15].visibility, rua: L[14].visibility, rfa: L[16].visibility };
    if (hipsOK) { const u = new THREE.Vector3((w[11].x + w[12].x - w[23].x - w[24].x) / 2, (w[23].y + w[24].y - w[11].y - w[12].y) / 2, -(w[11].z + w[12].z - w[23].z - w[24].z) * .2).normalize(); o.chest.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u), .5); }
  }
}
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function draw(L) {
  if (!view || !video?.videoWidth) return; const g = view.getContext('2d'), w = view.width = video.videoWidth / 2, h = view.height = video.videoHeight / 2; g.clearRect(0, 0, w, h); if (!L) return;
  g.lineWidth = w / 60; g.lineCap = 'round'; g.strokeStyle = '#ffd21f'; for (const [a, b] of BONES) if (L[a].visibility > .4 && L[b].visibility > .4) { g.beginPath(); g.moveTo(L[a].x * w, L[a].y * h); g.lineTo(L[b].x * w, L[b].y * h); g.stroke(); }
}

// ---------- keyboard and touch ----------
const now = () => performance.now() / 1000;
const tapStep = () => { if (!input.cam) { stepT.push(now()); input.steps++; } };
const hitWith = (hand, type) => { input.punch = { hand, type, power: .7, t: now() }; input.punches++; };
addEventListener('keydown', e => {
  if (e.repeat) return; const k = e.code; keys[k] = 1; if (!document.body.dataset.play) return;
  if (k === 'ArrowUp' || k === 'KeyW') input.jump = input.hop = now();
  if (k === 'KeyF' || k === 'KeyJ') { input.side = k === 'KeyF' ? -1 : 1; hitWith(k === 'KeyF' ? 'l' : 'r', keys.ShiftLeft ? 'upper' : 'jab'); }
  if (k === 'KeyG' || k === 'KeyH') hitWith(k === 'KeyG' ? 'l' : 'r', 'hook');
  if (k === 'Space') { input.tap = now(); tapStep(); input.swing = { t: now(), over: true, dir: 0, power: .7 }; }
  if (/Arrow|Space/.test(k)) e.preventDefault();
});
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
export function bindTouch(el) {
  let s = null; const pos = e => ({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2, t: now() });
  el.addEventListener('pointerdown', e => { s = { id: e.pointerId, x: e.clientX, y: e.clientY, t: now(), done: false }; input.ptr = pos(e); el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; input.ptr = pos(e); if (Math.abs(dx) > 14) touch.steer = clamp(dx / 80, -1, 1); if (Math.hypot(dx, dy) > 14) input.stick = { x: clamp(dx / 70, -1, 1), y: clamp(-dy / 70, -1, 1) };
    if (!s.done && Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx)) { s.done = true; if (dy < 0) { input.jump = input.hop = now(); hitWith(input.side < 0 ? 'l' : 'r', 'upper'); } else touch.swipeT = now(); }
  });
  const end = e => { if (!s || e.pointerId !== s.id) return; const dx = e.clientX - s.x; if (!s.done && now() - s.t < .35 && e.type === 'pointerup') { input.side = e.clientX < innerWidth / 2 ? -1 : 1; if (Math.abs(dx) < 20) { input.tap = now(); tapStep(); hitWith(input.side < 0 ? 'l' : 'r', 'jab'); } input.swing = { t: now(), over: true, dir: Math.abs(dx) > 20 ? Math.sign(dx) : 0, power: .7 }; } s = null; input.ptr = null; input.stick = { x: 0, y: 0 }; setTimeout(() => { if (!s) touch.steer = 0; }, 120); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
export function readInput(dt) {
  const t = now(), k = 1 - Math.exp(-14 * dt), ks = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), manual = ks || touch.steer, kc = keys.ArrowDown || keys.KeyS || t - touch.swipeT < .75 ? 1 : 0;
  input.steer = lerp(input.steer, manual || raw?.steer || 0, k); input.crouch = lerp(input.crouch, Math.max(kc, raw?.crouch || 0), k); input.armsUp = !!(raw?.armsUp || keys.ShiftLeft);
  stepT = stepT.filter(s => t - s < 2); input.pace = lerp(input.pace, clamp(stepT.length / 2 / 2.4, 0, 1.3), 1 - Math.exp(-3 * dt)); return input;
}
export const move = () => ({ x: ((keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0)) || input.stick.x, y: ((keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0)) || input.stick.y });
export const fresh = (k, age = .25) => { const v = input[k], t = v?.t ?? v; if (t && now() - t < age) { input[k] = v.t ? null : 0; return v; } if (t) input[k] = v.t ? null : 0; return null; };
