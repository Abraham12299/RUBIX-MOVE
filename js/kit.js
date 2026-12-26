// Scenery and props shared by several games.
import * as THREE from 'three';
import * as E from './engine.js';
const { V, rand, pick, lerp, mat, mesh } = E;

// A crowd of people that bounces when it cheers.
export function crowd(scene, pts, light = 1) {
  const tones = ['#5a3825', '#7a4d32', '#3f271a', '#8d5c3e', '#c89272'], shirts = ['#f4482b', '#ffd21f', '#ffffff', '#14b8b0', '#2b6cd4', '#2d9d5c', '#e9518e', '#22262d', '#f2f2f2'], n = pts.length;
  const M = [new THREE.InstancedMesh(new THREE.CapsuleGeometry(.2, .34, 6, 14), mat('#fff', .85), n), new THREE.InstancedMesh(new THREE.SphereGeometry(.125, 20, 14), mat('#fff', .7), n), new THREE.InstancedMesh(new THREE.SphereGeometry(.135, 18, 12, 0, 6.3, 0, 1.65), mat('#fff', .95), n)], C = new THREE.Color(), d = new THREE.Object3D(), ph = pts.map(() => rand(6)); let T = 1;
  pts.forEach((p, i) => { M[0].setColorAt(i, C.set(pick(shirts)).multiplyScalar(light)); M[1].setColorAt(i, C.set(pick(tones)).multiplyScalar(light)); M[2].setColorAt(i, C.set(pick(['#15110f', '#15110f', '#2a1c14', '#ffd21f'])).multiplyScalar(light)); }); for (const m of M) { m.frustumCulled = false; scene.add(m); }
  const draw = (t, cheer) => { pts.forEach((p, i) => { const j = Math.max(0, Math.sin(t * 9 + ph[i])) * .22 * cheer; d.rotation.set(0, 0, Math.sin(t + ph[i]) * .04); d.position.set(p.x, p.y + j, p.z); d.updateMatrix(); M[0].setMatrixAt(i, d.matrix); d.position.y += .5; d.updateMatrix(); M[1].setMatrixAt(i, d.matrix); d.position.y += .02; d.updateMatrix(); M[2].setMatrixAt(i, d.matrix); }); for (const m of M) m.instanceMatrix.needsUpdate = true; }; draw(0, 0);
  return { update(dt, t, cheer) { if ((T += dt) > .05) { T = 0; draw(t, cheer); } } };
}
export function glove(color) {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color, roughness: .28, clearcoat: .9, clearcoatRoughness: .2, normalMap: E.bumpTex(128, 18, 1.5, [2, 2], 3), normalScale: new THREE.Vector2(.25, .25) }), w = mat('#f7f7f7', .6);
  const f = mesh(new THREE.SphereGeometry(.095, 48, 32), m, 0, .125, 0); f.scale.set(1, 1.18, .92); const p = mesh(new THREE.CapsuleGeometry(.074, .07, 12, 32), m, 0, .055, 0), th = mesh(new THREE.CapsuleGeometry(.034, .06, 10, 24), m, .07, .1, .045); th.rotation.z = -.35; const c = mesh(new THREE.CylinderGeometry(.066, .058, .08, 40), w, 0, -.02, 0); g.add(f, p, th, c); return g;
}
const q = new THREE.Quaternion(), up = V(0, 1, 0);
export function wear(rig, g, side, pose, back = .02) { // put a prop on a hand, pointing along the forearm
  rig.hand(side, g.position); const d = pose[side === 'Left' ? 'lfa' : 'rfa'].clone().applyQuaternion(rig.root.getWorldQuaternion(q)); g.quaternion.setFromUnitVectors(up, d); g.position.addScaledVector(d, back);
}
// Beach deck at sunrise: used for warm-ups, skipping rope and fruit.
export function deck(scene, { noon = false } = {}) {
  const sunDir = noon ? V(-.45, .6, -.55) : V(-.5, .22, -.84); scene.fog = new THREE.Fog(noon ? '#cfe6f2' : '#f6cfa8', 60, 420);
  E.makeSky(scene, noon ? { top: '#2b7fd0', mid: '#8fc8ee', low: '#e4f2f7', sunDir, sunColor: '#fff2d6', clouds: .8 } : { top: '#4a86c5', mid: '#f3b98c', low: '#ffdcae', sunDir, sunColor: '#ffc27a', clouds: .85, cloudColor: '#ffe6d2' }); scene.environmentIntensity = noon ? .55 : .65;
  const sun = E.makeSun(scene, noon ? sunDir : V(-.6, .55, -.2), noon ? '#fff0d8' : '#ffcf9c', 2.8, 7), planks = E.canvasTex(1024, 1024, (g, w, h) => { for (let i = 0; i < 8; i++) { const hue = rand(24, 32), l = rand(44, 56); g.fillStyle = `hsl(${hue},38%,${l}%)`; g.fillRect(i * 128, 0, 128, h); for (let k = 0; k < 70; k++) { g.strokeStyle = `hsla(${hue - 4},45%,${l - rand(6, 20)}%,${rand(.1, .4)})`; g.lineWidth = rand(.6, 2.4); g.beginPath(); let x = i * 128 + rand(128); g.moveTo(x, 0); for (let y = 0; y <= h; y += 64) g.lineTo(x + Math.sin(y * .01 + k) * 5, y); g.stroke(); } g.fillStyle = '#2a1a10'; g.fillRect(i * 128, 0, 5, h); } }, { repeat: [3, 3] });
  const wood = new THREE.MeshStandardMaterial({ map: planks, roughness: .72 }), f = mesh(new THREE.PlaneGeometry(14, 14), wood); f.rotation.x = -Math.PI / 2; scene.add(f); const edge = mesh(new THREE.BoxGeometry(14, .5, .2), mat('#6a4628', .8), 0, -.25, -7); scene.add(edge);
  const white = mat('#f6f1e6', .6); for (let x = -7; x <= 7; x += 1.75) scene.add(mesh(new THREE.CylinderGeometry(.05, .05, .95, 24), white, x, .47, -6.9), mesh(new THREE.SphereGeometry(.075, 24, 16), white, x, .97, -6.9)); for (const y of [.5, .85]) { const r = mesh(new THREE.CylinderGeometry(.028, .028, 14, 16), white, 0, y, -6.9); r.rotation.z = Math.PI / 2; scene.add(r); }
  const sand = mesh(new THREE.PlaneGeometry(260, 40), new THREE.MeshStandardMaterial({ color: '#edd0a0', roughness: .95, normalMap: E.bumpTex(256, 14, 6, [60, 10]) }), 0, -.6, -8); sand.rotation.x = -Math.PI / 2 + .02; scene.add(sand);
  const wn = new THREE.TextureLoader().load('img/waternormals.jpg'); wn.wrapS = wn.wrapT = THREE.RepeatWrapping; wn.repeat.set(110, 70); const sea = mesh(new THREE.PlaneGeometry(1400, 800), new THREE.MeshPhysicalMaterial({ color: noon ? '#1391ad' : '#1c7f96', roughness: .12, metalness: .15, normalMap: wn, normalScale: new THREE.Vector2(.65, .65), envMapIntensity: 1.6 }), 0, -.95, -423, false); sea.rotation.x = -Math.PI / 2; scene.add(sea);
  const palms = E.palms(scene, [[-9, -.6, -9], [-12, -.6, -12], [-15, -.6, -8], [9.5, -.6, -10], [12.5, -.6, -13], [16, -.6, -9], [-19, -.6, -14], [20, -.6, -15], [-8.5, -.6, -1], [9, -.6, -2]]);
  return { sun, wood, update(t) { palms.update(t); wn.offset.set(t * .01, t * .017); } };
}
export const flip = v => V(-v.x, v.y, v.z);
export function mirror(p, out = E.newPose()) { // left becomes right, for a coach who faces you
  E.copyPose(p, out); for (const [a, b] of [['lua', 'rua'], ['lfa', 'rfa'], ['lth', 'rth'], ['lsh', 'rsh'], ['lft', 'rft']]) { const l = flip(p[a]), r = flip(p[b]); out[a].copy(r); out[b].copy(l); }
  for (const k of ['hips', 'chest', 'head']) { out[k].y *= -1; out[k].z *= -1; } out.off.x *= -1; return out;
}
// How closely the player's real arms match a pose, 0 to 1.
export function match(live, p) { if (!live) return 0; let s = 0, n = 0; for (const k of ['lua', 'lfa', 'rua', 'rfa']) { if (live.vis[k] < .3) continue; const a = live[k], b = p[k], la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y); if (lb < .35) continue; s += (a.x * b.x + a.y * b.y) / (Math.max(la, .3) * lb); n++; } return n ? Math.max(0, s / n) : .7; }
