import { html } from 'lit';
import type { Profile } from '../../vm/profile.model.ts';

const stat = (label: string, count: number, color: string) =>
  html`<div>
    <div class="font-display text-3xl ${color}">${count}</div>
    <div class="text-sm text-default-500">${label}</div>
  </div>`;

export const stats = ({ wins, looses, draws }: Profile) => {
  const total = wins + looses + draws;
  const bar = (count: number, color: string) =>
    html`<div class=${color} style="flex-grow:${count}"></div>`;
  return html`<div class="grid grid-cols-3 gap-2">
      ${stat('Wins', wins, 'text-success')}
      ${stat('Draws', draws, 'text-default-500')}
      ${stat('Losses', looses, 'text-danger')}
    </div>
    <div
      class="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-default-100"
      aria-hidden="true"
    >
      ${
        total > 0
          ? [
              bar(wins, 'bg-success'),
              bar(draws, 'bg-default-400'),
              bar(looses, 'bg-danger'),
            ]
          : null
      }
    </div>`;
};
