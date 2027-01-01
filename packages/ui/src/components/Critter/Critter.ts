import { LitElement, css, svg, html } from 'lit';
import { define } from '../../define';

const COLORS = ['#bd84e0', '#ffd447', '#5fd3a5', '#ff8a7a', '#6cb8f5'];

const hash = (text: string) => {
  let h = 2166136261;
  for (const char of text) {
    h = Math.imul(h ^ char.codePointAt(0)!, 16777619);
  }
  // The low bits of this hash are weak, so mix in the high ones.
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
};

// A 7 x 6 invader with two eyes: 4 random columns, mirrored.
const draw = (bits: number) => {
  let path = '';
  for (let i = 0; i < 24; i++) {
    const [x, y] = [i % 4, Math.floor(i / 4)];
    const isBody = x > 0 && y > 0 && y < 5;
    const isEye = x === 2 && y === 2;
    if (isEye || !(isBody || (bits >> i) & 1)) continue;
    path += `M${x} ${y}h1v1h-1z`;
    if (x < 3) path += `M${6 - x} ${y}h1v1h-1z`;
  }
  return path;
};

// A pixel avatar drawn from a seed: the same player always gets the same one, with no image to store or load.
export class ChessCritter extends LitElement {
  static properties = { seed: {} };

  static styles = css`
    :host {
      display: inline-flex;
      flex: none;
      box-sizing: border-box;
      width: 2.5rem;
      height: 2.5rem;
      background: var(--color-default-100);
      border-radius: var(--radius-medium);
    }
    svg {
      width: 70%;
      margin: auto;
    }
  `;

  declare seed: string;

  constructor() {
    super();
    this.seed = '';
  }

  render() {
    const h = hash(this.seed);
    return html`<svg
      viewBox="0 0 7 6"
      fill=${COLORS[h % COLORS.length]}
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      ${svg`<path d=${draw(h >>> 4)} />`}
    </svg>`;
  }
}

define('chess-critter', ChessCritter);
