import { html } from 'lit';
import type { ChessInput } from '@chess/ui';
import type { ChatVm } from '../../vm/game/chat.vm.ts';
import { hoursMinutes } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';

export class AppChat extends View {
  static properties = {
    vm: { attribute: false },
    text: { state: true },
  };
  declare vm: ChatVm;
  declare text: string;

  constructor() {
    super();
    this.text = '';
  }

  private send() {
    this.vm.send(this.text);
    this.text = '';
  }

  render() {
    return html`<chess-card
      class="h-full w-80 max-w-80 min-w-5 [--chess-radius:var(--radius-large)_0_0_var(--radius-large)] [&::part(footer)]:p-0"
    >
      <div class="flex w-full flex-col">
        ${this.vm.messages.value.map(
          (m) =>
            html`<div class="mb-3 flex w-full justify-between">
              <div class="w-5/6 items-center">
                <h5 class="text-lg font-bold text-zinc-400">
                  ${m.author.name}
                </h5>
                <p class="text-sm">${m.text}</p>
              </div>
              <h4 class="text-sm font-bold text-zinc-400">
                ${hoursMinutes(m.date)}
              </h4>
            </div>`,
        )}
      </div>
      <div slot="footer" class="flex w-full flex-col">
        <chess-input
          class="[--chess-radius:0]"
          size="sm"
          placeholder="Message"
          .value=${this.text}
          @input=${(e: Event) => (this.text = (e.target as ChessInput).value)}
          @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.send()}
        ></chess-input>
        <chess-button
          class="[--chess-radius:0]"
          full-width
          @click=${() => this.send()}
          >Send message</chess-button
        >
      </div>
    </chess-card>`;
  }
}

customElements.define('app-chat', AppChat);
