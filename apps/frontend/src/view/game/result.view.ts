import { html } from 'lit';
import { flagIcon, trophyIcon } from '@chess/ui';
import { GameEnd } from '@chess/contract';
import type { GameResult } from '../../vm/game/game.vm.ts';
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

export const result = ({ outcome, reason }: GameResult) =>
  html`<div
    role="status"
    class="absolute inset-0 z-20 m-auto flex h-fit w-72 flex-col items-center gap-2 rounded-large bg-content1 p-6 text-center shadow-large"
  >
    <div class=${outcome === 'win' ? 'text-warning' : 'text-default-500'}>
      ${outcome === 'win' ? trophyIcon : flagIcon}
    </div>
    <h2 class="text-4xl">${TITLES[outcome]}</h2>
    <p class="mb-3 text-default-500">${REASONS[reason]}</p>
    <chess-button color="primary" full-width @click=${() => navigate('/')}
      >Play again</chess-button
    >
  </div>`;
