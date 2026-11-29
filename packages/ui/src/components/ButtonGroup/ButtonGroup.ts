import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export class ChessButtonGroup extends LitElement {
  static properties = {
    fullWidth: { type: Boolean, reflect: true, attribute: 'full-width' },
  };

  static styles = css`
    :host {
      display: inline-flex;
    }
    :host([full-width]) {
      display: flex;
      width: 100%;
    }
    :host([full-width]) ::slotted(*) {
      flex: 1 1 0;
    }
    ::slotted(*) {
      --chess-radius: 0;
    }
    ::slotted(:not(:first-child)) {
      margin-left: calc(-1 * var(--border-width-medium));
    }
    ::slotted(:first-child) {
      --chess-radius: var(--radius-medium) 0 0 var(--radius-medium);
    }
    ::slotted(:last-child) {
      --chess-radius: 0 var(--radius-medium) var(--radius-medium) 0;
    }
    ::slotted(:only-child) {
      --chess-radius: var(--radius-medium);
    }
  `;

  declare fullWidth: boolean;

  constructor() {
    super();
    this.fullWidth = false;
  }

  render() {
    return html`<slot></slot>`;
  }
}

define('chess-button-group', ChessButtonGroup);
