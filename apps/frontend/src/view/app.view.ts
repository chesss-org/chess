import '@chess/ui';
import { invader } from '@chess/ui';
import { html } from 'lit';
import { signal } from '@preact/signals-core';
import { keyed } from 'lit/directives/keyed.js';
import type { AppVm } from '../vm/app.vm.ts';
import { View } from './base.view.ts';
import { navigate, route } from './app.router.ts';
import { message } from './message.view.ts';
import './navbar.view.ts';
import './lobby/lobby.page.ts';
import './game/game.page.ts';

// Pages that few visits need load when opened, to keep the first load small (NFR-0001).
// The game page does not: it must already listen when the opponent joins.
const lazy = (load: () => Promise<unknown>) => {
  const loaded = signal(false);
  return (page: unknown) => {
    if (loaded.value) return page;
    void load().then(() => (loaded.value = true));
    return html`<chess-loader></chess-loader>`;
  };
};
const auth = lazy(() => import('./auth/auth.pages.view.ts'));
const profile = lazy(() => import('./profile/profile.page.ts'));
const spectate = lazy(() => import('./spectate/spectate.pages.view.ts'));
const puzzle = lazy(() => import('./puzzle/puzzle.page.ts'));
const leaderboard = lazy(() => import('./leaderboard/leaderboard.page.ts'));
const tournaments = lazy(
  () => import('./tournaments/tournaments.pages.view.ts'),
);
const payment = lazy(() => import('./payment/payment.page.ts'));

// After a deploy the old chunks are gone, so an open tab needs the new version.
window.addEventListener('vite:preloadError', () => window.location.reload());

export class AppShell extends View {
  static properties = { vm: { attribute: false } };
  declare vm?: AppVm;

  render() {
    const vm = this.vm;
    if (!vm?.session.ready.value) return html`<chess-loader></chess-loader>`;
    this.dataset.board = vm.settings.theme.value;
    const connection = vm.session.connection.value;
    if (connection.state === 'failed') {
      return message({
        icon: html`<div class="text-danger">${invader}</div>`,
        title: 'Connection lost',
        text: connection.error,
        action: html`<chess-button
          color="primary"
          @click=${() => vm.session.retry()}
          >Retry</chess-button
        >`,
      });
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
      case '/watch':
        return spectate(
          keyed(
            url.search,
            html`<app-watch-page
              .vm=${vm}
              .gameId=${Number(q.get('id'))}
            ></app-watch-page>`,
          ),
        );
      case '/review':
        return spectate(
          keyed(
            url.search,
            html`<app-review-page
              .vm=${vm}
              .gameId=${Number(q.get('id'))}
            ></app-review-page>`,
          ),
        );
      case '/puzzle':
        return puzzle(html`<app-puzzle-page .vm=${vm}></app-puzzle-page>`);
      case '/leaderboard':
        return leaderboard(
          html`<app-leaderboard-page .vm=${vm}></app-leaderboard-page>`,
        );
      case '/tournaments':
        return tournaments(
          html`<app-tournaments-page .vm=${vm}></app-tournaments-page>`,
        );
      case '/tournament':
        return tournaments(
          keyed(
            url.search,
            html`<app-tournament-page
              .vm=${vm}
              .tournamentId=${Number(q.get('id'))}
            ></app-tournament-page>`,
          ),
        );
      case '/authorization':
        return auth(html`<app-login-page .vm=${vm}></app-login-page>`);
      case '/authorization/google':
        return auth(
          keyed(
            url.search,
            html`<app-google-callback-page
              .vm=${vm}
              .code=${q.get('code')}
            ></app-google-callback-page>`,
          ),
        );
      case '/authorization/signup':
        return auth(html`<app-signup-page .vm=${vm}></app-signup-page>`);
      case '/authorization/signup/confirm-code':
        return auth(
          html`<app-confirm-code-page
            .vm=${vm}
            .email=${q.get('email') ?? ''}
          ></app-confirm-code-page>`,
        );
      case '/authorization/signup/complete-signup':
        return auth(
          html`<app-complete-signup-page
            .vm=${vm}
            .email=${q.get('email') ?? ''}
          ></app-complete-signup-page>`,
        );
      case '/authorization/signup/mail-sent':
        return message({
          icon: html`<div class="text-primary">${invader}</div>`,
          title: 'Email sent',
          text: 'Open it to go on.',
        });
      case '/user':
        return profile(html`<app-profile-page .vm=${vm}></app-profile-page>`);
      case '/user/payment':
        return payment(
          html`<app-payment-page
            .success=${q.get('success') === 'true'}
          ></app-payment-page>`,
        );
      default:
        return message({
          icon: html`<div class="text-primary">${invader}</div>`,
          title: 'Off the board',
          text: 'There is no page at this address.',
          action: html`<chess-button
            color="primary"
            @click=${() => navigate('/')}
            >Go to the lobby</chess-button
          >`,
        });
    }
  }
}

customElements.define('app-shell', AppShell);
