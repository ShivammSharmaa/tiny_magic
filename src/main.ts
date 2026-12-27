import '@fontsource-variable/grandstander/wght.css';
import './ui/styles.css';
import { scoreChant, type CastScore } from './casting/chant';
import { RAPID_AT, nameWords, rapidIn } from './casting/rapid';
import { nextToCast } from './casting/waiting';
import { scoreRune } from './casting/rune';
import { Controls } from './controls';
import { TouchPad, isTouchDevice, mode } from './ui/touch';
import { CHARACTERS } from './game/characters';
import type { BossId } from './game/elements';
import { LanternRun } from './game/lanterns';
import { KITS, NEUTRAL, buildOf, kitOf, loadout, type Build } from './game/loadout';
import { Shadow } from './game/shadow';
import { SPECIAL } from './game/specials';
import type { StrikeKind } from './game/weapons';
import { cast, createDuel, createWorld, refusal, setKit, step, type CastResult, type GameEvent, type Input, type Refused, type World } from './game/world';
import { Account } from './online/account';
import { Match, type Trouble } from './online/match';
import { CHARACTER_IDS, SPELLS, castOf, wordsFor, type CastId, type Castable, type MixId, type SpellKind } from './spells';
import { Knocks } from './sound/knocks';
import { playScene, playSound, setQuiet, setVolume, startSound, type SoundName } from './sound/effects';
import { sceneOf } from './sound/mood';
import { FullScreen } from './ui/full-screen';
import { Hud } from './ui/hud';
import { Screens, type Pvp, type ShadowChoice } from './ui/screens';
import { loadPlace, saveName, savePlace, type Settings } from './ui/store';
import { VoiceStatus } from './ui/voice-status';
import { QualityControl, type Quality } from './view/quality';
import { SceneView } from './view/scene';
import { Listener } from './voice/listener';

/** Seconds to watch the last blow before the result covers it. */
const RESULT_DELAY = 1.6;
/** Where games with friends are played. Without one, the game is single player only. */
const SERVER: string = import.meta.env.VITE_MATCH_SERVER ?? (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'ws://127.0.0.1:8787' : '');
const TROUBLE: Record<Trouble, string> = {
  missing: 'No game has that code. Check it with your friend.', full: 'That game already has four wizards.',
  started: 'That fight has already started. Try again when it ends.', gone: 'You were away too long, so your place was given up.',
  moved: 'This game is open in another tab.', locked: 'That character belongs to one admin. Choose another and join again.', slow: 'You weren’t ready in time, so your opponent went on to someone else.', offline: 'The match server can’t be reached. Check your connection and try again.',
};
/** Tests of everything but characters play the wizard who has every element spell. */
const plain = import.meta.env.MODE === 'test' && localStorage.getItem('tiny-magic-plain') === '1';
const STILL: Omit<Input, 'aim'> = { moveX: 0, moveZ: 0, dodge: false, release: false, releaseAll: false, chanting: false, drawing: false };

if (import.meta.env.MODE === 'test') for (const id of (localStorage.getItem('tiny-magic-special') ?? '').split(' ').filter(Boolean)) SPECIAL.add(id); // tests lock one of the four

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const account = new Account(), { saved } = account;
const view = openView();
const controls = new Controls(canvas);
const listener = new Listener();
const voice = new VoiceStatus(loadVoice);
let hud = new Hud();
let quality = new QualityControl(2);
/** The number of the build that was chosen last. */
const kit = () => (saved.build && !plain ? kitOf(saved.build) : NEUTRAL);

const game = {
  world: createWorld('practice', 'golem', kit()),
  random: Math.random,
  /** A scored cast, waiting for the wizard to recharge. */
  waiting: null as Extract<CastScore, { kind: 'judged' }> | null,
  /** Seconds since the fight ended. */
  over: 0,
  /** Changed spells made for the first time in this game. */
  isNew: [] as MixId[],
  /** The game with friends, if there is one. */
  match: null as Match | null,
  /** A cast the match server hasn't answered yet. */
  asked: null as Extract<CastScore, { kind: 'judged' }> | null,
  /** Free retries in a row, with friends. */
  retries: 0,
  /** The name of whoever was found for a duel. */
  opponent: null as string | null,
  /** Who plays the other wizard in a duel alone, and which one was chosen. */
  shadow: null as Shadow | null,
  chosen: { skill: 'fair', character: null } as ShadowChoice,
  run: new LanternRun(),
};
game.world.paused = true;

