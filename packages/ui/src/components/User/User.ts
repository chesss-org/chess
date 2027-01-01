import { LitElement, css, html } from 'lit';
import { define } from '../../define';
import '../Critter/Critter';

export class ChessUser extends LitElement {
  static properties = {
    name: {},
    description: {},
    seed: {},
  };

  static styles = css`
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 9rem;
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
  // Picks the avatar when the name is not unique or not the real one.
  declare seed: string;

  constructor() {
    super();
    this.name = '';
    this.description = '';
    this.seed = '';
  }

  render() {
    return html`
      <chess-critter seed=${this.seed || this.name}></chess-critter>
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
