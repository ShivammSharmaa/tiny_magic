import { mode } from './touch';
import { BOSSES } from '../game/bosses';
import type { BossId } from '../game/elements';
import type { CastScore, RetryReason } from '../casting/chant';
import { accuracyPower, type Outcome } from '../casting/odds';
import type { Point } from '../casting/rune';
import { distance, standing } from '../game/combat';
import { covered, type Drill, type PlaceId } from '../game/places';
import { GOLEM_HEALTH } from '../game/golem';
import { LAMPS, type LanternRun } from '../game/lanterns';
import { ATTUNED_POWER, CONSTELLATIONS } from '../game/attunement';
import { blessed } from '../game/boons';
import { NEUTRAL, loadout } from '../game/loadout';
import { STEPS, WEAPONS } from '../game/weapons';
import { HELP_RANGE, LONGEST_STREAK, PLAYER_HEALTH, READY_SECONDS, STAFF_SLOTS, type CastResult, type GameEvent, type Refused, type World } from '../game/world';
import { ELEMENTS, SPELLS, SPELLS_EACH, castOf, elementName, isSpell, mixOf, nameOf, spellsOf, type CastId, type Castable, type SpellKind } from '../spells';
import { cssColor } from '../view/spell-colors';
import { listed, weaponNow } from './build-text';
import { el, runeIcon } from './dom';
import { DRILL_TEXT, PLACE_TEXT } from './place-text';
import { TeamHud, type Team } from './team-hud';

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
  popped: 'Your bubble took the hit', parried: 'Parried! The blow goes back at it', doomed: 'The boss is marked. Hit it hard for 6 seconds', blinded: 'Blinded! Its blows hurt less',
  reborn: 'The phoenix brings you back!', shattered: 'Shattered! Extra damage', grown: 'Your sprout grows into a tree',
  boiled: 'The pool takes the breath for you', doused: 'A brazier goes out. Fire lights it again', grounded: 'The rod takes the bolt, and your staff is ready', drank: 'The well gives you mana',
  kinship: 'An ancestor steps in and softens the blow', hushed: 'Hushed! Its attack breaks off',
  jolted: 'Your chant was thrown off', closing: 'A ring of fire closes in. Go to the middle',
};
/** How long a stretch the damage meter looks back over, in seconds. */
const METER = 10;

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

/** What releasing both held spells would make, or null if they would stay two spells. */
function mergeOf(w: World): SpellKind | null {
  const [a, b] = w.staff;
  if (!a || !b || a.readyIn > 0 || b.readyIn > 0 || !isSpell(a.kind) || !isSpell(b.kind)) return null;
  return mixOf(a.kind, b.kind);
}
/** How much harder or softer a cast of this accuracy hits, in words. */
function strength(quality: number): string {
  const change = Math.round((accuracyPower(quality) - 1) * 100);
  return change ? `Hits ${Math.abs(change)}% ${change > 0 ? 'harder' : 'softer'}` : '';
}

/** Everything shown over the arena while playing. */
export class Hud {
  readonly root = el('div');
  /** Which spells have been cast in practice. */
  readonly learned = new Set<CastId>();
  /** Whether the screen may flash red when the player is hit. */
  flashes = true;
  /** Turns a spot in the arena into a spot on the screen, or null when it is out of sight. */
  project: ((x: number, y: number, z: number) => [number, number] | null) | null = null;

