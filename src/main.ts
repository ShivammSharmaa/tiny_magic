import '@fontsource-variable/grandstander/wght.css';
import './ui/styles.css';
import { scoreChant, type CastScore } from './casting/chant';
import { nextToCast } from './casting/waiting';
import { scoreRune } from './casting/rune';
import { Controls } from './controls';
import { cast, createWorld, goAlone, step, type GameEvent, type Input, type World } from './game/world';
import type { OpenLink } from './net/link';
import { Online } from './net/online';
import { Session, type SessionState } from './net/session';
import { MIX_NAMES, type MixId } from './spells';
import { playSound, setQuiet, setVolume, startSound, type SoundName } from './ui/sound';
import { Hud } from './ui/hud';
import { TouchLayer } from './ui/touch';
import { registerOffline } from './offline/register';
import { Screens } from './ui/screens';
import { loadStore, saveStore, type Settings } from './ui/store';
import { VoiceStatus } from './ui/voice-status';
import { el } from './ui/dom';
import { QualityControl, type Quality } from './view/quality';
import { SceneView } from './view/scene';
import { Listener } from './voice/listener';

/** Seconds to watch the last blow before the result covers it. */
const RESULT_DELAY = 1.6;
const params = new URLSearchParams(location.search);
/** What the wizard does while its player is in a menu during online play: nothing. */
const STILL: Omit<Input, 'aim'> = { moveX: 0, moveZ: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };

/** How to reach the friend's computer: two tabs of this browser in tests, otherwise the free public service, loaded only when needed. */
async function openLink(): Promise<OpenLink> {
  if (import.meta.env.MODE === 'test' && params.get('link') === 'local') return (await import('./net/local-link')).openLocal(Number(params.get('delay') ?? 0));
  return (await import('./net/trystero-link')).openTrystero;
}

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const saved = loadStore();
const view = openView();
/** Phones and tablets play with fingers. */
const touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);
const controls = new Controls(canvas, { touch });
const touchLayer = new TouchLayer(controls);
const listener = new Listener();
const voice = new VoiceStatus(loadVoice, { touch });
let hud = new Hud({ touch });
/** On phones voice downloads only when asked for, unless it is already kept on the device. */
let voiceAsked = !touch;
let quality = new QualityControl(2);

const game = {
  world: createWorld('practice'),
  random: Math.random,
  /** A scored cast, waiting for the staff to recharge. */
  waiting: null as Extract<CastScore, { kind: 'judged' }> | null,
  /** Whether the waiting cast was drawn or spoken. */
  waitingHow: 'chant' as 'chant' | 'rune',
  /** Seconds since the fight ended. */
  over: 0,
  /** Changed spells made for the first time in this game. */
  isNew: [] as MixId[],
  /** Changed spells made by both players releasing together, in this game. */
  together: [] as MixId[],
  resultShown: false,
};
/** Playing with a friend: the connection, what joins it to the game, and the last thing tried, for Try again. */
const net = {
  session: null as Session | null,
  online: null as Online | null,
  last: null as { host: 'coop' | 'duel' } | { join: string } | null,
  /** The mode of the last game together, for saying how it ended after the session is gone. */
  mode: 'coop' as 'coop' | 'duel',
};
/** A cast was just broken by the rival's spell, so the note saying so must not be cleared. */
let broken = false;
game.world.paused = true;

const screens = new Screens({
  practise: () => begin('practice'),
  fight: () => begin('fight'),
  resume: () => void resume(),
  allowMicrophone: () => listener.prepare(),
  change: settings => { applySettings(settings); saveStore(saved); },
  together: () => { dropSession(); screens.together(); },
  host: mode => hostGame(mode),
  join: code => joinGame(code),
  retry: () => {
    const last = net.last;
    if (!last) screens.together();
    else if ('host' in last) hostGame(last.host);
    else joinGame(last.join);
  },
  start: () => beginOnline(),
  again: () => {
    if (!net.online) return screens.gone(net.mode, false); // the friend left while the result was showing
    net.online.again();
    toLobby();
  },
  leaveOnline: () => leaveOnline(),
  alone: () => {
    goAlone(game.world);
    dropSession();
    void resume();
  },
}, saved, { touch });
const turnNotice = el('div', { class: 'turn', role: 'alert' }, 'Turn your phone sideways');
document.querySelector('#ui')!.append(hud.root, touchLayer.root, screens.root, voice.root, turnNotice);
const portrait = matchMedia('(orientation: portrait)');
portrait.addEventListener('change', () => { if (touch && portrait.matches) controls.letGo(); });