/** Esc in the middle of the game leaves full screen too, in some browsers. It comes back with Resume. */
const fullScreen = new FullScreen(() => screens.open === null || performance.now() - screens.since < 1000);
const pad = new TouchPad(controls, { pause: () => controls.letGo(), book: () => controls.onBook(), page: () => controls.onPage() });
const screens = new Screens({
  practise: () => begin('practice', game.world.golem?.boss),
  fight: () => begin('fight', game.world.golem?.boss),
  quit: () => backToTitle(),
  status: () => { const w = game.world, g = w.golem!; return { boss: g.boss, practice: g.dummy, rival: w.duel && (w.players.find(p => p.id === g.rival)?.name ?? null), bossHp: g.hp, bossMax: g.maxHp, hp: w.player.hp, maxHp: w.player.maxHp, seconds: w.time }; },
  choose: build => {
    saved.build = build;
    account.save();
    if (game.match) void sendBuild(game.match, build); else setKit(game.world.player, kit());
  },
  practiseBoss: boss => begin('practice', boss),
  fightBoss: boss => begin('fight', boss),
  expect: place => view.expect(place),
  chooseBoss: boss => game.match?.setBoss(boss),
  chooseDuel: format => game.match?.setDuel(format),
  duel: beginDuel,
  resume: () => void resume(),
  allowMicrophone: () => listener.prepare(),
  change: settings => { applySettings(settings); account.save(); },
  join: (name, code, how) => join(name, code, { how }), leave,
  another: () => { if (game.match) void look(game.match); },
  ready: () => { game.match?.setReady(true); void resume(); },
}, saved, account, fullScreen, SERVER !== '', plain);
document.querySelector('#ui')!.append(hud.root, pad.root, screens.root, voice.root);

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
  setVolume(s.volume, s.music, s.around);
  quality = new QualityControl(2);
  setQuality(s.quality === 'auto' ? 2 : s.quality);
  document.documentElement.classList.toggle('large', s.largeText);
  pad.enabled = s.touch === 'on' || (s.touch === 'auto' && isTouchDevice());
}

let shown = -1;
function setQuality(level: Quality) {
  if (shown !== level) view.setQuality(shown = level);
}

function begin(phase: 'practice' | 'fight', boss: BossId = 'golem') {
  fresh(createWorld(phase, boss, kit()));
  void resume();
}

/** A duel against a wizard that the game plays, with elements of its own. */
function beginDuel(choice: ShadowChoice = game.chosen) {
  const any = buildOf(Math.floor(Math.random() * KITS * (1 - SPECIAL.size / CHARACTER_IDS.length))), character = choice.character ?? any.character;
  const world = createDuel([{ id: 1, slot: 0, name: 'You', kit: kit() }, { id: 2, slot: 1, name: plain ? 'The shadow' : `${CHARACTERS[character].name}’s shadow`, kit: plain ? NEUTRAL : kitOf({ ...any, character }) }], 0, false);
  fresh(world);
  Object.assign(game, { chosen: choice, shadow: new Shadow(choice.skill, Math.random) });
  void resume();
}

/** Puts everything on this computer at the start of a world. */
function fresh(world: World, match: Match | null = null) {
  Object.assign(game, { world, match, waiting: null, asked: null, over: 0, isNew: [], retries: 0, opponent: null, shadow: null, run: new LanternRun() });
  world.paused = !match;
  const old = hud;
  hud = new Hud(match !== null);
  hud.flashes = saved.settings.flashes;
  hud.project = (x, y, z) => { const s = view.project(x, y, z); return s.seen ? [s.x, s.y] : null; };
  old.root.replaceWith(hud.root);
  hud.showRapid(rapid);
  controls.aim = world.player?.aim ?? 0;
  controls.pitch = 0;
}

