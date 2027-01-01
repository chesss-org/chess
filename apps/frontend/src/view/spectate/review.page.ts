import { html } from 'lit';
import { invader, trophyIcon } from '@chess/ui';
import type { Side } from '@chess/contract';
import type { AppVm } from '../../vm/app.vm.ts';
import { dateTime } from '../../vm/format.util.ts';
import { ReviewVm } from '../../vm/review.vm.ts';
import { navigate } from '../app.router.ts';
import { View } from '../base.view.ts';
import { message } from '../message.view.ts';
import { playerSeed } from '../player.util.ts';
import './game-review.view.ts';

export class AppReviewPage extends View {
  static properties = {
    vm: { attribute: false },
    gameId: { attribute: false },
  };
  declare vm: AppVm;
  declare gameId: number;
  #review?: ReviewVm;

  connectedCallback() {
    super.connectedCallback();
    const { deps, session } = this.vm;
    this.#review = new ReviewVm({ users: deps.users, session });
    void this.#review.load(this.gameId);
  }

  private seat(vm: ReviewVm, side: Side) {
    const player = vm.player(side);
    return {
      name: player?.name ?? '',
      seed: player ? playerSeed(player) : '',
      note: player?.winner
        ? html`<span class="text-warning" title="Winner">${trophyIcon}</span>`
        : null,
    };
  }

  render() {
    const vm = this.#review;
    if (vm?.missing.value) {
      return message({
        icon: html`<div class="text-primary">${invader}</div>`,
        title: 'No such game',
        text: 'Only the two players can replay a game, after they log in.',
        action: html`<chess-button
          color="primary"
          @click=${() => navigate('/user')}
          >Go to your games</chess-button
        >`,
      });
    }
    const game = vm?.game.value;
    if (!vm || !game) return html`<chess-loader></chess-loader>`;
    return html`<app-game-review
      .history=${vm.history}
      .loadEngine=${this.vm.deps.loadEngine}
      .settings=${this.vm.settings}
      .title=${`Game of ${dateTime(game.date)}`}
      .white=${this.seat(vm, 'w')}
      .black=${this.seat(vm, 'b')}
    ></app-game-review>`;
  }
}

customElements.define('app-review-page', AppReviewPage);
