import { html } from 'lit';
import { googleIcon } from '@chess/ui';
import type { AuthVm } from '../../vm/auth.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { inputValue } from './fields.util.ts';
import { signInWithGoogle } from './google-sign-in.util.ts';

export class AppSignupPage extends View {
  static properties = {
    vm: { attribute: false },
    email: { state: true },
  };
  declare vm: AuthVm;
  declare email: string;

  constructor() {
    super();
    this.email = '';
  }

  private async verify() {
    const next = await this.vm.sendVerification(this.email);
    if (next) navigate(next);
  }

  render() {
    return html`<div class="mt-10 flex justify-center">
      <chess-card class="p-5">
        <h2 slot="header" class="mb-5 text-2xl font-bold md:text-4xl">
          Send confirmation link
        </h2>
        <div class="flex flex-col space-y-5">
          <chess-input
            placeholder="Email"
            .value=${this.email}
            @input=${(e: Event) => (this.email = inputValue(e))}
          ></chess-input>
          <chess-button color="primary" @click=${() => void this.verify()}
            >Confirm email</chess-button
          >
          <hr class="border-divider" />
          <chess-button
            color="primary"
            variant="ghost"
            @click=${() => void signInWithGoogle(this.vm)}
            ><span slot="start">${googleIcon}</span>Sign in with
            Google</chess-button
          >
        </div>
      </chess-card>
    </div>`;
  }
}

customElements.define('app-signup-page', AppSignupPage);
