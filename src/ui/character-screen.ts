import { GUARD, TRAITS } from '../game/attunement';
import { CHARACTERS } from '../game/characters';
import { kitOf, loadout, type Build, type Loadout } from '../game/loadout';
import { SPECS, type SpellKindOfUse } from '../game/spellbook';
import { WEAPONS } from '../game/weapons';
import { ELEMENTS, elementName, signaturesOf, spellsOf, type CharacterId, type ElementId } from '../spells';
import { cssColor } from '../view/spell-colors';
import { bonds, choose, fit, guards, numbers, statsOf } from './build-text';
import { el, runeIcon } from './dom';

export const KIND_NAMES: Record<SpellKindOfUse, string> = { attack: 'Attack', defence: 'Defence', area: 'Area', control: 'Control', mobility: 'Movement', support: 'Support', ultimate: 'Ultimate' };
const LIST = new Intl.ListFormat('en-GB');
export const listOf = (elements: readonly ElementId[]) => LIST.format(elements.map(elementName));
const COUNT = ['none', 'one', 'two', 'three'];
/** What a character's weapon does, for the page where they are chosen and for the spellbook. */
export function aboutWeapon(id: CharacterId): HTMLElement[] {
  const w = WEAPONS[id];
  return [
    el('p', {}, w.story), el('p', {}, el('b', {}, 'Attack: '), w.attack), el('p', {}, el('b', {}, 'Three hits: '), w.three), el('p', {}, el('b', {}, 'With spells: '), w.spell),
    el('p', { class: 'numbers' }, `One attack every ${w.every} seconds, and no mana. Reach: ${w.range.toLowerCase()}. Each attack takes the next of your three elements.`),
  ];
}
const good = (text: string) => el('li', { class: 'good' }, text), bad = (text: string) => el('li', { class: 'bad' }, text);

export interface Choosing {
  build: Build | null;
  /** The characters to choose from. */
  ids: readonly CharacterId[];
  /** The elements last looked at with each character, kept while the page is open. */
  memory: Map<CharacterId, ElementId[]>;
  /** What the main button says before the character's name, such as "Play as". */
  label: string;
  done(build: Build): void;
  back(): void;
}

/** Chooses one of the characters and exactly three elements. The 3D figure stands in the gap in the middle. */
export class CharacterScreen {
  readonly root: HTMLElement;
  character: CharacterId;
  elements: ElementId[] = [];
  /** Counts presses, so the figure can answer each one. */
  presses = 0;
  private readonly figure = el('div', { class: 'pick-figure' });
  private readonly about = el('section', { class: 'pick-about', 'aria-label': 'About this wizard' });
  private readonly detail = el('div', { class: 'pick-detail', 'data-testid': 'element-detail' });
  private readonly together = el('div', { class: 'pick-together', 'data-testid': 'together' });
  private readonly status = el('p', { role: 'status' });
  private readonly go = el('button', { type: 'button', class: 'main', onclick: () => this.finish() });
  private readonly names: Record<string, HTMLButtonElement> = {};
  private readonly picks: Record<string, HTMLButtonElement> = {};
  /** The element whose details are showing. */
  private looking: ElementId = 'fire';

  constructor(private readonly o: Choosing) {
    if (o.build) o.memory.set(o.build.character, [...o.build.elements]);
    this.character = o.build?.character ?? 'arlo';
    for (const id of o.ids) {
      const c = CHARACTERS[id];
      this.names[id] = el('button', { type: 'button', style: `--spell:${c.color}`, onclick: () => this.meet(id) }, el('b', {}, c.name), el('small', {}, c.role));
    }
    for (const { id, name } of ELEMENTS) {
      const look = () => this.look(id);
      this.picks[id] = el('button', { type: 'button', style: `--spell:${cssColor(id)}`, 'data-testid': `element-${id}`, onclick: () => this.pick(id), onpointerenter: look, onfocus: look },
        runeIcon(spellsOf(id)[0].rune), el('span', {}, name, el('small')));
    }
    this.root = el('div', { class: 'screen pick', role: 'dialog', 'aria-modal': true, 'aria-label': 'Choose your wizard', tabindex: -1 },
      el('header', { class: 'pick-who' }, el('h2', {}, 'Choose your wizard'), el('div', { class: 'pick-names', role: 'group', 'aria-label': 'Wizards' }, ...Object.values(this.names))),
      el('div', { class: 'pick-text' }, this.about,
        el('section', { class: 'pick-elements', 'aria-label': 'Elements' }, el('h3', {}, 'Choose three elements'), this.status,
          el('div', { class: 'pick-grid', role: 'group', 'aria-label': 'Elements' }, ...Object.values(this.picks)), this.detail, this.together)),
      this.figure,
      el('footer', { class: 'pick-go' }, this.go, el('button', { type: 'button', onclick: () => o.back() }, 'Back')));
    this.meet(this.character);
  }

  /** Where on the screen the figure should stand. */
  get place(): DOMRect { return this.figure.getBoundingClientRect(); }

  private get loadout(): Loadout | null {
    const { character, elements } = this;
    return elements.length === 3 ? loadout(kitOf({ character, elements: elements as Build['elements'] })) : null;
  }

  private finish() {
    if (this.elements.length === 3) this.o.done({ character: this.character, elements: [...this.elements] as Build['elements'] });
  }

