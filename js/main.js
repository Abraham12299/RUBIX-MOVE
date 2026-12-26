import * as THREE from 'three';
import * as E from './engine.js';
import * as T from './tracker.js';
import { snowGame, clock } from './snow.js';
import { tennisGame } from './tennis.js';
import { runGame } from './run.js';
import { boxGame } from './box.js';
import { goalGame } from './goal.js';
import { ropeGame } from './rope.js';
import { fruitGame } from './fruit.js';
import { danceGame, SONGS } from './dance.js';
import { stretchGame } from './stretch.js';
import * as G from './ghost.js';

const SITE = 'https://abraham12299.github.io/RUBIX-MOVE/', $ = id => document.getElementById(id), body = document.body, ONOFF = [['On', 1], ['Off', 0]], LEVEL = [['Easy', 0], ['Club', 1], ['Pro', 2]];
const GAMES = {
  snow: { make: o => snowGame({ ...o, race: o.o.race, ghost: !!o.o.ghost, bot: !!o.o.bot, level: o.o.level, rival, name: me() }), name: 'Snowboard', moves: [['Lean left or right', 'Steer the board'], ['Crouch', 'Go faster, duck under banners'], ['Jump', 'Clear logs'], ['Arms up in the air', 'Spin']], keys: 'No camera: drag left or right to steer, swipe up to jump, swipe down to duck. Keyboard: arrow keys and Space.', opts: [['race', 'Ride', [['Race 90 s', 90], ['3 min', 180], ['5 min', 300], ['Free ride', 0]], 90], ['ghost', 'Ghost', ONOFF, 1], ['bot', 'RUBIX Bot', ONOFF, 1], ['level', 'Bot speed', LEVEL, 0]] },
  box: { make: o => boxGame({ ...o, option: o.o.level }), name: 'Boxing', moves: [['Hands up by your face', 'Guard'], ['Jab, hook, uppercut', 'All three are read from your arms'], ['Lean or crouch', 'Slip and duck his punches'], ['Hit back after a dodge', 'Counter for nearly double damage']], keys: 'No camera: tap left or right to punch, swipe up for an uppercut, drag sideways to lean, swipe down to duck. Keyboard: F and J punch, G and H hook, arrows dodge.', opts: [['level', 'Opponent', LEVEL, 0]] },
  tennis: { make: o => tennisGame({ ...o, option: o.o.level }), name: 'Tennis', moves: [['Stay in one spot', 'She runs to the ball herself'], ['Swing when the ring closes', 'Forehand, backhand, volley'], ['Lean as you swing', 'Aim left or right'], ['Hand up, then swing down', 'Smash the high ball']], keys: 'No camera: tap to swing, or swipe left or right to swing and aim. Keyboard: Space to swing, arrow keys to aim.', opts: [['level', 'Opponent', LEVEL, 0]] },
  run: { make: o => runGame({ ...o, option: o.o.mins, ghost: !!o.o.ghost }), name: 'Morning Run', moves: [['Run on the spot', 'Your pace sets the speed'], ['Jump or squat', 'Hurdles and low bars'], ['Step or lean sideways', 'Collect fruit, dodge cones'], ['Follow the coach', 'Squats, jacks, high knees and more']], keys: 'No camera: tap quickly to run, swipe up to jump, down to squat, drag to change lane. Keyboard: Space to run, arrows to move.', opts: [['mins', 'Session', [['3 min', 3], ['6 min', 6], ['10 min', 10]], 3], ['ghost', 'Ghost', ONOFF, 1]] },
  goal: { make: o => goalGame({ ...o, option: o.o.level }), name: 'Goalkeeper', moves: [['Step or lean sideways', 'Move along the line'], ['Go further', 'Full dive'], ['Reach with your hands', 'They stop the ball'], ['Jump', 'Tip high shots over']], keys: 'No camera: drag left or right to move and dive, swipe up to jump. Keyboard: arrow keys.', opts: [['level', 'Striker', LEVEL, 0]] },
  rope: { make: o => ropeGame({ ...o, option: o.o.level }), name: 'Skipping Rope', moves: [['Small jumps', 'Once each time the rope lands'], ['Listen for the swish', 'It keeps your timing'], ['Arms up', 'Bonus points'], ['Three trips', 'And the rope wins']], keys: 'No camera: tap to jump. Keyboard: Space.', opts: [['level', 'Rope speed', LEVEL, 0]] },
  dance: { make: o => danceGame({ ...o, option: o.o.song }), name: 'Dance', moves: [['Face RUBIX Bot', 'Copy him like a mirror'], ['Hit each move on the beat', 'Perfect or Good'], ['Do not break the combo', 'Points grow each time'], ['Use your whole body', 'Get low when he does']], keys: 'No camera: swipe the way the arrow shows, tap for the dot. Keyboard: arrow keys and Space.', opts: [['song', 'Song', SONGS.map((x, i) => [x.name, i]), 0]] },
  fruit: { make: o => fruitGame({ ...o, option: o.o.secs }), name: 'Fruit Slash', moves: [['Swipe your hands', 'Slice the fruit'], ['Two or more at once', 'Combo points'], ['Do not touch bombs', 'They cost 40 points'], ['Use both hands', 'You will need them']], keys: 'No camera: swipe across the fruit with your finger or mouse.', opts: [['secs', 'Time', [['60 s', 60], ['90 s', 90], ['3 min', 180]], 60]] }
};
let rival = null; const me = () => ($('hWho').value.trim() || 'Friend').slice(0, 16);
let game = null, id = null, state = 'menu', paused = false, last = 0, cueT = 0, opt = {}, best = {}, phase = 'game', warm = 1;
try { best = JSON.parse(localStorage.getItem('rubix-move') || '{}'); } catch (e) { }