/** `key` takes back a place after the page was reloaded, and `from` is the game that this one replaces, as soon as it has begun. */
async function join(name: string, code: string | null, { key, how, from }: { key?: string; how?: Pvp; from?: Match } = {}): Promise<string | null> {
  saveName(name.trim());
  const build = plain ? undefined : saved.build ?? undefined;
  const match = new Match(SERVER, { name, code: code ?? undefined, key, find: how === 'find', build, pass: await account.pass(build?.character) });
  const trouble = await match.enter();
  if (trouble) { if (!from) savePlace(null); return TROUBLE[trouble]; }
  if (from ? game.match !== from || from.world.phase !== 'practice' : screens.open !== (key ? 'title' : 'friends')) { match.leave(); return null; } // they went elsewhere while it connected
  savePlace({ code: match.code, key: match.key!, name });
  history.replaceState(null, '', location.pathname + location.search); // the link has done its job
  const wasReady = from?.ready.includes(from.world.me);
  from?.leave();
  fresh(match.world, match);
  match.onAgain = () => void look(match);
  if (how === 'duel') match.setDuel(0);
  match.onCast = castAnswered;
  match.onStart = aim => { controls.aim = aim; controls.pitch = 0; };
  match.onOver = result => {
    const { isNew } = game;
    game.isNew = [];
    setTimeout(() => { if (game.match === match) stopFor(() => screens.result(result, isNew, teamMenu)); }, RESULT_DELAY * 1000);
  };
  match.onEnd = why => { const { quick } = match; backToTitle(); screens.friends('', TROUBLE[why], quick); };
  if (from && screens.open !== 'lobby') match.setReady(!!wasReady); // they go on practising
  else teamMenu();
  return null;
}

/** Looks for an opponent again. They stay where they are until there is another place. */
let looking = false;
async function look(from: Match) {
  if (looking || game.match !== from || from.world.phase !== 'practice') return;
  looking = true;
  await join(from.who.name, null, { how: 'find', from }).finally(() => { looking = false; });
}

/** Says who has come to duel, and that they have gone. */
function greet(match: Match) {
  const { players, me, phase } = match.world, other = players.find(p => p.id !== me)?.name ?? null;
  if (phase !== 'practice' || other === game.opponent) return;
  if (other) { playSound('attuned'); hud.note(`${other} is here to duel you`, match.ready.includes(me) ? 'The duel starts when they are ready.' : `${mode.touch ? 'Open the menu' : 'Press Enter'} when you are ready.`); }
  else hud.note(`${game.opponent} has left`, 'Looking for another opponent.');
  game.opponent = other;
}

/** Changes character in a game with friends. A special one needs a pass first. */
async function sendBuild(match: Match, build: Build) { match.setBuild(build, await account.pass(build.character)); }

/** What the lobby menu shows. */
const lobby = ({ code, quick, world, ready, starting, boss, duel }: Match) => ({ code, quick, link: `${location.origin}${location.pathname}#${code}`, players: world.players, me: world.me, ready, starting, boss, duel });

/** The menu that suits where the team is: the lobby, or a fight that goes on. */
function teamMenu() {
  const { match } = game;
  if (!match) return;
  match.setReady(false); // nobody starts a fight inside a menu
  if (match.world.phase === 'fight') screens.menu(match.world.duel !== null); else screens.lobby(lobby(match));
}

function leave() {
  game.match?.leave();
  backToTitle();
}

function backToTitle() {
  savePlace(null);
  fresh(createWorld('practice', 'golem', kit()));
  screens.title();
  controls.release();
}

async function resume() {
  startSound();
  if (await controls.capture()) {
    fullScreen.again();
    screens.close();
    game.world.paused = false;
  } else if (game.match) teamMenu();
  else if (screens.open !== 'pause') screens.pause();
}

/** Stops the game, opens a menu and gives the mouse back. */
function stopFor(menu: () => void) {
  if (game.match) game.match.setReady(false); // a game with friends never stops
  else game.world.paused = true;
  menu();
  controls.release();
}

