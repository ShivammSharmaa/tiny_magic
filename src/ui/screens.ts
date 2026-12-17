import type { World } from '../game/world';
import { normaliseCode } from '../net/code';
import type { SessionState } from '../net/session';
import { MIX_IDS, MIX_NAMES, MIX_PAIRS, SPELLS, nameOf, type MixId, type SpellId } from '../spells';
import { cssColor } from '../view/spell-colors';
import { el, runeIcon } from './dom';
import { MOUSE_RANGE, type Saved, type Settings } from './store';

const SPELL_TEXT: Record<SpellId, string> = {
  fire: 'Explodes on impact, then burns.', stone: 'Blocks what comes from the front for 5 seconds.',
  wind: 'Pushes the golem back and turns rocks around.', frost: 'Slows the golem for 4 seconds and stops a charge.',
  storm: 'Hits at once and stops an attack being prepared.',
};
const MIX_TEXT: Record<MixId, string> = {
  steam: 'Hides you, so attacks miss more.', lavawall: 'A wall that burns what touches it.', firewhirl: 'A column of fire that moves forward.',
  blast: 'A large explosion right in front of you.', icewall: 'A wall that slows the golem and stops rocks.', blizzard: 'Slows and hurts everything in an area.',
  hail: 'Six small hits from above.', sandstorm: 'Pushes back and stops an attack.', rocks: 'Heavy damage in a marked circle, after a moment.',
  tornado: 'Pulls the golem in and holds it.',
};

export interface Actions {
  practise(): void;
  fight(): void;
  /** Goes back to the game that is running. */
  resume(): void;
  allowMicrophone(): Promise<boolean>;
  change(settings: Settings): void;
  /** Opens the menu for playing with a friend. */
  together(): void;
  host(mode: Mode): void;
  join(code: string): void;
  /** Tries the last host or join again. */
  retry(): void;
  /** Presses Start in the lobby. */
  start(): void;
  /** Leaves the result screen for the lobby, with the friend. */
  again(): void;
  /** Ends playing together and goes back to the title. */
  leaveOnline(): void;
  /** Goes on with the fight alone after the friend has gone. */
  alone(): void;
}
type Mode = 'coop' | 'duel';
type Name = 'title' | 'pause' | 'microphone' | 'result' | 'book' | 'settings' | 'credits'
  | 'together' | 'hosting' | 'join' | 'joining' | 'failed' | 'lobby' | 'gone';
/** Menus that Esc leaves by giving up on playing together. */
const LEAVE_ON_ESC: ReadonlySet<Name> = new Set(['together', 'hosting', 'join', 'joining', 'failed']);
const MODE_TEXT: Record<Mode, string> = {
  coop: 'Co-op: fight the golem together. It is tougher with two of you, and spells you both release at it within a second can combine.',
  duel: 'Duel: wizard against wizard, first to win two rounds. Each spell marks where it will strike half a second before it hurts.',
};
const newer = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }) > 0;
const percentOf = (casts: number, sum: number) => casts ? `${Math.round((sum / casts) * 100)}%` : 'None';

const button = (label: string, act: () => void, main = false) => el('button', { type: 'button', class: main ? 'main' : '', onclick: act }, label);

/** The menus. One is open at a time, and Esc goes back. */
export class Screens {
  readonly root = el('div');
  open: Name | null = null;
  /** The menu that Close and Esc lead back to, if this one was opened from another. */
  private from: { name: Name; screen: HTMLElement } | null = null;
  private screen: HTMLElement | null = null;

  /** Phones and tablets: the help names fingers and buttons, not keys and the mouse. */
  private readonly touch: boolean;

  constructor(private readonly act: Actions, private readonly saved: Saved, o: { touch?: boolean } = {}) {
    this.touch = !!o.touch;
    document.addEventListener('keydown', e => {
      if (!this.open || e.defaultPrevented) return;
      if (e.code === 'Escape') { e.preventDefault(); this.back(); }
      if (e.code === 'Tab') this.keepFocus(e);
    });
  }

