import { LitElement, css, html } from 'lit';
import { define } from '../../define';

export class ChessUser extends LitElement {
  static properties = {
    name: {},
    description: {},
  };

  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 9rem;
    }
    .avatar {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      font-size: var(--text-small);
      color: var(--color-default-foreground);
      background: var(--color-default);
      border-radius: 9999px;
    }
    .text {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
    .name {
      font-size: var(--text-small);
    }
    .description {
      font-size: var(--text-tiny);
      color: var(--color-default-500);
    }
  `;

  declare name: string;
  declare description: string;

  constructor() {
    super();
    this.name = '';
    this.description = '';
  }

  render() {
    return html`
      <span class="avatar" aria-hidden="true">
        ${this.name.slice(0, 1).toUpperCase()}
      </span>
      <span class="text">
        <span class="name">${this.name}</span>
        ${
          this.description
            ? html`<span class="description">${this.description}</span>`
            : null
        }
      </span>
    `;
  }
}

define('chess-user', ChessUser);
