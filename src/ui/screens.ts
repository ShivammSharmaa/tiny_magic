import { RAPID_AT } from '../casting/rapid';
import type { Player, World } from '../game/world';
import { CODE_LENGTH, NAME_LENGTH, readCode } from '../online/messages';
import { BOSSES } from '../game/bosses';
import { sidesFor } from '../game/duel';
import { AFFINITY, BOSS_LIST, type BossId } from '../game/elements';
import { ATTUNED_POWER, CHAIN_SECONDS, CLASHES, CLASH_COST, CLASH_MERGE, CONSTELLATIONS, HARMONIES, TRAITS } from '../game/attunement';
import { CHARACTERS } from '../game/characters';
import { kitOf, loadout, type Build } from '../game/loadout';
import type { PlaceId } from '../game/places';
import { SHADOW_SKILLS, type ShadowSkill } from '../game/shadow';
import { SPECS } from '../game/spellbook';
import { CHARACTER_IDS, ELEMENTS, MIX_IDS, MIX_NAMES, MIX_PAIRS, elementName, signaturesOf, spellsOf, type Castable, type CharacterId, type ElementId, type MixId } from '../spells';
import { cssColor } from '../view/spell-colors';
import { numbers } from './build-text';
import { WEAPONS } from '../game/weapons';
import { aboutWeapon, CharacterScreen, KIND_NAMES, listOf } from './character-screen';
import type { Account } from '../online/account';
import { SPECIAL } from '../game/specials';
import { AccountMenu, button } from './account-menu';
import { el, runeIcon } from './dom';
import type { FullScreen } from './full-screen';
import { PLACE_TEXT } from './place-text';
import { mode } from './touch';
import { MOUSE_RANGE, loadName, type Saved, type Settings } from './store';
import { robeColor, waitingFor } from './team-hud';

const MIX_TEXT: Record<MixId, string> = {
  steam: 'Hides you, so attacks miss more.', lavawall: 'A wall that burns what touches it.', firewhirl: 'A column of fire that moves forward.',
  blast: 'A large explosion right in front of you, or at the boss when two spells merge.', icewall: 'A wall that slows the golem and stops rocks.', blizzard: 'Slows and hurts everything in an area.',
  hail: 'Six small hits from above.', sandstorm: 'Pushes back and stops an attack.', rocks: 'Heavy damage in a marked circle, after a moment.',
  tornado: 'Pulls the golem in and holds it.',
  geyser: 'Scalding water bursts under the target after a moment. Soaks.', glacier: 'Freezes the boss in place for a moment.',
  mudpit: 'A patch of mud that slows and soaks whatever stands in it.', waterspout: 'A moving column of water that hurts, soaks and pushes.',
  thunderstorm: 'Rain, then four lightning strikes. A soaked boss takes much more.',
  wildfire: 'Burning brush that spreads under the boss.', thornwall: 'A wall of thorns that hurts, slows and stops rocks.',
  petalstorm: 'Petals whirl around you, cutting a boss that comes close and healing you.', winterrose: 'A frozen rose opens under the boss, then bursts. It slows and holds.',
  stormbees: 'Electric bees chase the boss, break off its attack and keep stinging.', raingarden: 'Soft rain that heals everyone in it and soaks the boss.',
};
/** What to advise someone who has just lost to each boss. */
const ADVICE: Record<BossId, string> = {
  golem: 'Every attack has a warning. Keep a Shield ready, or dodge as it strikes.',
  dragon: 'Use Water and Frost. Fire and Nature barely hurt it.',
  titan: 'Use Fire, and roll a Boulder at it. Lightning, wind or Surf stops its frost blast while it builds.',
  roc: 'It is quick. Wind and Frost hurt it, and lightning barely does. Dodge its dive.',
  tree: 'Use Fire and Wind, and walk over its saplings before they heal it. Stand between the root lanes.',
  kraken: 'Use Lightning and Nature. When its ring stops, step out or dodge. Any Frost spell ends the tide.',
};
const DUEL_ADVICE = 'Put a standing stone between you while you recharge, and dodge as a spell is let go. Whoever holds the star in the middle alone recharges faster.';
const WINNER: Record<BossId, string> = { golem: 'The golem', dragon: 'The dragon', titan: 'The titan', roc: 'The roc', tree: 'The ancient tree', kraken: 'The kraken' };

export interface Actions {
  practise(): void;
  fight(): void;
  /** The same, against a chosen boss. */
  practiseBoss(boss: BossId): void;
  fightBoss(boss: BossId): void;
  /** The player seems to be about to go there. */
  expect(place: PlaceId): void;
  /** Picks who the team fights next, in the lobby. */
  chooseBoss(boss: BossId): void;
  /** The same for a duel between friends: 0 for everyone alone, or a way to make two pairs. */
  chooseDuel(format: number): void;
  /** Fights a wizard that the game plays. Without a choice, it is the same one again. */
  duel(choice?: ShadowChoice): void;
  /** Plays as this character with these elements from now on. */
  choose(build: Build): void;
  /** Goes back to the game that is running. */
  resume(): void;
  /** Gives up and goes back to the title screen. */
  quit(): void;
  /** How the fight stands, for the pause menu. */
  status(): { boss: BossId; practice: boolean; /** The other wizard's name in a duel. */ rival: string | null; bossHp: number; bossMax: number; hp: number; maxHp: number; seconds: number };
  allowMicrophone(): Promise<boolean>;
  change(settings: Settings): void;
  /** Joins friends, or starts a new game without a code: to `find` an opponent, or a `duel` with a friend. Gives back what went wrong, or null. */
  join(name: string, code: string | null, how?: Pvp): Promise<string | null>;
  /** Leaves this opponent for another. */
  another(): void;
  ready(): void;
  leave(): void;
}
export type Pvp = 'find' | 'duel';
/** The game with friends, as the lobby shows it. */
export interface Lobby { code: string; quick: boolean; link: string; players: Player[]; me: number; ready: number[]; starting: number | null; boss: BossId; duel: number | null }
/** Which wizard a shadow is, or anyone, and how well it plays. */
export interface ShadowChoice { skill: ShadowSkill; character: CharacterId | null }
type Name = 'title' | 'shadow' | 'friends' | 'lobby' | 'menu' | 'pause' | 'microphone' | 'result' | 'book' | 'settings' | 'credits' | 'bosses' | 'character' | 'account' | 'admin';
/** A menu with the ones it was opened from. */
interface Step { name: Name; screen: HTMLElement; from: Step | null }

