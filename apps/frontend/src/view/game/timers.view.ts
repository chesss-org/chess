import { html } from 'lit';
import type { Side } from '@chess/contract';
import type { ClockVm } from '../../vm/game/clock.vm.ts';
import { View } from '../base.view.ts';

export class AppTimers extends View {
  static properties = {
    vm: { attribute: false },
    side: { attribute: false },
  };
  declare vm: ClockVm;
  declare side: Side;

  render() {
    const { w, b } = this.vm;
    const [top, bottom] = this.side === 'b' ? [w, b] : [b, w];
    return html`<div class="flex h-32 w-full items-center justify-center pl-9">
      <div class="flex h-full flex-col items-end justify-around">
        <div class="w-32 text-4xl">${top.value}</div>
        <div class="w-32 text-4xl">${bottom.value}</div>
      </div>
      <div class="relative right-5 flex h-full">
        <button
          aria-label="Add time"
          class="mt-6 flex size-5 items-center justify-center rounded-md bg-green-500 text-sm text-white"
          @click=${() => this.vm.addTime()}
        >
          <svg
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
            />
          </svg>
        </button>
      </div>
    </div>`;
  }
}

customElements.define('app-timers', AppTimers);
