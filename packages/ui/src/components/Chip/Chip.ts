import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export class ChessChip extends LitElement {
  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      box-sizing: border-box;
      width: fit-content;
      height: 1.75rem;
      /* The page reset (* in Tailwind preflight) overrides :host. */
      padding: 0 0.5rem !important;
      white-space: nowrap;
      font-size: var(--text-small);
      color: var(--color-default-foreground);
      background: var(--color-default);
      border-radius: 9999px;
    }
  `;

  render() {
    return html`<slot name="start"></slot
      ><span part="content"><slot></slot></span>`;
  }
}

define('chess-chip', ChessChip);
