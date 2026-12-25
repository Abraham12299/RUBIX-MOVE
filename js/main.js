import * as THREE from 'three';
import * as E from './engine.js';
import * as T from './tracker.js';
import { snowGame } from './snow.js';
import { tennisGame } from './tennis.js';
import { runGame } from './run.js';

const $ = id => document.getElementById(id), body = document.body;
const GAMES = {
  snow: { make: snowGame, name: 'Snowboard', moves: [['Lean left or right', 'Steer the board'], ['Crouch', 'Go faster and duck under banners'], ['Jump', 'Clear logs'], ['Both arms up in the air', 'Spin for trick points']], keys: 'No camera: drag left or right to steer, swipe up to jump, swipe down to duck. Tap in the air to spin. On a keyboard use the arrow keys and Space.' },
  tennis: { make: tennisGame, name: 'Tennis', moves: [['Swing when the ring closes', 'Forehand or backhand'], ['Short swing at the net', 'Volley'], ['Hand up, then swing down', 'Smash the high ball'], ['Lean as you swing', 'Aim left or right']], keys: 'No camera: tap to swing, drag left or right to aim, swipe down to smash. On a keyboard use Space, the left and right arrows, and Up with Space to smash.', opt: ['Opponent', [['Easy', 0], ['Club', 1], ['Pro', 2]], 0] },
  run: { make: runGame, name: 'Morning Run', moves: [['Run on the spot', 'Your pace sets the speed'], ['Jump or squat', 'Hurdles and low bars'], ['Step or lean sideways', 'Collect fruit, dodge cones'], ['Follow the coach', 'Squats, jacks, high knees and more']], keys: 'No camera: you jog by yourself. Swipe up to jump, down to squat, drag to change lane, and tap once for each exercise you do. On a keyboard use the arrow keys and Space.', opt: ['Session', [['3 min', 3], ['6 min', 6], ['10 min', 10]], 3] }
};
let game = null, id = null, state = 'menu', paused = false, last = 0, cueT = 0, opt = {}, best = {};
try { best = JSON.parse(localStorage.getItem('rubix-move') || '{}'); } catch (e) { }

const show = s => { state = s; body.dataset.screen = s; if (s === 'play') body.dataset.play = 1; else delete body.dataset.play; };
let statKey = '';
const hud = {
  stats(a) { const k = JSON.stringify(a); if (k === statKey) return; statKey = k; $('stats').replaceChildren(...a.map(([l, v]) => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = v; s.textContent = l; d.append(b, s); return d; })); },
  cue(t, sub = '', time = 1.5) { $('cue').firstElementChild.textContent = t; $('cue').lastElementChild.textContent = sub; $('cue').className = 'on'; cueT = time; },
  task(t, n, frac) { $('task').hidden = !t; if (t) { $('taskName').textContent = t; $('taskNum').textContent = n; $('taskBar').style.width = E.clamp(frac) * 100 + '%'; } }
};
function bests() { for (const k in GAMES) $('best-' + k).textContent = best[k] ? 'Best ' + best[k] : 'Not played yet'; } bests();