  private readonly health = el('i');
  private readonly foeHealth = el('i');
  private readonly healthText = el('b', { class: 'hp', 'data-testid': 'player-hp' });
  private readonly foeName = el('span', {}, 'Stone golem ');
  private readonly foeHealthText = el('b', { class: 'hp', 'data-testid': 'golem-hp' });
  private readonly foe = el('div', { class: 'hud hud-foe', 'data-hud': 'golem', 'data-testid': 'golem-health' }, this.foeName, this.foeHealthText, el('div', { class: 'bar' }, this.foeHealth));
  /** Damage not yet shown as a floating number, so a burn or a long spell adds up to one number. */
  private readonly damage = {
    you: { last: PLAYER_HEALTH, pending: 0, age: 0, quiet: 0, world: null as World | null, rival: undefined as number | undefined },
    foe: { last: GOLEM_HEALTH, pending: 0, age: 0, quiet: 0, world: null as World | null, rival: undefined as number | undefined },
  };
  /** One row for each spell a wizard can hold. The top one is released first. */
  private readonly slots = Array.from({ length: STAFF_SLOTS }, () => {
    const name = el('span'), left = el('small'), time = el('i');
    return { name, left, time, root: el('div', { class: 'slot', 'data-testid': 'slot' }, name, left, el('div', { class: 'time' }, time)) };
  });
  private readonly readyHint = el('p');
  /** Fills up with each accurate cast in a row. */
  private readonly streakText = el('span');
  /** Only with a character: what is left of their mana and ward, and which of their three elements they have released in a row. */
  private readonly manaText = el('b', { class: 'hp', 'data-testid': 'mana' });
  private readonly mana = el('i');
  private readonly wardText = el('b', { class: 'ward', 'data-testid': 'ward' });
  private readonly chainText = el('span');
  private readonly chain = el('div', { class: 'hud-chain', 'data-testid': 'chain' });
  private readonly built = el('div', { hidden: true }, 'Mana ', this.manaText, el('div', { class: 'bar mana' }, this.mana), this.chain);
  /** The weapon's three steps in the colours of the elements, and what to do with it. */
  private readonly weaponText = el('span');
  private readonly weapon = el('div', { class: 'hud-weapon', 'data-testid': 'weapon-steps', hidden: true }, ...Array.from({ length: STEPS }, () => el('i')), this.weaponText);
  private readonly streak = el('div', { class: 'streak', 'data-testid': 'streak' }, this.streakText, ...Array.from({ length: LONGEST_STREAK }, () => el('i')));
  private readonly ready = el('div', { class: 'hud hud-ready', 'data-hud': 'ready' }, this.streak, this.weapon, ...this.slots.map(s => s.root), this.readyHint);
  private readonly cast = el('div', { class: 'hud hud-cast', 'data-hud': 'cast', 'data-testid': 'cast', role: 'status' });
  private readonly lessons = el('ul');
  private readonly lessonHint = el('p');
  private readonly lessonTitle = el('span');
  private page = 0;
  /** The number of the build this shows, and its spells in pages. Without a build, a page has one spell of every element. */
  private kit = NEUTRAL;
  private pages: Castable[][] = [];
  /** What each spell in the list costs or has to wait. */
  private rows: { id: CastId; root: HTMLElement; when: HTMLElement }[] = [];
  private readonly practice = el('div', { class: 'hud hud-lessons', 'data-hud': 'lessons' }, this.lessonTitle, this.lessons, this.lessonHint);
  private readonly runes = el('div', { class: 'hud hud-runes' });
  /** Only in practice: the damage done lately, how far the target is, what it does, and the lantern run. */
  private readonly meterText = el('b', { 'data-testid': 'meter' });
  private readonly meterFar = el('span', { 'data-testid': 'distance' });
  private readonly meterDrill = el('span', { 'data-testid': 'drill' });
  private readonly meterRun = el('span', { class: 'run', 'data-testid': 'lantern-run' });
  private readonly meter = el('div', { class: 'hud hud-meter' }, el('div', {}, this.meterText, ` damage in ${METER} seconds`), el('div', { class: 'small' }, this.meterFar, this.meterDrill), this.meterRun);
  private hits: { time: number; amount: number }[] = [];
  /** The place that was announced last, and whether the pools have been explained. */
  private place: PlaceId | null = null;
  /** Over the head of each rival in a duel: their name and health. */
  private readonly rivals = new Map<number, { root: HTMLElement; health: HTMLElement }>();
  private filled = false;
  private readonly friends = new TeamHud();
  private readonly stroke = el('canvas', { id: 'stroke' });
  private readonly flash = el('div', { id: 'flash' });
  /** The spells that need only their name. */
  private rapid: ReadonlySet<CastId> = new Set();
  private readonly pen = this.stroke.getContext('2d')!;
  private castLeft = 0;
  private flashLeft = 0;
  private drewStroke = false;
  /** The size of the canvas on the screen. The browser says when it changes: asking for it each frame would make it lay out the whole page there and then. */
  private readonly size = { width: 0, height: 0 };

