import { html } from 'lit';
import type { AppVm } from '../../vm/app.vm.ts';
import { fromNow } from '../../vm/format.util.ts';
import { achievements } from '../../vm/achievements.model.ts';
import { avatarSeed, type Profile } from '../../vm/profile.model.ts';
import { ProfileVm } from '../../vm/profile.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { achievementsCard } from './achievements.view.ts';
import { stats } from './stats.view.ts';
import './games-table.view.ts';
import './invoices.view.ts';
import './balance.view.ts';
import './change-name.view.ts';
import '../settings.view.ts';

export class AppProfilePage extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;
  #profile?: ProfileVm;

  connectedCallback() {
    super.connectedCallback();
    const { deps, session, notifications } = this.vm;
    const { users, payments } = deps;
    this.#profile = new ProfileVm({ users, payments, session, notifications });
    void this.vm.session.refresh();
  }

  render() {
    const profile = this.vm.session.profile.value;
    if (!profile) return html`<chess-loader></chess-loader>`;
    const authorized = profile.isAuthorized;
    return html`<main
      class="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] items-start gap-6 px-6 py-8 lg:grid-cols-[20rem_minmax(0,1fr)]"
    >
      <chess-card>
        <div class="flex flex-col gap-5">
          <div class="flex items-center gap-4">
            <chess-critter
              class="size-20"
              seed=${avatarSeed(profile)}
            ></chess-critter>
            <div class="min-w-0">
              <h1 class="truncate text-3xl">${profile.name}</h1>
              <p class="text-sm text-default-500">
                ${
                  authorized
                    ? `Joined ${fromNow(profile.createdAt)}`
                    : 'Games are kept only in this browser'
                }
              </p>
            </div>
          </div>
          ${
            profile.rating === null
              ? null
              : html`<div>
                  <span class="font-display text-4xl text-warning"
                    >${profile.rating}</span
                  >
                  rating
                </div>`
          }
          <div>${stats(profile)}</div>
          ${authorized ? this.account(profile) : this.logIn()}
          <app-settings .vm=${this.vm.settings}></app-settings>
        </div>
      </chess-card>
      <div class="flex flex-col gap-6">
        ${achievementsCard(achievements(profile, this.vm.deps.puzzles.get()))}
        <app-games-table .profile=${profile}></app-games-table>
        ${
          authorized
            ? html`<app-invoices .invoices=${profile.invoices}></app-invoices>`
            : null
        }
      </div>
    </main>`;
  }

  private logIn() {
    return html`<chess-button
      full-width
      color="primary"
      @click=${() => navigate('/authorization')}
      >Log in to keep them</chess-button
    >`;
  }

  private account(profile: Profile) {
    return html`<app-balance
        .vm=${this.#profile}
        .profile=${profile}
      ></app-balance>
      <div>
        <app-change-name
          .vm=${this.#profile}
          .name=${profile.name}
        ></app-change-name>
        <chess-button
          size="sm"
          full-width
          @click=${() => void this.vm.session.signOut()}
          >Log out</chess-button
        >
      </div>`;
  }
}

customElements.define('app-profile-page', AppProfilePage);
