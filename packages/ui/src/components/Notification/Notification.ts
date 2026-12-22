import { LitElement, css, html } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { define } from '../../define';

export type NotificationType = 'error' | 'info';

export type NotificationData = {
  id: number;
  type: NotificationType;
  message: string;
};

export class ChessNotification extends LitElement {
  static properties = {
    type: {},
    message: {},
  };

  static styles = css`
    :host {
      display: block;
      position: relative;
      padding: 1rem;
      color: oklch(55.3% 0.195 38.402);
      background: oklch(95.4% 0.038 75.164);
      border-left: 4px solid oklch(70.5% 0.213 47.604);
    }
    p {
      margin: 0;
    }
    .type {
      font-weight: 700;
    }
  `;

  declare type: NotificationType;
  declare message: string;

  constructor() {
    super();
    this.type = 'info';
    this.message = '';
  }

  render() {
    return html`<div role="alert">
      <p class="type">${this.type}</p>
      <p>${this.message}</p>
    </div>`;
  }
}

export class ChessNotificationStack extends LitElement {
  static properties = {
    notifications: { attribute: false },
  };

  static styles = css`
    :host {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 40;
      display: flex;
      flex-direction: column;
      pointer-events: none;
    }
    chess-notification {
      pointer-events: auto;
    }
  `;

  declare notifications: NotificationData[];

  constructor() {
    super();
    this.notifications = [];
  }

  render() {
    return repeat(
      this.notifications,
      (n) => n.id,
      (n) =>
        html`<chess-notification
          type=${n.type}
          message=${n.message}
        ></chess-notification>`,
    );
  }
}

define('chess-notification', ChessNotification);
define('chess-notification-stack', ChessNotificationStack);
