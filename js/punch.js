// Punch reader. The surest sign of a punch from the front is the elbow snapping up out of the guard.
// Feed it MediaPipe picture landmarks; it returns { hand:'l'|'r', type, power } on the frame a punch starts.
export const W = { dw: .3, wx: 1, v: .05, tog: .15 };
export class PunchReader {
  constructor() { this.reset(); }
  reset() { this.a = { l: null, r: null }; this.last = -9; this.wait = null; }
  feat(L, s, asp, T) {
    const [S, El, W] = s === 'l' ? [11, 13, 15] : [12, 14, 16], m = s === 'l' ? 1 : -1;
    return { lift: (L[S].y - L[El].y) / T, wy: (L[S].y - L[W].y) / T, wx: m * (L[W].x - L[S].x) * asp / T, ex: m * (L[El].x - L[S].x) * asp / T, vis: Math.min(L[W].visibility, L[El].visibility) };
  }
  update(L, asp, T, t) {
    const A = this.a, sc = {}, F = {}, bx = (L[11].x + L[12].x) / 2 * asp / T, by = (L[11].y + L[12].y) / 2 / T, bd = this.b || { x: bx, y: by, t }, bt = Math.max(.02, t - bd.t);
    // how fast the whole upper body is moving: ducking and weaving also lift the elbows
    this.sway = Math.max((this.sway || 0) * .6, Math.abs(bx - bd.x) / bt * .8, Math.abs(by - bd.y) / bt); this.b = { x: bx, y: by, t };
    for (const s of ['l', 'r']) {
      const f = F[s] = this.feat(L, s, asp, T), h = A[s] ||= { ref: { ...f }, prev: f, t, guard: 0, hist: [] }, dt = Math.max(.02, Math.min(.2, t - h.t));
      const guard = f.wy > -.62 && f.lift < -.27 && f.wy > f.lift - .02; // hand above elbow, elbow down
      h.vl = (f.lift - h.prev.lift) / dt; h.vw = Math.hypot(f.wx - h.prev.wx, f.wy - h.prev.wy) / dt;
      if (guard && h.vl < 1.2) { const k = Math.min(1, dt * 6); for (const q of ['lift', 'wy', 'wx', 'ex']) h.ref[q] += (f[q] - h.ref[q]) * k; h.guard = t; }
      h.hist.push([t, f]); while (h.hist.length && t - h.hist[0][0] > .45) h.hist.shift();
      h.d = f.lift - h.ref.lift; h.dw = f.wy - h.ref.wy; sc[s] = h.d + W.dw * Math.max(0, h.dw) + W.wx * Math.max(0, h.ref.wx - f.wx) + W.v * h.vw; h.prev = f; h.t = t;
    }
    // a punch waiting one frame, so the kind can be read from where the hand went
    if (this.wait && t - this.wait.t > .02) { const p = this.wait; this.wait = null; for (const q of ['l', 'r']) p.sc[q] = Math.max(p.sc[q], sc[q]); const hd = p.sc.l >= p.sc.r ? 'l' : 'r'; if (hd !== p.hand) { const z = A[hd]; p.hand = hd; p.ex0 = Math.max(...z.hist.map(q => q[1].ex)) - z.ref.ex; p.dip = z.ref.wy - Math.min(...z.hist.map(q => q[1].wy)); } return this.kind(p, F[p.hand], A[p.hand], t); }
    if (t - this.last < .24) return null;
    const s = sc.l >= sc.r ? 'l' : 'r', o = s === 'l' ? 'r' : 'l', h = A[s], b = A[o];
    // a moving body needs a bigger, sharper elbow lift before it counts
    this.low = this.low === undefined ? by : by < this.low ? by : this.low + (by - this.low) * .02;
    const ready = t - h.guard < .6 && F[s].vis > .3, move = Math.max(0, this.sway - .75) * .22 + (by - this.low > .28 ? .1 : 0), side = Math.abs(F[s].wx - h.ref.wx) * .4;
    const big = h.d > .08 && h.d + side > .185 + move && h.vl > .75 || h.d > .24 + move && h.vl > .3;
    const together = b.d > .75 * h.d && b.dw > .3 && h.dw > .3 && F[s].wy > .3 && F[o].wy > .3 && Math.abs(h.dw - b.dw) < W.tog; // both arms going up: a jump or jack, not a punch
    if (ready && big && !together && t - this.last > .3) { this.last = t; h.guard = -9; this.wait = { hand: s, t, sc, v: h.vl + h.vw * .4, sw: this.sway, dd: [h.d, h.vl, b.d, h.dw, b.dw], dip: h.ref.wy - Math.min(...h.hist.map(q => q[1].wy)), ex0: Math.max(...h.hist.map(q => q[1].ex)) - h.ref.ex }; }
    return null;
  }
  kind(p, f, h, t) {
    const up = f.wy - f.lift, out = p.ex0, type = up > .4 || up > .3 && p.dip > .1 ? 'upper' : out > .1 ? 'hook' : 'jab';
    return { hand: p.hand, type, power: Math.min(1, Math.max(.25, p.v / 7)), t, dbg: [up, out, f.wy, f.lift, f.wx, f.ex, p.dip, p.sw, ...p.dd].map(v => +v.toFixed(2)) };
  }
}
