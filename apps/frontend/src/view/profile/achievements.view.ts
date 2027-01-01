import { html } from 'lit';
import { boltIcon, bulbIcon, trophyIcon } from '@chess/ui';
import { isEarned, type Achievement } from '../../vm/achievements.model.ts';

const ICONS = { wins: trophyIcon, rating: boltIcon, puzzles: bulbIcon };

const badge = (item: Achievement) => {
  const earned = isEarned(item);
  return html`<li class="flex items-center gap-3">
    <div class=${earned ? 'text-warning' : 'text-default-400'}>
      ${ICONS[item.kind]}
    </div>
    <div class="min-w-0">
      <h3 class="text-xl ${earned ? '' : 'text-default-500'}">${item.title}</h3>
      <p class="text-sm text-default-500">${item.task}</p>
      <p class="text-sm ${earned ? 'text-success' : 'text-default-500'}">
        ${earned ? 'Earned' : `${item.value} of ${item.goal}`}
      </p>
    </div>
  </li>`;
};

export const achievementsCard = (items: Achievement[]) =>
  html`<chess-card>
    <div class="flex items-center justify-between">
      <h2 class="text-2xl">Achievements</h2>
      <span class="text-sm text-default-500"
        >${items.filter(isEarned).length} of ${items.length}</span
      >
    </div>
    <ul class="mt-3 grid gap-6 sm:grid-cols-3">
      ${items.map(badge)}
    </ul>
  </chess-card>`;
