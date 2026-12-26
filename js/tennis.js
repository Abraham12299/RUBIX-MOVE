// Game 2: tennis. Swing in time: forehand, backhand, volley at the net, smash on the high ball.
import * as THREE from 'three';
import * as E from './engine.js';
import { fresh, move } from './tracker.js';
const { V, clamp, lerp, damp, rand, pick, mat, mesh, euler } = E;
const G = 9.81, W = 4.115, L = 11.885, BR = .036;

// Racket arm for each stroke, right-handed: [upper arm, forearm, racket, body turn]
const K = {
  ready: [V(-.35, -.75, .55), V(.45, .15, .85), V(.55, .75, .35), 0],
  forehand: [[V(-.75, -.4, -.5), V(-.5, .1, -.85), V(-.2, .6, -.75), -.85], [V(-.65, -.5, .6), V(-.6, -.05, .8), V(-.9, .1, .35), .1], [V(.35, .1, .93), V(.75, .55, -.1), V(.3, .4, -.85), .75]],
  backhand: [[V(.35, -.6, .7), V(.95, -.05, -.25), V(.3, .5, -.8), .95], [V(.1, -.5, .85), V(.25, -.05, .97), V(.95, .1, .3), .2], [V(-.6, .1, .8), V(-.55, .75, .3), V(-.3, .7, -.6), -.5]],
  volley: [[V(-.6, -.35, .6), V(-.35, .6, .5), V(-.2, .95, -.1), -.35], [V(-.4, -.3, .85), V(-.25, .2, .95), V(-.35, .85, .4), 0], [V(-.2, -.4, .9), V(.05, -.1, 1), V(.1, .6, .8), .2]],
  smash: [[V(-.8, .4, -.4), V(-.15, .75, -.6), V(.2, -.5, -.8), -.7], [V(-.25, .95, .15), V(-.1, .98, .15), V(-.05, .95, .3), .15], [V(.1, -.2, .95), V(.45, -.75, .45), V(.5, -.8, -.1), .6]]
};
for (const k in K) for (const a of k === 'ready' ? [K[k]] : K[k]) for (let i = 0; i < 3; i++) a[i].normalize();