const show = s => { state = s; body.dataset.screen = s; if (s === 'play') body.dataset.play = 1; else delete body.dataset.play; };
let statKey = '';
const hud = {
  stats(a) { const k = JSON.stringify(a); if (k === statKey) return; statKey = k; $('stats').replaceChildren(...a.map(([l, v]) => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = v; s.textContent = l; d.append(b, s); return d; })); },
  cue(t, sub = '', time = 1.5) { $('cue').firstElementChild.textContent = t; $('cue').lastElementChild.textContent = sub; $('cue').className = 'on'; cueT = time; },
  flash(c) { const f = $('flash'); f.style.background = c; f.className = ''; void f.offsetWidth; f.className = 'on'; },
  bars(a) { $('bars').hidden = !a; if (a) a.forEach(([n, v], i) => { const d = $('bars').children[i]; d.firstElementChild.textContent = n; d.lastElementChild.firstElementChild.style.width = Math.max(0, v) + '%'; }); },
  move(t, arrow) { $('move').hidden = !t; if (t) { $('move').firstElementChild.textContent = arrow; $('move').lastElementChild.textContent = t; } },
  progress(f, others = []) { const p = $('prog'); p.hidden = f === null; if (f === null) return; while (p.children.length < others.length + 1) p.append(document.createElement('i')); [...p.children].forEach((e, i) => { const [v, c] = i < others.length ? others[i] : [f, '#fff']; e.hidden = i > others.length; e.style.left = v * 100 + '%'; e.style.background = c; e.className = i === others.length ? 'me' : ''; }); },
  task(t, n, frac) { $('task').hidden = !t; if (t) { $('taskName').textContent = t; $('taskNum').textContent = n; $('taskBar').style.width = E.clamp(frac) * 100 + '%'; } }
};
function bests() { for (const k in GAMES) $('best-' + k).textContent = best[k] ? 'Best ' + (best[k].text ?? best[k]) : 'Not played yet'; } bests();