  /** `online` is for playing with friends. */
  constructor(private readonly online = false) {
    const you = el('div', { class: 'hud hud-you', 'data-hud': 'you' }, 'You ', this.healthText, this.wardText, el('div', { class: 'bar five' }, this.health), this.built);
    this.root.append(this.flash, this.stroke, you, this.foe, el('div', { class: 'hud hud-aim' }), this.runes, this.practice, this.meter, this.ready, this.cast);
    if (online) this.root.append(this.friends.root);
    this.cast.hidden = this.runes.hidden = true;
    new ResizeObserver(([{ contentRect: r }]) => { this.size.width = Math.round(r.width); this.size.height = Math.round(r.height); }).observe(this.stroke);
    this.carry(NEUTRAL);
  }

  /** Shows the spells of another build. */
  private carry(kit: number) {
    const l = loadout(kit), columns = l ? [l.spells.slice(0, 4), ...l.build.elements.map(spellsOf)] : ELEMENTS.map(e => spellsOf(e.id));
    this.kit = kit;
    this.page = 0;
    this.damage.you.world = null; // having less health than before is not being hurt
    this.pages = l ? listed(l) : Array.from({ length: SPELLS_EACH }, (_, i) => ELEMENTS.map(e => spellsOf(e.id)[i]));
    this.runes.replaceChildren(...columns.map(c => el('div', {}, ...c.map(s => el('span', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune), s.name)))));
    this.root.classList.toggle('built', !!l);
    this.built.hidden = this.weapon.hidden = !l;
    l?.build.elements.forEach((e, i) => (this.weapon.children[i] as HTMLElement).style.setProperty('--spell', cssColor(e)));
    this.wardText.textContent = '';
    this.chain.replaceChildren(...(l?.build.elements ?? []).map(e => el('i', { style: `--spell:${cssColor(e)}`, title: elementName(e) })), this.chainText);
    this.showLessons();
  }

  /** Shows the name in place of the chant for these. */
  showRapid(spells: ReadonlySet<CastId>): void {
    this.rapid = spells;
    this.showLessons();
  }

  /** Says that a spell needs only its name from now on, under the result of the cast that did it. */
  mastered(spell: Castable): void {
    this.cast.append(el('div', { class: 'headline rapid' }, `Rapid cast! From now on, just say “${spell.name.toLowerCase()}”`));
    this.castLeft = SHOW_SECONDS * 1.5;
  }

  /** Shows the next page of spells. */
  turnPage(): void {
    this.page = (this.page + 1) % this.pages.length;
    this.showLessons();
  }

  private titleLessons(practising: boolean) {
    const at = `${this.page + 1} of ${this.pages.length}`, more = mode.touch ? '' : ', Q for more', text = practising ? `Lesson ${at}${more}` : `Spells ${at}${more}`;
    if (this.lessonTitle.textContent !== text) this.lessonTitle.textContent = text;
  }

  /** Called every frame. */
  update(w: World, stroke: Point[], dt: number, waiting: CastScore | null = null, team: Team | null = null, run: LanternRun | null = null): void {
    if (w.player.kit !== this.kit) this.carry(w.player.kit);
    this.health.style.transform = `scaleX(${w.player.hp / w.player.maxHp})`;
    this.showBuild(w);
    const g = w.golem!, rival = w.duel && w.players.find(p => p.id === g.rival && p.id !== w.me);
    this.foe.hidden = w.phase === 'practice' || (!!w.duel && !rival); // the others may have left
    this.showPlace(w);
    this.showRivals(w);
    this.healthText.textContent = `${Math.ceil(w.player.hp)} / ${w.player.maxHp}`;
    this.foeName.textContent = rival ? `${rival.name} ` : g.dummy ? 'Practice target ' : `${BOSSES[g.boss].name} `;
    this.foeHealthText.textContent = `${Math.ceil(g.hp)} / ${Math.round(g.maxHp)}`;
    this.showDamage('you', w, w.player.hp, dt, true);
    this.showDamage('foe', w, g.hp, dt, true);
    this.foeHealth.style.transform = `scaleX(${g.hp / g.maxHp})`;
    const practising = w.phase === 'practice';
    this.practice.hidden = w.phase !== 'practice' && w.phase !== 'fight';
    this.practice.classList.toggle('reminder', !practising);
    this.titleLessons(practising);
    this.showMeter(w, practising, run);
    this.showReady(w, waiting?.kind === 'judged' ? waiting : null);
    this.drawStroke(stroke);
    if (team) this.friends.update(w, team);
    if (this.castLeft > 0 && (this.castLeft -= dt) <= 0) this.cast.hidden = true;
    this.flashLeft = Math.max(0, this.flashLeft - dt * 2.5);
    this.flash.style.opacity = String(this.flashes ? this.flashLeft * 0.55 : 0);
  }

  /** Mana, ward, the chain of elements, and what each listed spell costs or waits for. */
  private showBuild(w: World) {
    const p = w.player, l = loadout(p.kit);
    if (!l) return;
    const set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
    set(this.manaText, `${Math.floor(p.mana)} / ${l.mana}`);
    this.mana.style.transform = `scaleX(${p.mana / l.mana})`;
    set(this.wardText, p.ward >= 1 ? ` + ${Math.ceil(p.ward)} ward` : '');
    const attuned = blessed(w, p, 'attuned'), running = w.time <= p.chainUntil ? p.chain : [];
    this.chain.classList.toggle('on', attuned);
    const arm = weaponNow(p, w.time)!;
    this.weapon.classList.toggle('on', arm.ready);
    set(this.weaponText, arm.text);
    for (let i = 0; i < STEPS; i++) { this.weapon.children[i].classList.toggle('on', i < arm.filled); this.weapon.children[i].classList.toggle('next', i === arm.next); }
    set(this.chainText, attuned ? `Attuned, ${percent(ATTUNED_POWER)} harder` : w.time < p.chainRests ? 'Resting' : 'Let go all three for a bonus');
    l.build.elements.forEach((e, i) => this.chain.children[i].classList.toggle('on', attuned || running.includes(e)));
    for (const { id, root, when } of this.rows) {
      const wait = (p.ready[id] ?? 0) - w.time, cost = l.cost[id]!;
      root.classList.toggle('waiting', wait > 0 || p.mana < cost);
      set(when, wait > 0 ? `${Math.ceil(wait)} s` : String(cost));
    }
  }

  /** Says where they are when a fight begins somewhere else, and what can be used there. */
  private showPlace(w: World) {
    if (this.place === w.land.place) return;
    this.place = w.land.place;
    const { name, tips } = PLACE_TEXT[w.land.place];
    if (w.phase === 'fight') this.note(name, tips[0]);
  }

  private showRivals(w: World) {
    for (const p of w.players) {
      if (!w.duel || p.side === w.player.side) continue;
      let tag = this.rivals.get(p.id);
      if (!tag) {
        const health = el('i');
        this.rivals.set(p.id, tag = { health, root: el('div', { class: 'hud hud-rival', 'data-testid': 'rival' }, p.name, el('div', { class: 'bar' }, health)) });
        this.root.append(tag.root);
      }
      const at = p.down ? null : this.project?.(p.x, 2.3, p.z);
      tag.root.hidden = !at;
      if (!at) continue;
      tag.health.style.transform = `scaleX(${p.hp / p.maxHp})`;
      tag.root.classList.toggle('faint', covered(w.land, w.player, p));
      tag.root.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, { root }] of this.rivals) if (!w.duel || !w.players.some(p => p.id === id)) { root.remove(); this.rivals.delete(id); }
  }

  private showMeter(w: World, practising: boolean, run: LanternRun | null) {
    this.meter.hidden = !practising;
    if (!practising) return;
    const set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
    this.hits = this.hits.filter(h => w.time - h.time < METER && h.time <= w.time);
    set(this.meterText, String(Math.round(this.hits.reduce((sum, h) => sum + h.amount, 0))));
    const steps = Math.round(distance(w.player, w.golem!));
    set(this.meterFar, `${steps} ${steps === 1 ? 'step' : 'steps'} away`);
    set(this.meterDrill, DRILL_TEXT[w.land.drill].name);
    this.meterRun.hidden = !run?.running;
    if (run?.running) set(this.meterRun, `Lantern run: ${run.reached} of ${LAMPS.length}, ${run.seconds(w.time).toFixed(1)} s`);
  }

  /** Shows what was lost as a number that floats up from the health bar. */
  private showDamage(side: 'you' | 'foe', w: World, hp: number, dt: number, visible: boolean) {
    const d = this.damage[side], rival = side === 'foe' ? w.golem!.rival : undefined;
    if (d.world !== w || d.rival !== rival) Object.assign(d, { world: w, rival, last: hp, pending: 0, age: 0, quiet: 0 }); // a new fight, or another rival, starts again
    if (hp < d.last) { d.pending += d.last - hp; d.quiet = 0; }
    d.last = hp;
    if (d.pending <= 0) return;
    d.age += dt;
    d.quiet += dt;
    if (d.quiet < 0.15 && d.age < 0.5) return;
    const amount = Math.round(d.pending);
    d.pending = d.age = d.quiet = 0;
    if (!visible || amount < 1) return;
    const pop = el('span', { class: `hud hud-damage ${side}${side === 'foe' && amount < 5 ? ' little' : ''}`, 'data-testid': 'damage' }, `${side === 'you' ? '-' : ''}${amount}`);
    // Like in an action game, the number appears over the head of whoever was hurt, a little off centre so they do not stack.
    const who = side === 'foe' ? w.golem! : w.player, high = side === 'you' || w.golem!.dummy || w.duel ? 2.4 : ({ golem: 3.6, dragon: 5, titan: 4.6, roc: 5.2, tree: 4.8, kraken: 4.6 })[w.golem!.boss];
    const spot = this.project?.(who.x, high, who.z);
    if (!spot) return;
    pop.style.left = `${spot[0] + (Math.random() - 0.5) * 70}px`;
    pop.style.top = `${spot[1] - Math.random() * 30}px`;
    pop.addEventListener('animationend', () => pop.remove());
    this.root.append(pop);
  }

  react(events: GameEvent[], w: World): void {
    const helped = events.some(e => e.type === 'kinship' && e.who === w.me); // then the blow that came with it needs no words
    for (const e of events) {
      if (e.type === 'down' || e.type === 'revived') this.news(e, w);
      if (e.type === 'combo') {
        const name = (id: unknown) => w.players.find(p => p.id === id)?.name || 'A friend';
        this.note(`Team combo! ${nameOf(e.kind as SpellKind)}, from ${name(e.with)} and ${name(e.by)}`);
      }
      if (e.type === 'blinded') this.note(NOTES.blinded);
      if (e.type === 'cracked') this.note('Its stoneskin cracks! Hit it now');
      if (e.type === 'marked') this.note('Thunder marks! Step out of the rings');
      if (e.type === 'planted') this.note('Saplings! Walk over them before they heal it');
      if (e.type === 'tide') this.note('High tide! Frost freezes it, and lightning runs through it');
      if (e.type === 'tidefrozen') this.note('The tide freezes and drains away');
      if (e.type === 'toppled') this.note('The column falls on the golem! Hit it now');
      if (e.type === 'drill') this.note(DRILL_TEXT[e.drill as Drill].note);
      if (e.type === 'golem-hit' && w.phase === 'practice' && (e.by === undefined || e.by === w.me)) this.hits.push({ time: w.time, amount: e.amount as number });
      if (['boiled', 'grounded', 'drank'].includes(e.type) && e.by !== w.me) continue; // a friend used it
      if (e.who !== undefined && e.who !== w.me) continue; // it happened to a friend
      if (e.type === 'merge') this.note(`Your spells merge into ${nameOf(e.kind as SpellKind)}`);
      if (e.type === 'attuned') this.note(e.constellation ? CONSTELLATIONS.find(c => c.id === e.constellation)!.name : 'Attuned', `Your spells hit ${percent(ATTUNED_POWER)} harder for a while.`);
      if (e.type === 'chilled') this.note('Chilled. One more blow freezes you');
      if (e.type === 'frozen') this.note('Frozen! You cannot cast for a moment');
      if (e.type === 'player-hit') this.flashLeft = 1;
      if (e.type === 'golem-hit' && e.weapon) continue; // weapons hit all the time
      if (e.type === 'golem-hit' && !e.steady && this.castLeft <= 1 && (e.scale as number) !== 1) this.note((e.scale as number) > 1 ? 'Weak to that! Extra damage' : 'It resists that element');
      else if (e.type === 'golem-hit' && e.armored && !e.steady && this.castLeft <= 1) this.note('Stoneskin takes the edge off. Turn a rock back at it');
      if (e.type === 'enrage') this.note(({ golem: 'The golem is furious!', dragon: 'The dragon roars with rage!', titan: 'The titan howls and the air freezes!', roc: 'The roc screams and the sky crackles!', tree: 'The tree groans and its roots writhe!', kraken: 'The kraken thrashes and the sea rises!' })[e.boss as BossId]);
      if (e.type === 'struck' && !e.weapon && this.castLeft <= 1 && Math.abs((e.scale as number) - 1) > 0.12) this.note((e.scale as number) > 1 ? 'They are weak to that! Extra damage' : 'They resist that element');
      if (e.type === 'filled' && !this.filled) { this.filled = true; this.note('The pool fills you up', 'Your mana is full, and every spell is ready again.'); }
      const said = e.type === 'blinded' || (helped && e.type === 'player-hit') ? undefined : w.duel && e.type === 'doomed' ? 'Your rival is marked. Hit them hard for 6 seconds' : NOTES[e.type];
      if (said && this.castLeft <= 1) this.note(said); // never cover a cast result that is still being read
    }
  }

  /** Says who has fallen and who is back. */
  private news(e: GameEvent, w: World) {
    const who = w.players.find(p => p.id === e.who), name = who?.name ?? 'A friend', mine = e.who === w.me, rival = w.duel && who?.side !== w.player.side;
    if (this.castLeft > 1 && !mine) return;
    if (e.type === 'revived') this.note(mine ? 'You are back up' : `${name} is back up`);
    else if (rival) this.note(`${name} is down`);
    else if (!mine) this.note(`${name} is down`, 'Stand beside them to help them up.');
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
      if (retriesInRow >= 3) lines.push('Drawing may work better here. '+(mode.touch?'Switch on Rune and draw with a finger.':'Hold the right mouse button and draw a rune.')+'');
      return this.note(...lines);
    }
    if (!odds || !outcome) return;
    const spell = castOf(score.spell);
    const words = score.rapid ? spell.name.toLowerCase().split(' ') : spell.chant;
    const spoken = score.hits.length > 0, missed = spell.chant.filter((_, i) => spoken && !score.rapid && !score.hits[i]);
    const details = [
      score.rapid ? 'Rapid cast' : '', `Accuracy ${percent(score.quality)}`,
      outcome === 'work' || outcome === 'altered' ? strength(score.quality) : '',
      missed.length ? `Missed ${quoted(missed)}` : '',
      score.swapped.length ? `Heard ${quoted(score.swapped)} instead` : '',
      !spoken && score.mix ? 'Halfway between two runes' : '',
      replaced ? `It took the place of ${nameOf(replaced)}` : '',
    ].filter(Boolean);
    const shares = Object.entries(odds) as [Outcome, number][];
    this.cast.replaceChildren(
      ...(spoken ? [el('div', { class: 'chant' }, score.great && el('span', { class: 'hit' }, 'great'),
        ...words.map((word, i) => el('span', { class: score.rapid || score.hits[i] ? 'hit' : 'miss' }, word)))] : []),
      el('div', { class: 'headline' }, outcomeText(result)),
      el('div', { class: 'small' }, `${details.join('. ')}.`),
      el('div', { class: 'odds' }, ...shares.map(([name, share]) => el('i', { class: name, style: `flex:${share}` }))),
      el('div', { class: 'small' }, shares.map(([name, share]) => `${ODDS_TEXT[name]} ${percent(share)}`).join(', ')),
    );
    this.cast.style.setProperty('--spell', cssColor(outcome === 'altered' ? kind! : score.spell));
    this.cast.hidden = false;
    this.castLeft = SHOW_SECONDS;
    if (outcome === 'work' || outcome === 'weak') {
      const isNew = !this.learned.has(score.spell), lesson = this.pages[this.page];
      this.learned.add(score.spell);
      const done = lesson.some(s => s.id === score.spell) && lesson.every(s => this.learned.has(s.id)) && this.page < this.pages.length - 1;
      if (done) this.page++;
      if (isNew || done) this.showLessons();
    }
  }

  /** Says why a spell can't be cast now. It has cost nothing. */
  refused(why: Refused, spell: CastId, w: World): void {
    const p = w.player, name = nameOf(spell), seconds = Math.ceil((p.ready[spell] ?? 0) - w.time);
    if (why === 'cooling') this.note(`${name} isn’t ready for ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`, 'Cast another spell meanwhile.');
    else if (why === 'mana') this.note(`Not enough mana for ${name}`, `It costs ${loadout(p.kit)!.cost[spell]}, and you have ${Math.floor(p.mana)}.`);
    else this.note(`You don’t have ${name}`);
  }

  private showReady(w: World, waiting: Extract<CastScore, { kind: 'judged' }> | null) {
    const set = (node: HTMLElement, text: string) => { if (node.textContent !== text) node.textContent = text; };
    this.slots.forEach(({ root, name, left, time }, i) => {
      const s = w.staff[i];
      root.classList.toggle('empty', !s);
      root.style.setProperty('--spell', s ? cssColor(s.kind) : 'transparent');
      set(name, s ? `${s.weak ? 'Weak ' : s.great ? 'Great ' : ''}${nameOf(s.kind)}` : 'Empty');
      set(left, !s ? '' : s.readyIn > 0 ? 'Gathering' : `${Math.ceil(s.left)} s`);
      time.style.transform = `scaleX(${s ? (s.readyIn > 0 ? 1 - s.readyIn : s.left / READY_SECONDS) : 0})`;
    });
    const run = w.player.streak;
    this.streak.hidden = !run;
    set(this.streakText, run >= LONGEST_STREAK ? 'Fastest recharge' : 'Faster recharge');
    [...this.streak.querySelectorAll('i')].forEach((pip, i) => pip.classList.toggle('on', i < run));
    set(this.readyHint, this.hint(w, waiting));
  }

  private hint(w: World, waiting: Extract<CastScore, { kind: 'judged' }> | null): string {
    const recharging = w.player.castPause > 0, near = w.players.find(p => p.down && p.id !== w.me && (!w.duel || p.side === w.player.side) && distance(p, w.player) <= HELP_RANGE);
    if (w.player.down) return 'You can’t cast while you are down';
    if (near && standing(w.player)) return `Stay close to ${near.name}`;
    if (waiting && recharging) return `${waiting.mix ? 'Changed spell' : nameOf(waiting.spell)} is next, once you have recharged`;
    const tap = mode.touch;
    if (w.staff.length > 1) {
      const mix = mergeOf(w), what = mix ? `merge them into ${nameOf(mix)}` : 'release both';
      return tap ? `Tap Cast to release the top one, Both to ${what}` : `Click to release the top one, Space to ${what}`;
    }
    if (w.staff.length) return recharging ? (tap ? 'Tap Cast to release. Recharging…' : 'Click to release. Recharging…') : tap ? 'Tap Cast to release, or cast another to hold both' : 'Click to release, or cast another to hold both';
    const who = loadout(w.player.kit)?.character.id, arm = who && WEAPONS[who].word;
    if (recharging) return arm ? `Recharging… ${tap ? 'Tap Cast' : 'Click'} to attack with your ${arm}` : 'Recharging…';
    return `${arm ? `${tap ? 'Tap Cast' : 'Click'} to attack. ` : ''}${tap ? 'Hold Chant to speak, or tap Rune and draw' : 'Hold E to chant, or the right mouse button to draw'}`;
  }

  private showLessons() {
    const known = loadout(this.kit)?.spells ?? SPELLS;
    this.rows = this.pages[this.page].map(s => {
      const done = this.learned.has(s.id), when = el('small', { class: 'when' });
      return { id: s.id, when, root: el('li', { class: done ? 'done' : '', 'data-testid': 'lesson', 'data-spell': s.id, style: `--spell:${cssColor(s.id)}` },
        runeIcon(s.rune), el('span', {}, s.name, done && el('span', { class: 'learned' }, ' ✓ Learned'), el('small', {}, this.rapid.has(s.id) ? `Say “${s.name.toLowerCase()}”` : s.chant.join(' '))), when) };
    });
    this.lessons.replaceChildren(...this.rows.map(r => r.root));
    const all = known.every(s => this.learned.has(s.id)), hint = all ? 'You know every spell.' : 'Cast each one: say the words or draw the shape.';
    this.lessonHint.textContent = this.online ? `${hint} Press Enter when you are ready to fight.`
      : all ? `${hint} Hold two different elements and press Space to merge them. Press Enter to fight.` : `${hint} Press Enter to skip to the fight.`;
  }

  private drawStroke(stroke: Point[]) {
    const { stroke: canvas, pen } = this;
    this.runes.hidden = !stroke.length;
    if (!stroke.length && !this.drewStroke) return;
    const { width, height } = this.size;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    pen.clearRect(0, 0, width, height);
    this.drewStroke = stroke.length > 0;
    if (!stroke.length) return;
    pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath();
    for (const [x, y] of stroke) pen.lineTo(width / 2 + x, height / 2 + y);
    for (const [color, thick] of [['rgb(28 27 58 / 0.6)', 15], ['#ffcb45', 8], ['#fff6dc', 3]] as const) {
      pen.strokeStyle = color;
      pen.lineWidth = thick;
      pen.stroke();
    }
  }
}
