import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export type ButtonVariant = 'solid' | 'bordered' | 'ghost' | 'light';
export type ButtonColor =
  'default' | 'primary' | 'success' | 'warning' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export class ChessButton extends LitElement {
  static properties = {
    variant: { reflect: true },
    color: { reflect: true },
    size: { reflect: true },
    disabled: { type: Boolean, reflect: true },
    fullWidth: { type: Boolean, reflect: true, attribute: 'full-width' },
  };

  static styles = css`
    :host {
      display: inline-flex;
      --c: var(--color-default);
      --fg: var(--color-default-foreground);
      --t: var(--color-foreground);
    }
    :host([full-width]) {
      display: flex;
      width: 100%;
    }
    :host([disabled]) {
      opacity: var(--disabled-opacity);
      pointer-events: none;
    }
    :host([color='primary']) {
      --c: var(--color-primary);
      --fg: var(--color-primary-foreground);
      --t: var(--color-primary);
    }
    :host([color='success']) {
      --c: var(--color-success);
      --fg: var(--color-success-foreground);
      --t: var(--color-success);
    }
    :host([color='warning']) {
      --c: var(--color-warning);
      --fg: var(--color-warning-foreground);
      --t: var(--color-warning);
    }
    :host([color='danger']) {
      --c: var(--color-danger);
      --fg: var(--color-danger-foreground);
      --t: var(--color-danger);
    }
    button {
      all: unset;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      width: 100%;
      height: 2.5rem;
      padding: 0 1rem;
      min-width: 5rem;
      cursor: pointer;
      user-select: none;
      white-space: nowrap;
      font-size: var(--text-small);
      line-height: var(--text-small--line-height);
      border: var(--border-width-medium) solid transparent;
      border-radius: var(--chess-radius, var(--radius-medium));
      background: var(--c);
      color: var(--fg);
      transition:
        opacity 0.15s,
        background-color 0.15s,
        color 0.15s;
    }
    button:hover {
      opacity: 0.85;
    }
    button:active {
      transform: scale(0.97);
    }
    button:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    :host([size='sm']) button {
      height: 2rem;
      min-width: 4rem;
      padding: 0 0.75rem;
      font-size: var(--text-tiny);
      border-radius: var(--chess-radius, var(--radius-small));
    }
    :host([size='lg']) button {
      height: 3rem;
      min-width: 6rem;
      padding: 0 1.5rem;
      font-size: var(--text-medium);
      border-radius: var(--chess-radius, var(--radius-large));
    }
    :host([variant='bordered']) button {
      background: transparent;
      border-color: var(--c);
      color: var(--t);
    }
    :host([variant='ghost']) button {
      background: transparent;
      border-color: var(--c);
      color: var(--t);
    }
    :host([variant='ghost']) button:hover {
      opacity: 1;
      background: var(--c);
      color: var(--fg);
    }
    :host([variant='light']) button {
      background: transparent;
      color: var(--t);
    }
    :host([variant='light']) button:hover {
      opacity: 1;
      background: var(--color-default-100);
    }
  `;

  declare variant: ButtonVariant;
  declare color: ButtonColor;
  declare size: ButtonSize;
  declare disabled: boolean;
  declare fullWidth: boolean;

  constructor() {
    super();
    this.variant = 'solid';
    this.color = 'default';
    this.size = 'md';
    this.disabled = false;
    this.fullWidth = false;
  }

  render() {
    return html`<button part="base" type="button" ?disabled=${this.disabled}>
      <slot name="start"></slot><slot></slot><slot name="end"></slot>
    </button>`;
  }
}

define('chess-button', ChessButton);
