import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import { fromNow } from '../../vm/format.util.ts';
import { View } from '../base.view.ts';
import './games-table.view.ts';
import './invoices.view.ts';
import './balance.view.ts';
import './change-name.view.ts';

export class AppProfilePage extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;

  render() {
    const profile = this.vm.session.profile.value;
    if (!profile) return html`<chess-loader></chess-loader>`;
    const authorized = profile.isAuthorized;
    return html`<div class="mt-5 flex justify-center p-9">
      <chess-card class="mr-4 h-fit">
        <div slot="header" class="flex flex-col items-start">
          <h1>${profile.name}</h1>
          ${
            authorized
              ? html`<h5 class="text-xs">
                  Become player ${fromNow(profile.createdAt)}
                </h5>`
              : null
          }
        </div>
        ${
          authorized
            ? null
            : html`<h3 class="text-xs font-semibold">
                Authorize first to see Rating
              </h3>`
        }
        <div
          class="mt-4 mb-4 flex h-full flex-col space-y-2 xl:flex-row xl:space-y-0"
        >
          <chess-chip class="mr-1">Wins: ${profile.wins}</chess-chip>
          <chess-chip class="mr-1">Looses: ${profile.looses}</chess-chip>
          <chess-chip>Draws: ${profile.draws}</chess-chip>
        </div>
        ${
          authorized
            ? html`<app-balance
                .vm=${this.vm.profile}
                .profile=${profile}
              ></app-balance>`
            : null
        }
        ${
          authorized
            ? html`<div
                slot="footer"
                class="flex w-full flex-col place-items-stretch justify-between"
              >
                <app-change-name
                  .vm=${this.vm.profile}
                  .name=${profile.name}
                ></app-change-name>
                <chess-button
                  class="mt-1"
                  size="sm"
                  full-width
                  @click=${() => void this.vm.session.signOut()}
                  >Logout</chess-button
                >
              </div>`
            : null
        }
      </chess-card>
      <div class="w-3/4 2xl:flex">
        <app-games-table
          class="2xl:flex-1"
          .profile=${profile}
        ></app-games-table>
        ${
          authorized
            ? html`<app-invoices
                class="mt-5 block 2xl:mt-0 2xl:ml-4 2xl:flex-1"
                .invoices=${profile.invoices}
              ></app-invoices>`
            : null
        }
      </div>
    </div>`;
  }
}

customElements.define('app-profile-page', AppProfilePage);
