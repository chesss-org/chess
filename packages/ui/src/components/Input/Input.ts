import { LitElement, css, html } from 'lit';
import { live } from 'lit/directives/live.js';
import { define } from '../../define';

export type InputSize = 'sm' | 'md' | 'lg';

export class ChessInput extends LitElement {
  static properties = {
    label: {},
    placeholder: {},
    value: {},
    type: {},
    size: { reflect: true },
    disabled: { type: Boolean, reflect: true },
  };

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      width: 100%;
    }
    :host([disabled]) {
      opacity: var(--disabled-opacity);
      pointer-events: none;
    }
    label {
      font-size: var(--text-small);
      color: var(--color-foreground);
    }
    input {
      all: unset;
      box-sizing: border-box;
      width: 100%;
      height: 2.5rem;
      padding: 0 0.75rem;
      font-size: var(--text-small);
      color: var(--color-foreground);
      background: var(--color-default-100);
      border-radius: var(--chess-radius, var(--radius-medium));
      transition: background-color 0.15s;
    }
    input:hover {
      background: var(--color-default-200);
    }
    input:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
    input::placeholder {
      color: var(--color-default-500);
    }
    :host([size='sm']) input {
      height: 2rem;
      border-radius: var(--chess-radius, var(--radius-small));
    }
    :host([size='lg']) input {
      height: 3rem;
      font-size: var(--text-medium);
      border-radius: var(--chess-radius, var(--radius-large));
    }
  `;

  declare label: string;
  declare placeholder: string;
  declare value: string;
  declare type: string;
  declare size: InputSize;
  declare disabled: boolean;

  constructor() {
    super();
    this.label = '';
    this.placeholder = '';
    this.value = '';
    this.type = 'text';
    this.size = 'md';
    this.disabled = false;
  }

  render() {
    return html`
      ${this.label ? html`<label for="input">${this.label}</label>` : null}
      <input
        id="input"
        part="input"
        .type=${this.type}
        .value=${live(this.value)}
        placeholder=${this.placeholder}
        aria-label=${this.label || this.placeholder}
        ?disabled=${this.disabled}
        @input=${(e: Event) =>
          (this.value = (e.target as HTMLInputElement).value)}
      />
    `;
  }
}

define('chess-input', ChessInput);
