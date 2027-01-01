import { html } from 'lit';
import { messageIcon, type ChessInput } from '@chess/ui';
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
    const messages = this.vm.messages.value;
    return html`<chess-card class="w-full [&::part(footer)]:p-2">
      ${
        messages.length === 0
          ? html`<p
              class="m-auto flex flex-col items-center gap-2 text-sm text-default-500"
            >
              ${messageIcon} Say hello to your opponent.
            </p>`
          : messages.map(
              (m) =>
                html`<div class="mb-3">
                  <div class="flex justify-between text-xs text-default-500">
                    <span>${m.author.name}</span>
                    <span>${hoursMinutes(m.date)}</span>
                  </div>
                  <p class="text-sm break-words">${m.text}</p>
                </div>`,
            )
      }
      <div slot="footer" class="flex w-full gap-2">
        <chess-input
          placeholder="Message"
          .value=${this.text}
          @input=${(e: Event) => (this.text = (e.target as ChessInput).value)}
          @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.send()}
        ></chess-input>
        <chess-button @click=${() => this.send()}>Send</chess-button>
      </div>
    </chess-card>`;
  }
}

customElements.define('app-chat', AppChat);
