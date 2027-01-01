import { html } from 'lit';

const SEEDS = Array.from({ length: 20 }, (_, i) => `player ${i}`);

export const critters = html`<div
  class="grid grid-cols-5 gap-4"
  aria-hidden="true"
>
  ${SEEDS.map(
    (seed) =>
      html`<chess-critter
        class="size-16 xl:size-20"
        seed=${seed}
      ></chess-critter>`,
  )}
</div>`;