  /** With no internet, says that playing together needs it, and gives true. */
  private offline(): boolean {
    if (navigator.onLine) return false;
    this.show('together', this.panel('Play together',
      el('p', {}, 'Playing together needs an internet connection.'),
      el('p', {}, 'You can still practise and fight the golem on your own.'),
      el('div', { class: 'row' }, button('Back', this.act.leaveOnline, true))));
    return true;
  }

  close(): void {
    this.open = this.from = this.screen = null;
    this.root.replaceChildren();
  }

  /** Leaves the open menu for the one before it, or for the game. */
  back(): void {
    if (this.from) this.show(this.from.name, this.from.screen);
    else if (this.open && LEAVE_ON_ESC.has(this.open)) this.act.leaveOnline();
    else if (this.open !== 'title' && this.open !== 'result' && this.open !== 'lobby' && this.open !== 'gone') this.act.resume();
  }

  title(): void {
    const screen = el('div', { class: 'screen title', role: 'dialog', 'aria-label': 'Tiny Magic', tabindex: -1 }, el('div', {},
      el('h1', {}, 'Tiny', el('br'), 'Magic'),
      el('p', {}, 'Speak a chant or draw a rune. The better you cast it, the likelier it is to work.'),
      el('div', { class: 'row' }, button('Start practice', this.act.practise, true), button('Skip to the fight', this.act.fight)),
      el('div', { class: 'row' }, button('Play together', this.act.together)),
      el('div', { class: 'row' }, button('Spellbook', () => this.book()), button('Settings', () => this.settings()), button('Credits', () => this.credits())),
    ));
    this.show('title', screen);
  }

  pause(): void {
    this.show('pause', this.panel('Paused',
      el('p', {}, this.touch
        ? 'Left thumb to move, drag on the right to look. Hold Chant and speak, or tap Draw and trace a rune. The staff holds two spells. Tap Release for the first, or Both to release both at once.'
        : 'W A S D to move, Shift to dodge. Hold E and speak a chant, or hold the right mouse button and draw a rune. The staff holds two spells. Click to release the first, or press Space to release both at once.'),
      el('div', { class: 'row' }, button('Resume', this.act.resume, true), button('Spellbook', () => this.book()), button('Settings', () => this.settings())),
      el('div', { class: 'row' }, button('Back to practice', this.act.practise), button('Restart the fight', this.act.fight)),
    ));
  }

  /** The menu while playing together. The fight goes on behind it. */
  onlinePause(): void {
    this.show('pause', this.panel('Menu',
      el('p', {}, 'The fight goes on while you’re here, and your friend can see you’re in the menu.'),
      el('div', { class: 'row' }, button('Resume', this.act.resume, true), button('Spellbook', () => this.book()), button('Settings', () => this.settings())),
      el('div', { class: 'row' }, button('Leave the game', this.act.leaveOnline))));
  }

  together(): void {
    if (this.offline()) return;
    const mode = (m: Mode, heading: string, label: string) =>
      el('div', { class: 'choice' }, el('h3', {}, heading), el('p', {}, MODE_TEXT[m].split(': ')[1]), button(label, () => this.act.host(m), m === 'coop'));
    this.show('together', this.panel('Play together',
      el('p', {}, 'Play with a friend over the internet. One of you hosts and sends the code; the other joins with it.'),
      mode('coop', 'Co-op: fight the golem together', 'Host co-op'),
      mode('duel', 'Duel: wizard against wizard', 'Host a duel'),
      el('div', { class: 'choice' }, el('h3', {}, 'Got a code?'), button('Join a friend', () => this.join())),
      el('div', { class: 'row' }, button('Back', this.act.leaveOnline))));
  }

