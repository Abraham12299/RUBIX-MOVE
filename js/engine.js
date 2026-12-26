// Shared 3D engine: renderer, sky, HD textures, the character rig and sound.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { clone as cloneRig } from '../lib/SkeletonUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// ---------- noise ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export const fbm = (x, y, o = 4) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; };

// ---------- renderer ----------
let made; try { made = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { document.getElementById('no3d').hidden = false; throw e; }
export const renderer = made;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
export const camera = new THREE.PerspectiveCamera(55, 1, .1, 2500);
let ratio = Math.min(devicePixelRatio || 1, 1.75), slow = 0;
export function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h);
  camera.aspect = w / h; setFov(camera.userData.h || 62);
}
// Give the horizontal view angle; upright phones get a taller view so nothing is cut off.
export function setFov(h) {
  camera.userData.h = h;
  const v = 2 * Math.atan(Math.tan(h * Math.PI / 360) / camera.aspect) * 180 / Math.PI;
  camera.fov = clamp(v, 38, 78); camera.updateProjectionMatrix();
}
// Drop sharpness a little if the phone is struggling.
export function autoQuality(dt) {
  slow = dt > .034 ? slow + dt : Math.max(0, slow - dt * .5);
  if (slow > 2.5 && ratio > .8) { ratio = Math.max(.8, ratio - .25); slow = 0; resize(); }
}

// ---------- camera shake ----------
let trauma = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches ? .25 : 1;
export const shake = a => { trauma = Math.min(1, trauma + a * calm); };
export function draw(scene, dt) { // renders with the shake added, then puts the camera back
  if (trauma <= 0) return renderer.render(scene, camera);
  trauma = Math.max(0, trauma - dt * 1.9); const k = trauma * trauma, t = performance.now() / 1000, w = f => Math.sin(t * f) * .6 + Math.sin(t * f * 1.7 + 2) * .4, p = camera.position.clone(), q = camera.quaternion.clone();
  camera.translateX(w(61) * k * .32); camera.translateY(w(73) * k * .28); camera.rotateZ(w(53) * k * .07); camera.rotateX(w(67) * k * .035); renderer.render(scene, camera); camera.position.copy(p); camera.quaternion.copy(q);
}

