import type { VoiceState } from '../voice/listener';
import { el } from './dom';

/** The corner that says how the voice download is going, with a retry when it fails. */
export class VoiceStatus {
  readonly root: HTMLElement;
  private readonly text = el('div', { role: 'status' });
  private readonly fill = el('i');
  private readonly bar = el('div', { class: 'bar' }, this.fill);
  private readonly retry: HTMLButtonElement;
  private readonly start = el('button', { type: 'button' }, 'Turn on voice');

  /** `touch`: phones and tablets, where Chant is a button. */
  constructor(onRetry: () => void, private readonly o: { touch?: boolean } = {}) {
    this.retry = el('button', { type: 'button', onclick: onRetry }, 'Try again');
    this.root = el('div', { class: 'hud hud-voice', 'data-hud': 'voice', 'data-testid': 'voice' }, this.text, this.bar, this.retry, this.start);
    this.start.hidden = true;
    this.show('loading', '');
  }

  progress(got: number, total: number): void {
    this.text.textContent = `Loading voice: ${Math.round(got / 1e6)} of ${Math.round(total / 1e6)} MB. You can draw spells now.`;
    this.fill.style.transform = `scaleX(${total ? got / total : 0})`;
  }

  /** Offers the voice download instead of starting it, to spare mobile data. */
  offer(onStart: () => void): void {
    this.text.textContent = 'Voice lets you chant spells. It is a one-time 43 MB download.';
    this.bar.hidden = this.retry.hidden = true;
    this.start.hidden = false;
    this.start.onclick = () => onStart();
  }

  show(state: VoiceState, detail: string): void {
    this.start.hidden = true;
    this.bar.hidden = state !== 'loading';
    this.retry.hidden = state !== 'failed';
    this.text.textContent = state === 'failed' ? `Voice couldn’t load. ${detail} You can still draw your spells.`
      : state === 'ready' ? `Voice is ready. Hold ${this.o.touch ? 'Chant to speak' : 'E to chant'}.`
      : state === 'loading' ? `${detail || 'Loading voice'}… You can draw spells now.` : detail;
  }
}