controls.onPause = () => {
  const { paused, phase } = game.world;
  if (game.match) {
    if (screens.open === null) teamMenu();
  } else if (!paused && (phase === 'practice' || phase === 'fight')) stopFor(() => screens.pause());
};
controls.onBook = () => stopFor(() => screens.book());
controls.onPage = () => hud.turnPage();
controls.onEnter = () => {
  const { match, world } = game;
  if (world.phase !== 'practice') return;
  if (match) match.setReady(!match.ready.includes(world.me));
  else begin('fight');
};
controls.onStroke(stroke => submit(scoreRune(stroke, window.innerHeight, known())));

// Starting and stopping the microphone takes a moment, so they run strictly one after another.
let microphone: Promise<unknown> = Promise.resolve();
controls.onChant(() => {
  const draw = mode.touch ? 'Switch on Rune and draw with a finger instead.' : 'Hold the right mouse button and draw a rune instead.';
  if (listener.state === 'loading') hud.note('Voice is still loading.', draw);
  else if (listener.state === 'failed') hud.note('Voice isn’t available.', draw);
  else if (!listener.microphone) stopFor(() => screens.microphone());
  else {
    hud.listening('');
    listener.hurry();
    microphone = microphone.then(() => listener.start());
  }
}, cancelled => {
  if (!listener.microphone) return;
  const { world } = game;
  microphone = microphone.then(async () => {
    const { heard, clarity } = await listener.stop();
    if (cancelled) hud.clearCast();
    else if (listener.microphone && game.world === world) submit(scoreChant(heard, clarity, known(), rapid));
  });
});

/** The spells this wizard has. Nothing else is listened or looked for. */
const known = (): readonly Castable[] => loadout(game.world.player.kit)?.spells ?? SPELLS;

/** The spells whose name is enough by now, and the build that is being listened for. */
let rapid: ReadonlySet<CastId> = new Set(), hears = NEUTRAL;
function listenAnew() {
  hears = game.world.player.kit;
  rapid = rapidIn(saved.casts);
  hud.showRapid(rapid);
  listener.listenFor(wordsFor(known(), known().flatMap(s => (rapid.has(s.id) ? nameWords(s) : []))));
}

function submit(score: CastScore) {
  const w = game.world, p = w.player;
  if ((w.phase !== 'practice' && w.phase !== 'fight') || p.down) return;
  if (score.kind === 'retry') return judge(score); // a free retry never costs a cast that is waiting
  const why = refusal(w, p, score.spell, p.castPause); // said at once, not only after the recharge
  if (why) refuse(why, score.spell);
  else game.waiting = nextToCast(game.waiting, score);
}

function refuse(why: Refused, spell: CastId) {
  playSound('cooling');
  hud.refused(why, spell, game.world);
}

function judgeWaiting() {
  if (game.match?.lost) { game.asked = null; return; } // an answer would have gone missing
  const score = game.waiting;
  if (!score || game.world.player.castPause > 0 || game.asked) return;
  game.waiting = null;
  if (!game.match) return judge(score);
  game.asked = score;
  game.match.cast(score);
}

/** The match server has rolled the odds. */
function castAnswered(result: CastResult) {
  const { asked } = game;
  game.asked = null;
  if (result.outcome || result.refused) {
    game.retries = 0;
    show(result);
  } else if (asked && !game.world.player.down) game.waiting ??= asked; // the recharge was not over yet over there
}

function judge(score: CastScore) {
  if (!game.match) return show(cast(game.world, score, game.random));
  game.retries++; // only a retry gets here with friends, and it needs no server
  show({ score, odds: null, outcome: null, kind: null, replaced: null });
}

function show(result: CastResult) {
  const w = game.world, { score, outcome, kind, refused } = result;
  if (refused && score.kind === 'judged') return refuse(refused, score.spell);
  if (score.kind === 'retry') playSound('retry');
  if (outcome) {
    playSound(outcome);
    view.spells.puff(w.player, outcome === 'fizzle' ? null : kind);
  }
  hud.showCast(result, game.match ? game.retries : w.stats.retriesInRow);
  if (outcome === 'altered') discover(kind as MixId);
  if (score.kind === 'judged' && (outcome === 'work' || outcome === 'weak')) count(score.spell);
}

/** Counts a spell that worked. After enough of them its name will do. */
function count(spell: CastId) {
  if (account.count(spell) < RAPID_AT || rapid.has(spell)) return; // another device may have counted past it
  listenAnew();
  playSound('attuned');
  hud.mastered(castOf(spell));
}

