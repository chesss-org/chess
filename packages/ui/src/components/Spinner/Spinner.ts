import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export type SpinnerSize = 'sm' | 'md' | 'lg';
export type SpinnerColor = 'default' | 'primary' | 'warning' | 'danger';

export class ChessSpinner extends LitElement {
  static properties = {
    size: { reflect: true },
    color: { reflect: true },
    label: {},
  };

  static styles = css`
    :host {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      --s: 2rem;
      --c: var(--color-primary);
    }
    :host([size='sm']) {
      --s: 1.25rem;
    }
    :host([size='lg']) {
      --s: 2.5rem;
    }
    :host([color='default']) {
      --c: var(--color-default-500);
    }
    :host([color='warning']) {
      --c: var(--color-warning);
    }
    :host([color='danger']) {
      --c: var(--color-danger);
    }
    .ring {
      box-sizing: border-box;
      width: var(--s);
      height: var(--s);
      border: calc(var(--s) / 10) solid transparent;
      border-bottom-color: var(--c);
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    .label {
      font-size: var(--text-small);
      color: var(--color-foreground);
    }
    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `;

  declare size: SpinnerSize;
  declare color: SpinnerColor;
  declare label: string;

  constructor() {
    super();
    this.size = 'md';
    this.color = 'primary';
    this.label = '';
  }

  render() {
    return html`
      <div
        class="ring"
        role="status"
        aria-label=${this.label || 'Loading'}
      ></div>
      ${this.label ? html`<span class="label">${this.label}</span>` : null}
    `;
  }
}

define('chess-spinner', ChessSpinner);
