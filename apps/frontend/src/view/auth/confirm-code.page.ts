import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { authLayout } from './auth-layout.view.ts';
import { inputValue } from './fields.util.ts';
import { authVm } from './auth-vm.util.ts';

export class AppConfirmCodePage extends View {
  static properties = {
    vm: { attribute: false },
    email: { attribute: false },
    code: { state: true },
  };
  declare vm: AppVm;
  declare email: string;
  declare code: string;

  constructor() {
    super();
    this.email = '';
    this.code = '';
  }

  private async verify() {
    const next = await authVm(this.vm).confirmCode(this.code, this.email);
    if (next) navigate(next);
  }

  render() {
    return authLayout(
      'Check your email',
      `Enter the code we sent to ${this.email || 'you'}.`,
      html`<div class="flex flex-col gap-4">
        <chess-input
          label="Code"
          .value=${this.code}
          @input=${(e: Event) => (this.code = inputValue(e))}
        ></chess-input>
        <chess-button
          full-width
          color="primary"
          @click=${() => void this.verify()}
          >Confirm email</chess-button
        >
      </div>`,
    );
  }
}

customElements.define('app-confirm-code-page', AppConfirmCodePage);
