import type { CastScore, RetryReason } from '../casting/chant';
import type { Outcome } from '../casting/odds';
import type { Point } from '../casting/rune';
import { PLAYER_HEALTH, READY_SECONDS, REVIVE_SECONDS, STAFF_SLOTS, type CastResult, type GameEvent, type World } from '../game/world';
import type { SessionState } from '../net/session';
import { SPELLS, nameOf, type SpellId, type SpellKind } from '../spells';
import { cssColor } from '../view/spell-colors';
import { el, runeIcon } from './dom';

const SHOW_SECONDS = 3;
const RETRY_TEXT: Record<RetryReason, string> = {
  'no-words': 'I heard no spell words.',
  unclear: 'I couldn’t hear that clearly.',
  'too-noisy': 'There was too much background noise to judge that fairly.',
  'too-short': 'That stroke was too short to read.',
};
const ODDS_TEXT: Record<Outcome, string> = { work: 'Works', altered: 'Changes', weak: 'Weak', misfire: 'Misfires', fizzle: 'Fizzles' };
/** Things that happen without a cast, said in words so colour and sound are never the only sign. */
const NOTES: Record<string, string> = {
  blocked: 'Blocked', deflected: 'The rock turns around', interrupted: 'You stopped its attack',
  expired: 'A held spell faded', 'player-hit': 'You were hit',
  revived: 'Back on your feet', downed: 'You’re down', fell: 'You lost the round',
};
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const quoted = (words: string[]) => words.map(w => `“${w}”`).join(', ');
const percent = (v: number) => `${Math.round(v * 100 + 1e-6)}%`;

function outcomeText({ outcome, kind, score }: CastResult): string {
  const name = nameOf(kind!), great = score.kind === 'judged' && score.great;
  switch (outcome!) {
    case 'work': return `${great ? 'Great ' : ''}${name} is ready`;
    case 'weak': return `Weak ${name} is ready`;
    case 'altered': return `It changed into ${name}`;
    case 'misfire': return `Misfire! ${name} went off at your feet`;
    case 'fizzle': return 'Fizzled';
  }
}

/** Everything shown over the arena while playing. */
export class Hud {
  readonly root = el('div');
  /** Which spells have been cast in practice. */
  readonly learned = new Set<SpellId>();
  /** Whether the screen may flash red when the player is hit. */
  flashes = true;

  private readonly health = el('i');
  private readonly foeHealth = el('i');
  private readonly foe = el('div', { class: 'hud hud-foe', 'data-hud': 'golem', 'data-testid': 'golem-health' }, 'Stone golem', el('div', { class: 'bar' }, this.foeHealth));
  /** One row for each spell the staff can hold. The top one is released first. */
  private readonly slots = Array.from({ length: STAFF_SLOTS }, () => {
    const name = el('span'), left = el('small'), time = el('i');
    return { name, left, time, root: el('div', { class: 'slot', 'data-testid': 'slot' }, name, left, el('div', { class: 'time' }, time)) };
  });
  private readonly readyHint = el('p');
  private readonly ready = el('div', { class: 'hud hud-ready', 'data-hud': 'ready' }, ...this.slots.map(s => s.root), this.readyHint);
  private readonly cast = el('div', { class: 'hud hud-cast', 'data-hud': 'cast', 'data-testid': 'cast', role: 'status' });
  private readonly lessons = el('ul');
  private readonly lessonHint = el('p');
  private readonly practice = el('div', { class: 'hud hud-lessons', 'data-hud': 'lessons' }, 'Cast each spell once', this.lessons, this.lessonHint);
  private readonly runes = el('div', { class: 'hud hud-runes' });
  /** The other player, when playing together: health, what they are doing, and the connection. */
  private readonly friendName = el('span');
  private readonly friendHealth = el('i');
  private readonly friendNote = el('small');
  private readonly link = el('small', { 'data-testid': 'latency' });
  private readonly friend = el('div', { class: 'hud hud-friend', 'data-testid': 'friend' },
    this.friendName, el('div', { class: 'bar five' }, this.friendHealth), this.friendNote, this.link);
  /** In a duel, the spells the rival is holding, so there is time to answer them. */
  private readonly rivalSpells = el('div', { class: 'held' });
  private readonly rival = el('div', { class: 'hud hud-foe', 'data-testid': 'rival' }, 'Your rival holds', this.rivalSpells);
  /** Large words in the middle: the countdown, the round score, being down, or waiting for the friend. */
  private readonly bannerHead = el('div', { class: 'headline' });
  private readonly bannerText = el('div', { class: 'small' });
  private readonly bannerBar = el('i');
  private readonly banner = el('div', { class: 'hud hud-banner', role: 'status', 'data-testid': 'banner' },
    this.bannerHead, this.bannerText, el('div', { class: 'bar' }, this.bannerBar));
  private shownRival: string | null = null;
  private readonly stroke = el('canvas', { id: 'stroke' });
  private readonly flash = el('div', { id: 'flash' });
  private readonly pen = this.stroke.getContext('2d')!;
  private castLeft = 0;
  private flashLeft = 0;
  private drewStroke = false;

