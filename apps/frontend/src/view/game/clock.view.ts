import { html } from 'lit';
import type { Side } from '@chess/contract';
import type { ClockVm } from '../../vm/game/clock.vm.ts';
import { View } from '../base.view.ts';

// Its own element, so a tick renders the clock and not the whole panel.
export class AppClock extends View {
  static properties = {
    vm: { attribute: false },
    side: { attribute: false },
  };
  declare vm: ClockVm;
  declare side: Side;

  render() {
    const running = this.vm.running.value === this.side;
    return html`<div
      role="timer"
      class="rounded-small px-3 py-1 font-display text-4xl tabular-nums ${
        running ? 'bg-warning text-warning-foreground' : 'bg-default-100'
      }"
    >
      ${this.vm[this.side].value}
    </div>`;
  }
}

customElements.define('app-clock', AppClock);