// ---------- sky ----------
export function makeSky(scene, { top, mid, low, sunDir, sunColor, clouds = .5, cloudColor = '#ffffff' }) {
  const c = s => new THREE.Color(s);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: c(top) }, mid: { value: c(mid) }, low: { value: c(low) }, sun: { value: sunDir.clone().normalize() }, sc: { value: c(sunColor) }, cl: { value: clouds }, cc: { value: c(cloudColor) } },
    vertexShader: `varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sun,sc,cc; uniform float cl;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 col=mix(low,mid,smoothstep(0.,.18,y)); col=mix(col,top,smoothstep(.12,.75,y));
        float s=max(dot(v,sun),0.);
        vec2 p=v.xz/(y+.12)*1.1; float f=smoothstep(.46,.8,fb(p+fb(p*1.7)*.6)); f*=smoothstep(.02,.2,y)*cl;
        col=mix(col,mix(cc,sc,.35*pow(s,4.)),f);
        col+=sc*(pow(s,700.)*4.*(1.-f*.7)+pow(s,24.)*.28+pow(s,5.)*.12);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  m.frustumCulled = false; m.renderOrder = -10; scene.add(m);
  const env = new THREE.Scene(); env.add(new THREE.Mesh(m.geometry, mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  scene.environment = pm.fromScene(env, 0, .1, 100).texture; renderer.toneMapping = tone; pm.dispose();
  return m;
}
export function makeSun(scene, dir, color, power, span = 14, size = 2048) {
  const l = new THREE.DirectionalLight(color, power);
  l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = -.0004; l.shadow.normalBias = .03;
  Object.assign(l.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 120 });
  l.userData.dir = dir.clone().normalize();
  l.follow = p => { l.target.position.copy(p); l.position.copy(p).addScaledVector(l.userData.dir, 60); };
  scene.add(l, l.target); l.follow(V()); return l;
}

// ---------- textures painted in code ----------
export function canvasTex(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t;
}
// Tiling bump detail, turned into a normal map.
export function bumpTex(size, scale, strength, repeat, oct = 4) {
  const H = new Float32Array(size * size), tile = (x, y) => {
    const u = x / size, v = y / size, f = (a, b) => fbm(a * scale, b * scale, oct);
    return lerp(lerp(f(u + 9, v + 9), f(u + 8, v + 9), u), lerp(f(u + 9, v + 8), f(u + 8, v + 8), u), v);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = tile(x, y);
  return canvasTex(size, size, g => {
    const im = g.createImageData(size, size), at = (x, y) => H[((y + size) % size) * size + (x + size) % size];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const n = V((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y - 1) - at(x, y + 1)) * strength, 1).normalize(), i = (y * size + x) * 4;
      im.data[i] = n.x * 127 + 128; im.data[i + 1] = n.y * 127 + 128; im.data[i + 2] = n.z * 127 + 128; im.data[i + 3] = 255;
    } g.putImageData(im, 0, 0);
  }, { repeat, srgb: false });
}
export const mat = (color, rough = .7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
export function mesh(geo, m, x = 0, y = 0, z = 0, shadow = true) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o; }
// Join quads into one leafy geometry. Each quad: {o:origin, d:direction, w:width, l:length, up, droop}
export function leafCards(quads, seg = 3) {
  const P = [], N = [], U = [], I = [];
  for (const q of quads) {
    const d = q.d.clone().normalize(), s = d.clone().cross(q.up || V(0, 1, 0)).normalize(), base = P.length / 3, up = s.clone().cross(d);
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, c = q.o.clone().addScaledVector(d, q.l * t).add(V(0, -(q.droop || 0) * t * t, 0));
      for (const k of [-1, 1]) {
        const p = c.clone().addScaledVector(s, k * q.w / 2).add(V(0, -(q.fold || 0) * q.w, 0));
        P.push(p.x, p.y, p.z); const n = up.clone().multiplyScalar(.6).add(c.clone().setY(c.y * .1).normalize().multiplyScalar(.6)).normalize(); N.push(n.x, Math.abs(n.y), n.z); U.push((k + 1) / 2, t);
      }
      if (i < seg) { const b = base + i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
export function particles(scene, n, size, color, opacity = .9) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3).fill(-9999), vel = new Float32Array(n * 3), life = new Float32Array(n);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tex = canvasTex(64, 64, c => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.4, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); });
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: tex, color, transparent: true, opacity, depthWrite: false })); p.frustumCulled = false; scene.add(p);
  let k = 0;
  return {
    emit(x, y, z, vx, vy, vz, l) { pos.set([x, y, z], k * 3); vel.set([vx, vy, vz], k * 3); life[k] = l; k = (k + 1) % n; },
    update(dt, grav = 9) { for (let i = 0; i < n; i++) if (life[i] > 0) { life[i] -= dt; vel[i * 3 + 1] -= grav * dt; for (let j = 0; j < 3; j++) pos[i * 3 + j] += vel[i * 3 + j] * dt; if (life[i] <= 0) pos[i * 3 + 1] = -9999; } g.attributes.position.needsUpdate = true; }
  };
}

// ---------- character ----------
// A pose is rig-independent: hip offset, three body rotations and ten limb directions.
// Space: the character faces +z, its LEFT is +x.
export const LIMBS = { lua: ['LeftArm', 'LeftForeArm'], lfa: ['LeftForeArm', 'LeftHand'], rua: ['RightArm', 'RightForeArm'], rfa: ['RightForeArm', 'RightHand'], lth: ['LeftUpLeg', 'LeftLeg'], lsh: ['LeftLeg', 'LeftFoot'], lft: ['LeftFoot', 'LeftToeBase'], rth: ['RightUpLeg', 'RightLeg'], rsh: ['RightLeg', 'RightFoot'], rft: ['RightFoot', 'RightToeBase'] };
const KEYS = Object.keys(LIMBS), Q = () => new THREE.Quaternion(), tq = Q(), tq2 = Q(), tv = V(), UP = V(0, 1, 0);
export const euler = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
export function newPose() {
  return { off: V(), hips: Q(), chest: Q(), head: Q(), lua: V(.28, -.95, .05).normalize(), lfa: V(.12, -.9, .35).normalize(), rua: V(-.28, -.95, .05).normalize(), rfa: V(-.12, -.9, .35).normalize(), lth: V(.05, -1, .03), lsh: V(.02, -1, -.04), lft: V(.1, -.55, .85).normalize(), rth: V(-.05, -1, .03), rsh: V(-.02, -1, -.04), rft: V(-.1, -.55, .85).normalize() };
}
export function mixPose(a, b, t, out = a) {
  out.off.lerpVectors(a.off, b.off, t);
  for (const k of ['hips', 'chest', 'head']) out[k].slerpQuaternions(a[k], b[k], t);
  for (const k of KEYS) { out[k].lerpVectors(a[k], b[k], t); if (out[k].lengthSq() < 1e-4) out[k].copy(b[k]); out[k].normalize(); }
  return out;
}
export const copyPose = (a, out = newPose()) => mixPose(a, a, 0, out);
export class Rig {
  constructor(model) {
    this.root = new THREE.Group(); this.root.add(model); this.b = {}; this.rl = {}; this.rw = {}; this.w = {};
    this.root.updateMatrixWorld(true);
    model.traverse(n => { if (n.isBone) this.b[n.name.replace('mixamorig', '')] = n; if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; } });
    for (const k in this.b) { this.rl[k] = this.b[k].quaternion.clone(); this.rw[k] = this.b[k].getWorldQuaternion(Q()); this.w[k] = Q(); }
    const P = k => this.b[k].getWorldPosition(V()); this.P0 = P;
    this.hip0 = P('Hips'); this.hpInv = this.b.Hips.parent.matrixWorld.clone().invert(); this.hpq = this.b.Hips.parent.getWorldQuaternion(Q());
    this.upl = { l: P('LeftUpLeg').sub(this.hip0), r: P('RightUpLeg').sub(this.hip0) };
    this.L1 = P('LeftUpLeg').distanceTo(P('LeftLeg')); this.L2 = P('LeftLeg').distanceTo(P('LeftFoot'));
    this.ankle = P('LeftFoot').y; this.scale = this.hip0.y / 1.03; this.fist = 0;
  }
  set(name, parentW, worldQ) { this.w[name].copy(worldQ); this.b[name].quaternion.copy(tq2.copy(parentW).invert().multiply(worldQ)); }
  apply(p) {
    // a broken number must never make a character vanish: fall back to the last good pose
    let sum = p.off.x + p.off.y + p.off.z + p.hips.x + p.hips.w + p.chest.x + p.chest.w + p.head.x + p.head.w; for (const k of KEYS) sum += p[k].x + p[k].y + p[k].z;
    if (!Number.isFinite(sum)) { if (this.good) copyPose(this.good, p); else return; } else this.good = copyPose(p, this.good || newPose());
    const { w, rw, rl, b } = this;
    b.Hips.position.copy(tv.copy(p.off).multiplyScalar(this.scale).add(this.hip0).applyMatrix4(this.hpInv));
    this.set('Hips', this.hpq, Q().copy(p.hips).multiply(rw.Hips));
    let par = 'Hips';
    ['Spine', 'Spine1', 'Spine2'].forEach((n, i) => { this.set(n, w[par], Q().slerpQuaternions(p.hips, p.chest, (i + 1) / 3).multiply(rw[n])); par = n; });
    this.set('Neck', w.Spine2, Q().slerpQuaternions(p.chest, p.head, .5).multiply(rw.Neck)); this.set('Head', w.Neck, Q().copy(p.head).multiply(rw.Head));
    for (const s of ['Left', 'Right']) this.set(s + 'Shoulder', w.Spine2, Q().copy(p.chest).multiply(rw[s + 'Shoulder']));
    for (const k of KEYS) {
      const [n, c] = LIMBS[k], pw = w[b[n].parent.name.replace('mixamorig', '')], w0 = Q().copy(pw).multiply(rl[n]);
      tv.copy(b[c].position).normalize().applyQuaternion(w0);
      this.set(n, pw, tq.setFromUnitVectors(tv, p[k]).multiply(w0));
    }
  }
  hipPos(p) { return p.off.clone().multiplyScalar(this.scale).add(this.hip0); }
  // Bend one leg so the ankle lands on `target` (metres, character space).
  leg(p, s, target, knee = V(0, 0, 1)) {
    const a = this.hipPos(p).add(this.upl[s].clone().applyQuaternion(p.hips)), d = target.clone().sub(a), D = clamp(d.length(), .15, (this.L1 + this.L2) * .999); d.normalize();
    const k = knee.clone().addScaledVector(d, -knee.dot(d)).normalize(), c = clamp((this.L1 ** 2 + D * D - this.L2 ** 2) / (2 * this.L1 * D), -1, 1);
    p[s + 'th'].copy(d).multiplyScalar(c).addScaledVector(k, Math.sqrt(1 - c * c)).normalize();
    const kp = a.clone().addScaledVector(p[s + 'th'], this.L1); p[s + 'sh'].copy(a.addScaledVector(d, D).sub(kp)).normalize();
  }
  grip(names = ['Right'], amt = 1) {
    for (const s of names) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const i of [1, 2, 3]) { const n = s + 'Hand' + f + i; if (this.b[n]) this.b[n].quaternion.copy(this.rl[n]).multiply(euler(amt * 1.15, 0, 0)); }
  }
  read() { // measure the current pose of an animated skeleton
    const p = newPose(); this.root.updateMatrixWorld(true);
    const d = n => this.b[n].getWorldQuaternion(Q()).multiply(this.rw[n].clone().invert());
    p.hips.copy(d('Hips')); p.chest.copy(d('Spine2')); p.head.copy(d('Head')); p.off.copy(this.P0('Hips').sub(this.hip0)).divideScalar(this.scale);
    for (const k of KEYS) p[k].copy(this.P0(LIMBS[k][1])).sub(this.P0(LIMBS[k][0])).normalize(); return p;
  }
  hand(s = 'Right', out = V()) { return this.b[s + 'Hand'].getWorldPosition(out); }
}
export const assets = { clips: {} };
export async function loadAssets(progress) {
  const L = new GLTFLoader(), sizes = [3276888, 2930032], got = [0, 0];
  const load = (f, i) => L.loadAsync(f, e => { got[i] = e.loaded; progress(clamp((got[0] + got[1]) / (sizes[0] + sizes[1]))); });
  const [m, x] = await Promise.all([load('models/Michelle.glb', 0), load('models/Xbot.glb', 1)]);
  assets.hero = m.scene; assets.bot = x.scene;
  m.scene.traverse(n => { if (n.isMesh) { n.material.envMapIntensity = .7; n.material.roughness = Math.max(n.material.roughness, .6); } });
  const looks = { Beta_Surface: [0x15181c, .32, .55], Beta_Joints: [0xff5a36, .4, .2] };
  x.scene.traverse(n => { if (n.isMesh) { const [c, r, mt] = looks[n.name] || looks.Beta_Surface; n.material = new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: mt, clearcoat: .8, clearcoatRoughness: .25 }); } });
  const rig = new Rig(cloneRig(x.scene)), mixer = new THREE.AnimationMixer(rig.root.children[0]);
  for (const name of ['idle', 'walk', 'run']) {
    const clip = x.animations.find(a => a.name === name), act = mixer.clipAction(clip), N = 28; mixer.stopAllAction(); act.play();
    assets.clips[name] = Array.from({ length: N }, (_, i) => { mixer.setTime(clip.duration * i / N); return rig.read(); });
  }
}
// phase 0..1 through one loop of a clip
export function clipPose(name, phase, out) { const c = assets.clips[name], f = ((phase % 1) + 1) % 1 * c.length, i = Math.floor(f); return mixPose(c[i % c.length], c[(i + 1) % c.length], f - i, out); }
export const hero = () => { const r = new Rig(cloneRig(assets.hero)); return r; };
export const bot = () => new Rig(cloneRig(assets.bot));
// A puffy jacket or top, grown from the character's own body so it moves with her.
export function jacket(rig, color, { bones = /Spine|Shoulder|Arm/, puff = .02, rough = .55, waist = 9 } = {}) {
  let src; rig.root.traverse(n => { if (n.isSkinnedMesh && !src) src = n; });
  const g = src.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, N = pos.count, keep = new Uint8Array(N), out = new Float32Array(N * 3); g.computeBoundingBox();
  const b = g.boundingBox, size = Math.max(b.max.y - b.min.y, b.max.z - b.min.z), names = src.skeleton.bones.map(x => x.name.replace('mixamorig', ''));
  const ax = b.max.y - b.min.y >= size ? 'Y' : 'Z', high = i => { const f = (pos['get' + ax](i) - b.min[ax.toLowerCase()]) / size; return f; };
  for (let i = 0; i < N; i++) { let w = 0; for (let k = 0; k < 4; k++) if (bones.test(names[si.getComponent(i, k)]) || names[si.getComponent(i, k)] === 'Hips' && high(i) > waist) w += sw.getComponent(i, k); keep[i] = w > .5 ? 1 : 0; const y = i, q = puff * size / 1.65 * (1 + .25 * Math.sin(pos.getY(i) / size * 160)); out[y * 3] = pos.getX(i) + nor.getX(i) * q; out[y * 3 + 1] = pos.getY(i) + nor.getY(i) * q; out[y * 3 + 2] = pos.getZ(i) + nor.getZ(i) * q; }
  const I = [], ix = g.index; for (let i = 0; i < ix.count; i += 3) { const [x, y, z] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (keep[x] && keep[y] && keep[z]) I.push(x, y, z); }
  const G = g.clone(); G.setAttribute('position', new THREE.BufferAttribute(out, 3)); G.setIndex(I); G.computeVertexNormals(); // seams keep the body's own normals
  G.setAttribute('normal', nor.clone());
  const m = new THREE.SkinnedMesh(G, new THREE.MeshPhysicalMaterial({ color, roughness: rough, sheen: .6, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; src.parent.add(m); m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale); m.bind(src.skeleton, src.bindMatrix); return m;
}
// Copy the player's real arms and body tilt on to the pose.
export function mimic(p, live, amt = 1, tilt = .8) {
  if (!live) return;
  for (const k of ['lua', 'lfa', 'rua', 'rfa']) if (live.vis[k] > .4) p[k].lerp(live[k], amt).normalize();
  tq.identity().slerp(live.chest, tilt * amt); p.chest.premultiply(tq); p.head.premultiply(tq2.identity().slerp(tq, .4));
}

// ---------- sound ----------
let ac, master, noiseBuf, beatT = 0, beatN = 0, music = null, wind;
const STYLES = {
  drive: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], open: [], perc: [], shake: [1, 3, 5, 7, 9, 11, 13, 15], bass: [0, 3, 6, 10, 12], chord: [2, 8], voice: [1, 1.26, 1.5], lead: [0, 0, 1, 0, 0, 1.5, 0, 0, 1.26, 0, 0, 1.5, 0, 0, 2, 0], wave: 'sine' },
  afro: { kick: [0, 6, 8, 14], snare: [3, 6, 11, 14], hat: [0, 2, 4, 8, 10, 12], open: [7], perc: [5, 9, 13], shake: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], bass: [0, 3, 7, 8, 11], chord: [4, 10], voice: [1, 1.2, 1.5, 1.8], lead: [1.5, 0, 0, 1.2, 0, 1, 0, 0, 1.8, 0, 1.5, 0, 0, 0, 0, 0, 0, 0], wave: 'triangle' },
  highlife: { kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14], open: [15], perc: [0, 3, 6, 10, 12], shake: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 4, 6, 8, 12, 14], chord: [2, 6, 10, 14], voice: [1, 1.26, 1.5], lead: [2, 0, 1.5, 1.68, 0, 1.5, 1.26, 0, 1.5, 0, 1.26, 1, 0, 1.12, 1.26, 0], wave: 'triangle' },
  house: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [1, 3, 5, 7, 9, 11, 13, 15], open: [2, 6, 10, 14], perc: [7, 15], shake: [], bass: [2, 3, 6, 7, 10, 11, 14], chord: [0, 3, 6, 10, 13], voice: [1, 1.2, 1.5, 2], lead: [0, 0, 0, 0, 2, 0, 1.8, 0, 1.5, 0, 0, 1.2, 0, 0, 1.5, 0], wave: 'square' },
  calm: { kick: [0], snare: [], hat: [], open: [], perc: [8], shake: [4, 12], bass: [0, 8], chord: [0], voice: [1, 1.26, 1.5, 1.89], lead: [0, 0, 1.5, 0, 0, 0, 1.26, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1.89, 0, 0, 0], wave: 'sine' }
};
export const sound = {
  on: true,
  start() {
    if (!ac) try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { return; } ac.resume();
  },
  tone(f, t = .15, type = 'sine', v = .3, to = f, when = 0) {
    if (!ac || !this.on) return; const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
    g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + t); o.connect(g).connect(master); o.start(s); o.stop(s + t);
  },
  noise(t = .2, f = 1000, v = .3, when = 0, type = 'bandpass') {
    if (!ac || !this.on) return; const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), s = ac.currentTime + when; n.buffer = noiseBuf; n.loop = true; b.type = type; b.frequency.value = f;
    g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + t); n.connect(b).connect(g).connect(master); n.start(s); n.stop(s + t);
  },
  coin() { this.tone(988, .08, 'triangle', .25); this.tone(1319, .22, 'triangle', .25, 1319, .07); },
  good() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .2, 'triangle', .22, f, i * .07)); },
  bad() { this.tone(200, .35, 'sawtooth', .2, 70); this.noise(.3, 400, .4); },
  hop() { this.tone(280, .22, 'sine', .3, 620); },
  hit(p = 1) { this.tone(420, .09, 'triangle', .5, 140); this.noise(.06, 1800, .5 * p); },
  punch(p = 1) { this.tone(150, .16, 'sine', .7 * p, 45); this.noise(.07, 900, .6 * p); this.noise(.04, 2600, .3 * p); },
  slice() { this.noise(.09, 4200, .4, 0, 'highpass'); this.tone(900, .1, 'sine', .14, 1700); this.noise(.12, 700, .35, .04); },
  boom() { this.tone(90, .7, 'sine', .9, 28); this.noise(.6, 300, .9, 0, 'lowpass'); },
  bell(n = 1) { for (let i = 0; i < n; i++) { this.tone(1180, .9, 'sine', .3, 1175, i * .28); this.tone(2790, .5, 'sine', .12, 2780, i * .28); } },
  crowd(v = .3) { this.noise(1.6, 900, v); this.noise(1.1, 1600, v * .6, .1); },
  wind(v) {
    if (!ac) return; if (!wind) { const n = ac.createBufferSource(), b = ac.createBiquadFilter(); wind = ac.createGain(); wind.gain.value = 0; n.buffer = noiseBuf; n.loop = true; b.type = 'lowpass'; b.frequency.value = 700; n.connect(b).connect(wind).connect(master); n.start(); }
    wind.gain.setTargetAtTime(this.on ? v : 0, ac.currentTime, .15);
  },
  play(m) { music = m; beatN = 0; beatT = m.clock ? 0 : ac ? ac.currentTime + .1 : 0; },
  stop() { music = null; this.wind(0); try { window.RubixApp?.hush?.(); speechSynthesis.cancel(); } catch (e) { } },
  tick() { // plays the beat, scheduled just ahead. Styles are original patterns.
    if (!ac || !music) return; const clk = music.clock ? music.clock() : ac.currentTime; if (!music.clock && beatT < clk - .5) beatT = clk;
    while (beatT < clk + .15) {
      const w = Math.max(0, beatT - clk), s = beatN % 16, bar = Math.floor(beatN / 16), r = music.bass[bar % music.bass.length], st = STYLES[music.style] || STYLES.drive, hit = k => st[k].includes(s), vol = music.vol || 1;
      if (hit('kick')) this.tone(135, .2, 'sine', .55 * vol, 42, w); if (hit('snare')) { this.noise(.14, 1900, .26 * vol, w); this.tone(210, .07, 'triangle', .14 * vol, 130, w); } if (hit('hat')) this.noise(.035, 8500, .1 * vol, w, 'highpass'); if (hit('open')) this.noise(.16, 7000, .08 * vol, w, 'highpass'); if (hit('perc')) this.tone(620, .06, 'triangle', .16 * vol, 480, w); if (hit('shake')) this.noise(.05, 5200, .07 * vol, w);
      if (hit('bass')) this.tone(r, .2, 'triangle', .3 * vol, r, w); if (hit('chord')) for (const k of st.voice) this.tone(r * 4 * k, .17, 'sawtooth', .035 * vol, r * 4 * k, w);
      const l = st.lead[(beatN + (bar % 2) * 5) % st.lead.length]; if (l && bar % 4 !== 3) this.tone(r * 4 * l, .16, st.wave, .085 * vol, r * 4 * l, w);
      beatT += 60 / music.bpm / 4; beatN++;
    }
  },
  say(t) { if (!this.on) return; if (window.RubixApp?.say) return window.RubixApp.say(t); try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }
};

// ---------- palm trees (shared by tennis and running) ----------
let frondTex;
export function palms(scene, spots) {
  frondTex = canvasTex(256, 1024, (g, w, h) => {
    for (let i = 0; i < 95; i++) { const t = i / 95, y = h * (1 - t * .97) - 4, L = Math.sin(Math.min(1, t * 1.5 + .12) * Math.PI * .5) * (1 - t * t * .75) * 118; for (const s of [-1, 1]) { const j = rand(-6, 6), c = pick(['#3f7a2c', '#4f8f35', '#5d9c3c', '#35692a', '#7aa845']); g.fillStyle = c; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * .6, y - 26 + j, w / 2 + s * L, y - 46 + j); g.quadraticCurveTo(w / 2 + s * L * .5, y - 8 + j, w / 2, y + 7); g.fill(); } }
    g.strokeStyle = '#9aa85a'; g.lineWidth = 9; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 20); g.stroke();
  });
  const q = []; for (let i = 0; i < 24; i++) { const a = i * 2.4, e = lerp(-.25, 1.05, i / 24), l = rand(2.7, 3.4); q.push({ o: V(Math.sin(a) * .12, 0, Math.cos(a) * .12), d: V(Math.sin(a), e, Math.cos(a)), l, w: 1.05, droop: 1.3 + (1 - i / 24) * .9 }); }
  const fr = new THREE.InstancedMesh(leafCards(q, 9), new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: .35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .65 }), spots.length);
  const tg = new THREE.CylinderGeometry(.13, .24, 7, 24, 60), p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 3.5, b = (y / 7) ** 2 * 1.1, r = 1 + .09 * (((y * 5) % 1 + 1) % 1); p.setXYZ(i, p.getX(i) * r + b, y, p.getZ(i) * r); } tg.computeVertexNormals();
  const tr = new THREE.InstancedMesh(tg, mat('#8a7258', .95), spots.length), d = new THREE.Object3D(), data = spots.map(s => ({ s, r: rand(6.28), k: rand(.85, 1.25), ph: rand(6) })); fr.castShadow = tr.castShadow = true; fr.frustumCulled = tr.frustumCulled = false; scene.add(fr, tr);
  const put = i => { const o = data[i]; d.position.set(...o.s); d.rotation.set(0, o.r, 0); d.scale.setScalar(o.k); d.updateMatrix(); tr.setMatrixAt(i, d.matrix); tr.instanceMatrix.needsUpdate = true; };
  data.forEach((_, i) => put(i));
  return { data, put, update(t) { data.forEach((o, i) => { d.position.set(o.s[0] + Math.cos(o.r) * 1.1 * o.k, o.s[1] + 6.95 * o.k, o.s[2] - Math.sin(o.r) * 1.1 * o.k); d.rotation.set(Math.sin(t * 1.1 + o.ph) * .04, o.r, Math.sin(t * .9 + o.ph) * .05); d.scale.setScalar(o.k); d.updateMatrix(); fr.setMatrixAt(i, d.matrix); }); fr.instanceMatrix.needsUpdate = true; } };
}
