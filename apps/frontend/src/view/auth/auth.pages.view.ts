import { html } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { invader } from '@chess/ui';
import type { AppVm } from '../../vm/app.vm.ts';
import { AuthVm } from '../../vm/auth.vm.ts';
import { View } from '../base.view.ts';
import { message } from '../message.view.ts';
import './login.page.ts';
import './google-callback.page.ts';
import './signup.page.ts';
import './confirm-code.page.ts';
import './complete-signup.page.ts';

// The whole sign-in flow in one lazy chunk, with its view model.
export class AppAuthPages extends View {
  static properties = {
    vm: { attribute: false },
    path: { attribute: false },
    url: { attribute: false },
  };
  declare vm: AppVm;
  declare path: string;
  declare url: URL;
  #auth?: AuthVm;

  connectedCallback() {
    super.connectedCallback();
    const { deps, session, notifications } = this.vm;
    this.#auth = new AuthVm({ ...deps, session, notifications });
  }

  render() {
    const vm = this.#auth;
    const q = this.url.searchParams;
    const email = q.get('email') ?? '';
    switch (this.path) {
      case '/authorization/google':
        return keyed(
          this.url.search,
          html`<app-google-callback-page
            .vm=${vm}
            .code=${q.get('code')}
          ></app-google-callback-page>`,
        );
      case '/authorization/signup':
        return html`<app-signup-page .vm=${vm}></app-signup-page>`;
      case '/authorization/signup/confirm-code':
        return html`<app-confirm-code-page
          .vm=${vm}
          .email=${email}
        ></app-confirm-code-page>`;
      case '/authorization/signup/complete-signup':
        return html`<app-complete-signup-page
          .vm=${vm}
          .email=${email}
        ></app-complete-signup-page>`;
      case '/authorization/signup/mail-sent':
        return message({
          icon: html`<div class="text-primary">${invader}</div>`,
          title: 'Email sent',
          text: 'Open it to go on.',
        });
      default:
        return html`<app-login-page .vm=${vm}></app-login-page>`;
    }
  }
}

customElements.define('app-auth-pages', AppAuthPages);
