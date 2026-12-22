import { LitElement, css, html } from 'lit';
import { live } from 'lit/directives/live.js';
import { define } from '../../define';

export type SliderColor =
  'default' | 'primary' | 'success' | 'warning' | 'danger';

export class ChessSlider extends LitElement {
  static properties = {
    label: {},
    min: { type: Number },
    max: { type: Number },
    step: { type: Number },
    value: { type: Number },
    color: { reflect: true },
    disabled: { type: Boolean, reflect: true },
  };

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: 100%;
      --c: var(--color-default-500);
    }
    :host([disabled]) {
      opacity: var(--disabled-opacity);
      pointer-events: none;
    }
    :host([color='primary']) {
      --c: var(--color-primary);
    }
    :host([color='success']) {
      --c: var(--color-success);
    }
    :host([color='warning']) {
      --c: var(--color-warning);
    }
    :host([color='danger']) {
      --c: var(--color-danger);
    }
    .label {
      display: flex;
      justify-content: space-between;
      font-size: var(--text-small);
    }
    input {
      width: 100%;
      margin: 0;
      accent-color: var(--c);
      cursor: pointer;
    }
  `;

  declare label: string;
  declare min: number;
  declare max: number;
  declare step: number;
  declare value: number;
  declare color: SliderColor;
  declare disabled: boolean;

  constructor() {
    super();
    this.label = '';
    this.min = 0;
    this.max = 100;
    this.step = 1;
    this.value = 0;
    this.color = 'primary';
    this.disabled = false;
  }

  render() {
    return html`
      <div class="label" part="label">
        <span>${this.label}</span><output>${this.value}</output>
      </div>
      <input
        type="range"
        part="input"
        aria-label=${this.label}
        min=${this.min}
        max=${this.max}
        step=${this.step}
        .value=${live(String(this.value))}
        ?disabled=${this.disabled}
        @input=${(e: Event) =>
          (this.value = (e.target as HTMLInputElement).valueAsNumber)}
      />
    `;
  }
}

define('chess-slider', ChessSlider);
