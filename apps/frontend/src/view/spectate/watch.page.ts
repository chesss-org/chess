import { html } from 'lit';
import { invader } from '@chess/ui';
import type { Side, WatchResult } from '@chess/contract';
import type { AppVm } from '../../vm/app.vm.ts';
import { WatchVm } from '../../vm/watch.vm.ts';
import { navigate } from '../app.router.ts';
import { View } from '../base.view.ts';
import { REASONS } from '../game/result.view.ts';
import { message } from '../message.view.ts';
import { playerSeed } from '../player.util.ts';
import { SIDE_NAMES } from '../side.util.ts';
import '../game/clock.view.ts';
import './playback.view.ts';

const resultTitle = ({ winner, reason }: WatchResult) =>
  `${winner ? `${SIDE_NAMES[winner]} wins` : 'Draw'} ${REASONS[reason]}`;

export class AppWatchPage extends View {
  static properties = {
    vm: { attribute: false },
    gameId: { attribute: false },
  };
  declare vm: AppVm;
  declare gameId: number;
  #watch?: WatchVm;

  connectedCallback() {
    super.connectedCallback();
    this.#watch = new WatchVm(this.vm.deps.socket, this.gameId);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#watch?.dispose();
    this.#watch = undefined;
  }

  private seat(vm: WatchVm, side: Side) {
    const player = vm.player(side);
    return {
      name: player?.name ?? '',
      seed: player ? playerSeed(player) : '',
      note: html`<app-clock .vm=${vm.clock} .side=${side}></app-clock>`,
    };
  }

  render() {
    const vm = this.#watch;
    if (vm?.missing.value) {
      return message({
        icon: html`<div class="text-primary">${invader}</div>`,
        title: 'This game is over',
        text: 'It ended a while ago, or it never started.',
        action: html`<chess-button color="primary" @click=${() => navigate('/')}
          >Go to the lobby</chess-button
        >`,
      });
    }
    if (!vm?.loaded()) return html`<chess-loader></chess-loader>`;
    const result = vm.result.value;
    return html`<app-playback
      .vm=${vm.history}
      .settings=${this.vm.settings}
      .title=${result ? resultTitle(result) : 'Live game'}
      .white=${this.seat(vm, 'w')}
      .black=${this.seat(vm, 'b')}
    ></app-playback>`;
  }
}

customElements.define('app-watch-page', AppWatchPage);