/** Remembers a changed spell in the spellbook the first time it is made. */
function discover(mix: MixId) {
  if (saved.found.includes(mix)) return;
  saved.found.push(mix);
  game.isNew.push(mix);
  account.save();
}

listener.onState = (state, detail) => {
  voice.show(state, detail);
  if (state === 'unplugged' && screens.open === null) hud.note('The microphone was disconnected.', 'Plug it in and chant again, or draw your spells.');
};
listener.onPartial = text => hud.listening(text);

function loadVoice() {
  listener.load((got, total) => voice.progress(got, total)).catch(() => { /* onState has already explained it */ });
}

const SOUND_OF: Record<string, SoundName> = {
  warn: 'warn', slam: 'slam', throw: 'dodge', charge: 'warn', dodge: 'dodge', 'player-hit': 'hit', blocked: 'blocked', deflected: 'blocked',
  interrupted: 'thud', explode: 'explode', breath: 'breath', enrage: 'roar', bolt: 'storm', cracked: 'thud', marked: 'warn', frozen: 'frost', expired: 'fizzle', won: 'win', lost: 'lose', down: 'lose', revived: 'work', popped: 'bubble', reborn: 'phoenix', shattered: 'frost', grown: 'nature',
  roots: 'roots', breach: 'breach', planted: 'planted', trampled: 'trampled', tide: 'tide', tidefrozen: 'glacier',
  toppled: 'slam', chipped: 'thud', boiled: 'steam', doused: 'fizzle', grounded: 'zap', drank: 'bubble', woken: 'lantern', filled: 'bubble', drill: 'tap', closing: 'firewhirl', jolted: 'thud',
  zap: 'zap', attuned: 'attuned', aligned: 'aligned', parried: 'blocked', warded: 'blocked', kinship: 'ancestor', bone: 'wood', hushed: 'whisper',
};
/** Things that friends hear too. The rest is only for the wizard it happens to. */
const SHARED = new Set(['release', 'down', 'revived', 'deflected']);
function playEvents(events: GameEvent[]) {
  const { me, players } = game.world, world = game.world;
  for (const e of events) {
    if (e.type === 'cast' && e.who !== me) {
      const friend = players.find(p => p.id === e.who);
      if (friend) view.spells.puff(friend, e.outcome === 'fizzle' ? null : e.kind as SpellKind);
    }
    const p = e.type === 'attuned' && players.find(q => q.id === e.who);
    if (p) for (const element of loadout(p.kit)?.build.elements ?? []) view.spells.puff(p, element);
    if (e.who !== undefined && e.who !== me && !SHARED.has(e.type)) continue;
    if (e.type === 'merge') discover(e.kind as MixId);
    if (e.type === 'warn' && world.golem && world.golem.boss !== 'golem') playSound('roar');
    else if (e.type === 'release' || e.type === 'combo') playSound(e.kind as SoundName);
    else if ((e.type === 'golem-hit' && !e.steady) || e.type === 'struck') playSound(e.weapon ? 'tap' : 'thud');
    else if (e.type === 'settled') playSound(world.phase === 'won' ? 'win' : 'lose');
    else if (e.type === 'strike') playSound(e.kind as StrikeKind);
    else if (SOUND_OF[e.type]) playSound(SOUND_OF[e.type]);
  }
}

/** The run past the lamps at the edge of the practice area. It is only ever this player's own. */
function runLanterns(w: World) {
  const { run } = game, what = run.step(w.player, w.time);
  view.lamps = i => run.lit(i);
  if (!what) return;
  playSound(what === 'done' ? 'aligned' : what === 'over' ? 'fizzle' : 'lantern');
  if (what === 'started') hud.note('Lantern run', 'Reach the other five lamps as fast as you can.');
  else if (what === 'over') hud.note('The lanterns burn low', 'Touch any lamp to start again.');
  else if (what === 'done') {
    const best = saved.run === null || run.took < saved.run, time = `${run.took.toFixed(1)} seconds`;
    hud.note(`All six in ${time}`, best ? (saved.run === null ? 'That is your first time to beat.' : `Your best yet. It was ${saved.run.toFixed(1)}.`) : `Your best is ${saved.run!.toFixed(1)}.`);
    if (best) { saved.run = run.took; account.save(); }
  }
}

