import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { authLayout } from './auth-layout.view.ts';
import { inputValue } from './fields.util.ts';
import { authVm } from './auth-vm.util.ts';

export class AppCompleteSignupPage extends View {
  static properties = {
    vm: { attribute: false },
    email: { attribute: false },
    name: { state: true },
    password: { state: true },
  };
  declare vm: AppVm;
  declare email: string;
  declare name: string;
  declare password: string;

  constructor() {
    super();
    this.email = '';
    this.name = '';
    this.password = '';
  }

  private async submit() {
    const done = await authVm(this.vm).completeSignup(
      this.email,
      this.name,
      this.password,
    );
    if (done) navigate('/');
  }

  render() {
    return authLayout(
      'Pick a name',
      `The last step for ${this.email}.`,
      html`<div class="flex flex-col gap-4">
        <div class="flex items-end gap-3">
          <chess-critter seed=${this.name}></chess-critter>
          <chess-input
            label="Username"
            .value=${this.name}
            @input=${(e: Event) => (this.name = inputValue(e))}
          ></chess-input>
        </div>
        <chess-input
          label="Password"
          type="password"
          .value=${this.password}
          @input=${(e: Event) => (this.password = inputValue(e))}
        ></chess-input>
        <chess-button
          full-width
          color="primary"
          @click=${() => void this.submit()}
          >Create account</chess-button
        >
      </div>`,
    );
  }
}

customElements.define('app-complete-signup-page', AppCompleteSignupPage);