// ---------- menu ----------
document.querySelectorAll('[data-game]').forEach(b => b.onclick = () => openGame(b.dataset.game));
function choice(label, list, value, set) { const r = document.createElement('div'), l = document.createElement('span'); l.textContent = label; r.append(l, ...list.map(([n, v]) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = n; x.ariaPressed = value === v; x.onclick = () => { set(v); [...r.querySelectorAll('button')].forEach(y => y.ariaPressed = y === x); refresh(); }; return x; })); return r; }
function refresh() { const o = opt[id], race = id === 'snow' && o.race; document.querySelectorAll('#hOpt [data-k=ghost],#hOpt [data-k=bot],#hOpt [data-k=level]').forEach(e => { if (id === 'snow') e.hidden = !race || e.dataset.k === 'level' && !o.bot; }); $('hFriend').hidden = !race; if (id === 'snow') { const g = race && G.load('snow', race); $('hGhost').textContent = rival ? 'Racing ' + rival.name + ': ' + clock(rival.time) + ' over ' + rival.len / 60 + ' min' : g ? 'Your ghost to beat: ' + clock(g.time) : 'Finish a race to make your first ghost.'; $('hSend').hidden = !g; } }
function openGame(k) {
  id = k; const g = GAMES[k]; $('hName').textContent = g.name; $('hKeys').textContent = g.keys; $('hMsg').textContent = '';
  $('hMoves').replaceChildren(...g.moves.map(([a, b]) => { const li = document.createElement('li'), x = document.createElement('b'), y = document.createElement('span'); x.textContent = a; y.textContent = b; li.append(x, y); return li; }));
  const o = opt[k] ||= Object.fromEntries(g.opts.map(q => [q[0], q[3]])); $('hOpt').replaceChildren(...g.opts.map(([key, label, list]) => { const r = choice(label, list, o[key], v => { o[key] = v; if (key === 'race') rival = rival?.len === v ? rival : null; }); r.dataset.k = key; return r; }), choice('Warm-up first', ONOFF, warm, v => warm = v));
  refresh(); $('how').style.setProperty('--pic', `url(img/${k}.jpg)`); show('how'); $('how').scrollTop = 0;
}
// ---------- ghosts from friends ----------
function takeGhost(text) { const g = G.fromText(text); if (!g) return false; rival = g; openGame('snow'); opt.snow.race = g.len; openGame('snow'); $('hMsg').textContent = g.name + ' challenges you: beat ' + clock(g.time) + '. The ghost is loaded.'; return true; }
$('hPasteGo').onclick = () => { if (!takeGhost($('hPaste').value)) $('hMsg').textContent = 'That does not look like a ghost. Copy the whole message your friend sent and paste it again.'; else $('hPaste').value = ''; };
async function sendGhost(len, where) { const code = G.toText('snow', len); if (!code) return; const g = G.load('snow', len), text = `Beat my RUBIX MOVE snowboard run: ${clock(g.time)}. Open this link, or paste it into the game: ${SITE}#${code}`; if (window.RubixApp?.share) return window.RubixApp.share(text); try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text); where.textContent = 'Copied. Paste it to your friend on WhatsApp.'; } catch (e) { $('hPaste').value = text; where.textContent = 'Could not copy by itself. The message is in the box on the Snowboard page, ready to copy.'; } }
$('hSend').onclick = () => sendGhost(opt.snow.race, $('hMsg')); try { $('hWho').value = localStorage.getItem('rubix-name') || ''; } catch (e) { } $('hWho').onchange = () => { try { localStorage.setItem('rubix-name', $('hWho').value.trim().slice(0, 16)); } catch (e) { } };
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
async function begin(useCam, what = warm ? 'warm' : 'game') {
  phase = what;   show('load'); try { await load(); } catch (e) { show('how'); $('hMsg').textContent = 'The 3D models did not load. Check your internet and try again.'; return; }
  await new Promise(r => setTimeout(r, 40)); drop(); T.cam.lock = false; statKey = ''; hud.bars(null); hud.move(null); hud.progress(null); $('skip').hidden = phase === 'game'; $('skip').textContent = phase === 'cool' ? 'Skip cool-down' : 'Skip warm-up'; $('cue').className = '';
  game = phase === 'game' ? GAMES[id].make({ hud, end: finish, o: opt[id], cam: useCam }) : stretchGame({ hud, end: () => phase === 'cool' ? show('end') : begin(T.cam.on, 'game'), sport: id, cool: phase === 'cool', cam: useCam }); hud.task(null); E.resize(); E.renderer.compile(game.scene, E.camera); body.dataset.cam = useCam ? 1 : ''; show('play'); setPause(false);
  try { navigator.wakeLock?.request('screen').catch(() => { }); } catch (e) { }
}
function drop() {
  if (!game) return; E.sound.stop(); const keep = new Set(); for (const m of [E.assets.hero, E.assets.bot]) m.traverse(n => { if (n.isMesh) { keep.add(n.geometry); keep.add(n.material); } });
  game.scene.traverse(n => { if (n.geometry && !keep.has(n.geometry)) n.geometry.dispose(); if (n.isSkinnedMesh) n.skeleton.dispose(); for (const m of [n.material].flat()) if (m && !keep.has(m)) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } if (n.isDirectionalLight) n.dispose(); }); game.scene.environment?.dispose(); game = null; E.camera.up.set(0, 1, 0);
}
let shareLen = 0;
function finish({ score, raw, record, title, stats, label = 'Score', share }) {
  if (state !== 'play' || phase !== 'game') return; const val = raw ?? score, old = best[id]?.v ?? (typeof best[id] === 'number' ? best[id] : 0), rec = record ?? val > old; if (val > old) { best[id] = { v: val, text: String(score) }; try { localStorage.setItem('rubix-move', JSON.stringify(best)); } catch (e) { } bests(); }
  shareLen = share?.len || 0; $('eShare').hidden = !shareLen; $('eMsg').textContent = ''; $('eTitle').textContent = title; $('eScore').textContent = score; $('eScore').className = 'num' + (String(score).length > 5 ? ' long' : ''); $('eLabel').textContent = label + (rec && !share ? ', a new best' : ''); $('eStats').replaceChildren(...stats.map(([l, v]) => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); s.textContent = l; b.textContent = v; d.append(s, b); return d; })); E.sound.good(); E.sound.play && E.sound.stop(); show('end');
}
$('eAgain').onclick = () => { T.recalibrate(); begin(T.cam.on, 'game'); }; $('eCool').onclick = () => { T.recalibrate(); begin(T.cam.on, 'cool'); }; $('eShare').onclick = () => sendGhost(shareLen, $('eMsg')); $('skip').onclick = () => phase === 'cool' ? show('end') : begin(T.cam.on, 'game'); $('eMenu').onclick = $('pMenu').onclick = () => { drop(); T.stopCamera(); show('menu'); };
const setPause = p => { paused = p; $('pause').hidden = !p; }; $('bPause').onclick = () => setPause(true); $('pGo').onclick = () => { E.sound.start(); setPause(false); }; $('pCal').onclick = () => { T.recalibrate(); setPause(false); };
$('pSound').onclick = () => { E.sound.on = !E.sound.on; $('pSound').textContent = E.sound.on ? 'Sound is on' : 'Sound is off'; }; document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') setPause(true); });
$('stage').append(E.renderer.domElement); T.bindTouch($('stage')); addEventListener('resize', E.resize); E.resize();