  hosting(code: string): void {
    const copied = el('p', { role: 'status' });
    const copy = async () => {
      const link = `${location.origin}${location.pathname}?join=${code}`;
      try {
        await navigator.clipboard.writeText(link);
        copied.textContent = 'Link copied. Send it to your friend.';
      } catch {
        copied.textContent = `Copy this link: ${link}`;
      }
    };
    this.show('hosting', this.panel('Host a game',
      el('p', {}, 'Your code:'),
      el('p', { class: 'code', 'data-testid': 'code' }, code),
      el('p', {}, 'Send the code or the link to your friend. Waiting for your friend…'),
      copied,
      el('div', { class: 'row' }, button('Copy link', () => void copy(), true), button('Cancel', this.act.leaveOnline))));
  }

  join(code = ''): void {
    if (this.offline()) return;
    const input = el('input', { id: 'join-code', type: 'text', value: code, maxlength: 12, autocomplete: 'off', spellcheck: false, 'aria-describedby': 'join-problem' });
    const problem = el('p', { id: 'join-problem', role: 'alert' });
    const go = () => {
      const read = normaliseCode(input.value);
      if ('problem' in read) problem.textContent = read.problem;
      else this.act.join(read.code);
    };
    input.addEventListener('keydown', e => { if (e.code === 'Enter') { e.preventDefault(); go(); } });
    this.show('join', this.panel('Join a friend',
      el('label', { for: 'join-code' }, 'The code your friend sent'), input, problem,
      el('div', { class: 'row' }, button('Join', go, true), button('Back', this.act.together))));
    if (!code) input.focus();
  }

  joining(): void {
    this.show('joining', this.panel('Joining',
      el('p', { role: 'status' }, 'Connecting to your friend… This can take up to 20 seconds.'),
      el('div', { class: 'row' }, button('Cancel', this.act.leaveOnline, true))));
  }

  failed(state: Extract<SessionState, { s: 'failed' }>): void {
    const [heading, ...lines] = state.why === 'full' ? ['That game is full', 'The game for that code already has two players.']
      : state.why === 'service' ? ['The connection service isn’t answering', 'Tiny Magic uses a free public service to introduce the two computers, and it isn’t answering. Try again in a few minutes.']
      : state.why === 'version' ? ['You have different versions', `You have version ${state.mine} and your friend has ${state.theirs}.`,
        newer(state.theirs!, state.mine!) ? 'Reload this page to get the newer version, then try again.' : 'Ask your friend to reload their page, then try again.']
      : ['Couldn’t reach your friend', 'Check the code. If it’s right, your network may block direct connections between computers, as some school and office networks do, or the free connection service may be down.',
        'Try another network, such as a phone hotspot.'];
    this.show('failed', this.panel(heading, ...lines.map(line => el('p', {}, line)),
      el('div', { class: 'row' }, button('Try again', this.act.retry, true), button('Back', this.act.leaveOnline))));
  }

  lobby(mode: Mode): void {
    this.show('lobby', this.panel('Connected to your friend',
      el('p', {}, MODE_TEXT[mode]),
      el('p', {}, 'The game begins when you have both pressed Start.'),
      el('div', { class: 'row' }, button('Start', this.act.start, true), button('Leave', this.act.leaveOnline))));
  }