/** Opens the 3D view, or explains why the game can't run. */
function openView() {
  if (document.createElement('canvas').getContext('webgl2')) return new SceneView(canvas);
  const why = document.createElement('p');
  why.setAttribute('role', 'alert');
  why.className = 'no-view';
  why.textContent = 'Tiny Magic needs 3D graphics, and this browser has them turned off. Turn on hardware or graphics acceleration in the browser’s settings, then restart it. Or try another browser.';
  document.querySelector('#ui')!.append(why);
  throw new Error('3D graphics are not available.');
}

function applySettings(s: Settings) {
  controls.speed = s.mouse;
  view.shake = s.shake;
  hud.flashes = s.flashes;
  setVolume(s.volume);
  quality = new QualityControl(2);
  setQuality(s.quality === 'auto' ? 2 : s.quality);
  document.documentElement.classList.toggle('large', s.largeText);
}

let shown = -1;
function setQuality(level: Quality) {
  if (shown !== level) view.setQuality(shown = level);
}

function begin(phase: 'practice' | 'fight') {
  dropSession();
  play(createWorld(phase));
}

/** Starts a new game in this world, with a fresh HUD, and captures the mouse. */
function play(world: World) {
  Object.assign(game, { world, waiting: null, over: 0, isNew: [], together: [], resultShown: false });
  world.paused = true;
  const old = hud;
  hud = new Hud({ touch });
  hud.flashes = saved.settings.flashes;
  old.root.replaceWith(hud.root);
  controls.aim = controls.pitch = 0;
  void resume();
}

async function resume() {
  startSound();
  if (await controls.capture()) {
    screens.close();
    game.world.paused = false;
  } else if (screens.open !== 'pause') pauseMenu();
}

/** Playing a game with a friend who is still connected. Menus then don't stop the game. */
const together = () => !!net.online && !!game.world.online;
const pauseMenu = () => together() ? screens.onlinePause() : screens.pause();

/** Opens a menu and gives the mouse back. The game stops too, unless it is shared with a friend. */
function stopFor(menu: () => void) {
  if (!together()) game.world.paused = true;
  menu();
  controls.giveBack();
}

controls.onPause = () => {
  const { paused, phase } = game.world;
  if (!paused && !screens.open && (phase === 'practice' || phase === 'fight')) stopFor(pauseMenu);
};

function hostGame(mode: 'coop' | 'duel') {
  net.last = { host: mode };
  void connect().hostGame(mode);
}

function joinGame(code: string) {
  net.last = { join: code };
  screens.joining();
  void connect().join(code);
}

/** Opens a new session to play with a friend, in place of any old one. */
function connect(): Session {
  dropSession();
  const session = new Session(openLink, __VERSION__), online = new Online(session);
  session.onState = state => { if (net.session === session) heard(state); };
  online.onAgain = () => { if (game.world.phase === 'won' || game.world.phase === 'lost') toLobby(); };
  Object.assign(net, { session, online });
  return session;
}

function dropSession() {
  const { session } = net;
  net.session = net.online = null;
  session?.leave();
}

function heard(state: SessionState) {
  switch (state.s) {
    case 'hosting': return screens.hosting(state.code);
    case 'connected':
      if (screens.open === 'hosting' || screens.open === 'joining') toLobby();
      return;
    case 'failed':
      net.session = net.online = null;
      return stopFor(() => screens.failed(state));
    case 'gone': return friendGone();
  }
}