function frame(ms) {
  requestAnimationFrame(frame); const real = (ms - last) / 1000, dt = Math.min(.05, real || 0); last = ms; if (window.__hold) return; T.pump(ms); if (state === 'play') step(dt, real);
}
function step(dt, real = dt) {
  const inp = T.readInput(dt), wait = T.cam.on && !T.cam.ready; $('calib').hidden = !wait || paused; if (wait) { $('calT').textContent = T.cam.seen ? T.cam.hint : 'Stand back so the camera sees your whole body'; $('calBar').style.width = (T.cam.hold || 0) * 100 + '%'; }
  $('lost').hidden = !(T.cam.on && T.cam.ready && !T.cam.seen) || paused;
  if (!paused && !wait && !(T.cam.on && !T.cam.seen)) { E.sound.tick(); game.update(dt, inp); E.autoQuality(real); if (cueT > 0 && (cueT -= dt) <= 0) $('cue').className = ''; }
  else if (wait && !game.shown) { game.update(.001, inp); game.shown = 1; }
  if (game && state === 'play') E.draw(game.scene, dt);
}
requestAnimationFrame(frame); show('menu'); if (location.hash.length > 60 && takeGhost(location.hash.slice(1))) history.replaceState(null, '', location.pathname);
addEventListener('hashchange', () => { if (location.hash.length > 60) takeGhost(location.hash.slice(1)); });
if (!window.RubixApp && /github\.io$/.test(location.hostname)) $('app').hidden = false; if (window.RubixApp) body.dataset.app = 1;
window.rubixGhost = t => takeGhost(t); // Android: a ghost shared into the app
window.rubixBack = () => { if (state === 'play') { setPause(!paused); return true; } if (state === 'menu') return false; drop(); T.stopCamera(); show('menu'); return true; };
window.RUBIX = { step, input: T.input, get game() { return game; }, T, E, open: async (k, o, w = 'game') => { openGame(k); Object.assign(opt[k], o || {}); await begin(false, w); } };
