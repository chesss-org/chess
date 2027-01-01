import { html } from 'lit';

// The side that the creator of a game plays.
export const SIDE_NAMES: Record<string, string> = {
  w: 'White',
  b: 'Black',
  rand: 'Random',
};

const FILLS: Record<string, string> = {
  w: '#fff',
  b: '#000',
  rand: 'linear-gradient(90deg, #fff 50%, #000 50%)',
};

// Inline styles, because tables render it in their shadow root, where the sprites and utilities do not apply.
export const sideMark = (side: string) =>
  html`<span
    style="display:inline-block;width:1rem;height:1rem;border-radius:2px;border:2px solid var(--color-default-500);background:${FILLS[side]}"
  ></span>`;