function toLobby() {
  if (net.session) net.session.playing = false;
  game.world.paused = true;
  game.resultShown = true;
  screens.lobby(net.session?.mode ?? 'coop');
  document.exitPointerLock();
}

/** Both players have chosen a mode and connected. This one pressed Start. */
function beginOnline() {
  const { session, online } = net;
  if (!session?.mode || !online) return;
  net.mode = session.mode;
  play(createWorld('fight', { mode: session.mode, host: session.host }));
  online.begin(game.world);
}

function friendGone() {
  const w = game.world, mode = net.session?.mode ?? 'coop', playing = !!w.online && w.phase === 'fight' && !game.resultShown;
  net.session = net.online = null;
  if (!playing && (w.phase === 'won' || w.phase === 'lost') && screens.open === 'result') return; // the result stays; Play again then says the friend left
  stopFor(() => screens.gone(mode, playing));
}

function leaveOnline() {
  dropSession();
  Object.assign(game, { world: createWorld('practice'), waiting: null });
  game.world.paused = true;
  screens.title();
  document.exitPointerLock();
}

/** Remembers a changed spell made in this game, saving it if it is the first time. */
function remember(mix: MixId, together = false) {
  if (together && !game.together.includes(mix)) game.together.push(mix);
  if (saved.found.includes(mix)) return;
  saved.found.push(mix);
  game.isNew.push(mix);
  saveStore(saved);
}
controls.onBook = () => stopFor(() => screens.book());
controls.onEnter = () => { if (game.world.phase === 'practice') begin('fight'); };
controls.onStroke(stroke => submit(scoreRune(stroke, window.innerHeight), 'rune'));

// Starting and stopping the microphone takes a moment, so they run strictly one after another.
let microphone: Promise<unknown> = Promise.resolve();
controls.onChant(() => {
  const draw = touch ? 'Tap Draw and trace a rune instead.' : 'Hold the right mouse button and draw a rune instead.';
  if (!voiceAsked) hud.note('Voice is off. Pause to turn it on.', draw);
  else if (listener.state === 'loading') hud.note('Voice is still loading.', draw);
  else if (listener.state === 'failed') hud.note('Voice isn’t available.', draw);
  else if (!listener.microphone) stopFor(() => screens.microphone());
  else {
    broken = false;
    hud.listening('');
    listener.hurry();
    microphone = microphone.then(() => listener.start());
  }
}, cancelled => {
  if (!listener.microphone) return;
  const { world } = game;
  microphone = microphone.then(async () => {
    const { heard, clarity } = await listener.stop();
    if (cancelled) { if (!broken) hud.clearCast(); }
    else if (listener.microphone && game.world === world) submit(scoreChant(heard, clarity), 'chant');
  });
});

function submit(score: CastScore, how: 'chant' | 'rune') {
  if (game.world.phase !== 'practice' && game.world.phase !== 'fight') return;
  if (score.kind === 'retry') return judge(score, how); // a free retry never costs a cast that is waiting
  const kept = nextToCast(game.waiting, score);
  if (kept === score) game.waitingHow = how;
  game.waiting = kept;
}

function judgeWaiting() {
  const score = game.waiting;
  if (!score || game.world.player.castPause > 0) return;
  game.waiting = null;
  judge(score, game.waitingHow);
}

function judge(score: CastScore, how: 'chant' | 'rune') {
  const w = game.world;
  const result = cast(w, score, game.random, how), { outcome, kind } = result;
  if (score.kind === 'retry') playSound('retry');
  if (outcome) {
    playSound(outcome);
    view.spells.puff(w, outcome === 'fizzle' ? null : kind);
  }
  hud.showCast(result, w.stats.retriesInRow);
  if (outcome !== 'altered') return;
  remember(kind as MixId);
}

listener.onState = (state, detail) => {
  voice.show(state, detail);
  if (state === 'unplugged' && !game.world.paused) hud.note('The microphone was disconnected.', 'Plug it in and chant again, or draw your spells.');
};
listener.onPartial = text => hud.listening(text);

