import { html } from 'lit';
import type { AuthVm } from '../../vm/auth.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { inputValue } from './fields.util.ts';

const DOTS =
  'absolute z-0 size-32 bg-[radial-gradient(currentColor_2.7px,transparent_3px)] bg-size-[12px_12px]';

export class AppCompleteSignupPage extends View {
  static properties = {
    vm: { attribute: false },
    email: { attribute: false },
    name: { state: true },
    password: { state: true },
  };
  declare vm: AuthVm;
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
    const done = await this.vm.completeSignup(
      this.email,
      this.name,
      this.password,
    );
    if (done) navigate('/');
  }

  render() {
    return html`<div class="relative h-[calc(100vh-69px)] bg-gray-950 lg:py-20">
      <div
        class="mr-auto ml-auto flex max-w-7xl flex-col items-center justify-between pr-10 pl-10 lg:flex-row xl:px-5"
      >
        <div
          class="flex w-full flex-col items-center pt-5 pr-10 pb-20 pl-10 lg:flex-row lg:pt-20"
        >
          <div
            class="relative hidden w-full max-w-md bg-cover lg:block lg:w-7/12 lg:max-w-2xl"
          >
            <div
              class="relative flex h-full w-full flex-col items-center justify-center lg:pr-10"
            >
              <h1 class="cursor-default text-[350px] select-none">👾</h1>
            </div>
          </div>
          <div
            class="relative z-10 mt-20 mr-0 mb-0 ml-0 w-full max-w-2xl lg:mt-0 lg:w-5/12"
          >
            <chess-card class="relative z-10">
              <h1 slot="header" class="w-full text-4xl">
                Sign up for an account
              </h1>
              <chess-chip>${this.email}</chess-chip>
              <div class="relative mt-6 w-full space-y-4">
                <chess-input
                  placeholder="Username"
                  size="sm"
                  .value=${this.name}
                  @input=${(e: Event) => (this.name = inputValue(e))}
                ></chess-input>
                <chess-input
                  placeholder="Password"
                  type="password"
                  size="sm"
                  .value=${this.password}
                  @input=${(e: Event) => (this.password = inputValue(e))}
                ></chess-input>
              </div>
              <chess-button
                slot="footer"
                full-width
                color="primary"
                variant="ghost"
                @click=${() => void this.submit()}
                >Submit</chess-button
              >
            </chess-card>
            <div
              class="${DOTS} top-0 left-0 -mt-12 -ml-12 text-yellow-300"
            ></div>
            <div
              class="${DOTS} right-0 bottom-0 -mr-12 -mb-12 text-indigo-500"
            ></div>
          </div>
        </div>
      </div>
    </div>`;
  }
}

customElements.define('app-complete-signup-page', AppCompleteSignupPage);
