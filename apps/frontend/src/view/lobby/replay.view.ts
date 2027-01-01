import { html } from 'lit';
import { OPERA_GAME, moveLabel, position } from '../../vm/replay.model.ts';
import { View } from '../base.view.ts';
import '../mini-board.view.ts';

const STEP_MS = 1400;
const PAUSE_STEPS = 4;

export class AppReplay extends View {
  static properties = { count: { state: true } };
  declare count: number;
  #timer?: ReturnType<typeof setInterval>;
  #pause = 0;

  constructor() {
    super();
    this.count = 0;
  }

  connectedCallback() {
    super.connectedCallback();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.count = OPERA_GAME.moves.length;
      return;
    }
    this.#timer = setInterval(() => this.step(), STEP_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this.#timer);
  }

  private step() {
    if (this.count < OPERA_GAME.moves.length) {
      this.count++;
    } else if (++this.#pause > PAUSE_STEPS) {
      this.#pause = 0;
      this.count = 0;
    }
  }

  render() {
    const played = OPERA_GAME.moves.slice(0, this.count);
    return html`<figure>
      <app-mini-board
        role="img"
        aria-label="Replay of the Opera Game"
        .pieces=${position(played)}
        .highlight=${played.at(-1)?.slice(2)}
      ></app-mini-board>
      <figcaption class="mt-3 flex items-baseline justify-between gap-4">
        <span>
          <span class="font-display text-lg">The Opera Game</span>
          <span class="block text-sm text-default-500"
            >Morphy against two nobles, Paris 1858</span
          >
        </span>
        <span class="font-display text-lg whitespace-nowrap text-warning"
          >${moveLabel(OPERA_GAME.notation, this.count)}</span
        >
      </figcaption>
    </figure>`;
  }
}

customElements.define('app-replay', AppReplay);
