// Boxing body shapes, shared by the player, the opponent and the punch tests.
import * as E from './engine.js';
const { V, euler, clamp, lerp } = E;
const N = (x, y, z) => V(x, y, z).normalize();
// Left-hand versions: [upper arm, forearm, body turn]. The right hand is the mirror image.
export const GUARD = [N(.3, -.85, .35), N(-.3, .8, .5), 0];
export const PUNCH = {
  jab: { wind: [N(.35, -.8, .2), N(-.25, .75, .6), -.15], hit: [N(-.12, -.06, 1), N(-.1, .02, 1), .35] },
  hook: { wind: [N(.75, -.55, -.1), N(-.1, .45, .9), -.45], hit: [N(.55, -.05, .85), N(-.95, .08, .35), .7] },
  upper: { wind: [N(.35, -.92, -.15), N(-.1, -.05, 1), -.35], hit: [N(-.05, -.35, .93), N(-.15, .93, .35), .45] }
};
export function boxPose(rig, p, base, { punch = null, hand = 'l', u = 0, crouch = 0, lean = 0, bob = 0, guard = 1, stagger = 0 } = {}) {
  E.copyPose(base, p); const A = rig.ankle, cr = .07 + crouch * .4 + Math.abs(Math.sin(bob)) * .02;
  p.off.set(-lean * .12, -cr, -.03 - crouch * .12); p.hips.copy(euler(.06 + crouch * .35 - stagger * .2, 0, 0)); let yaw = 0;
  for (const s of ['l', 'r']) {
    const m = s === 'l' ? 1 : -1, put = (k, v) => p[k].set(v.x * m, v.y, v.z).normalize(), rest = [base.lua, base.lfa, 0], g = guard ? GUARD : rest; let a = g[0].clone(), b = g[1].clone(), y = 0;
    if (punch && s === hand) { // u: 0 guard, .3 wound up, .55 contact, 1 back in guard
      const P = PUNCH[punch], mix = (q, r, t) => { t = E.smooth(t); a = q[0].clone().lerp(r[0], t); b = q[1].clone().lerp(r[1], t); y = lerp(q[2], r[2], t); };
      if (u < .3) mix(g, P.wind, u / .3); else if (u < .55) mix(P.wind, P.hit, (u - .3) / .25); else mix(P.hit, g, (u - .55) / .45);
      if (a.lengthSq() < .05) a.copy(P.hit[0]); yaw = -y * m;
    }
    put(s + 'ua', a); put(s + 'fa', b);
  }
  p.chest.copy(euler(.12 + crouch * .45 - stagger * .5, yaw, lean * .5)); p.head.copy(euler(-.02 - stagger * .5, yaw * .15, lean * .35));
  rig.leg(p, 'l', V(.2, A, .16), V(.3, 0, 1)); rig.leg(p, 'r', V(-.2, A, -.16), V(-.4, 0, 1)); return p;
}
