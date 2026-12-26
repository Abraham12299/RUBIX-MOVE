// Saves your best run and replays it as a ghost. A ghost can be turned into text and sent to a friend.
export const STEP = .25;
const b64 = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cl = (v, m = 255) => Math.max(0, Math.min(m, Math.round(v)));
export class Recorder {
  constructor() { this.a = []; this.n = 0; this.pd = 0; }
  add(t, s) { while (t >= this.n * STEP) { const dd = cl((s.d - this.pd) * 20); this.pd += dd / 20; const sp = ((s.spin / 6.2832) % 1 + 1) % 1; this.a.push(dd, cl((s.u + 10) * 12), cl(s.air * 50), cl((s.lean + 1) * 100), cl(s.cr * 15, 15) << 4 | cl(sp * 15, 15)); this.n++; } }
  bytes() { return this.a; }
}
export class Ghost {
  constructor(g) { Object.assign(this, g); const a = typeof g.run === 'string' ? un(g.run) : g.run; this.p = []; let d = 0; for (let i = 0; i + 4 < a.length; i += 5) { d += a[i] / 20; this.p.push({ d, u: a[i + 1] / 12 - 10, air: a[i + 2] / 50, lean: a[i + 3] / 100 - 1, cr: (a[i + 4] >> 4) / 15, spin: (a[i + 4] & 15) / 15 * 6.2832 }); } }
  at(t) { const f = Math.max(0, Math.min(this.p.length - 1.001, t / STEP)), i = Math.floor(f), k = f - i, a = this.p[i], b = this.p[i + 1] || a, o = {}; for (const q of ['d', 'u', 'air', 'lean', 'cr']) o[q] = a[q] + (b[q] - a[q]) * k; let ds = b.spin - a.spin; if (ds < -3.1) ds += 6.2832; o.spin = a.spin + ds * k; return o; }
  timeAt(d) { let lo = 0, hi = this.p.length - 1; if (d >= this.p[hi].d) return this.time; while (hi - lo > 1) { const m = lo + hi >> 1; this.p[m].d < d ? lo = m : hi = m; } const a = this.p[lo], b = this.p[hi]; return (lo + (d - a.d) / Math.max(.01, b.d - a.d)) * STEP; }
}
const key = (sport, len) => `rubix-ghost-${sport}-${len}`;
export function load(sport, len) { try { const g = JSON.parse(localStorage.getItem(key(sport, len))); return g ? new Ghost(g) : null; } catch (e) { return null; } }
export function save(sport, len, name, time, bytes) { const g = { sport, len, name, time: +time.toFixed(2), run: b64(bytes) }; try { localStorage.setItem(key(sport, len), JSON.stringify(g)); } catch (e) { } return g; }
export function toText(sport, len) { try { const g = JSON.parse(localStorage.getItem(key(sport, len))); return g && ['RM1', g.sport, g.len, encodeURIComponent(g.name).replace(/\./g, '%2E'), String(g.time).replace('.', '_'), g.run].join('.'); } catch (e) { return null; } }
export function fromText(t) { // accepts a code, or a whole link or message with a code inside
  const m = /RM1\.(snow)\.(\d+)\.([^.\s]{0,90})\.(\d+(?:_\d+)?)\.([\w-]{40,20000})/.exec(t || ''); if (!m) return null; try { const g = new Ghost({ sport: m[1], len: +m[2], name: decodeURIComponent(m[3]).slice(0, 16), time: +m[4].replace('_', '.'), run: m[5] }); return [90, 180, 300].includes(g.len) && g.time > 20 && g.p.length > 40 && g.p.length < g.len * 12 ? g : null; } catch (e) { return null; }
}
