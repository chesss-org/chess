import { html } from 'lit';
import { flagIcon, trophyIcon } from '@chess/ui';
import { GameEnd } from '@chess/contract';
import type { GameResult, GameVm } from '../../vm/game/game.vm.ts';
import { navigate } from '../app.router.ts';
import { View } from '../base.view.ts';

export const TITLES: Record<GameResult['outcome'], string> = {
  win: 'You win',
  loss: 'You lose',
  draw: 'Draw',
};
export const REASONS: Record<GameEnd, string> = {
  [GameEnd.mate]: 'by checkmate',
  [GameEnd.timeout]: 'on time',
  [GameEnd.surrender]: 'by surrender',
  [GameEnd.playerLeave]: 'because a player left',
  [GameEnd.draw]: 'by agreement',
  [GameEnd.stalemate]: 'by stalemate',
};

const REMATCH = {
  offered: 'Waiting for an answer',
  incoming: 'Accept the rematch',
};

export class AppGameResult extends View {
  static properties = { vm: { attribute: false } };
  declare vm: GameVm;

  render() {
    const end = this.vm.result.value;
    if (!end) return null;
    const { outcome, reason } = end;
    const tournamentId = this.vm.config.value?.tournamentId;
    return html`<div
      role="status"
      class="absolute inset-0 z-20 m-auto flex h-fit w-72 flex-col items-center gap-2 rounded-large bg-content1 p-6 text-center shadow-large"
    >
      <div class=${outcome === 'win' ? 'text-warning' : 'text-default-500'}>
        ${outcome === 'win' ? trophyIcon : flagIcon}
      </div>
      <h2 class="text-4xl">${TITLES[outcome]}</h2>
      <p class="text-default-500">${REASONS[reason]}</p>
      ${tournamentId ? this.next(tournamentId) : this.again()}
    </div>`;
  }

  private next(tournamentId: number) {
    return html`<chess-button
      class="mt-3"
      color="primary"
      full-width
      @click=${() => navigate(`/tournament?id=${tournamentId}`)}
      >Next opponent</chess-button
    >`;
  }

  private again() {
    const rematch = this.vm.rematch.value;
    return html`<p class="mb-3 text-sm text-default-500">
        ${this.vm.refusal.value ?? 'Sides swap, no bet.'}
      </p>
      <chess-button
        color=${rematch === 'incoming' ? 'success' : 'primary'}
        full-width
        ?disabled=${rematch === 'offered'}
        @click=${() => this.vm.offerRematch()}
        >${rematch ? REMATCH[rematch] : 'Rematch'}</chess-button
      >
      <chess-button full-width @click=${() => navigate('/')}
        >To the lobby</chess-button
      >`;
  }
}

customElements.define('app-game-result', AppGameResult);
