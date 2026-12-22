import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export type CardShadow = 'none' | 'sm' | 'md' | 'lg';

export class ChessCard extends LitElement {
  static properties = {
    shadow: { reflect: true },
    divided: { type: Boolean, reflect: true },
    hasHeader: { state: true },
    hasFooter: { state: true },
  };

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      overflow: hidden;
      color: var(--color-foreground);
      background: var(--color-content1);
      border-radius: var(--chess-radius, var(--radius-large));
      box-shadow: var(--shadow-medium);
    }
    :host([shadow='none']) {
      box-shadow: none;
    }
    :host([shadow='sm']) {
      box-shadow: var(--shadow-small);
    }
    :host([shadow='lg']) {
      box-shadow: var(--shadow-large);
    }
    header,
    footer {
      display: flex;
      align-items: center;
      padding: 0.75rem;
    }
    section {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      padding: 0.75rem;
      overflow-y: auto;
    }
    :host([divided]) header {
      border-bottom: var(--divider-weight) solid var(--color-divider);
    }
    :host([divided]) footer {
      border-top: var(--divider-weight) solid var(--color-divider);
    }
    [hidden] {
      display: none;
    }
  `;

  declare shadow: CardShadow;
  declare divided: boolean;
  declare hasHeader: boolean;
  declare hasFooter: boolean;

  constructor() {
    super();
    this.shadow = 'md';
    this.divided = false;
    this.hasHeader = false;
    this.hasFooter = false;
  }

  render() {
    return html`
      <header part="header" ?hidden=${!this.hasHeader}>
        <slot
          name="header"
          @slotchange=${(e: Event) => (this.hasHeader = filled(e))}
        ></slot>
      </header>
      <section part="body"><slot></slot></section>
      <footer part="footer" ?hidden=${!this.hasFooter}>
        <slot
          name="footer"
          @slotchange=${(e: Event) => (this.hasFooter = filled(e))}
        ></slot>
      </footer>
    `;
  }
}

const filled = (e: Event) =>
  (e.target as HTMLSlotElement).assignedNodes().length > 0;

define('chess-card', ChessCard);
