import { html } from 'lit';
import { googleIcon } from '@chess/ui';
import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { authLayout } from './auth-layout.view.ts';
import { inputValue } from './fields.util.ts';
import { signInWithGoogle } from './google-sign-in.util.ts';
import { authVm } from './auth-vm.util.ts';

export class AppSignupPage extends View {
  static properties = {
    vm: { attribute: false },
    email: { state: true },
  };
  declare vm: AppVm;
  declare email: string;

  constructor() {
    super();
    this.email = '';
  }

  private async verify() {
    const next = await authVm(this.vm).sendVerification(this.email);
    if (next) navigate(next);
  }

  render() {
    return authLayout(
      'Create an account',
      'We send a code to your email to check that it is yours.',
      html`<div class="flex flex-col gap-4">
        <chess-input
          label="Email"
          .value=${this.email}
          @input=${(e: Event) => (this.email = inputValue(e))}
        ></chess-input>
        <chess-button
          full-width
          color="primary"
          @click=${() => void this.verify()}
          >Send the code</chess-button
        >
        <chess-button
          full-width
          variant="bordered"
          @click=${() => void signInWithGoogle(this.vm)}
          ><span slot="start">${googleIcon}</span>Continue with
          Google</chess-button
        >
      </div>`,
    );
  }
}

customElements.define('app-signup-page', AppSignupPage);