function loadVoice() {
  voiceAsked = true;
  listener.load((got, total) => voice.progress(got, total)).catch(() => { /* onState has already explained it */ });
}

const SOUND_OF: Record<string, SoundName> = {
  warn: 'warn', slam: 'slam', throw: 'dodge', charge: 'warn', dodge: 'dodge', 'player-hit': 'hit', blocked: 'blocked', deflected: 'blocked',
  interrupted: 'thud', explode: 'explode', expired: 'fizzle', won: 'win', lost: 'lose',
  'player-hurt': 'hit', downed: 'lose', fell: 'thud', revived: 'blocked',
};
function playEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'release' || e.type === 'other-release') playSound(e.kind as SoundName);
    else if (e.type === 'round' && e.state === 'countdown') playSound('warn');
    else if (e.type === 'golem-hit' && !e.steady) playSound('thud');
    else if (SOUND_OF[e.type]) playSound(SOUND_OF[e.type]);
  }
}

let last = performance.now();
/** What only matters when playing together: broken casts, and changed spells made together. */
function onlineEvents(events: GameEvent[]) {
  for (const e of events) {
    if (e.type === 'cast-cancelled') {
      broken = true;
      controls.cancel();
      hud.note('Your cast was broken.');
    } else if (e.type === 'combined' || e.type === 'found') {
      const mix = e.mix as MixId;
      remember(mix, true);
      hud.note(`Together you made ${MIX_NAMES[mix]}`);
    }
  }
}

function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), w = game.world, online = w.online ? net.online : null;
  net.session?.frame(now);
  if (!w.paused) {
    if (saved.settings.quality === 'auto') setQuality(quality.sample(now - last));
    online?.beforeStep(w);
    judgeWaiting();
    w.player.away = !!online && screens.open !== null;
    const input = w.player.away ? { ...STILL, aim: controls.aim } : controls.read(), events = step(w, dt, input, game.random);
    online?.afterStep(w, dt);
    setQuiet(input.chanting);
    playEvents(events);
    onlineEvents(events);
    view.react(events);
    hud.react(events);
    if ((w.phase === 'won' || w.phase === 'lost') && (game.over += dt) >= RESULT_DELAY && !game.resultShown) {
      game.resultShown = true;
      if (net.session) net.session.playing = false; // the result screen waits for a hidden tab
      stopFor(() => screens.result(w, game.isNew, game.together));
    }
  } else if (screens.open === 'title') controls.aim = Math.sin(now / 9000) * 0.12 - 0.3;
  hud.connection(online ? net.session?.state ?? null : null);
  last = now;
  hud.root.hidden = screens.open === 'title';
  voice.root.hidden = touch ? screens.open !== 'title' && screens.open !== 'pause' : screens.open !== null && screens.open !== 'title' && screens.open !== 'pause';
  hud.update(w, controls.strokeSoFar(), dt, game.waiting, controls.strokeOrigin());
  touchLayer.update();
  view.draw(w, controls.aim, controls.pitch, dt);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => view.resize());
applySettings(saved.settings);
const joining = params.get('join');
if (joining) {
  history.replaceState(null, '', location.pathname + (import.meta.env.MODE === 'test' ? location.search.replace(/[?&]join=[^&]*/, '').replace(/^&/, '?') : ''));
  screens.join(joining.toUpperCase());
} else screens.title();
if (touch) void voiceKept().then(kept => kept ? loadVoice() : voice.offer(loadVoice));
else loadVoice();
requestAnimationFrame(frame);
registerOffline();

if (import.meta.env.MODE === 'test')
  Object.assign(window, { __tiny: { get world() { return game.world; }, set random(fn: () => number) { game.random = fn; }, listener, controls, view, saved,
    get online() { return net.online; }, get session() { return net.session; } } });

/** Whether voice files from an earlier visit are kept on this device. */
async function voiceKept(): Promise<boolean> {
  try {
    return (await (await caches.open('tiny-magic-voice')).keys()).length > 0;
  } catch {
    return false;
  }
}