  /** `touch`: phones and tablets, where hints name buttons, not keys and the mouse. */
  constructor(private readonly o: { touch?: boolean } = {}) {
    const you = el('div', { class: 'hud hud-you', 'data-hud': 'you' }, 'You', el('div', { class: 'bar five' }, this.health));
    this.runes.append(...SPELLS.map(s => el('span', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune), s.name)));
    this.root.append(this.flash, this.stroke, you, this.friend, this.foe, this.rival, el('div', { class: 'hud hud-aim' }), this.runes, this.practice, this.banner, this.ready, this.cast);
    this.cast.hidden = this.runes.hidden = this.friend.hidden = this.rival.hidden = this.banner.hidden = true;
    this.showLessons();
  }

  /** Called every frame. */
  update(w: World, stroke: Point[], dt: number, waiting: CastScore | null = null, origin: [number, number] = [0, 0]): void {
    this.health.style.transform = `scaleX(${w.player.hp / PLAYER_HEALTH})`;
    this.foe.hidden = w.phase === 'practice' || !w.golem;
    if (w.golem) this.foeHealth.style.transform = `scaleX(${w.golem.hp / w.golem.maxHp})`;
    this.showFriend(w);
    this.practice.hidden = w.phase !== 'practice';
    this.showReady(w, waiting?.kind === 'judged' ? waiting : null);
    this.drawStroke(stroke, origin);
    if (this.castLeft > 0 && (this.castLeft -= dt) <= 0) this.cast.hidden = true;
    this.flashLeft = Math.max(0, this.flashLeft - dt * 2.5);
    this.flash.style.opacity = String(this.flashes ? this.flashLeft * 0.55 : 0);
  }

  react(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'player-hit') this.flashLeft = 1;
      const said = NOTES[e.type];
      if (said && this.castLeft <= 1) this.note(said); // never cover a cast result that is still being read
    }
  }

  /** How the connection to the friend is, shown with their health. Called every frame while playing together. */
  connection(state: SessionState | null): void {
    const text = state?.s === 'connected' ? `${state.ms} ms${state.slow ? '. Your friend’s connection is slow' : ''}` : '';
    if (this.link.textContent !== text) this.link.textContent = text;
    this.lost = state?.s === 'lost' ? state.left : null;
  }
  private lost: number | null = null;

  private showFriend(w: World) {
    const o = w.other, duel = w.duel, set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
    this.friend.hidden = !o;
    this.rival.hidden = !o || !duel;
    if (o) {
      this.friendHealth.style.transform = `scaleX(${Math.max(0, o.hp) / PLAYER_HEALTH})`;
      set(this.friendName, duel ? 'Your rival' : 'Your friend');
      set(this.friendNote, o.away ? 'Your friend is in the menu'
        : o.downed && !duel ? 'Your friend is down. Stand next to them to revive them.'
        : duel?.state === 'fight' ? `Round ${duel.round}, ${clock(duel.left)} left` : '');
      if (duel) this.showRival(w.otherStaff);
    }
    const [head, text, bar] = this.bannerFor(w);
    this.banner.hidden = !head;
    set(this.bannerHead, head);
    set(this.bannerText, text);
    this.bannerBar.parentElement!.hidden = bar === null;
    if (bar !== null) this.bannerBar.style.transform = `scaleX(${bar})`;
  }

  private showRival(held: SpellKind[]) {
    const key = held.join();
    if (key === this.shownRival) return;
    this.shownRival = key;
    this.rivalSpells.replaceChildren(...(held.length ? held.map(kind => {
      const base = SPELLS.find(s => s.id === kind);
      return el('span', { style: `--spell:${cssColor(kind)}` }, base ? runeIcon(base.rune) : null, nameOf(kind));
    }) : [el('span', {}, 'Nothing')]));
  }

  /** The middle banner: a heading, a line under it, and how full its bar is, or no bar. */
  private bannerFor(w: World): [string, string, number | null] {
    const d = w.duel;
    if (this.lost !== null) return ['Lost your friend', `Waiting for them to come back: ${this.lost} s`, null];
    if (w.online && !w.started) return ['Waiting for your friend to press Start', '', null];
    if (w.player.downed && !d) return ['You’re down', 'Your friend can revive you by standing next to you.', w.player.reviving / REVIVE_SECONDS];
    if (!d) return ['', '', null];
    const score = `You ${d.wins.me}, your rival ${d.wins.other}`;
    if (d.state === 'countdown') return [String(Math.max(1, Math.ceil(d.left))), `Round ${d.round}. ${score}`, null];
    if (d.state === 'between') return [`Round over`, score, null];
    if (d.state === 'fight') return ['', '', null];
    return d.state === 'waiting' ? ['Waiting for your rival', '', null] : ['', '', null];
  }

  /** The words heard so far, while the chant is still being spoken. */
  listening(text: string): void {
    this.cast.replaceChildren(el('div', { class: 'chant' }, text || 'Listening…'));
    this.cast.hidden = false;
    this.castLeft = Infinity;
  }

  /** A short message in the same place as cast results. */
  note(...lines: string[]): void {
    this.cast.replaceChildren(...lines.map((line, i) => el('div', { class: i ? 'small' : 'headline' }, line)));
    this.cast.hidden = false;
    this.castLeft = SHOW_SECONDS;
  }

  clearCast(): void {
    this.cast.hidden = true;
    this.castLeft = 0;
  }

  showCast(result: CastResult, retriesInRow: number): void {
    const { score, odds, outcome, kind, replaced } = result;
    if (score.kind === 'retry') {
      const lines = [RETRY_TEXT[score.reason], 'That try cost nothing.'];
      if (retriesInRow >= 3) lines.push(this.o.touch ? 'Drawing may work better here. Tap Draw and trace a rune.' : 'Drawing may work better here. Hold the right mouse button and draw a rune.');
      return this.note(...lines);
    }
    if (!odds || !outcome) return;
    const spell = SPELLS.find(s => s.id === score.spell)!;
    const spoken = score.hits.length > 0, missed = spell.chant.filter((_, i) => spoken && !score.hits[i]);
    const details = [
      `Accuracy ${percent(score.quality)}`,
      missed.length ? `Missed ${quoted(missed)}` : '',
      score.swapped.length ? `Heard ${quoted(score.swapped)} instead` : '',
      !spoken && score.mix ? 'Halfway between two runes' : '',
      replaced ? `It took the place of ${nameOf(replaced)}` : '',
    ].filter(Boolean);
    const shares = Object.entries(odds) as [Outcome, number][];
    this.cast.replaceChildren(
      ...(spoken ? [el('div', { class: 'chant' }, score.great && el('span', { class: 'hit' }, 'great'),
        ...spell.chant.map((word, i) => el('span', { class: score.hits[i] ? 'hit' : 'miss' }, word)))] : []),
      el('div', { class: 'headline' }, outcomeText(result)),
      el('div', { class: 'small' }, `${details.join('. ')}.`),
      el('div', { class: 'odds' }, ...shares.map(([name, share]) => el('i', { class: name, style: `flex:${share}` }))),
      el('div', { class: 'small' }, shares.map(([name, share]) => `${ODDS_TEXT[name]} ${percent(share)}`).join(', ')),
    );
    this.cast.style.setProperty('--spell', cssColor(outcome === 'altered' ? kind! : score.spell));
    this.cast.hidden = false;
    this.castLeft = SHOW_SECONDS;
    if (outcome === 'work' || outcome === 'weak') {
      this.learned.add(score.spell);
      this.showLessons();
    }
  }

  private showReady(w: World, waiting: Extract<CastScore, { kind: 'judged' }> | null) {
    const set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
    this.slots.forEach(({ root, name, left, time }, i) => {
      const s = w.staff[i];
      root.classList.toggle('empty', !s);
      root.style.setProperty('--spell', s ? cssColor(s.kind) : 'transparent');
      set(name, s ? `${s.power < 1 ? 'Weak ' : s.great ? 'Great ' : ''}${nameOf(s.kind)}` : 'Empty');
      set(left, !s ? '' : s.readyIn > 0 ? 'Gathering' : `${Math.ceil(s.left)} s`);
      time.style.transform = `scaleX(${s ? (s.readyIn > 0 ? 1 - s.readyIn : s.left / READY_SECONDS) : 0})`;
    });
    set(this.readyHint, this.hint(w, waiting));
  }

  private hint(w: World, waiting: Extract<CastScore, { kind: 'judged' }> | null): string {
    const recharging = w.player.castPause > 0;
    if (waiting && recharging) return `${waiting.mix ? 'Changed spell' : nameOf(waiting.spell)} is next, when the staff has recharged`;
    const touch = this.o.touch;
    if (w.staff.length > 1) return touch ? 'Tap Release for the top one, Both for both' : 'Click to release the top one, Space to release both';
    if (w.staff.length) return recharging ? `${touch ? 'Tap' : 'Click'} to release. Staff is recharging…` : touch ? 'Tap Release, or cast another to hold both' : 'Click to release, or cast another to hold both';
    return recharging ? 'Staff is recharging…' : touch ? 'Hold Chant to speak, or tap Draw to trace a rune' : 'Hold E to chant, or the right mouse button to draw';
  }

  private showLessons() {
    this.lessons.replaceChildren(...SPELLS.map(s => {
      const done = this.learned.has(s.id);
      return el('li', { class: done ? 'done' : '', 'data-testid': 'lesson', style: `--spell:${cssColor(s.id)}` },
        runeIcon(s.rune), el('span', {}, `${s.name}${done ? ' ✓ Learned' : ''}`, el('small', {}, s.chant.join(' '))));
    }));
    this.lessonHint.textContent = this.learned.size === SPELLS.length
      ? (this.o.touch ? 'You know all five. Try holding two and tapping Both. Pause to go on to the fight.' : 'You know all five. Try holding two and pressing Space. Press Enter to fight the golem.')
      : (this.o.touch ? 'Say the words or draw the shape. Pause to skip to the fight.' : 'Say the words or draw the shape. Press Enter to skip to the fight.');
  }

  /** Draws the unfinished rune, starting `origin` pixels from the middle of the screen. */
  private drawStroke(stroke: Point[], [ox, oy]: [number, number]) {
    const { stroke: canvas, pen } = this;
    this.runes.hidden = !stroke.length;
    if (!stroke.length && !this.drewStroke) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    pen.clearRect(0, 0, width, height);
    this.drewStroke = stroke.length > 0;
    if (!stroke.length) return;
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    for (const [x, y] of stroke) pen.lineTo(width / 2 + ox + x, height / 2 + oy + y);
    for (const [color, thick] of [['rgb(43 34 87 / 0.55)', 15], ['#ffc46b', 8], ['#fff1d0', 3]] as const) {
      pen.strokeStyle = color;
      pen.lineWidth = thick;
      pen.stroke();
    }
  }
}