  /** Turns to another character, with the elements last chosen for them. */
  private meet(id: CharacterId) {
    this.character = id;
    this.elements = this.o.memory.get(id) ?? [...CHARACTERS[id].start];
    this.looking = this.elements[0] ?? this.looking;
    this.about.scrollTop = 0;
    this.update();
  }

  private pick(id: ElementId) {
    this.elements = choose(this.elements, id);
    this.looking = id;
    this.presses++;
    this.update();
  }

  private look(id: ElementId) {
    if (this.looking === id) return;
    this.looking = id;
    this.showDetail();
  }

  private update() {
    const { character, elements } = this, c = CHARACTERS[character], short = 3 - elements.length;
    this.o.memory.set(character, elements);
    for (const id of this.o.ids) this.names[id].setAttribute('aria-pressed', String(id === character));
    for (const { id } of ELEMENTS) {
      const f = fit(c, id);
      this.picks[id].setAttribute('aria-pressed', String(elements.includes(id)));
      this.picks[id].querySelector('small')!.textContent = !f ? '' : f.suits ? `suits ${c.name}` : `hard for ${c.name}`;
    }
    this.status.textContent = short ? `${elements.length} of 3 chosen` : `3 of 3 chosen. Another takes the place of ${elementName(elements[0])}.`;
    this.go.disabled = short > 0;
    this.go.textContent = short ? `Choose ${COUNT[short]} more ${short === 1 ? 'element' : 'elements'}` : `${this.o.label} ${c.name}`;
    this.showAbout();
    this.showDetail();
    this.showTogether();
  }

  private showAbout() {
    const c = CHARACTERS[this.character], l = this.loadout;
    this.about.style.setProperty('--who', c.color);
    this.about.replaceChildren(
      el('h3', { class: 'pick-name' }, c.name, el('small', {}, `${c.title}. ${c.role}`)),
      el('p', {}, c.story), el('p', {}, el('b', {}, 'How to play: '), c.style),
      el('ul', { class: 'points' }, ...c.strengths.map(good), ...c.weaknesses.map(bad)),
      el('p', {}, el('b', {}, `${c.passive.name}: `), c.passive.text),
      el('p', {}, `${listOf(c.favours)} suit ${c.name}. ${elementName(c.strained)} is hard for them.`),
      el('h3', {}, WEAPONS[c.id].name, el('small', {}, ` ${c.name}’s ${WEAPONS[c.id].word}`)), el('div', { class: 'pick-weapon', 'data-testid': 'weapon' }, ...aboutWeapon(c.id)),
      el('h3', {}, `${c.name}’s own spells`),
      el('ul', { class: 'own' }, ...signaturesOf(c.id).map(s => {
        const spec = SPECS[s.id], twist = spec.twist!, on = this.elements.includes(twist.element);
        return el('li', { style: `--spell:${cssColor(s.id)}` }, runeIcon(s.rune), el('div', {},
          el('b', {}, s.name), el('small', {}, ` ${KIND_NAMES[spec.kind]}`),
          el('p', {}, spec.text), el('p', { class: 'numbers' }, `${numbers(s.id, l)}. Reach: ${spec.range.toLowerCase()}.`),
          el('p', { class: on ? 'twist on' : 'twist', style: `--spell:${cssColor(twist.element)}` }, el('b', {}, `${on ? 'With' : 'If you choose'} ${elementName(twist.element)}: `), twist.text)));
      })),
    );
  }

  private showDetail() {
    const id = this.looking, t = TRAITS[id], f = fit(CHARACTERS[this.character], id);
    this.detail.style.setProperty('--spell', cssColor(id));
    this.detail.replaceChildren(
      el('h3', {}, elementName(id)),
      el('ul', { class: 'points' }, f && (f.suits ? good : bad)(f.text), good(t.gives), bad(t.takes), good(`${listOf(t.resists)} hurt you ${GUARD * 100}% less`), bad(`${listOf(t.fears)} hurt you ${GUARD * 100}% more`)),
      el('p', {}, el('b', {}, 'Your own spells: '), `one that strikes ${t.strike}. One that helps gives you this: ${t.aid}.`),
      el('p', {}, el('b', {}, 'Its spells: '), `${spellsOf(id).map(s => s.name).join(', ')}.`),
    );
  }

  private showTogether() {
    const l = this.loadout;
    this.together.hidden = !l;
    if (!l) return;
    const { less, more } = guards(l), hurts = (list: typeof less) => list.map(g => `${elementName(g.element)} ${g.by}%`).join(', ');
    this.together.replaceChildren(
      el('h3', {}, `${l.character.name} with ${listOf(this.elements)}`),
      el('ul', { class: 'bonds' }, ...bonds(l).map(b => el('li', { class: b.kind }, el('b', {}, b.name), el('p', {}, b.text)))),
      el('dl', { class: 'pick-stats' }, ...statsOf(l).map(s => el('div', {}, el('dt', {}, s.name), el('dd', {}, s.value, s.change && el('small', { class: s.good ? 'good' : 'bad' }, ` ${s.change}`))))),
      el('p', { hidden: !less.length }, el('b', {}, 'Hurts you less: '), hurts(less)),
      el('p', { hidden: !more.length }, el('b', {}, 'Hurts you more: '), hurts(more)),
    );
  }
}