/** Loose things that are knocked about are heard from where the player stands. */
const knocks = new Knocks();
view.life.heard = (what, x, z, hard) => {
  const { player } = game.world, heard = knocks.hear(Math.hypot(x - player.x, z - player.z), hard, performance.now() / 1000);
  if (heard) playSound(what, heard.loud, heard.pitch);
};

/** Seconds on the title so far. After a moment there, the first fight is made ready, because many skip to it. */
let waited = 0;
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), w = game.world;
  const { match } = game;
  if (!w.paused) {
    if (saved.settings.quality === 'auto') setQuality(quality.sample(now - last));
    judgeWaiting();
    const input = controls.active ? controls.read() : { ...STILL, aim: controls.aim }, events = match ? match.frame(dt, input) : step(w, dt, input, game.random, game.shadow ? new Map([[2, game.shadow.play(w, w.players[1])]]) : undefined);
    setQuiet(input.chanting);
    playEvents(events);
    view.react(events, w.me, w);
    hud.react(events, w);
    if (w.phase === 'practice') runLanterns(w);
    if (match?.quick) greet(match);
    if (match && screens.open === 'lobby') {
      const now = lobby(match);
      screens.update(now);
      view.expect(now.duel === null ? now.boss : 'duel');
    }
    if (!match && (w.phase === 'won' || w.phase === 'lost') && (game.over += dt) >= RESULT_DELAY) stopFor(() => screens.result({ phase: w.phase, time: w.time, stats: w.stats, golem: w.golem, winners: w.duel ? w.players.filter(p => p.side === w.duel!.winner).map(p => p.name) : undefined }, game.isNew));
  } else if (screens.open === 'title' || screens.open === 'friends') controls.aim = Math.sin(now / 9000) * 0.12 - 0.3;
  waited = screens.open === 'title' ? waited + dt : 0;
  if (waited > 1.2) view.expect('golem');
  last = now;
  if (w.player.kit !== hears) listenAnew();
  const { choosing } = screens, atTitle = !match && (screens.open === 'title' || screens.open === 'friends');
  view.showing = choosing && { character: choosing.character, elements: choosing.elements, presses: choosing.presses, place: choosing.place };
  hud.root.hidden = atTitle || !!choosing;
  pad.root.hidden = !pad.enabled || screens.open !== null;
  voice.root.hidden = screens.open !== null && screens.open !== 'title' && screens.open !== 'pause' && screens.open !== 'lobby';
  playScene(sceneOf(w, game.run.running, screens.open !== null, !match));
  view.draw(w, controls.aim, controls.pitch, dt);
  hud.update(w, controls.strokeSoFar(), dt, game.waiting, match && { code: match.code, quick: match.quick, ready: match.ready, starting: match.starting, lost: match.lost, project: (x, y, z) => view.project(x, y, z) }, game.run);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => view.resize());
for (const act of ['pointerup', 'keydown']) window.addEventListener(act, startSound, true); // the first one lets the music begin, on the title too
account.onChange = fullScreen.onChange = () => screens.refresh();
account.onProgress = () => {
  applySettings(saved.settings);
  listenAnew();
  if (screens.open !== 'title') return; // a game that has begun goes on as it is
  setKit(game.world.player, kit());
  screens.title();
};
window.addEventListener('online', () => void (account.live ? account.flush() : account.start()));
window.addEventListener('pagehide', () => account.last());
applySettings(saved.settings);
listenAnew();
screens.title();
void account.start();
if (SERVER) {
  const place = loadPlace(), invited = location.hash.slice(1);
  if (place && typeof place.key === 'string') void join(String(place.name), String(place.code), { key: place.key }); // the page was reloaded
  else if (invited) screens.friends(invited);
}
loadVoice();
requestAnimationFrame(frame);

if (import.meta.env.MODE === 'test')
  Object.assign(window, { __tiny: { get world() { return game.world; }, get match() { return game.match; }, set random(fn: () => number) { game.random = fn; }, start(world: World) { fresh(world); world.paused = false; }, listener, controls, view, saved, account } });
