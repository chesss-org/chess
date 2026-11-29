import { LitElement, css, html } from 'lit';
import { define } from '../../define';
import '../Spinner/Spinner';

export class ChessLoader extends LitElement {
  static styles = css`
    :host {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 5rem;
      height: 5rem;
      margin: auto;
    }
  `;

  render() {
    return html`<chess-spinner
      size="lg"
      color="warning"
      label="Loading..."
    ></chess-spinner>`;
  }
}

define('chess-loader', ChessLoader);
