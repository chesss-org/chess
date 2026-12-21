import '@chess/ui';
import { html } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import type { AppVm } from '../vm/app.vm.ts';
import { View } from './base.view.ts';
import { route } from './app.router.ts';
import './navbar.view.ts';
import './lobby/lobby.page.ts';
import './game/game.page.ts';
import './auth/login.page.ts';
import './auth/google-callback.page.ts';
import './auth/signup.page.ts';
import './auth/confirm-code.page.ts';
import './auth/complete-signup.page.ts';
import './profile/profile.page.ts';
import './payment/payment.page.ts';

export class AppShell extends View {
  static properties = { vm: { attribute: false } };
  declare vm?: AppVm;

  render() {
    const vm = this.vm;
    if (!vm?.session.ready.value) return html`<chess-loader></chess-loader>`;
    const connection = vm.session.connection.value;
    if (connection.state === 'failed') {
      return html`<div
        class="flex min-h-[50vh] flex-col items-center justify-center gap-4 p-4 text-center"
      >
        <p class="text-lg font-semibold">Connection lost</p>
        <p class="text-default-500">${connection.error}</p>
        <chess-button color="primary" @click=${() => vm.session.retry()}
          >Retry</chess-button
        >
      </div>`;
    }
    return html`
      <chess-notification-stack
        .notifications=${vm.notifications.items.value}
      ></chess-notification-stack>
      <app-navbar .vm=${vm}></app-navbar>
      ${this.page(vm, route.value)}
    `;
  }

  private page(vm: AppVm, url: URL) {
    const q = url.searchParams;
    const path = url.pathname.replace(/(.)\/+$/, '$1');
    switch (path) {
      case '/':
        return html`<app-lobby-page .vm=${vm}></app-lobby-page>`;
      case '/game':
        return keyed(
          url.search,
          html`<app-game-page
            .vm=${vm}
            .action=${q.get('action')}
            .gameId=${q.get('id')}
          ></app-game-page>`,
        );
      case '/authorization':
        return html`<app-login-page .vm=${vm.auth}></app-login-page>`;
      case '/authorization/google':
        return keyed(
          url.search,
          html`<app-google-callback-page
            .vm=${vm.auth}
            .code=${q.get('code')}
          ></app-google-callback-page>`,
        );
      case '/authorization/signup':
        return html`<app-signup-page .vm=${vm.auth}></app-signup-page>`;
      case '/authorization/signup/confirm-code':
        return html`<app-confirm-code-page
          .vm=${vm.auth}
          .email=${q.get('email') ?? ''}
        ></app-confirm-code-page>`;
      case '/authorization/signup/complete-signup':
        return html`<app-complete-signup-page
          .vm=${vm.auth}
          .email=${q.get('email') ?? ''}
        ></app-complete-signup-page>`;
      case '/authorization/signup/mail-sent':
        return html`<div>Email sent</div>`;
      case '/user':
        return html`<app-profile-page .vm=${vm}></app-profile-page>`;
      case '/user/payment':
        return html`<app-payment-page
          .success=${q.get('success') === 'true'}
        ></app-payment-page>`;
      default:
        return html`<p class="p-10 text-center">
          404 | This page could not be found.
        </p>`;
    }
  }
}

customElements.define('app-shell', AppShell);
