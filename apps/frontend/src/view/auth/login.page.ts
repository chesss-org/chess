import { html } from 'lit';
import { githubIcon, googleIcon } from '@chess/ui';
import type { AuthVm } from '../../vm/auth.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { inputValue } from './fields.util.ts';
import { signInWithGoogle } from './google-sign-in.util.ts';

export class AppLoginPage extends View {
  static properties = {
    vm: { attribute: false },
    emailOrName: { state: true },
    password: { state: true },
  };
  declare vm: AuthVm;
  declare emailOrName: string;
  declare password: string;

  constructor() {
    super();
    this.emailOrName = '';
    this.password = '';
  }

  private async login() {
    if (await this.vm.login(this.emailOrName, this.password)) navigate('/');
  }

  render() {
    return html`<div class="flex h-[calc(100vh-69px)]">
      <div
        class="hidden flex-1 items-center justify-center bg-gray-950 text-black lg:flex"
      >
        <div class="max-w-md text-center">
          <img src="/login.svg" alt="" class="w-full" />
        </div>
      </div>
      <div class="flex w-full items-center justify-center lg:w-1/2">
        <chess-card shadow="lg">
          <div slot="header" class="flex w-full flex-col items-center">
            <h1 class="mb-2 text-center text-2xl font-semibold">Login</h1>
            <h1 class="mb-2 text-center text-sm font-semibold text-gray-500">
              Join to Our Community with all time access and free
            </h1>
          </div>
          <div
            class="mt-1 mb-6 flex flex-col items-center justify-between lg:flex-row"
          >
            <chess-button-group class="mb-2 lg:mb-0">
              <chess-button
                variant="bordered"
                @click=${() => void signInWithGoogle(this.vm)}
                ><span slot="start">${googleIcon}</span>Sign Up with
                Google</chess-button
              >
              <chess-button variant="bordered"
                ><span slot="start">${githubIcon}</span>Sign Up with
                Github</chess-button
              >
            </chess-button-group>
          </div>
          <hr class="border-divider" />
          <div class="mt-3 text-center text-sm text-gray-600">
            <p>or with email</p>
          </div>
          <div class="space-y-4">
            <div class="flex flex-col gap-2">
              <chess-input
                label="Email or name"
                placeholder="Email or name"
                .value=${this.emailOrName}
                @input=${(e: Event) => (this.emailOrName = inputValue(e))}
              ></chess-input>
              <chess-input
                label="Password"
                type="password"
                placeholder="Password"
                .value=${this.password}
                @input=${(e: Event) => (this.password = inputValue(e))}
                @keydown=${(e: KeyboardEvent) =>
                  e.key === 'Enter' && void this.login()}
              ></chess-input>
            </div>
            <chess-button full-width @click=${() => void this.login()}
              >Sign Up</chess-button
            >
          </div>
          <div slot="footer" class="mt-4 text-center text-sm text-gray-600">
            <p>
              Don't have an account?
              <a class="text-sm text-primary" href="/authorization/signup"
                >Create it here</a
              >
            </p>
          </div>
        </chess-card>
      </div>
    </div>`;
  }
}

customElements.define('app-login-page', AppLoginPage);
