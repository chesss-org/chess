import { html } from 'lit';
import { checkIcon, closeIcon } from '@chess/ui';
import { message } from '../message.view.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';

export class AppPaymentPage extends View {
  static properties = { success: { attribute: false } };
  declare success: boolean;

  render() {
    const button = html`<chess-button
      color="primary"
      @click=${() => navigate('/user')}
      >Go to your profile</chess-button
    >`;
    return this.success
      ? message({
          icon: html`<div class="text-success">${checkIcon}</div>`,
          title: 'Payment done',
          text: 'Your balance updates in a moment.',
          action: button,
        })
      : message({
          icon: html`<div class="text-danger">${closeIcon}</div>`,
          title: 'The payment did not go through',
          text: 'Your balance did not change. You can try again from your profile.',
          action: button,
        });
  }
}

customElements.define('app-payment-page', AppPaymentPage);