/** Joins names the way a sentence does: a, b and c. */
const NAMES = new Intl.ListFormat('en-GB');
const share = (v: number) => `${Math.round(v * 100)}%`;

type BookTab = 'elements' | 'characters' | 'traits' | 'bosses' | 'places' | 'mixes';

/** The menus. One is open at a time, and Esc goes back. */
export class Screens {
  readonly root = el('div');
  open: Name | null = null;
  private bookTab: BookTab = 'elements';
  /** Where a character is being chosen, and the elements last chosen with each. */
  private picker: CharacterScreen | null = null;
  private readonly memory = new Map<CharacterId, ElementId[]>();
  /** The shadow that was chosen last. */
  private shadow: ShadowChoice = { skill: 'fair', character: null };
  /** The menu that Close and Esc lead back to, if this one was opened from another. */
  private from: Step | null = null;
  private screen: HTMLElement | null = null;
  /** When the open menu was opened. */
  since = 0;
  private readonly accounts: AccountMenu;
  /** These stay the same elements, so they can change while the title is open. */
  private readonly who = button('Sign in', () => this.accounts.open());
  private readonly notice = el('p', { class: 'notice', 'data-testid': 'notice' });
  private readonly full = button('Full screen', () => void this.fullScreen.set(!this.fullScreen.on));

  /** `online` is whether there is a match server to play on, and `plain` leaves out characters, for tests of everything else. */
  constructor(private readonly act: Actions, private readonly saved: Saved, private readonly account: Account, private readonly fullScreen: FullScreen, private readonly online = false, private readonly plain = false) {
    this.accounts = new AccountMenu(account, this);
    this.refresh();
    document.addEventListener('keydown', e => {
      if (!this.open || e.defaultPrevented) return;
      if (e.code === 'Escape') { e.preventDefault(); this.back(); }
      if (e.code === 'Tab') this.keepFocus(e);
    });
  }

  close(): void {
    this.open = this.from = this.screen = null;
    this.root.replaceChildren();
  }

  /** Leaves the open menu for the one before it, or for the game. */
  back(): void {
    const { from } = this;
    if (from?.name === 'title') this.title(); // whoever is here may have changed
    else if (from) { this.show(from.name, from.screen); this.from = from.from; }
    else if (this.open === 'friends') this.title();
    else if (this.open !== 'title' && this.open !== 'result') this.act.resume();
  }

  /** Shows who is signed in, the notice, and whether the game fills the screen. */
  refresh(): void {
    const { kept, ended, on, notice } = this.account;
    this.who.hidden = !on && !kept;
    this.who.textContent = !kept ? 'Sign in' : ended ? 'Sign in again' : kept.name;
    if (kept && !ended) this.who.setAttribute('aria-label', `${kept.name}’s account`); else this.who.removeAttribute('aria-label');
    this.notice.hidden = !notice;
    this.notice.textContent = notice;
    this.full.hidden = !this.fullScreen.possible;
    this.full.textContent = this.fullScreen.on ? 'Leave full screen' : 'Full screen';
    const tick = this.root.querySelector<HTMLInputElement>('#full-screen');
    if (tick) tick.checked = this.fullScreen.on;
    this.accounts.refresh();
  }

  /** The characters this player can choose from. */
  private get theirs(): CharacterId[] { return CHARACTER_IDS.filter(c => this.account.owns(c)); }

  /** The character being chosen, for the 3D figure. */
  get choosing(): CharacterScreen | null { return this.open === 'character' ? this.picker : null; }

  /** Chooses a character and three elements, then goes on. */
  character(label: string, then: () => void): void {
    this.picker = new CharacterScreen({
      build: this.saved.build, ids: this.theirs, memory: this.memory, label, back: () => this.back(),
      done: build => { this.act.choose(build); then(); },
    });
    this.sub('character', this.picker.root);
  }

  /** Nobody starts without a character, so the first time leads past the choice. */
  private ready(label: string, then: () => void): void {
    if (this.saved.build || this.plain) then(); else this.character(label, then);
  }

  /** Who the player is, and a way to be someone else. */
  private playing(label: string, then: () => void): HTMLElement | null {
    const { build } = this.saved;
    if (this.plain) return null;
    const c = build && CHARACTERS[build.character];
    return el('div', { class: 'playing', 'data-testid': 'playing' },
      el('p', {}, build ? `Playing as ${c!.name} ${c!.title}, with ${listOf(build.elements)}.` : 'Five wizards to choose from. Each has spells of their own, and you add three elements.'),
      button(build ? 'Change character' : 'Choose your wizard', () => this.character(label, then)));
  }

