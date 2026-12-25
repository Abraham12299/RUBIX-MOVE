// Game 1: snowboard. Lean to steer, crouch to go faster, jump over logs, arms up in the air to spin.
import * as THREE from 'three';
import * as E from './engine.js';
import { fresh } from './tracker.js';
const { V, clamp, lerp, damp, rand, pick, noise, fbm, mat, mesh, euler } = E;

const HALF = 9.5;                                   // half width of the piste
const cx = d => Math.sin(d * .0115) * 16 + Math.sin(d * .0043 + 1) * 24 - 20.2;
const height = (x, d) => { const u = Math.abs(x - cx(d)), b = Math.max(0, u - HALF - 1.5); return -d * .17 + Math.sin(d * .035) * 1.1 + fbm(x * .07, d * .07, 3) * 1.6 + fbm(x * .3, d * .22, 2) * .3 + Math.pow(b, 1.35) * .17 * (0.6 + noise(x * .05, d * .03)) + fbm(x * .5, d * .5, 2) * .12 * Math.min(1, b * .3 + .3); };

export function snowGame({ hud, end }) {
  const scene = new THREE.Scene(), sunDir = V(-.62, .36, -.5);
  scene.fog = new THREE.Fog('#cfe0ee', 60, 330);
  E.makeSky(scene, { top: '#1f62b8', mid: '#7fb4e4', low: '#dcebf5', sunDir, sunColor: '#fff0d2', clouds: .55 }); scene.environmentIntensity = .5;
  const sun = E.makeSun(scene, sunDir, '#ffd9a6', 2.6, 16);

  // ---- ground, in strips that move ahead as you ride ----
  const snowN = E.bumpTex(256, 22, 7, [1, 1], 4), snowM = new THREE.MeshPhysicalMaterial({ color: '#e9f0fb', roughness: .7, normalMap: snowN, normalScale: new THREE.Vector2(.55, .55) });
  snowM.onBeforeCompile = s => { // tiny ice sparkles
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `vec2 q=floor(vNormalMapUv*190.);float r=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);vec3 vd=normalize(vViewPosition);float g=step(.9965,r)*pow(max(0.,sin(r*900.+vd.x*60.+vd.y*50.)),6.);outgoingLight+=g*1.6*smoothstep(5.,10.,length(vViewPosition))*(1.-smoothstep(10.,40.,length(vViewPosition)));\n#include <opaque_fragment>`);
  };
  const LEN = 48, WID = 130, NX = 104, NZ = 40, strips = [];
  function fill(s, i) {
    s.i = i; const p = s.m.geometry.attributes.position, n = s.m.geometry.attributes.normal, uv = s.m.geometry.attributes.uv, d0 = i * LEN, mid = cx(d0 + LEN / 2); let k = 0;
    for (let z = 0; z <= NZ; z++) for (let x = 0; x <= NX; x++, k++) {
      const a = x / NX * 2 - 1, X = mid + (Math.sign(a) * (Math.abs(a) * .45 + a * a * .55)) * WID / 2, d = d0 + z / NZ * LEN, h = height(X, d), e = .35;
      p.setXYZ(k, X, h, -d); const nx = h - height(X + e, d), nz = height(X, d + e) - h, l = Math.hypot(nx, e, nz); n.setXYZ(k, nx / l, e / l, nz / l); uv.setXY(k, X / 7, d / 7);
    }
    p.needsUpdate = n.needsUpdate = uv.needsUpdate = true;
  }
  for (let i = -1; i < 7; i++) { const g = new THREE.PlaneGeometry(1, 1, NX, NZ), ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = t; } const m = new THREE.Mesh(g, snowM); m.receiveShadow = true; m.frustumCulled = false; scene.add(m); const s = { m }; fill(s, i); strips.push(s); }

  // ---- mountains ----
  const peaks = new THREE.Group(); scene.add(peaks);
  for (const [R, H, y, seed] of [[620, 120, -95, 3], [980, 230, -150, 8]]) {
    const g = new THREE.PlaneGeometry(1, 1, 260, 44), p = g.attributes.position, col = []; let k = 0;
    const H2 = (a, t) => { const r = 1 - Math.abs(fbm(a * 7 + seed, t * 2.2 + seed, 6) * 2 - 1); return Math.pow(Math.max(0, r), 2.2) * Math.sin(Math.min(1, t * 1.15) * Math.PI * .5) * H * (.55 + noise(a * 3 + seed, 1) * .8); };
    for (let j = 0; j <= 44; j++) for (let i = 0; i <= 260; i++, k++) { const a = i / 260 * Math.PI * 1.5 - Math.PI * .75, t = j / 44, r = R + t * R * .4; p.setXYZ(k, Math.sin(a) * r, y + H2(a, t), -Math.cos(a) * r); }
    g.computeVertexNormals(); const n = g.attributes.normal; let flip = n.getY(3000) < 0; if (flip) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    for (let i = 0; i < p.count; i++) { const s = clamp((n.getY(i) - .45 + (noise(p.getX(i) * .05, p.getY(i) * .08) - .5) * .35) * 5), c = new THREE.Color('#4d5f78').lerp(new THREE.Color('#f2f7ff'), s); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: false }));
    m.material.color.set(R > 700 ? '#b9cfe8' : '#d3e2f2'); peaks.add(m);
  }

  // ---- pine trees with painted needle branches and snow ----
  const needle = E.canvasTex(256, 512, (g, w, h) => {
    const twig = (x, y, a, l, s) => { const ex = x + Math.sin(a) * l, ey = y - Math.cos(a) * l; g.strokeStyle = '#3b2c20'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); for (let i = 0; i < l * 1.1; i++) { const t = i / (l * 1.1), px = lerp(x, ex, t), py = lerp(y, ey, t), sd = i % 2 ? 1 : -1, b = a + sd * rand(.5, 1), L = rand(13, 24) * s; g.strokeStyle = pick(['#1c3d2c', '#24503a', '#2f6345', '#183426']); g.lineWidth = 2.2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * L, py - Math.cos(b) * L); g.stroke(); } };
    twig(w / 2, h, 0, h * .93, 1.2); for (let i = 0; i < 15; i++) { const t = i / 15, L = (1 - t * .8) * 105; twig(w / 2, h * (1 - t * .84), .85, L, 1); twig(w / 2, h * (1 - t * .84) - 12, -.85, L, 1); }
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 230; i++) { g.fillStyle = `rgba(244,249,255,${rand(.35, .95)})`; g.beginPath(); g.ellipse(rand(w), rand(h), rand(5, 20), rand(3, 9), rand(3), 0, 7); g.fill(); }
  });
  const q = []; for (let i = 0; i < 25; i++) { const t = i / 25, y = 1.1 + t * 8, L = lerp(2.9, .5, Math.pow(t, .85)), n = Math.round(lerp(10, 6, t)); for (let j = 0; j < n; j++) { const a = j / n * 6.283 + i * 1.3 + rand(.3), l = L * rand(.85, 1.1); q.push({ o: V(0, y + rand(.2), 0), d: V(Math.sin(a), lerp(-.18, .45, t * t), Math.cos(a)), l, w: l * .62, droop: l * .16 }); } }
  q.push({ o: V(0, 8.7, 0), d: V(0, 1, .01), l: 1.3, w: .5, up: V(1, 0, 0) }, { o: V(0, 8.7, 0), d: V(0, 1, .01), l: 1.3, w: .5, up: V(0, 0, 1) });
  const NT = 130, leafM = new THREE.MeshStandardMaterial({ map: needle, alphaTest: .35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .9 }), leaves = new THREE.InstancedMesh(E.leafCards(q), leafM, NT), trunkG = new THREE.CylinderGeometry(.03, .2, 8.2, 12); trunkG.translate(0, 4.1, 0);
  const trunks = new THREE.InstancedMesh(trunkG, mat('#4a3626', .95), NT); leaves.castShadow = true; for (const o of [leaves, trunks]) { o.frustumCulled = false; scene.add(o); }
  const trees = [], dm = new THREE.Object3D();
  function plant(i, d) { const s = Math.random() < .5 ? -1 : 1, u = s * (HALF + 2.5 + Math.pow(Math.random(), 1.5) * 34), x = cx(d) + u; trees[i] = d; dm.position.set(x, height(x, d) - .15, -d); dm.rotation.set(rand(-.03, .03), rand(6.28), rand(-.03, .03)); dm.scale.setScalar(rand(.75, 1.55)); dm.updateMatrix(); leaves.setMatrixAt(i, dm.matrix); trunks.setMatrixAt(i, dm.matrix); leaves.instanceMatrix.needsUpdate = trunks.instanceMatrix.needsUpdate = true; }
  for (let i = 0; i < NT; i++) plant(i, rand(-15, 270));

  // ---- things on the piste ----
  const rockG = new THREE.IcosahedronGeometry(1, 40); { const p = rockG.attributes.position, c = [], v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone(), r = .72 + fbm(n.x * 1.7 + 5, n.y * 1.7 + n.z * 1.4 + 3, 5) * .75; v.multiplyScalar(r); v.y *= .8; p.setXYZ(i, v.x, v.y, v.z); } const m = rockG; m.computeVertexNormals(); }
  const rockT = E.bumpTex(256, 9, 5, [3, 3]), capM = mat('#6d7480', .92, { normalMap: rockT });
  capM.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wN;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nwN=normalize(mat3(modelMatrix)*objectNormal);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wN;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.97,1.),smoothstep(.45,.75,wN.y));'); };
  const bark = E.bumpTex(256, 12, 6, [4, 1]), logM = mat('#6a4a32', .95, { normalMap: bark });
  const starS = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.283 + Math.PI / 2, r = i % 2 ? .2 : .42; starS[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starG = new THREE.ExtrudeGeometry(starS, { depth: .09, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 6 }); starG.center(); const gold = new THREE.MeshStandardMaterial({ color: '#ffc21a', metalness: .95, roughness: .22, emissive: '#7a4a00', emissiveIntensity: .5 });
  const banner = E.canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#f4482b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 88px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RUBIX   ▼ DUCK ▼   RUBIX', w / 2, h / 2 + 4); });
  const red = mat('#f4482b', .45), dark = mat('#22262d', .4, { metalness: .6 });
  const make = {
    star: () => { const m = mesh(starG, gold); return m; },
    rock: () => { const m = mesh(rockG, capM); return m; },
    log: () => { const g = new THREE.Group(), l = mesh(new THREE.CylinderGeometry(.27, .32, 7, 32, 8), logM, 0, .22, 0); l.rotation.z = Math.PI / 2; const s = mesh(new THREE.CapsuleGeometry(.2, 6.2, 8, 24), snowM, 0, .43, 0); s.rotation.z = Math.PI / 2; s.scale.set(.55, 1, 1); g.add(l, s); return g; },
    gate: () => { const g = new THREE.Group(); for (const x of [-4.4, 4.4]) g.add(mesh(new THREE.CylinderGeometry(.09, .09, 3, 24), dark, x, 1.5, 0), mesh(new THREE.CapsuleGeometry(.24, 1.1, 8, 24), red, x, .75, 0)); const b = mesh(new THREE.BoxGeometry(8.8, .85, .08, 1, 1, 1), new THREE.MeshStandardMaterial({ map: banner, roughness: .6 }), 0, 1.72, 0); g.add(b); return g; },
    ramp: () => { const g = new THREE.PlaneGeometry(4.6, 5, 24, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 2.5) / 5, e = Math.pow(Math.abs(p.getX(i) / 2.3), 8); p.setXYZ(i, p.getX(i), t * t * 1.25 * (1 - e * .9) + .03, -p.getY(i)); } g.computeVertexNormals(); const G = new THREE.Group(), a = mesh(g, snowM); const w = mesh(new THREE.PlaneGeometry(4.3, 1.3), mat('#a9cdf0', .3), 0, .55, -2.49); w.rotation.y = Math.PI; G.add(a, w); for (const x of [-2.35, 2.35]) G.add(mesh(new THREE.CylinderGeometry(.04, .04, 2.3, 16), red, x, 1.1, -2.4)); return G; }
  };
  const pool = {}, items = []; let nextD = 45;
  function put(type, d, u, y = 0, s = 1) { const o = (pool[type] ||= []).pop() || make[type](), x = cx(d) + u; o.visible = true; o.position.set(x, height(x, d) + y, -d); o.scale.setScalar(s); o.rotation.set(0, 0, 0); if (type !== 'star') { const e = 1; o.rotation.x = -Math.atan((height(x, d) - height(x, d + e)) / e); o.rotation.y = type === 'rock' ? rand(6) : Math.atan(-(cx(d + 1) - cx(d - 1)) / 2); } scene.add(o); items.push({ type, d, u, o, s, y }); }
  function spawn() {
    const d = nextD, k = Math.random(), hard = clamp(d / 1600); let gap = lerp(26, 18, hard);
    if (k < .3) { const a = rand(-6, 6), b = rand(-2, 2); for (let i = 0; i < 6; i++) put('star', d + i * 3, clamp(a + b * Math.sin(i * .6) * 1.5, -8, 8), .95); gap = 26; }
    else if (k < .55) { const u = rand(-7, 7); put('rock', d, u, .25, rand(1, 1.6)); if (Math.random() < .35 + hard * .4) put('rock', d + 3, u > 0 ? u - rand(6, 9) : u + rand(6, 9), .25, rand(.9, 1.5)); }
    else if (k < .7) { put('log', d, rand(-4, 4)); put('star', d, 0, 2.1); }
    else if (k < .85) { const u = rand(-3, 3); put('gate', d, u); for (let i = 1; i < 4; i++) put('star', d + i * 2.5, u, .7); }
    else { const u = rand(-5, 5); put('ramp', d, u); for (let i = 0; i < 5; i++) put('star', d + 6 + i * 3, u, 2.6 + Math.sin(i / 4 * 3.14) * 1.4); gap = 34; }
    nextD += gap;
  }

  // ---- rider and board ----
  const rig = E.hero(), rider = new THREE.Group(), body = new THREE.Group(); scene.add(rider); rider.add(body); body.add(rig.root); rig.root.rotation.y = Math.PI / 2; rig.grip(['Left', 'Right'], .35); E.jacket(rig, '#ff6a2b', { waist: .595 });
  const art = E.canvasTex(256, 1024, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#ff5a36'); r.addColorStop(.5, '#ffd21f'); r.addColorStop(1, '#14b8b0'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.fillStyle = '#15181c'; g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.font = '900 190px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RUBIX', 0, 8); g.restore(); });
  { const g = new THREE.BoxGeometry(.29, .028, 1.62, 16, 1, 64), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / .81, a = Math.abs(z), tip = a > .8 ? Math.sqrt(Math.max(0, 1 - ((a - .8) / .2) ** 2)) : 1; p.setX(i, p.getX(i) * tip * (1 - .14 * (1 - a * a))); p.setY(i, p.getY(i) + .028 + Math.pow(Math.max(0, a - .66) / .34, 2) * .15); } g.computeVertexNormals(); const b = mesh(g, new THREE.MeshPhysicalMaterial({ map: art, roughness: .25, clearcoat: 1 })); body.add(b); for (const z of [-.27, .27]) { const s = mesh(new THREE.TorusGeometry(.085, .022, 12, 32, Math.PI), dark, 0, .1, z); s.rotation.y = 0; body.add(s, mesh(new THREE.CylinderGeometry(.13, .14, .02, 32), dark, 0, .055, z)); } }
  const spray = E.particles(scene, 420, .22, '#ffffff'), flakes = E.particles(scene, 500, .07, '#ffffff', .85);
  // carved track behind the board
  const TN = 150, tp = new Float32Array(TN * 6), trail = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#8fb0d6', roughness: .8, transparent: true, opacity: .5, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, side: THREE.DoubleSide })); trail.geometry.setAttribute('position', new THREE.BufferAttribute(tp, 3)); trail.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(TN * 6).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); { const I = []; for (let i = 0; i < TN - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); trail.geometry.setIndex(I); } trail.frustumCulled = false; trail.receiveShadow = true; scene.add(trail); let td = 0;

  const S = { d: 0, u: 0, vu: 0, v: 9, y: 0, vy: 0, air: false, airT: 0, spin: 0, spun: 0, lives: 3, stars: 0, tricks: 0, best: 0, hurt: 0, t: 0, over: 0, lean: 0, cr: 0, kick: 0 };
  const pose = E.newPose(), ground = (d, u) => height(cx(d) + u, d); S.y = ground(0, 0); const camP = V(); let first = true;
  const score = () => Math.round(S.d) + S.stars * 10 + S.tricks;
  E.sound.play({ bpm: 126, bass: [55, 55, 65.4, 49] });
  hud.cue('Lean to steer', 'Crouch for speed. Jump over logs. Duck under banners.', 4);

  function crash(what) { S.lives--; S.hurt = 1.6; S.v *= .35; E.sound.bad(); for (let i = 0; i < 60; i++) spray.emit(rider.position.x, rider.position.y + .4, rider.position.z, rand(-4, 4), rand(1, 6), rand(-6, 2), 1); hud.cue(what, S.lives > 0 ? S.lives + (S.lives > 1 ? ' lives left' : ' life left') : 'Run over', 1.4); if (S.lives <= 0) S.over = 1.8; }
  function update(dt, inp) {
    S.t += dt; const st = S.over ? 0 : inp.steer;
    if (S.over) { S.over -= dt; S.v = damp(S.v, 0, 2, dt); if (S.over <= 0) return end({ score: score(), title: 'What a run', stats: [['Distance', Math.round(S.d) + ' m'], ['Stars', S.stars], ['Trick points', S.tricks], ['Longest air', S.best.toFixed(1) + ' s']] }); }
    S.cr = damp(S.cr, inp.crouch, 10, dt); S.lean = damp(S.lean, st, 7, dt);
    const top = Math.min(17, 11.5 + S.d * .0025) + S.cr * 6; S.v = damp(S.v, S.over ? 0 : top - Math.abs(S.lean) * 2, .8, dt);
    S.vu = damp(S.vu, S.lean * (5.5 + S.v * .32), S.air ? 1.5 : 5, dt); S.u = clamp(S.u + S.vu * dt, -HALF, HALF); S.d += S.v * dt;
    // up and down
    const g = ground(S.d, S.u); let hop = !S.over && fresh('jump');
    if (!S.air) { S.y = g; if (hop || S.kick) { S.vy = S.kick || 5.6; S.vy -= S.v * .25 * .6; S.vy = Math.max(S.vy, 3); S.air = true; S.airT = 0; S.spun = 0; S.kick = 0; E.sound.hop(); } }
    else { S.airT += dt; S.vy -= 13 * dt; S.y += S.vy * dt; if (inp.armsUp || inp.swing && fresh('swing', .4)) S.spin = 1; if (S.spin && S.airT > .1) S.spun += dt * 7.5;
      if (S.y <= g) { S.air = false; S.y = g; S.best = Math.max(S.best, S.airT); const turns = Math.round(S.spun / 6.283); if (turns > 0) { S.tricks += turns * 50; hud.cue(turns * 360 + ' spin', '+' + turns * 50, 1.3); E.sound.good(); } else if (S.airT > .9) { S.tricks += 20; hud.cue('Big air', '+20', 1); } S.spin = 0; S.spun = 0; E.sound.noise(.3, 500, .35); for (let i = 0; i < 40; i++) spray.emit(rider.position.x, S.y + .1, -S.d, rand(-3, 3), rand(1, 3.5), rand(-S.v, 0) * .7, .8); } }
    if (S.hurt > 0) S.hurt -= dt;
    const x = cx(S.d) + S.u, slope = Math.atan(height(x, S.d) - height(x, S.d + 1)), tang = Math.atan((cx(S.d + .5) - cx(S.d - .5)) + S.vu / Math.max(5, S.v) * 1.2);
    rider.position.set(x, S.y, -S.d); rider.rotation.set(0, 0, 0); rider.rotateY(-tang); rider.rotateX(S.air ? -slope * .4 + .12 : -slope); body.rotation.set(0, S.spun % 6.283, 0); const tumble = S.hurt > .9 ? Math.sin((1.6 - S.hurt) / .7 * Math.PI) : 0; body.rotation.z = -S.lean * .52 - tumble * .9 * Math.sign(S.lean || 1);
    // body pose: knees bent, side-on, looking down the hill
    const c = clamp(.3 + S.cr * .75 + (S.air ? .35 : 0) + Math.sin(S.t * 9) * .02), b = Math.sin(S.t * 2.1) * .04; pose.off.set(0, -.2 - c * .3 - .02, -.07 - c * .12);
    pose.hips.copy(euler(.18 + c * .3, .35, 0)); pose.chest.copy(euler(.22 + c * .42, .75, -S.lean * .12)); pose.head.copy(euler(-.02, 1.25, 0));
    pose.lua.set(.86, -.32 + b, .38).normalize(); pose.lfa.set(.75, .12, .62).normalize(); pose.rua.set(-.82, -.3 - b, -.2).normalize(); pose.rfa.set(-.7, .05, .55).normalize();
    if (inp.live) E.mimic(pose, inp.live, .85, .5); else if (S.air && S.spin) { pose.lua.set(.4, .85, .1); pose.rua.set(-.4, .85, .1); pose.lfa.set(.2, .95, .1); pose.rfa.set(-.2, .95, .1); }
    const ay = .045 + rig.ankle; rig.leg(pose, 'l', V(.29, ay, -.02), V(.35, 0, 1)); rig.leg(pose, 'r', V(-.27, ay, -.02), V(-.3, 0, 1)); pose.lft.set(.18, -.42, .9).normalize(); pose.rft.set(-.18, -.42, .9).normalize(); rig.apply(pose);
    rig.root.visible = S.hurt > 0 && S.hurt < 1 ? Math.floor(S.hurt * 12) % 2 === 0 : true;
    // world
    for (const s of strips) if ((s.i + 1) * LEN < S.d - 30) fill(s, s.i + strips.length); for (let i = 0; i < NT; i++) if (trees[i] < S.d - 14) plant(i, S.d + rand(235, 285)); while (nextD < S.d + 210) spawn();
    peaks.position.set(x, S.y + 8, -S.d); sun.follow(rider.position.clone().add(V(0, 0, -5)));
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i], dz = o.d - S.d, du = Math.abs(o.u - S.u), up = S.y - g; if (o.type === 'star') o.o.rotation.y = S.t * 2.5 + o.d;
      let gone = dz < -9;
      if (o.type === 'star' && Math.abs(dz) < .9 && du < 1.05 && Math.abs(S.y + .8 - o.o.position.y) < 1.35) { S.stars++; E.sound.coin(); for (let j = 0; j < 12; j++) spray.emit(o.o.position.x, o.o.position.y, o.o.position.z, rand(-2, 2), rand(0, 3), rand(-S.v, -2), .5); gone = true; }
      else if (!o.hit && Math.abs(dz) < .6 + S.v * dt * .5) { const safe = S.hurt > 0;
        if (o.type === 'rock' && du < .55 + o.s * .72 && up < o.s * .75) { o.hit = 1; if (!safe) crash('Rock'); }
        if (o.type === 'log' && du < 3.4 && up < .38) { o.hit = 1; if (!safe) crash('Jump the log'); }
        if (o.type === 'gate' && du < 4.3 && S.cr < .38 && up < 1.6) { o.hit = 1; if (!safe) crash('Duck lower'); } }
      if (o.type === 'ramp' && du < 2.4 && dz < 2.4 && dz > -2.5 && !S.air) { const t = (2.5 - dz) / 5; S.y = g + t * t * 1.25; rider.position.y = S.y; rider.rotateX(t * .5); if (dz < -2) S.kick = 9.5; }
      if (gone) { o.o.visible = false; scene.remove(o.o); pool[o.type].push(o.o); items.splice(i, 1); }
    }
    for (const o of items) if (!o.said && o.d - S.d < S.v * 1.25 && Math.abs(o.u - S.u) < 5 && o.d > S.d) { if (o.type === 'log') { o.said = 1; hud.cue('JUMP', '', .8); } if (o.type === 'gate') { o.said = 1; hud.cue('DUCK', '', .8); } }
    // snow spray, track, snowfall
    if (!S.air && S.v > 4) { const n = 1 + Math.abs(S.lean) * 7; for (let i = 0; i < n; i++) spray.emit(x + rand(-.2, .2), S.y + .05, -S.d + rand(-.6, .8), -S.lean * rand(2, 6) + rand(-.6, .6), rand(.8, 3.2) * (.4 + Math.abs(S.lean)), -S.v * rand(.3, .75), rand(.35, .8)); }
    if (S.d - td > .35) { td = S.d; tp.copyWithin(6, 0, TN * 6 - 6); const w = S.air ? 0 : .1 + Math.abs(S.lean) * .07; for (const [j, s] of [[0, -1], [3, 1]]) { const X = x + s * w, D = S.d - .3; tp[j] = X; tp[j + 1] = S.air ? S.y - 60 : height(X, D) + .06; tp[j + 2] = -D; } trail.geometry.attributes.position.needsUpdate = true; }
    for (let i = 0; i < 4; i++) flakes.emit(x + rand(-14, 14), S.y + rand(1, 9), -S.d - rand(2, 26), rand(-1, 1), -1, 1, 1.8); spray.update(dt, 7); flakes.update(dt, .3); E.sound.wind(clamp(S.v / 24) * .28);
    // camera
    const back = 4.5, cd = S.d - back, cX = lerp(x, cx(cd) + S.u * .8, .6), want = V(cX, Math.max(height(cX, cd) + 1.5, S.y + 2.05), -cd); if (first) { camP.copy(want); first = false; } camP.x = damp(camP.x, want.x, 6, dt); camP.y = damp(camP.y, want.y, 7, dt); camP.z = want.z; E.camera.position.copy(camP); const ld = S.d + 9; E.camera.up.set(S.lean * .09, 1, 0); E.camera.lookAt(lerp(x, cx(ld) + S.u * .7, .5), lerp(S.y, height(cx(ld), ld), .6) + 1.15, -ld); E.setFov(62 + S.v * .45);
    hud.stats([['Score', score()], ['Speed', Math.round(S.v * 3.6) + ' km/h'], ['Lives', '●'.repeat(Math.max(0, S.lives)) + '○'.repeat(3 - Math.max(0, S.lives))]]);
  }
  return { scene, update, S, items, rider };
}
