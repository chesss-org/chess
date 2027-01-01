import { html } from 'lit';
import { githubIcon, googleIcon } from '@chess/ui';
import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { authLayout } from './auth-layout.view.ts';
import { inputValue } from './fields.util.ts';
import { signInWithGoogle } from './google-sign-in.util.ts';
import { authVm } from './auth-vm.util.ts';

export class AppLoginPage extends View {
  static properties = {
    vm: { attribute: false },
    emailOrName: { state: true },
    password: { state: true },
  };
  declare vm: AppVm;
  declare emailOrName: string;
  declare password: string;

  constructor() {
    super();
    this.emailOrName = '';
    this.password = '';
  }

  private async login() {
    if (await authVm(this.vm).login(this.emailOrName, this.password)) {
      navigate('/');
    }
  }

  render() {
    return authLayout(
      'Log in',
      'Keep your games, your balance and your name.',
      html`<div class="flex flex-col gap-4">
        <chess-input
          label="Email or name"
          .value=${this.emailOrName}
          @input=${(e: Event) => (this.emailOrName = inputValue(e))}
        ></chess-input>
        <chess-input
          label="Password"
          type="password"
          .value=${this.password}
          @input=${(e: Event) => (this.password = inputValue(e))}
          @keydown=${(e: KeyboardEvent) =>
            e.key === 'Enter' && void this.login()}
        ></chess-input>
        <chess-button
          full-width
          color="primary"
          @click=${() => void this.login()}
          >Log in</chess-button
        >
        <div class="flex items-center gap-3 text-sm text-default-500">
          <hr class="flex-1 border-divider" />
          or
          <hr class="flex-1 border-divider" />
        </div>
        <chess-button
          full-width
          variant="bordered"
          @click=${() => void signInWithGoogle(this.vm)}
          ><span slot="start">${googleIcon}</span>Continue with
          Google</chess-button
        >
        <chess-button full-width variant="bordered" disabled
          ><span slot="start">${githubIcon}</span>GitHub is not ready
          yet</chess-button
        >
        <p class="text-sm text-default-500">
          No account?
          <a class="text-primary underline" href="/authorization/signup"
            >Create one</a
          >
        </p>
      </div>`,
    );
  }
}

customElements.define('app-login-page', AppLoginPage);
