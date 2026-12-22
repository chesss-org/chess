import { html } from 'lit';
import type { AuthVm } from '../../vm/auth.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { inputValue } from './fields.util.ts';

export class AppConfirmCodePage extends View {
  static properties = {
    vm: { attribute: false },
    email: { attribute: false },
    code: { state: true },
  };
  declare vm: AuthVm;
  declare email: string;
  declare code: string;

  constructor() {
    super();
    this.email = '';
    this.code = '';
  }

  private async verify() {
    const next = await this.vm.confirmCode(this.code, this.email);
    if (next) navigate(next);
  }

  render() {
    return html`<div
      class="relative mt-40 flex flex-1 flex-col items-center justify-center px-10"
    >
      <div class="flex max-w-md flex-1 flex-col justify-center space-y-5">
        <div class="flex flex-col space-y-2 text-center">
          <h2 class="text-2xl font-bold md:text-3xl">Confirm code</h2>
        </div>
        <div class="flex max-w-md flex-col space-y-5">
          <chess-input
            placeholder="Code"
            size="sm"
            .value=${this.code}
            @input=${(e: Event) => (this.code = inputValue(e))}
          ></chess-input>
          <chess-button
            variant="ghost"
            color="primary"
            @click=${() => void this.verify()}
            >Confirm email address</chess-button
          >
          <div class="flex items-center justify-center">
            <span class="w-full border border-black"></span>
          </div>
        </div>
      </div>
    </div>`;
  }
}

customElements.define('app-confirm-code-page', AppConfirmCodePage);
