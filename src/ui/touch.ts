import type { Controls, TouchButton } from '../controls';
import { STICK_RADIUS } from '../touch/pad';
import { el } from './dom';

/**
 * The joystick and buttons on a touch screen. Fingers on the open screen go to the touch pad; fingers that start on a
 * button stay with that button, even when they slide off it.
 */
export class TouchLayer {
  readonly root = el('div', { class: 'touch-layer', 'data-testid': 'touch' });
  private readonly base = el('div', { class: 'stick-base' });
  private readonly knob = el('div', { class: 'stick-knob' });
  private readonly draw: HTMLButtonElement;
  private readonly chant: HTMLButtonElement;

  constructor(private readonly controls: Controls) {
    const { pad } = controls;
    const tap = (label: string, name: TouchButton | (() => void), cls: string) => this.button(label, cls, () => typeof name === 'function' ? name() : controls.press(name));
    this.draw = tap('Draw', () => controls.toggleDraw(), 'draw');
    this.chant = this.button('Chant', 'chant', () => controls.chant(true), () => controls.chant(false), () => controls.chant(false, true));
    this.root.append(this.base, this.knob,
      el('div', { class: 'touch-buttons' }, tap('Dodge', 'dodge', 'dodge'), this.chant, this.draw, tap('Both', 'releaseAll', 'both'), tap('Release', 'release', 'release')),
      tap('Pause', 'pause', 'pause'));
    this.base.style.setProperty('--reach', `${STICK_RADIUS * 2}px`);
    this.root.hidden = true;

    const at = (e: PointerEvent) => ({ id: e.pointerId, x: e.clientX, y: e.clientY });
    this.root.addEventListener('pointerdown', e => {
      if (e.target !== this.root) return;
      e.preventDefault();
      this.root.setPointerCapture?.(e.pointerId);
      pad.down(at(e));
    });
    this.root.addEventListener('pointermove', e => pad.move(at(e)));
    for (const end of ['pointerup', 'pointercancel'] as const) this.root.addEventListener(end, e => pad.up(e.pointerId));
  }

  /** Called every frame. */
  update(): void {
    const { controls } = this;
    this.root.hidden = !controls.touch || !controls.active;
    if (this.root.hidden) return;
    const { centre, knob } = controls.pad.stick();
    this.base.hidden = this.knob.hidden = !centre;
    if (centre && knob) {
      this.base.style.transform = `translate(${centre[0]}px, ${centre[1]}px)`;
      this.knob.style.transform = `translate(${knob[0]}px, ${knob[1]}px)`;
    }
    this.draw.classList.toggle('on', controls.pad.drawing);
    this.chant.classList.toggle('on', controls.chantingNow);
  }

  /**
   * A button that acts as soon as a finger touches it, and keeps that finger until it lifts (`up`) or the system takes
   * the touch away (`cancel`), as a call or the notification shade does.
   */
  private button(label: string, cls: string, down: () => void, up: () => void = () => {}, cancel: () => void = up): HTMLButtonElement {
    const b = el('button', { type: 'button', class: `touch-button ${cls}`, tabindex: -1 }, label);
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      b.setPointerCapture?.(e.pointerId);
      down();
    });
    b.addEventListener('pointerup', e => { e.stopPropagation(); up(); });
    for (const end of ['pointercancel', 'lostpointercapture'] as const) b.addEventListener(end, e => { e.stopPropagation(); cancel(); });
    b.addEventListener('click', e => e.preventDefault());
    return b;
  }
}
