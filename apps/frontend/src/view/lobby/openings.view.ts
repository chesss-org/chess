import { html } from 'lit';
import { OPENINGS, position } from '../../vm/replay.model.ts';
import '../mini-board.view.ts';

export const openings = html`<section class="mt-14">
  <h2 class="text-2xl">Try an opening</h2>
  <div class="mt-4 grid grid-cols-2 gap-6 lg:grid-cols-4">
    ${OPENINGS.map(
      ({ name, line, idea, moves }) =>
        html`<article>
          <app-mini-board
            aria-hidden="true"
            .pieces=${position(moves)}
            .highlight=${moves.at(-1)?.slice(2)}
          ></app-mini-board>
          <h3 class="mt-3 text-lg">${name}</h3>
          <p class="text-sm text-warning">${line}</p>
          <p class="mt-1 text-sm text-default-500">${idea}</p>
        </article>`,
    )}
  </div>
</section>`;