// ---------- menu ----------
document.querySelectorAll('[data-game]').forEach(b => b.onclick = () => openGame(b.dataset.game));
function openGame(k) {
  id = k; const g = GAMES[k]; $('hName').textContent = g.name; $('hKeys').textContent = g.keys; $('hMsg').textContent = '';
  $('hMoves').replaceChildren(...g.moves.map(([a, b]) => { const li = document.createElement('li'), x = document.createElement('b'), y = document.createElement('span'); x.textContent = a; y.textContent = b; li.append(x, y); return li; }));
  const o = $('hOpt'); o.replaceChildren(); if (g.opt) { opt[k] ??= g.opt[2]; const l = document.createElement('span'); l.textContent = g.opt[0]; o.append(l, ...g.opt[1].map(([n, v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.ariaPressed = opt[k] === v; b.onclick = () => { opt[k] = v; openGame(k); }; return b; })); }
  $('how').style.setProperty('--pic', `url(img/${k}.jpg)`); show('how'); $('how').scrollTop = 0;
}
$('hBack').onclick = () => show('menu');
$('hCam').onclick = async () => {
  E.sound.start(); const m = $('hMsg'); m.textContent = 'Starting the camera and body tracker. The first time can take a little while...'; $('hCam').disabled = true;
  try { if (!T.cam.on) await T.startCamera($('video'), $('skel')); else T.recalibrate(); m.textContent = ''; begin(true); }
  catch (e) {
    T.stopCamera(); m.textContent = { NotAllowedError: 'The camera is blocked here. Allow the camera for this site in your browser settings, or play without it.', NotFoundError: 'No camera was found. You can still play without it.', NotReadableError: 'Another app is using the camera. Close it and try again.', Unavailable: 'This page cannot reach a camera. Open the game in Chrome or Safari from its https link, or play without it.' }[e.name] || 'The body tracker did not start (' + e.message + '). Try again, or play without the camera.';
  } $('hCam').disabled = false;
};
$('hTouch').onclick = () => { E.sound.start(); T.stopCamera(); begin(false); };

// ---------- play ----------
let loading = null;
const load = () => loading ||= E.loadAssets(p => $('bar').style.width = p * 100 + '%').catch(e => { loading = null; throw e; });
async function begin(useCam) {
  show('load'); try { await load(); } catch (e) { show('how'); $('hMsg').textContent = 'The 3D models did not load. Check your internet and try again.'; return; }
  await new Promise(r => setTimeout(r, 40)); drop(); game = GAMES[id].make({ hud, end: finish, option: opt[id], cam: useCam }); hud.task(null); E.resize(); E.renderer.compile(game.scene, E.camera); body.dataset.cam = useCam ? 1 : ''; show('play'); setPause(false);
  try { navigator.wakeLock?.request('screen').catch(() => { }); } catch (e) { }
}
function drop() {
  if (!game) return; E.sound.stop(); const keep = new Set(); for (const m of [E.assets.hero, E.assets.bot]) m.traverse(n => { if (n.isMesh) { keep.add(n.geometry); keep.add(n.material); } });
  game.scene.traverse(n => { if (n.geometry && !keep.has(n.geometry)) n.geometry.dispose(); if (n.isSkinnedMesh) n.skeleton.dispose(); for (const m of [n.material].flat()) if (m && !keep.has(m)) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } if (n.isDirectionalLight) n.dispose(); }); game.scene.environment?.dispose(); game = null; E.camera.up.set(0, 1, 0);
}
function finish({ score, title, stats, label = 'Score' }) {
  if (state !== 'play') return; const rec = score > (best[id] || 0); if (rec) { best[id] = score; try { localStorage.setItem('rubix-move', JSON.stringify(best)); } catch (e) { } bests(); }
  $('eTitle').textContent = title; $('eScore').textContent = score; $('eLabel').textContent = label + (rec ? ', a new best' : ''); $('eStats').replaceChildren(...stats.map(([l, v]) => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); s.textContent = l; b.textContent = v; d.append(s, b); return d; })); E.sound.good(); E.sound.play && E.sound.stop(); show('end');
}
$('eAgain').onclick = () => { T.recalibrate(); begin(T.cam.on); }; $('eMenu').onclick = $('pMenu').onclick = () => { drop(); T.stopCamera(); show('menu'); };
const setPause = p => { paused = p; $('pause').hidden = !p; }; $('bPause').onclick = () => setPause(true); $('pGo').onclick = () => { E.sound.start(); setPause(false); }; $('pCal').onclick = () => { T.recalibrate(); setPause(false); };
$('bSound').onclick = $('pSound').onclick = () => { E.sound.on = !E.sound.on; $('pSound').textContent = E.sound.on ? 'Sound is on' : 'Sound is off'; }; document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') setPause(true); });
$('stage').append(E.renderer.domElement); T.bindTouch($('stage')); addEventListener('resize', E.resize); E.resize();

function frame(ms) {
  requestAnimationFrame(frame); const real = (ms - last) / 1000, dt = Math.min(.05, real || 0); last = ms; if (window.__hold) return; T.pump(ms); if (state === 'play') step(dt, real);
}
function step(dt, real = dt) {
  const inp = T.readInput(dt), wait = T.cam.on && !T.cam.ready; $('calib').hidden = !wait || paused; if (wait) { $('calT').textContent = T.cam.seen ? T.cam.hint : 'Stand back so the camera sees your whole body'; $('calBar').style.width = (T.cam.hold || 0) * 100 + '%'; }
  $('lost').hidden = !(T.cam.on && T.cam.ready && !T.cam.seen) || paused;
  if (!paused && !wait && !(T.cam.on && !T.cam.seen)) { E.sound.tick(); game.update(dt, inp); E.autoQuality(real); if (cueT > 0 && (cueT -= dt) <= 0) $('cue').className = ''; }
  else if (wait && !game.shown) { game.update(.001, inp); game.shown = 1; }
  if (game && state === 'play') E.renderer.render(game.scene, E.camera);
}
requestAnimationFrame(frame); show('menu');
window.RUBIX = { step, input: T.input, get game() { return game; }, T, E, open: async (k, o) => { openGame(k); if (o !== undefined) opt[k] = o; await begin(false); } };