  /** The friend has gone for good. */
  gone(mode: Mode, playing: boolean): void {
    if (mode === 'duel' || !playing)
      return this.show('gone', this.panel(mode === 'duel' ? 'Your rival left' : 'Your friend left',
        el('p', {}, mode === 'duel' && playing ? 'The duel ended with no winner.' : 'The connection to your friend was lost.'),
        el('div', { class: 'row' }, button('Leave', this.act.leaveOnline, true))));
    this.show('gone', this.panel('Your friend left',
      el('p', {}, 'The connection to your friend was lost. You can finish the fight alone, against a golem as strong as in a game alone.'),
      el('div', { class: 'row' }, button('Keep fighting alone', this.act.alone, true), button('Leave', this.act.leaveOnline))));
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
      status.textContent = `The microphone is ready. Hold ${this.touch ? 'Chant' : 'E'}, say the whole chant, then let go.`;
      const resume = button('Resume', this.act.resume, true);
      row.replaceChildren(resume);
      resume.focus();
    };
    row.append(button('Allow microphone', ask, true), button('Draw instead', this.act.resume));
    this.show('microphone', this.panel('Use your voice',
      el('p', {}, `Tiny Magic listens only while you hold ${this.touch ? 'Chant' : 'E'}. Your voice stays on this ${this.touch ? 'device' : 'computer'}, and nothing is recorded.`), status, row));
  }

  book(): void {
    const { found } = this.saved;
    const panel = this.panel('Spellbook',
      el('p', {}, 'Say the chant, or draw the rune in one stroke. Start with “great”, or draw taller than half the screen, for a stronger spell that takes a second longer.'),
      el('h3', {}, 'Spells'),
      el('ul', { class: 'book' }, ...SPELLS.map(s => el('li', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune),
        el('span', {}, el('b', {}, s.name), ` ${s.chant.join(' ')}`, el('small', {}, SPELL_TEXT[s.id]))))),
      el('h3', {}, `Changed spells, ${found.length} of ${MIX_IDS.length} found`),
      el('p', {}, 'Swap a word for one from another spell, and the two may mix.'),
      el('ul', { class: 'book' }, ...MIX_IDS.map(m => found.includes(m)
        ? el('li', { class: 'mix', style: `--spell:${cssColor(m)}` }, el('span', {}, el('b', {}, MIX_NAMES[m]), ` ${MIX_PAIRS[m].map(nameOf).join(' and ')}`, el('small', {}, MIX_TEXT[m])))
        : el('li', { class: 'mix unknown' }, 'Not found yet'))),
      el('div', { class: 'row' }, button('Close', () => this.back(), true)));
    panel.firstElementChild!.classList.add('wide');
    this.sub('book', panel);
  }

  settings(): void {
    const s = this.saved.settings;
    const changed = () => this.act.change(s);
    const row = (label: string, id: string, input: HTMLElement) => {
      input.id = id;
      return el('div', { class: 'setting' }, el('label', { for: id }, label), input);
    };
    const slider = (key: 'volume' | 'mouse' | 'shake', low: number, high: number) => {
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
    quality.onchange = () => { s.quality = quality.value === 'auto' ? 'auto' : (Number(quality.value) as Settings['quality']); changed(); };
    this.sub('settings', this.panel('Settings',
      row('Volume', 'volume', slider('volume', 0, 1)), row(this.touch ? 'Aim speed' : 'Mouse speed', 'mouse', slider('mouse', ...MOUSE_RANGE)),
      row('Screen shake', 'shake', slider('shake', 0, 1)), row('Full-screen flashes', 'flashes', tick('flashes')),
      row('Larger text', 'large', tick('largeText')), row('Graphics quality', 'quality', quality),
      el('div', { class: 'row' }, button('Close', () => this.back(), true))));
  }

  credits(): void {
    this.sub('credits', this.panel('Credits',
      el('p', {}, 'Speech is read on your computer by vosk-browser (Apache 2.0, changed to keep its model in memory) with the Vosk small US English model (Apache 2.0) by Alpha Cephei.'),
      el('p', {}, '3D graphics use Three.js (MIT). The typeface is Grandstander (SIL Open Font License).'),
      el('p', {}, 'Playing together uses Trystero (MIT) by Dan Motzenbecker, and free public Nostr relays to introduce the two computers.'),
      el('p', {}, 'The islands, characters, spells and sounds were made for this game.'),
      el('p', {}, el('a', { href: 'credits.txt', target: '_blank', rel: 'noopener' }, 'Full licences')),
      el('div', { class: 'row' }, button('Close', () => this.back(), true))));
  }

  result(w: World, isNew: MixId[], together: MixId[] = []): void {
    if (w.other) return this.onlineResult(w, isNew, together);
    const won = w.phase === 'won', seconds = Math.round(w.time), { casts, qualitySum, found } = w.stats;
    const stat = (name: string, value: string) => [el('dt', {}, name), el('dd', {}, value)];
    this.show('result', this.panel(won ? 'The golem falls' : 'The golem wins',
      el('dl', { class: 'stats' },
        ...stat('Time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`),
        ...stat('Casts', String(casts)),
        ...stat('Average accuracy', casts ? `${Math.round((qualitySum / casts) * 100)}%` : 'None')),
      el('p', {}, found.length
        ? `Changed spells you made: ${found.map(m => MIX_NAMES[m] + (isNew.includes(m) ? ' (new)' : '')).join(', ')}.`
        : 'You made no changed spells. Try swapping one word of a chant for a word from another spell.'),
      !won && el('p', {}, 'Every attack has a warning. Keep a Shield ready, or dodge as it strikes.'),
      el('div', { class: 'row' }, button('Try again', this.act.fight, true), button('Practice', this.act.practise), button('Spellbook', () => this.book()))));
  }

  private onlineResult(w: World, isNew: MixId[], together: MixId[]) {
    const won = w.phase === 'won', seconds = Math.round(w.time), { casts, qualitySum, found } = w.stats, them = w.otherStats, d = w.duel;
    const stat = (name: string, value: string) => [el('dt', {}, name), el('dd', {}, value)];
    const heading = d ? (won ? 'You win the duel' : 'Your rival wins the duel') : won ? 'The golem falls' : 'The golem wins';
    const friend = d ? 'Your rival' : 'Your friend';
    const mark = (m: MixId) => MIX_NAMES[m] + (together.includes(m) ? ' (together)' : '') + (isNew.includes(m) ? ' (new)' : '');
    this.show('result', this.panel(heading,
      d ? el('p', { class: 'score' }, `Rounds: you ${d.wins.me}, your rival ${d.wins.other}`)
        : el('dl', { class: 'stats' }, ...stat('Time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`)),
      el('h3', {}, 'You'),
      el('dl', { class: 'stats' }, ...stat('Casts', String(casts)), ...stat('Average accuracy', percentOf(casts, qualitySum))),
      el('h3', {}, friend),
      el('dl', { class: 'stats' }, ...stat('Casts', them ? String(them.casts) : '?'), ...stat('Average accuracy', them ? percentOf(them.casts, them.qualitySum) : '?')),
      el('p', {}, found.length ? `Changed spells made: ${found.map(mark).join(', ')}.` : 'No changed spells this time.'),
      el('div', { class: 'row' }, button('Play again', this.act.again, true), button('Leave', this.act.leaveOnline), button('Spellbook', () => this.book()))));
  }

  private panel(heading: string, ...children: (Node | string | null | false)[]): HTMLElement {
    return el('div', { class: 'screen veil' },
      el('div', { class: 'panel', role: 'dialog', 'aria-modal': true, 'aria-label': heading, tabindex: -1 }, el('h2', {}, heading), ...children));
  }

  private show(name: Name, screen: HTMLElement) {
    this.open = name;
    this.from = null;
    this.screen = screen;
    this.root.replaceChildren(screen);
    (screen.querySelector<HTMLElement>('button.main') ?? screen).focus({ preventScroll: true });
    const panel = screen.querySelector('.panel');
    if (panel) panel.scrollTop = 0;
  }

  /** Opens a menu that leads back to the one it was opened from. */
  private sub(name: Name, screen: HTMLElement) {
    const from = this.open && this.screen ? { name: this.open, screen: this.screen } : null;
    this.show(name, screen);
    this.from = from;
  }

  /** Keeps Tab inside the open menu. The voice retry button counts where it is shown. */
  private keepFocus(e: KeyboardEvent) {
    const retry = this.open === 'title' || this.open === 'pause' ? [...document.querySelectorAll<HTMLElement>('.hud-voice button:not([hidden])')] : [];
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input, select, a'), ...retry];
    const now = document.activeElement as HTMLElement, last = all[all.length - 1];
    if (!all.length || (all.includes(now) && now !== (e.shiftKey ? all[0] : last))) return;
    e.preventDefault();
    (e.shiftKey ? last : all[0]).focus();
  }
}
