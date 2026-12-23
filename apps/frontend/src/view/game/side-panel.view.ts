import { html } from 'lit';
import type { Figure, Side } from '@chess/contract';
import type { GameVm } from '../../vm/game/game.vm.ts';
import { View } from '../base.view.ts';
import './timers.view.ts';

const striked = (figures: Figure[], side: Side) =>
  html`<div class="flex flex-wrap">
    ${figures.map(
      (f) =>
        html`<div
          class="h-7 w-7 bg-cover bg-center ${f.replace(/\d+/, '')} ${side}"
        ></div>`,
    )}
  </div>`;

export class AppSidePanel extends View {
  static properties = { vm: { attribute: false } };
  declare vm: GameVm;

  private draw() {
    const vm = this.vm;
    switch (vm.draw.value) {
      case 'waiting':
        return html`<chess-button size="sm">Waiting...</chess-button>`;
      case 'incoming':
        return html`<chess-button size="sm" @click=${() => vm.acceptDraw()}
            >Accept draw</chess-button
          ><chess-button size="sm" @click=${() => vm.rejectDraw()}
            >Reject</chess-button
          >`;
      default:
        return html`<chess-button size="sm" @click=${() => vm.proposeDraw()}
          >Draw</chess-button
        >`;
    }
  }

  render() {
    const vm = this.vm;
    const side = vm.side.value;
    const online = vm.opponentOnline.value;
    const { w, b } = vm.board.striked.value;
    const light = '[&::part(body)]:bg-slate-100';
    return html`<div class="ml-3 flex h-full flex-col">
      <chess-card class="mb-3">
        <div class="flex items-center justify-center">
          <h5 class="mr-2">Anonymous</h5>
          <chess-chip>
            <div
              slot="start"
              class="mr-1 h-4 w-4 rounded-full ${
                online ? 'bg-blue-500' : 'bg-red-500'
              }"
            ></div>
            ${online ? 'Online' : 'User offline'}
          </chess-chip>
        </div>
      </chess-card>
      <chess-card class="mb-3 ${side === 'b' ? light : ''}">
        ${side === 'w' ? striked(w, 'w') : striked(b, 'b')}
      </chess-card>
      <chess-card class="mb-3 flex flex-col">
        <app-timers .vm=${vm.clock} .side=${side}></app-timers>
        <chess-button-group>
          <chess-button size="sm" @click=${() => vm.surrender()}
            >Surrender</chess-button
          >
          ${this.draw()}
          <chess-button size="sm">Revert</chess-button>
        </chess-button-group>
      </chess-card>
      <chess-card class=${side === 'w' ? light : ''}>
        ${side === 'w' ? striked(b, 'b') : striked(w, 'w')}
      </chess-card>
    </div>`;
  }
}

customElements.define('app-side-panel', AppSidePanel);
