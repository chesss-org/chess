import { html } from 'lit';
import { flagIcon, trophyIcon } from '@chess/ui';
import { GameEnd } from '@chess/contract';
import type { GameResult } from '../../vm/game/game.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';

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

export class AppGameResult extends View {
  static properties = {
    result: { attribute: false },
    tournamentId: { attribute: false },
  };
  declare result: GameResult;
  declare tournamentId?: number;

  render() {
    const { outcome, reason } = this.result;
    const next = this.tournamentId
      ? { to: `/tournament?id=${this.tournamentId}`, label: 'Next opponent' }
      : { to: '/', label: 'Play again' };
    return html`<div
      role="status"
      class="absolute inset-0 z-20 m-auto flex h-fit w-72 flex-col items-center gap-2 rounded-large bg-content1 p-6 text-center shadow-large"
    >
      <div class=${outcome === 'win' ? 'text-warning' : 'text-default-500'}>
        ${outcome === 'win' ? trophyIcon : flagIcon}
      </div>
      <h2 class="text-4xl">${TITLES[outcome]}</h2>
      <p class="mb-3 text-default-500">${REASONS[reason]}</p>
      <chess-button color="primary" full-width @click=${() => navigate(next.to)}
        >${next.label}</chess-button
      >
    </div>`;
  }
}

customElements.define('app-game-result', AppGameResult);