export function tennisGame({ hud, end, option = 0, cam: useCam }) {
  const scene = new THREE.Scene(), sunDir = V(.5, .72, .38);
  scene.fog = new THREE.Fog('#cfe3f2', 70, 260);
  E.makeSky(scene, { top: '#2f7fd0', mid: '#86c0ec', low: '#e3f0f7', sunDir, sunColor: '#fff3d8', clouds: .8 }); scene.environmentIntensity = .5;
  const sun = E.makeSun(scene, sunDir, '#fff0d8', 2.7, 19);

  // ---- court ----
  const paint = E.canvasTex(2048, 2048, (g, w, h) => {
    const S = w / 40, X = x => w / 2 + x * S, Y = z => h / 2 + z * S; g.fillStyle = '#2d7a5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2563a8'; g.fillRect(X(-5.485), Y(-L), 10.97 * S, 2 * L * S);
    for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(rand(w), rand(h), rand(1, 3), rand(1, 3)); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,255,255,.03)'; g.beginPath(); g.ellipse(X(rand(-4, 4)), Y((Math.random() < .5 ? 1 : -1) * rand(9, 13)), rand(20, 70), rand(8, 26), 0, 0, 7); g.fill(); }
    g.fillStyle = '#f7fafc'; const b = .06, R = (x, z, a, c) => g.fillRect(X(x), Y(z), a * S, c * S);
    for (const s of [-1, 1]) { R(s * 5.485 - b / 2, -L, b, 2 * L); R(s * W - b / 2, -L, b, 2 * L); R(-W, s * 6.4 - b / 2, 2 * W, b); R(-5.485, s * L - .05, 10.97, .1); R(-b / 2, s > 0 ? L - .2 : -L, b, .2); } R(-b / 2, -6.4, b, 12.8);
  });
  const ground = mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: paint, roughness: .82, normalMap: E.bumpTex(128, 30, 2, [40, 40], 2), normalScale: new THREE.Vector2(.35, .35) })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const out = mesh(new THREE.PlaneGeometry(300, 300), mat('#5c8f55', 1), 0, -.03, 0); out.rotation.x = -Math.PI / 2; scene.add(out);
  const steel = mat('#20262e', .35, { metalness: .7 }), white = mat('#f4f6f8', .5);
  const netT = E.canvasTex(128, 128, (g, w) => { g.strokeStyle = 'rgba(18,22,28,.95)'; g.lineWidth = 9; g.strokeRect(0, 0, w, w); }, { repeat: [150, 12] });
  const dip = x => 1.07 - .155 * (1 - Math.min(1, Math.abs(x) / 6.4) ** 1.4), bend = (g, y0) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, y0(p.getX(i), p.getY(i))); g.computeVertexNormals(); return g; };
  const net = mesh(bend(new THREE.PlaneGeometry(12.8, 1, 60, 1), (x, y) => (y + .5) * dip(x)), new THREE.MeshStandardMaterial({ map: netT, transparent: true, alphaTest: .25, side: THREE.DoubleSide, roughness: .9 })); scene.add(net);
  scene.add(mesh(bend(new THREE.BoxGeometry(12.8, .07, .035, 60, 1, 1), (x, y) => dip(x) + y - .02), white), mesh(new THREE.BoxGeometry(.05, .92, .02), white, 0, .46, .01)); for (const x of [-6.4, 6.4]) { const p = mesh(new THREE.CylinderGeometry(.045, .045, 1.12, 24), steel, x, .56, 0); scene.add(p, mesh(new THREE.SphereGeometry(.055, 24, 16), white, x, 1.13, 0)); }

  // ---- stands, crowd, boards, lights ----
  const wall = E.canvasTex(2048, 128, (g, w, h) => { g.fillStyle = '#16324f'; g.fillRect(0, 0, w, h); g.font = 'italic 900 78px Arial'; g.textBaseline = 'middle'; ['RUBIX', 'ACCRA', 'RUBIX MOVE', 'PLAY'].forEach((t, i) => { g.fillStyle = i % 2 ? '#ffd21f' : '#fff'; g.fillText(t, 60 + i * 512, h / 2 + 4); }); });
  const seatM = mat('#3a78b5', .6), conc = mat('#c5ccd2', .9), boards = new THREE.MeshStandardMaterial({ map: wall, roughness: .55 });
  const bodyG = new THREE.CapsuleGeometry(.2, .34, 6, 14), headG = new THREE.SphereGeometry(.125, 20, 14), crowd = [], tones = ['#5a3825', '#7a4d32', '#3f271a', '#8d5c3e', '#c89272'], shirts = ['#f4482b', '#ffd21f', '#ffffff', '#14b8b0', '#2b6cd4', '#2d9d5c', '#e9518e', '#22262d', '#f2f2f2'];
  const side = (px, pz, ry, len, rows) => { const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = ry; const b = mesh(new THREE.BoxGeometry(len, 1.15, .18), boards.clone(), 0, .575, 0); b.material.map = wall.clone(); b.material.map.wrapS = THREE.RepeatWrapping; b.material.map.repeat.set(Math.max(1, Math.round(len / 18)), 1); g.add(b);
    for (let r = 0; r < rows; r++) { g.add(mesh(new THREE.BoxGeometry(len, .5, 1.02), conc, 0, .85 + r * .5, -1.1 - r)); g.add(mesh(new THREE.BoxGeometry(len, .08, .42), seatM, 0, 1.3 + r * .5, -1.2 - r)); } scene.add(g); g.updateMatrixWorld(true);
    for (let r = 0; r < rows; r++) for (let x = -len / 2 + .4; x < len / 2 - .3; x += .62) if (Math.random() < .8) crowd.push(V(x + rand(-.08, .08), 1.63 + r * .5, -1.15 - r).applyMatrix4(g.matrixWorld)); };
  side(0, -19.2, 0, 30, 9); side(-14.5, -1, Math.PI / 2, 32, 7); side(14.5, -1, -Math.PI / 2, 32, 7);
  const cb = new THREE.InstancedMesh(bodyG, mat('#fff', .85), crowd.length), ch = new THREE.InstancedMesh(headG, mat('#fff', .7), crowd.length), hair = new THREE.InstancedMesh(new THREE.SphereGeometry(.135, 18, 12, 0, 6.3, 0, 1.65), mat('#fff', .95), crowd.length), dm = new THREE.Object3D(), C = new THREE.Color();
  crowd.forEach((p, i) => { p.ph = rand(6); cb.setColorAt(i, C.set(pick(shirts))); ch.setColorAt(i, C.set(pick(tones))); hair.setColorAt(i, C.set(pick(['#15110f', '#15110f', '#2a1c14', '#ffd21f', '#ffffff']))); }); for (const m of [cb, ch, hair]) { m.frustumCulled = false; scene.add(m); }
  let cheer = 0, crowdT = 0; const drawCrowd = t => { crowd.forEach((p, i) => { const j = Math.max(0, Math.sin(t * 9 + p.ph)) * .22 * cheer; dm.scale.setScalar(1); dm.rotation.set(0, 0, Math.sin(t + p.ph) * .04); dm.position.set(p.x, p.y + j, p.z); dm.updateMatrix(); cb.setMatrixAt(i, dm.matrix); dm.position.y += .5; dm.updateMatrix(); ch.setMatrixAt(i, dm.matrix); dm.position.y += .02; dm.updateMatrix(); hair.setMatrixAt(i, dm.matrix); }); for (const m of [cb, ch, hair]) m.instanceMatrix.needsUpdate = true; }; drawCrowd(0);
  const roof = mat('#eef2f5', .5); { const g = new THREE.PlaneGeometry(34, 7, 40, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getY(i) + 3.5) / 7 * 1.6) * 1.2); g.computeVertexNormals(); const r = mesh(g, new THREE.MeshStandardMaterial({ color: '#f3f6f8', roughness: .5, side: THREE.DoubleSide }), 0, 9.6, -27); r.rotation.x = -Math.PI / 2 + .1; scene.add(r); for (let x = -15; x <= 15; x += 7.5) scene.add(mesh(new THREE.CylinderGeometry(.12, .12, 10, 20), steel, x, 5, -29)); }
  const lampM = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff6df', emissiveIntensity: 1.6 }); for (const [x, z] of [[-23, -22], [23, -22], [-23, 12], [23, 12]]) { scene.add(mesh(new THREE.CylinderGeometry(.16, .26, 17, 24), steel, x, 8.5, z)); const h = new THREE.Group(); h.position.set(x, 17, z); h.lookAt(0, 0, 0); h.add(mesh(new THREE.BoxGeometry(3.4, 1.7, .2), steel)); for (let i = 0; i < 8; i++) h.add(mesh(new THREE.SphereGeometry(.3, 20, 12), lampM, (i % 4 - 1.5) * .8, i < 4 ? .4 : -.4, .1, false)); scene.add(h); }
  const palms = E.palms(scene, Array.from({ length: 16 }, (_, i) => [lerp(-44, 44, i / 15) + rand(-2, 2), 0, -38 - rand(9)]));

  // ---- players, rackets, ball ----
  const stringT = E.canvasTex(256, 256, (g, w) => { g.strokeStyle = '#fbfbf2'; g.lineWidth = 3.4; for (let i = 0; i <= 18; i++) { const p = i / 18 * w; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, w); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); } });
  function racket(color) { const g = new THREE.Group(), f = mesh(new THREE.TorusGeometry(.125, .0125, 14, 56), new THREE.MeshPhysicalMaterial({ color, roughness: .25, clearcoat: 1 }), 0, .5, 0); f.scale.set(1, 1.28, 1.2); const s = mesh(new THREE.CircleGeometry(.122, 48), new THREE.MeshStandardMaterial({ map: stringT, transparent: true, alphaTest: .3, side: THREE.DoubleSide }), 0, .5, 0); s.scale.y = 1.28; g.add(f, s, mesh(new THREE.CylinderGeometry(.0165, .018, .2, 20), mat('#1b1e23', .9), 0, .04, 0)); for (const k of [-1, 1]) { const t = mesh(new THREE.CylinderGeometry(.009, .011, .24, 14), f.material, k * .035, .245, 0); t.rotation.z = -k * .28; g.add(t); } scene.add(g); return g; }
  function player(rig, color, face) { scene.add(rig.root); rig.root.rotation.y = face; rig.grip(['Right'], 1.1); rig.grip(['Left'], .4); return { rig, r: racket(color), p: V(), v: V(), phase: 0, pose: E.newPose(), run: E.newPose(), st: null, stT: 9, face, rk: K.ready[2].clone(), yaw: 0, cr: .25 }; }
  const me = player(E.hero(), '#ff5a36', Math.PI), foe = player(E.bot(), '#ffd21f', 0); me.p.set(0, 0, L + .6); foe.p.set(0, 0, -L - .5);
  const ball = mesh(new THREE.SphereGeometry(BR * 1.55, 32, 24), new THREE.MeshStandardMaterial({ color: '#dcf23a', roughness: .85, emissive: '#7f8f10', emissiveIntensity: .45 })); scene.add(ball);
  const TR = 22, trail = new THREE.InstancedMesh(new THREE.SphereGeometry(BR * 1.3, 12, 8), new THREE.MeshBasicMaterial({ color: '#f2ff8a', transparent: true, opacity: .28, depthWrite: false }), TR); trail.frustumCulled = false; scene.add(trail); const hist = Array.from({ length: TR }, () => V(0, -9, 0));
  const ringM = new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, opacity: .95, depthTest: false }), ring = new THREE.Mesh(new THREE.TorusGeometry(1, .035, 12, 72), ringM), core = new THREE.Mesh(new THREE.TorusGeometry(.3, .018, 12, 60), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthTest: false })); ring.renderOrder = core.renderOrder = 9; scene.add(ring, core);
  const spot = new THREE.Mesh(new THREE.RingGeometry(.5, .72, 56), new THREE.MeshBasicMaterial({ color: '#ffd21f', transparent: true, opacity: .85, depthWrite: false })); spot.rotation.x = -Math.PI / 2; scene.add(spot); const dust = E.particles(scene, 90, .12, '#ffffff', .6);

  // ---- ball flight ----
  const S = { me: 0, foe: 0, state: 'wait', T: 1.2, server: 0, b: { p: V(0, 1, 9), v: V(), bounces: 0 }, inc: null, plan: null, rally: 0, bestRally: 0, winners: 0, last: '', t: 0, hits: { forehand: 0, backhand: 0, volley: 0, smash: 0 } };
  const aim = (p, tx, tz, T, clear = 1.2) => { const v = V(); for (let k = 0; k < 40; k++) { v.set((tx - p.x) / T, (BR - p.y) / T + G * T / 2, (tz - p.z) / T); const t0 = -p.z / v.z; if (t0 <= 0 || t0 >= T || p.y + v.y * t0 - G * t0 * t0 / 2 > clear) break; T += .04; } return { v, T }; };
  const at = (p, v, t) => V(p.x + v.x * t, p.y + v.y * t - G * t * t / 2, p.z + v.z * t), bounceV = v => V(v.x * .62, Math.abs(v.y) * .74, v.z * .62), LV = [{ reach: .62, pace: 1.18, win: .36, wide: 1.9 }, { reach: .8, pace: 1, win: .3, wide: 2.8 }, { reach: 1.02, pace: .87, win: .22, wide: 3.6 }][option];
  const shoot = (p, v) => { S.b.p.copy(p); S.b.v.copy(v); S.b.bounces = 0; };
  // The other player sends a ball: work out where and when you will meet it.
  function foeHit(serve) {
    const p = S.b.p.clone(), k = serve ? 'ground' : S.last === 'volley' && Math.random() < .55 ? 'lob' : S.rally < 1 ? 'ground' : pick(['ground', 'ground', 'ground', 'short', 'lob']); let tx, tz, T, inc = { kind: k };
    if (k === 'ground') { tx = rand(-1, 1) * LV.wide; tz = serve ? rand(5, 6) : rand(7, 9.4); T = rand(1.45, 1.7) * LV.pace; } else if (k === 'short') { tx = rand(-2, 2); tz = 8.5; T = 1.8 * LV.pace; } else { tx = rand(-1.5, 1.5); tz = 8; T = 2.7; }
    const f = aim(p, tx, tz, T, k === 'short' ? 1.5 : 1.25); shoot(p, f.v); E.sound.hit(.7);
    if (k === 'ground') { const w = bounceV(at(V(), f.v, 0).set(f.v.x, f.v.y - G * f.T, f.v.z)), d = clamp(w.y / G * 1.1, .3, .44); inc.t = f.T + d; inc.c = V(tx + w.x * d, BR + w.y * d - G * d * d / 2, tz + w.z * d); }
    else if (k === 'short') { let t = f.T * .72; inc.t = t; inc.c = at(p, f.v, t); } // meet it before it bounces
    else { let t = f.T; while (t > 0 && at(p, f.v, t).y < 2.05) t -= .01; inc.t = t; inc.c = at(p, f.v, t); }
    inc.c.y = clamp(inc.c.y, .45, 2.2); inc.stroke = k === 'short' ? 'volley' : k === 'lob' ? 'smash' : inc.c.x < me.p.x - .25 ? 'backhand' : 'forehand'; const s = inc.stroke === 'backhand' ? -1 : 1, off = { forehand: .72, backhand: -.6, volley: .5, smash: .16 }[inc.stroke];
    inc.at = V(inc.c.x - off, 0, inc.c.z + (k === 'lob' ? .25 : .5)); S.inc = inc; S.plan = null; S.t0 = 0; spot.position.set(inc.at.x, .02, inc.at.z); hud.cue({ forehand: 'FOREHAND', backhand: 'BACKHAND', volley: 'VOLLEY', smash: 'SMASH' }[inc.stroke], inc.stroke === 'smash' ? (useCam ? 'Hand up, then swing down' : 'Tap when it drops') : '', Math.min(1.3, inc.t - .3));
  }
  function myHit(q, inp, sw) {
    const st = S.inc.stroke, p = S.b.p.clone(), power = sw.power ?? .6; let good = st === 'smash' ? (sw.over ? 1 : .6) : 1; const Q = q * good; S.hits[st]++; S.rally++; S.last = st; S.bestRally = Math.max(S.bestRally, S.rally); E.sound.hit(1.1);
    const a = clamp((useCam ? inp.steer : move().x || inp.steer) * 1.2 + (Math.abs(inp.steer) < .15 ? (sw.dir || 0) * (useCam ? .35 : .9) + rand(-.45, .45) : 0), -1, 1); let tx = a * 3.5, tz = -lerp(6, 10.3, Math.random()), T = { forehand: 1.22, backhand: 1.27, volley: .85, smash: .6 }[st] * lerp(1.15, .92, power); if (st === 'volley') tz = -rand(4.5, 8.5); if (st === 'smash') tz = -rand(6, 9);
    if (sw.serve) { tz = -rand(4.8, 6); tx = clamp(tx, -3, 3); T = .95; }
    if (!sw.serve && Q < .2 && Math.random() < .5) { tx *= 1.5; tz = -13.4; S.miss = 'Long'; } else S.miss = null;
    const f = aim(p, tx, tz, T, st === 'smash' ? 1.05 : 1.15); shoot(p, f.v); const w = bounceV(V(f.v.x, f.v.y - G * f.T, f.v.z)), d = clamp(w.y / G * 1.1, .28, .44), c = V(tx + w.x * d, BR + w.y * d - G * d * d / 2, tz + w.z * d), run = Math.abs(c.x - foe.p.x);
    const chance = LV.reach + .3 - run * .075 - { forehand: .06, backhand: .06, volley: .24, smash: .52 }[st] * Q - Q * .12 - S.rally * .012; S.plan = { t: f.T + d, c, get: S.miss ? 0 : Math.random() < chance, stroke: c.x > foe.p.x ? 'backhand' : 'forehand' }; S.inc = null; S.t0 = 0; spot.position.y = -1;
    hud.cue(Q > .8 ? 'PERFECT' : Q > .45 ? 'GOOD' : sw.early ? 'EARLY' : 'LATE', st[0].toUpperCase() + st.slice(1), .7); cheer = Math.max(cheer, Q * .5);
  }
  function point(mine, why) {
    if (S.state !== 'rally') return; mine ? S.me++ : S.foe++; if (mine) { cheer = 1; E.sound.crowd(.45); if (S.last === 'smash') E.shake(.5); E.sound.good(); if (S.last === 'smash' || S.last === 'volley') S.winners++; } else { E.sound.tone(330, .25, 'triangle', .25, 220); } S.state = 'wait'; S.T = 2; S.inc = S.plan = null; S.rally = 0; S.server ^= (S.me + S.foe) % 2; spot.position.y = -1; hud.cue(mine ? 'YOUR POINT' : why || 'THEIR POINT', S.me + ' - ' + S.foe, 1.7);
    if (Math.max(S.me, S.foe) >= 7 && Math.abs(S.me - S.foe) >= 2) { S.state = 'over'; S.T = 2.6; }
  }
  // ---- moving and swinging a player ----
  const tmp = V(), mv = V(), yv = V(0, 1, 0), zq = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  function drive(P, target, dt, speed, live) {
    mv.copy(target).sub(P.p).setY(0); const D = mv.length(), v = Math.min(speed, D * 5.5); if (D > .01) mv.multiplyScalar(v / D); P.v.lerp(mv, 1 - Math.exp(-9 * dt)); P.p.addScaledVector(P.v, dt); const sp = P.v.length(); P.phase += dt * (1.05 + sp * .13) * (sp > .3 ? 1 : 0); P.stT += dt;
    const lv = tmp.copy(P.v).applyAxisAngle(yv, -P.face), m = clamp(sp / 2.4), pose = P.pose, base = K.ready, turn = m * clamp(Math.atan2(lv.x, Math.max(.3, Math.abs(lv.z))) * (lv.z < -.5 ? -1 : 1), -1.1, 1.1);
    E.copyPose(P.neutral ||= E.newPose(), pose); P.cr = damp(P.cr, P.st === 'smash' && P.stT < .5 ? 0 : .32, 8, dt); const hop = Math.abs(Math.sin(S.t * 7)) * .02 * (1 - m); pose.off.set(0, -.1 - P.cr * .3 + hop, -.04); pose.hips.copy(euler(.12, 0, 0)); pose.chest.copy(euler(.2 + P.cr * .3, 0, 0)); pose.head.copy(euler(.02, 0, 0));
    P.rig.leg(pose, 'l', V(.27, P.rig.ankle + hop, .02), V(.35, 0, 1)); P.rig.leg(pose, 'r', V(-.27, P.rig.ankle + hop, .02), V(-.35, 0, 1)); pose.lft.set(.25, -.5, .85).normalize(); pose.rft.set(-.25, -.5, .85).normalize();
    if (m > .02) { E.clipPose('run', lv.z < -.8 ? -P.phase * 1.3 : P.phase * 1.3, P.run); if (turn) { const q = euler(0, turn, 0); for (const k of ['lth', 'lsh', 'lft', 'rth', 'rsh', 'rft']) P.run[k].applyQuaternion(q); P.run.hips.premultiply(euler(0, turn * .8, 0)); P.run.chest.premultiply(euler(0, turn * .3, 0)); P.run.head.copy(euler(0, 0, 0)); } E.mixPose(pose, P.run, m); }
    // arms: ready, or through the stroke
    pose.lua.lerp(V(.35, -.75, .55), .8).normalize(); pose.lfa.lerp(V(-.45, .2, .85), .8).normalize(); let ua = base[0], fa = base[1], rk = base[2], yaw = 0, A = .9; const k = K[P.st];
    if (k && P.stT < 1) { const t = Math.max(0, P.stT), f = (a, b, u) => { u = E.smooth(u); ua = a[0].clone().lerp(b[0], u); fa = a[1].clone().lerp(b[1], u); rk = a[2].clone().lerp(b[2], u); yaw = lerp(a[3], b[3], u); }; if (t < P.hitAt) f(k[0], k[1], (t / P.hitAt) ** 1.6); else if (t < P.hitAt + .22) f(k[1], k[2], (t - P.hitAt) / .22); else f(k[2], base, (t - P.hitAt - .22) / .45); A = 1; }
    else if (P.prep && k !== undefined || P.prep) { const b = K[P.prep][0], u = P.prepA = Math.min(1, (P.prepA || 0) + dt * 4); ua = base[0].clone().lerp(b[0], u); fa = base[1].clone().lerp(b[1], u); rk = base[2].clone().lerp(b[2], u); yaw = b[3] * u; }
    P.yaw = damp(P.yaw, yaw, 22, dt); pose.rua.lerp(ua, A).normalize(); pose.rfa.lerp(fa, A).normalize(); pose.chest.premultiply(euler(0, P.yaw, 0)); pose.hips.premultiply(euler(0, P.yaw * .35, 0)); if (P.prep === 'smash' || P.st === 'smash' && P.stT < .15) { pose.lua.set(.3, .9, .3).normalize(); pose.lfa.set(0, .98, .2).normalize(); pose.head.premultiply(euler(-.5, 0, 0)); }
    if (live && !(P.stT < .6) && !P.prep) { const c = pose.chest.clone(); E.mimic(pose, live, .8, .6); }
    if (P.st === 'smash' && P.stT < .45) pose.off.y += Math.sin(P.stT / .45 * Math.PI) * .3;
    P.rig.root.position.copy(P.p); P.rig.apply(pose); P.rig.root.updateMatrixWorld(true);
    // racket follows the hand
    P.rk.lerp(rk, 1 - Math.exp(-30 * dt)).normalize(); const y = P.rk.clone().applyAxisAngle(yv, P.face), z = V(0, 0, 1).applyAxisAngle(yv, P.face + P.yaw * .4), x = y.clone().cross(z).normalize(); z.crossVectors(x, y); m4.makeBasis(x, y, z); P.r.quaternion.setFromRotationMatrix(m4); P.rig.hand('Right', P.r.position); P.r.position.addScaledVector(fingers(P), .075 * P.rig.scale); P.r.scale.setScalar(1.12);
  }
  const fingers = P => P.pose.rfa.clone().applyAxisAngle(yv, P.face), swing = (P, st, hitAt) => { P.st = st; P.stT = 0; P.hitAt = hitAt; P.prep = null; P.prepA = 0; };
  E.sound.play({ style: 'afro', bpm: 104, vol: .6, bass: [55, 55, 73.4, 65.4] }); hud.cue('First to 7', useCam ? 'Stay in your spot. Swing when the ring closes' : 'Tap or swipe when the ring closes', 3); S.T = 3.2; const cp = V(0, 4.6, L + 7.6), look = V(0, .6, 0);

  function update(dt, inp) {
    S.t += dt; cheer = damp(cheer, .06, .9, dt); if ((crowdT += dt) > .05) { crowdT = 0; drawCrowd(S.t); } palms.update(S.t);
    // slow the ball slightly as it reaches you, so there is time to swing
    const left = S.inc ? S.inc.t - S.t0 : 9, sdt = dt * (left < .5 && left > -.1 ? .72 : 1), b = S.b; const sw = fresh('swing', .3) || (fresh('tap', .2) && { power: .6 });
    if (S.state === 'wait') { S.T -= dt; b.p.copy(S.server ? tmp.copy(foe.p).add(V(.3, 1, .4)) : tmp.copy(me.p).add(V(-.35, 1.05, -.4))); if (S.T <= 0) { if (S.server) { S.state = 'rally'; b.p.set(foe.p.x + .3, 2.35, foe.p.z + .4); swing(foe, 'smash', .01); foeHit(true); } else { S.state = 'serve'; me.prep = 'smash'; hud.cue('Your serve', useCam ? 'Swing your arm to serve' : 'Tap to serve', 3); } } }
    else if (S.state === 'serve') { b.p.set(me.p.x + .15, 1.7 + Math.abs(Math.sin(S.t * 2.2)) * .9, me.p.z - .35); if (sw) { S.state = 'rally'; S.inc = { stroke: 'smash' }; b.p.set(me.p.x + .15, 2.3, me.p.z - .4); swing(me, 'smash', .01); myHit(.5, inp, { ...sw, over: 1, serve: 1 }); S.plan.get = Math.random() < .93; S.hits.smash--; S.last = 'serve'; hud.cue('SERVE', '', .6); } }
    else if (S.state === 'over') { S.T -= dt; if (S.T <= 0) { const w = S.me > S.foe; return end({ score: S.me * 10 + S.winners * 5 + S.bestRally * 2 + (w ? 50 * (option + 1) : 0), title: w ? 'Game, set, match' : 'Good fight', stats: [['Final score', S.me + ' - ' + S.foe], ['Longest rally', S.bestRally + ' shots'], ['Volley and smash winners', S.winners], ['Forehands / backhands', S.hits.forehand + ' / ' + S.hits.backhand]] }); } }
    if (S.state === 'rally' || S.state === 'over' || S.state === 'wait' && b.v.lengthSq() && S.T > 1.2) {
      if (S.state === 'rally') { S.t0 += sdt; }
      b.v.y -= G * sdt; b.p.addScaledVector(b.v, sdt); if (b.p.y < BR && b.v.y < 0) { b.p.y = BR; b.v.copy(bounceV(b.v)); b.bounces++; E.sound.tone(170, .07, 'sine', .3, 90); for (let i = 0; i < 6; i++) dust.emit(b.p.x, .04, b.p.z, rand(-.7, .7), rand(.2, .8), rand(-.7, .7), .35);
        if (S.state === 'rally' && S.miss && b.p.z < 0) point(false, S.miss); if (S.state === 'rally' && b.bounces >= 2) point(b.p.z < 0, 'MISSED'); }
    }
    if (S.state === 'rally' && S.inc?.c) {
      const I = S.inc, win = LV.win * (useCam ? 1.25 : 1); if (left < .75 && !me.prep && me.stT > .5) { me.prep = I.stroke; me.prepA = 0; }
      const lag = useCam ? .1 : 0; if (sw && !I.sw) { const off = left + lag; if (off < win + .12) { I.sw = sw; I.q = clamp(1.25 - Math.abs(off) / win); sw.early = off > 0; swing(me, I.stroke, Math.max(.05, Math.min(.16, left))); if (left > .16) me.stT = -(left - .13); } }
      if (I.sw && left <= 0) { b.p.lerp(I.c, left > -.12 ? .6 : 0); me.stT = Math.max(me.stT, me.hitAt || .05); myHit(I.q, inp, I.sw); } else if (left < -.38) { S.inc = null; me.prep = null; if (b.bounces < 1) b.v.z = Math.max(b.v.z, 3); }
    }
    if (S.state === 'rally' && S.plan) { const pl = S.plan, l = pl.t - S.t0; if (pl.get) { if (l < .55 && !foe.prep && foe.stT > .5) { foe.prep = pl.stroke; } if (l <= .12 && foe.stT > .5) swing(foe, pl.stroke, .12); if (l <= 0) { b.p.lerp(pl.c, .5); S.plan = null; S.rally++; foeHit(false); } } else if (l < -.5 && b.bounces >= 1) point(!S.miss, S.miss); }
    // She runs to the ball by herself, so you can stay in front of the camera. You do the swinging and the aiming.
    const mt = S.inc?.at ? V(clamp(S.inc.at.x, -6, 6), 0, S.inc.at.z) : V(0, 0, S.last === 'volley' && S.state === 'rally' ? 4.2 : S.state === 'wait' || S.state === 'serve' ? L + .55 : L + .2);
    const ft = S.plan ? V(S.plan.c.x + (S.plan.stroke === 'forehand' ? .7 : -.6), 0, S.plan.c.z - .45) : V(0, 0, -L - .4); if (S.plan && !S.plan.get) ft.x = lerp(foe.p.x, ft.x, .55);
    drive(me, mt, dt, S.inc?.at ? 8.5 : 5, inp.live); drive(foe, ft, dt, S.plan && !S.plan.get ? 4 : 8, null);
    ball.position.copy(b.p); hist.pop(); hist.unshift(b.p.clone()); hist.forEach((h, i) => { dm.position.copy(h); dm.rotation.set(0, 0, 0); dm.scale.setScalar(S.state === 'rally' ? 1 - i / TR : 0); dm.updateMatrix(); trail.setMatrixAt(i, dm.matrix); }); trail.instanceMatrix.needsUpdate = true; dust.update(dt, 2);
    const show = S.inc?.c && !S.inc.sw && left < 1.1 && left > -.3; ring.visible = core.visible = !!show; if (show) { ring.position.copy(S.inc.c); core.position.copy(S.inc.c); ring.quaternion.copy(E.camera.quaternion); core.quaternion.copy(E.camera.quaternion); ring.scale.setScalar(.3 + Math.max(0, left) * 1.5); ringM.color.set(Math.abs(left) < LV.win * .5 ? '#4dff88' : '#ffd21f'); } spot.visible = false;
    // camera follows gently
    const tall = E.camera.aspect < 1, cx = me.p.x * .82; cp.x = damp(cp.x, cx, 5, dt); cp.z = damp(cp.z, me.p.z + (tall ? 6.8 : 7.9), 8, dt); cp.y = damp(cp.y, tall ? 5 : 4.3, 3, dt); E.camera.position.copy(cp); look.x = damp(look.x, me.p.x * .8 + b.p.x * .05, 4, dt); look.y = .1; look.z = damp(look.z, me.p.z - 9, 6, dt); E.camera.lookAt(look); E.setFov(tall ? 46 : 64); sun.follow(V(0, 0, 0));
    hud.stats([['You', S.me], ['RUBIX Bot', S.foe], ['Rally', S.rally]]);
  }
  return { scene, update, S, me, foe };
}