  title(): void {
    const practise = () => this.act.practise(), fight = () => this.act.fight();
    const screen = el('div', { class: 'screen title', role: 'dialog', 'aria-label': 'Tiny Magic', tabindex: -1 }, el('div', { class: 'title-page' },
      el('h1', {}, 'Tiny ', el('br'), 'Magic'),
      el('p', {}, 'Speak a chant or draw a rune. The better you cast it, the likelier it is to work.'),
      this.notice,
      el('div', { class: 'row' }, button('Start practice', () => this.ready('Practise as', practise), true), button('Skip to the fight', () => this.ready('Fight as', fight)), this.online && button('Play with friends', () => this.friends()), this.online && button('PvP', () => this.friends('', '', true))),
      this.playing('Choose', () => this.title()),
      el('div', { class: 'row' }, button('Choose a boss', () => this.bossMenu()), button('Duel a shadow', () => this.shadowMenu()), button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Credits', () => this.credits())),
    ), el('div', { class: 'row corner' }, this.full, this.who));
    this.show('title', screen);
  }

  /** Starts a game with friends or joins one. `code` comes from a link, and `problem` says why the last try ended. With `pvp`, it is about fighting each other, and an opponent can be found. */
  friends(code = '', problem = '', pvp = false): void {
    const { kept } = this.account, own = kept?.name ?? '', secret = !!kept?.can.includes('admins'); // that one name is for nobody else to see
    const known = [loadName(), own].find(n => n && !(secret && n.toLowerCase() === own.toLowerCase())) ?? '';
    const name = el('input', { type: 'text', id: 'name', maxlength: NAME_LENGTH, autocomplete: 'off', spellcheck: 'false', value: known });
    const typed = el('input', { type: 'text', id: 'code', class: 'code', maxlength: CODE_LENGTH + 2, autocomplete: 'off', spellcheck: 'false', value: code });
    const status = el('p', { role: 'status' }, problem);
    let busy = false;
    const go = async (joining: boolean, how?: Pvp) => {
      if (busy) return;
      const read = joining ? readCode(typed.value) : null;
      if (joining && !read) { status.textContent = `A code is ${CODE_LENGTH} letters, with no vowels.`; typed.focus(); return; }
      if (!this.saved.build && !this.plain) return this.character(joining ? 'Join as' : 'Play as', () => { this.show('friends', screen); void enter(read, how); });
      await enter(read, how);
    };
    const enter = async (read: string | null, how?: Pvp) => {
      const joining = read !== null;
      busy = true;
      status.textContent = joining ? 'Joining…' : how === 'find' ? 'Looking for an opponent…' : 'Starting a game…';
      const trouble = await this.act.join(name.value, read, how);
      busy = false;
      if (trouble) status.textContent = trouble;
    };
    const row = (label: string, input: HTMLElement) => el('div', { class: 'setting' }, el('label', { for: input.id }, label), input);
    const form = el('form', { onsubmit: e => { e.preventDefault(); void go(typed.value.trim() !== ''); } },
      row('Your name', name), row('A friend’s code', typed), status,
      pvp ? el('div', { class: 'row' }, button('Find an opponent', () => void go(false, 'find'), true), button('Invite a friend', () => void go(false, 'duel')), el('button', { type: 'submit' }, 'Join'), button('Back', () => this.title()))
        : el('div', { class: 'row' }, el('button', { type: 'submit', class: code ? 'main' : '' }, 'Join'), button('Start a new game', () => void go(false), !code), button('Back', () => this.title())));
    const about = pvp ? 'Fight another player, one against one. Find anyone who is looking for an opponent too, or invite a friend. Whoever you meet sees your name.'
      : 'Two to four wizards fight a boss together, or each other. Start a game and send the code, or join with a friend’s.';
    const screen = this.panel(pvp ? 'PvP' : 'Play with friends', el('p', {}, about), form);
    this.show('friends', screen);
    if (!name.value) name.focus();
  }

  private readonly members = el('ul', { class: 'members', 'data-testid': 'members' });
  private readonly waiting = el('p', { role: 'status' });
  private readonly another = button('Find another opponent', () => this.act.another());
  private readonly bosses = el('div', { class: 'row picks', role: 'group', 'aria-label': 'Who to fight' });
  /** For a duel between four: who fights with whom. */
  private readonly sides = el('div', { class: 'row picks', role: 'group', 'aria-label': 'Sides' });

  /** The lobby's menu. Practice carries on behind it. */
  lobby(game: Lobby): void {
    const copy = button('Copy link', async () => {
      try { await navigator.clipboard.writeText(game.link); copy.textContent = 'Copied'; } catch { link.hidden = false; link.select(); }
    });
    const link = el('input', { type: 'text', readonly: true, hidden: true, value: game.link, 'aria-label': 'Link to this game' });
    this.show('lobby', this.panel(game.quick ? 'PvP' : 'Your game',
      el('p', {}, game.quick ? 'You fight whoever is looking for an opponent too. Say that you are ready, and practise until they are.' : 'Friends can join with this code or the link.'),
      !game.quick && el('div', { class: 'invite' }, el('strong', { class: 'code', 'data-testid': 'code' }, game.code), copy, link),
      this.members, this.bosses, this.sides, this.waiting,
      el('div', { class: 'row' }, button('I’m ready', this.act.ready, true), button('Practise first', this.act.resume)),
      el('div', { class: 'row' }, game.quick && this.another, !this.plain && button('Change character', () => this.character('Play as', () => this.lobby(game))), button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Leave the game', this.act.leave))));
    this.update(game);
  }

  /** Keeps the open lobby up to date. */
  update({ players, me, ready, starting, boss, duel, quick }: Lobby): void {
    this.bosses.hidden = quick; // it is always one against one
    this.another.hidden = players.length < 2;
    const pick = (id: string, label: string, on: boolean, act: () => void) => el('button', { type: 'button', class: on ? 'chosen' : '', 'aria-pressed': String(on), 'data-testid': id, onclick: act }, label);
    const shown = `${boss} ${duel}`;
    if (this.bosses.dataset.now !== shown) {
      this.bosses.dataset.now = shown;
      this.bosses.replaceChildren(el('span', {}, 'Fight: '), ...BOSS_LIST.map(b => pick(`boss-${b}`, BOSSES[b].name, duel === null && b === boss, () => this.act.chooseBoss(b))), pick('duel', 'Each other', duel !== null, () => this.act.chooseDuel(0)));
    }
    this.sides.hidden = duel === null || players.length !== 4;
    const names = players.map(p => p.name), sides = JSON.stringify([duel, names]);
    if (!this.sides.hidden && this.sides.dataset.now !== sides) {
      this.sides.dataset.now = sides;
      const mine = players.findIndex(p => p.id === me), pairs = (format: number) => [0, 1].map(side => sidesFor(4, format).flatMap((s, i) => (s === side ? [names[i]] : [])).join(' and ')).join(' against ');
      const partner = (format: number) => { const all = sidesFor(4, format); return names[all.findIndex((s, i) => i !== mine && s === all[mine])]; };
      this.sides.replaceChildren(el('span', {}, 'You fight: '), ...[0, 1, 2, 3].map(f => pick(`sides-${f}`, f ? `With ${partner(f)}` : 'Alone', f === duel, () => this.act.chooseDuel(f))),
        el('small', {}, duel ? `${pairs(duel)}.` : 'Everyone fights everyone.'));
    }
    const about = (p: Player) => (p.away ? 'Connection lost' : ready.includes(p.id) ? 'Ready' : 'Not ready yet');
    const who = (p: Player) => { const l = loadout(p.kit); return l && `${l.character.name}, ${l.character.role.toLowerCase()}, with ${listOf(l.build.elements)}`; };
    const now = JSON.stringify(players.map(p => [p.id, p.name, p.kit, about(p)]));
    if (this.members.dataset.now !== now) {
      this.members.dataset.now = now;
      this.members.replaceChildren(...players.map(p => el('li', {}, el('b', { class: 'dot', style: `background:${robeColor(p.slot)}` }), el('span', {}, `${p.name}${p.id === me ? ' (you)' : ''}`, who(p) && el('em', {}, who(p))), el('small', {}, about(p)))));
    }
    const others = players.some(p => p.id !== me && !p.away), text = others ? (quick ? 'The duel starts when you are both ready.' : 'The fight starts when everyone is ready.') : quick ? 'Looking for an opponent…' : waitingFor(players, me, { ready, starting, quick });
    if (this.waiting.textContent !== text) this.waiting.textContent = text;
  }

  /** The menu during a fight with friends, which can't be paused. */
  menu(duel = false): void {
    this.show('menu', this.panel('The fight goes on',
      el('p', {}, duel ? 'The others are still fighting, and they can still hit you.' : 'Your friends are still fighting, and the boss can still hit you.'),
      el('div', { class: 'row' }, button('Back to the fight', this.act.resume, true), button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Leave the game', this.act.leave))));
  }

  pause(): void {
    const s = this.act.status(), boss = BOSSES[s.boss];
    const bar = (label: string, value: number, max: number, cls: string) => el('div', { class: `meter ${cls}` },
      el('span', {}, label), el('progress', { max, value: Math.max(0, Math.round(value)), 'aria-label': label }), el('b', {}, `${Math.max(0, Math.round(value))} / ${Math.round(max)}`));
    const time = `${Math.floor(s.seconds / 60)}:${String(Math.floor(s.seconds % 60)).padStart(2, '0')}`;
    const keys: [string, string][] = mode.touch ? [['Left stick', 'Move'], ['Drag right side', 'Look around'], ['Dodge', 'Dodge'], ['Hold Chant', 'Chant'], ['Rune, then drag', 'Draw a rune'], ['Cast', 'Release a spell, or attack'], ['Hold Cast', 'Keep attacking'], ['Both', 'Merge both'], ['Spells', 'More spells']] : [['W A S D', 'Move'], ['Shift', 'Dodge'], ['Hold E', 'Chant'], ['Hold right mouse', 'Draw a rune'], ['Click', 'Release a spell, or attack'], ['Hold click, or F', 'Keep attacking'], ['Space', 'Merge both'], ['Q', 'More spells']];
    this.show('pause', this.panel('Paused',
      el('div', { class: 'status', 'data-testid': 'pause-status' },
        el('div', { class: 'foe', style: `--spell:#${boss.glow.toString(16).padStart(6, '0')}` }, el('b', {}, s.rival ?? boss.name), el('small', {}, `${s.practice ? 'Practice' : s.rival ? 'Duel' : 'Fight'} · ${time}`)),
        s.practice ? null : bar(s.rival ? 'Rival' : 'Boss', s.bossHp, s.bossMax, 'boss'), bar('You', s.hp, s.maxHp, 'you')),
      el('div', { class: 'row' }, button('Resume', this.act.resume, true)),
      el('div', { class: 'grid' }, button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Choose a boss', () => this.bossMenu()), button('Duel a shadow', () => this.shadowMenu()),
        button(s.practice ? 'Restart the fight' : 'Back to practice', () => (s.practice ? this.act.fight() : this.act.practise())),
        !this.plain && button('Change character', () => (s.practice ? this.character('Practise as', this.act.resume) : this.character('Fight as', s.rival ? () => this.act.duel() : this.act.fight))), this.full, button('Quit to title', this.act.quit)),
      el('dl', { class: 'keys' }, ...keys.flatMap(([k, what]) => [el('dt', {}, k), el('dd', {}, what)])),
      el('p', { class: 'hint' }, 'Esc opens this menu. You can hold two spells.'),
    ));
  }

  microphone(): void {
    const status = el('p', { role: 'status' }), row = el('div', { class: 'row' });
    const ask = async () => {
      status.textContent = 'Your browser is asking. Choose Allow.';
      const allowed = await this.act.allowMicrophone();
      if (this.open !== 'microphone') return;
      if (!allowed) {
        status.textContent = 'The microphone isn’t available. Allow it in your browser’s address bar and try again, or draw your spells.';
        return;
      }
      status.textContent = 'The microphone is ready. Hold E, say the whole chant, then let go.';
      const resume = button('Resume', this.act.resume, true);
      row.replaceChildren(resume);
      resume.focus();
    };
    row.append(button('Allow microphone', ask, true), button('Draw instead', this.act.resume));
    this.show('microphone', this.panel('Use your voice',
      el('p', {}, 'Tiny Magic listens only while you hold E. Your voice stays on this computer, and nothing is recorded.'), status, row));
  }

  book(): void {
    const body = el('div', { class: 'book-body' });
    const tab = (id: BookTab, label: string) => {
      const b = el('button', { type: 'button', role: 'tab', class: this.bookTab === id ? 'main' : '', 'aria-selected': String(this.bookTab === id), onclick: () => { this.bookTab = id; this.book(); } }, label);
      return b;
    };
    const panel = this.panel('Spellbook',
      el('p', {}, `Say the chant, or draw the rune in one stroke. Start with “great”, or draw taller than half the screen, for a stronger spell that takes a second longer. Once a spell has worked ${RAPID_AT} times, its name is enough.`),
      el('div', { class: 'row tabs', role: 'tablist' }, tab('elements', 'Spells'), tab('characters', 'Characters'), tab('traits', 'Elements'), tab('bosses', 'Bosses'), tab('places', 'Places'), tab('mixes', 'Changed spells')),
      body, el('div', { class: 'row' }, button('Close', () => this.back(), true)));
    panel.firstElementChild!.classList.add('wide');
    if (this.bookTab === 'elements') this.bookElements(body);
    else if (this.bookTab === 'characters') this.bookCharacters(body);
    else if (this.bookTab === 'traits') this.bookTraits(body);
    else if (this.bookTab === 'bosses') this.bookBosses(body);
    else if (this.bookTab === 'places') this.bookPlaces(body);
    else this.bookMixes(body);
    if (this.open === 'book') { const from = this.from; this.show('book', panel); this.from = from; } // redrawn in place
    else this.sub('book', panel);
  }

  /** One spell with its rune, chant, and what it does and costs with the build that is chosen. */
  private entry(s: Castable, more: string[] = []): HTMLElement {
    const l = this.saved.build && loadout(kitOf(this.saved.build)), known = l?.cost[s.id] !== undefined, left = RAPID_AT - (this.saved.casts[s.id] ?? 0);
    return el('li', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune),
      el('span', {}, el('b', {}, s.name), ` ${s.chant.join(' ')}`, el('small', {}, SPECS[s.id].text), el('small', { class: 'rapid' }, left > 0 ? `Rapid cast after ${left} more ${left === 1 ? 'cast' : 'casts'} that work${left === 1 ? 's' : ''}.` : `Rapid cast: just say “${s.name.toLowerCase()}”.`), ...more.map(text => el('small', {}, text)),
        !this.plain && el('small', { class: 'numbers' }, `${KIND_NAMES[SPECS[s.id].kind]}. ${numbers(s.id, known ? l : null)}.`)));
  }

  /** The characters with the spells only they have. */
  private bookCharacters(body: HTMLElement) {
    body.append(...this.theirs.flatMap(id => {
      const c = CHARACTERS[id];
      return [
        el('h3', { style: `color:${c.color}` }, `${c.name} ${c.title}`), el('p', {}, `${c.role}. ${c.style} ${c.hp} health, ${c.mana} mana.`),
        el('p', {}, el('b', {}, `${c.passive.name}. `), c.passive.text), el('p', { class: 'odds-note' }, `${listOf(c.favours)} suit ${c.name}. ${elementName(c.strained)} is hard for them.`),
        el('h4', {}, `${WEAPONS[id].name}, ${c.name}’s ${WEAPONS[id].word}`), ...aboutWeapon(id), el('h4', {}, `${c.name}’s own spells`),
        el('ul', { class: 'book' }, ...signaturesOf(id).map(s => { const { element, text } = SPECS[s.id].twist!; return this.entry(s, [`With ${elementName(element)}: ${text}`]); })),
      ];
    }));
  }

  /** What each element gives and takes, and how they get on with each other. */
  private bookTraits(body: HTMLElement) {
    body.append(
      el('p', {}, 'You carry three elements. Each gives something and takes something, and some of them help or fight each other.'),
      ...ELEMENTS.flatMap(({ id, name }) => {
        const t = TRAITS[id];
        return [el('h3', { style: `color:${cssColor(id)}` }, name), el('p', {}, `${t.gives}. ${t.takes}. ${listOf(t.resists)} hurt you less. ${listOf(t.fears)} hurt you more.`),
          el('p', {}, el('b', {}, 'Attack: '), `${t.attack}. `, el('b', {}, 'Defence: '), `${t.defence}. `, el('b', {}, 'On the boss: '), t.status),
          el('p', { class: 'odds-note' }, `On your character’s own spells: one that strikes ${t.strike}, and one that helps gives you this: ${t.aid}.`)];
      }),
      el('h3', {}, 'Pairs that help each other'), el('ul', { class: 'plain' }, ...HARMONIES.map(h => el('li', {}, el('b', {}, `${h.name}, ${listOf(h.pair)}. `), h.text))),
      el('h3', {}, 'Pairs that clash'), el('p', {}, `${CLASHES.map(listOf).join('; ')}. Both elements cost ${share(CLASH_COST)} more mana, but the two merged hit ${share(CLASH_MERGE - 1)} harder.`),
      el('h3', {}, 'Sets of three'), el('p', {}, `Let go spells of all three of your elements within ${CHAIN_SECONDS} seconds, and your spells hit ${share(ATTUNED_POWER)} harder for a while. These seven sets do more.`),
      el('ul', { class: 'plain' }, ...CONSTELLATIONS.map(c => el('li', {}, el('b', {}, `${c.name}, ${listOf(c.elements)}. `), c.text))));
  }

  /** Every element with its three spells. */
  private bookElements(body: HTMLElement) {
    body.append(
      el('p', {}, 'The more accurate your cast, the harder it hits. Casts of 90% or more in a row make you recharge faster and your weapon hit harder, until one goes wrong.'),
      ...ELEMENTS.flatMap(({ id, name }) => [
        el('h3', { style: `color:${cssColor(id)}` }, name),
        el('p', { class: 'odds-note' }, this.against(id)),
        el('ul', { class: 'book' }, ...spellsOf(id).map(s => this.entry(s))),
      ]));
  }

  /** Which bosses an element is good and bad against, in words. */
  private against(id: ElementId): string {
    const list = (which: (v: number) => boolean) => NAMES.format(BOSS_LIST.filter(b => which(AFFINITY[b][id])).map(b => BOSSES[b].name.toLowerCase()));
    return `Strong against the ${list(v => v > 1)}. Weak against the ${list(v => v < 1)}.`;
  }

  private bookBosses(body: HTMLElement) {
    for (const boss of BOSS_LIST) {
      const table = AFFINITY[boss], rows = ELEMENTS.map(e => e.id).sort((a, b) => table[b] - table[a]);
      body.append(
        el('h3', {}, BOSSES[boss].name), el('p', {}, BOSSES[boss].story), el('p', {}, el('b', {}, `${BOSSES[boss].mechanic.name}. `), BOSSES[boss].mechanic.text), el('p', {}, el('b', {}, `${PLACE_TEXT[boss].name}. `), PLACE_TEXT[boss].tips[0]),
        el('ul', { class: 'affinity' }, ...rows.map(id => el('li', { class: `${table[id] > 1 ? 'weak' : table[id] < 1 ? 'strong' : ''}`, style: `--spell:${cssColor(id)}` },
          el('b', {}, elementName(id)), el('span', {}, table[id] > 1 ? `Weak, ×${table[id]}` : table[id] < 1 ? `Resists, ×${table[id]}` : 'Normal, ×1')))),
        el('ul', { class: 'book' }, ...BOSSES[boss].attacks.map(([name, answer]) => el('li', { class: 'mix' }, el('span', {}, el('b', {}, name), el('small', {}, answer))))));
    }
    body.append(el('h3', {}, 'Soaked'), el('p', {}, 'Water leaves a boss soaked for 5 seconds. Lightning does 1.5 times as much to it, Frost slows it for 1.5 times as long, and fire cannot burn it. A changed spell takes the average of its two elements.'));
  }

  /** Where everything takes place, and what can be used there. */
  private bookPlaces(body: HTMLElement) {
    const of: Record<PlaceId, string> = { training: 'Practice', duel: 'Duels', ...(Object.fromEntries(BOSS_LIST.map(b => [b, BOSSES[b].name])) as Record<BossId, string>) };
    body.append(
      el('p', {}, 'Every place has something in it that helps whoever uses it. Most of it is spent after one use. It comes back by itself, or at once when a spell of the right element touches it.'),
      ...(['training', 'duel', ...BOSS_LIST] as PlaceId[]).flatMap(id => [
        el('h3', {}, PLACE_TEXT[id].name), el('p', {}, el('b', {}, `${of[id]}. `), PLACE_TEXT[id].story), el('ul', { class: 'plain' }, ...PLACE_TEXT[id].tips.map(t => el('li', {}, t))),
      ]));
  }

  private bookMixes(body: HTMLElement) {
    const { found } = this.saved;
    body.append(
      el('h3', {}, `Changed spells, ${found.length} of ${MIX_IDS.length} found`),
      el('p', {}, `Hold two different elements and ${mode.touch ? 'tap Both' : 'press Space'} to merge them, which costs both recharges. Or swap a word for one from another spell, and the two may mix in a single cast. Only the elements matter: any Fire spell and any Frost spell make the same one.`),
      el('p', {}, 'With friends, two wizards who release different elements at the boss within about a second of each other make the mixed spell together, and it is stronger than either alone.'),
      el('ul', { class: 'book' }, ...MIX_IDS.map(m => (found.includes(m)
        ? el('li', { class: 'mix', style: `--spell:${cssColor(m)}` }, el('span', {}, el('b', {}, MIX_NAMES[m]), ` ${MIX_PAIRS[m].map(elementName).join(' and ')}`, el('small', {}, MIX_TEXT[m])))
        : el('li', { class: 'mix unknown' }, 'Not found yet')))));
  }

  private nearing = 0;
  /** Someone who stays on a choice for a moment will probably make it, so the place can be made ready. */
  private near(place: PlaceId, menu: Name) {
    clearTimeout(this.nearing);
    this.nearing = window.setTimeout(() => { if (this.open === menu || this.open === 'character') this.act.expect(place); }, 140);
  }

  /** Chooses who to fight or practise against. Each card shows what the boss is weak to. */
  bossMenu(): void {
    const names = (ids: ElementId[]) => ids.map(elementName).join(', ');
    const card = (id: BossId) => {
      const boss = BOSSES[id], table = AFFINITY[id], ids = ELEMENTS.map(e => e.id);
      const weak = ids.filter(x => table[x] > 1), resists = ids.filter(x => table[x] < 1);
      const near = () => this.near(id, 'bosses');
      return el('li', { class: 'boss-card', onpointerenter: near, onfocusin: near, 'data-testid': `boss-card-${id}`, style: `--spell:#${boss.glow.toString(16).padStart(6, '0')}` },
        el('h3', {}, boss.name), el('p', {}, boss.story),
        el('p', { class: 'mechanic' }, el('b', {}, `${boss.mechanic.name}. `), boss.mechanic.text), el('p', {}, el('b', {}, `${PLACE_TEXT[id].name}. `), PLACE_TEXT[id].tips[0]),
        el('p', { class: 'weak' }, el('b', {}, 'Weak to '), names(weak)), el('p', { class: 'resists' }, el('b', {}, 'Resists '), names(resists)),
        el('small', {}, `${boss.health} health`),
        el('div', { class: 'row' }, button('Fight', () => this.ready('Fight as', () => this.act.fightBoss(id)), true), button('Practice', () => this.ready('Practise as', () => this.act.practiseBoss(id)))));
    };
    const panel = this.panel('Choose a boss', el('ul', { class: 'boss-cards' }, ...BOSS_LIST.map(card)),
      el('div', { class: 'row' }, button('Spellbook', () => this.book()), button('Close', () => this.back(), true)));
    panel.firstElementChild!.classList.add('wide');
    this.sub('bosses', panel);
  }

  /** Chooses the wizard that the game plays in a duel, and how well it plays. */
  shadowMenu(): void {
    const { shadow } = this, about = el('p', { class: 'hint' });
    const choice = <T>(label: string, all: readonly (readonly [T, string])[], now: () => T, set: (v: T) => void) => {
      const buttons = all.map(([value, name]) => el('button', { type: 'button', onclick: () => { set(value); mark(); } }, name));
      const mark = () => {
        all.forEach(([value], i) => { buttons[i].classList.toggle('chosen', value === now()); buttons[i].setAttribute('aria-pressed', String(value === now())); });
        about.textContent = SHADOW_SKILLS.find(s => s.id === shadow.skill)!.text;
      };
      mark();
      return [el('h3', {}, label), el('div', { class: 'row picks', role: 'group', 'aria-label': label }, ...buttons)];
    };
    this.sub('shadow', this.panel('Duel a shadow',
      el('p', {}, `The game plays a wizard of its own against you, in ${PLACE_TEXT.duel.name.replace('The', 'the')}. ${PLACE_TEXT.duel.tips[0]}`),
      ...(this.plain ? [] : choice<CharacterId | null>('Whose shadow', [[null, 'Anyone’s'], ...CHARACTER_IDS.filter(c => !SPECIAL.has(c)).map(c => [c, CHARACTERS[c].name] as const)], () => shadow.character, v => { shadow.character = v; })),
      ...choice<ShadowSkill>('How well it plays', SHADOW_SKILLS.map(s => [s.id, s.name] as const), () => shadow.skill, v => { shadow.skill = v; }), about,
      el('div', { class: 'row' }, button('Start the duel', () => this.ready('Fight as', () => this.act.duel({ ...shadow })), true), button('Close', () => this.back()))));
    this.near('duel', 'shadow');
  }

  settings(): void {
    const s = this.saved.settings;
    const changed = () => this.act.change(s);
    const row = (label: string, id: string, input: HTMLElement) => {
      input.id = id;
      return el('div', { class: 'setting' }, el('label', { for: id }, label), input);
    };
    const slider = (key: 'volume' | 'music' | 'around' | 'mouse' | 'shake', low: number, high: number) => {
      const input = el('input', { type: 'range', min: low, max: high, step: 0.05, value: s[key] });
      input.oninput = () => { s[key] = input.valueAsNumber; changed(); };
      return input;
    };
    const tick = (key: 'flashes' | 'largeText') => {
      const input = el('input', { type: 'checkbox', checked: s[key] });
      input.onchange = () => { s[key] = input.checked; changed(); };
      return input;
    };
    const quality = el('select', {}, ...([['auto', 'Automatic'], [0, 'Lowest'], [1, 'Low'], [2, 'Medium'], [3, 'High']] as const)
      .map(([value, label]) => el('option', { value, selected: s.quality === value }, label)));
    const touch = el('select', {}, ...([['auto', 'Automatic (phones)'], ['on', 'On'], ['off', 'Off']] as const)
      .map(([value, label]) => el('option', { value, selected: s.touch === value }, label)));
    touch.onchange = () => { s.touch = touch.value as Settings['touch']; changed(); };
    quality.onchange = () => { s.quality = quality.value === 'auto' ? 'auto' : (Number(quality.value) as Settings['quality']); changed(); };
    const full = el('input', { type: 'checkbox', checked: this.fullScreen.on });
    full.onchange = () => void this.fullScreen.set(full.checked);
    this.sub('settings', this.panel('Settings',
      this.fullScreen.possible && row('Full screen', 'full-screen', full),
      row('Volume', 'volume', slider('volume', 0, 1)), row('Music', 'music', slider('music', 0, 1)), row('Background sounds', 'around', slider('around', 0, 1)),
      row('Mouse speed', 'mouse', slider('mouse', ...MOUSE_RANGE)),
      row('Screen shake', 'shake', slider('shake', 0, 1)), row('Full-screen flashes', 'flashes', tick('flashes')),
      row('Larger text', 'large', tick('largeText')), row('Graphics quality', 'quality', quality), row('Touch controls', 'touch', touch),
      !this.fullScreen.possible && el('p', { class: 'hint' }, 'This browser can’t fill the screen with a game. On an iPhone, open the Share menu and choose Add to Home Screen, then start the game from there.'),
      el('div', { class: 'row' }, button('Close', () => this.back(), true))));
  }

  credits(): void {
    this.sub('credits', this.panel('Credits',
      el('p', {}, 'Speech is read on your computer by vosk-browser (Apache 2.0, changed to keep its model in memory) with the Vosk small US English model (Apache 2.0) by Alpha Cephei.'),
      el('p', {}, '3D graphics use Three.js (MIT). The typeface is Grandstander (SIL Open Font License).'),
      el('p', {}, 'The islands, characters, spells, music and sounds were made for this game.'),
      el('p', {}, el('a', { href: 'credits.txt', target: '_blank', rel: 'noopener' }, 'Full licences')),
      el('div', { class: 'row' }, button('Close', () => this.back(), true))));
  }

  /** `lobby` leads back to the friends you played with. */
  result(w: Pick<World, 'phase' | 'time' | 'stats'> & { golem?: { boss: BossId } | null; boss?: BossId; /** After a duel, the names of those who won. */ winners?: string[] }, isNew: MixId[], lobby?: () => void): void {
    const boss = w.boss ?? w.golem?.boss ?? 'golem', { winners } = w;
    const won = w.phase === 'won', seconds = Math.round(w.time), { casts, qualitySum, found } = w.stats;
    const stat = (name: string, value: string) => [el('dt', {}, name), el('dd', {}, value)];
    const ended = !winners ? `${WINNER[boss]} ${won ? 'falls' : 'wins'}` : !winners.length ? 'Nobody is left standing' : won ? (winners.length > 1 ? 'Your side wins the duel' : 'You win the duel') : `${NAMES.format(winners)} ${winners.length > 1 ? 'win' : 'wins'} the duel`;
    this.show('result', this.panel(ended,
      el('dl', { class: 'stats' },
        ...stat('Time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`),
        ...stat('Casts', String(casts)),
        ...stat('Average accuracy', casts ? `${Math.round((qualitySum / casts) * 100)}%` : 'None')),
      el('p', {}, found.length
        ? `Changed spells you made: ${found.map(m => MIX_NAMES[m] + (isNew.includes(m) ? ' (new)' : '')).join(', ')}.`
        : `You made no changed spells. Try holding two different elements and ${mode.touch ? 'tapping Both' : 'pressing Space'}.`),
      !won && el('p', {}, winners ? DUEL_ADVICE : lobby ? 'Help fallen friends between attacks, and draw the golem away from them.' : ADVICE[boss]),
      lobby ? el('div', { class: 'row' }, button('Back to the lobby', lobby, true), button('Spellbook', () => this.book()), button('Leave the game', this.act.leave))
        : winners ? el('div', { class: 'row' }, button('Duel again', () => this.act.duel(), true), button('Another shadow', () => this.shadowMenu()), button('Practice', () => this.act.practise()), !this.plain && button('Change character', () => this.character('Fight as', () => this.act.duel())),
          button('Fight a boss', () => this.bossMenu()), button('Spellbook', () => this.book()))
        : el('div', { class: 'row' }, button('Try again', () => this.act.fightBoss(boss), true), button('Practice', () => this.act.practiseBoss(boss)), !this.plain && button('Change character', () => this.character('Fight as', () => this.act.fightBoss(boss))),
          button('Other bosses', () => this.bossMenu()), button('Spellbook', () => this.book()))));
  }

  panel(heading: string, ...children: (Node | string | null | false)[]): HTMLElement {
    return el('div', { class: 'screen veil' },
      el('div', { class: 'panel', role: 'dialog', 'aria-modal': true, 'aria-label': heading, tabindex: -1 }, el('h2', {}, heading), ...children));
  }

  private show(name: Name, screen: HTMLElement) {
    this.open = name;
    this.since = performance.now();
    this.from = null;
    this.screen = screen;
    this.root.replaceChildren(screen);
    (screen.querySelector<HTMLElement>('button.main') ?? screen).focus({ preventScroll: true });
    const panel = screen.querySelector('.panel');
    if (panel) panel.scrollTop = 0;
  }

  /** Opens a menu that leads back to the one it was opened from. */
  sub(name: Name, screen: HTMLElement): void {
    const from = this.open && this.screen ? { name: this.open, screen: this.screen, from: this.from } : null;
    this.show(name, screen);
    this.from = from;
  }

  /** Keeps Tab inside the open menu. The voice retry button counts where it is shown. */
  private keepFocus(e: KeyboardEvent) {
    const retry = this.open === 'title' || this.open === 'pause' || this.open === 'lobby' ? [...document.querySelectorAll<HTMLElement>('.hud-voice button:not([hidden])')] : [];
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input, select, a'), ...retry];
    const now = document.activeElement as HTMLElement, last = all[all.length - 1];
    if (!all.length || (all.includes(now) && now !== (e.shiftKey ? all[0] : last))) return;
    e.preventDefault();
    (e.shiftKey ? last : all[0]).focus();
  }
}
