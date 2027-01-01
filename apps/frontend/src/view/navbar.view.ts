import { html } from 'lit';
import {
  gamepadIcon,
  invader,
  loginIcon,
  logoutIcon,
  userIcon,
} from '@chess/ui';
import type { AppVm } from '../vm/app.vm.ts';
import { avatarSeed } from '../vm/profile.model.ts';
import { View } from './base.view.ts';
import './pending-game.view.ts';

export class AppNavbar extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;

  render() {
    const { session } = this.vm;
    const profile = session.profile.value;
    const name = profile?.isAuthorized ? profile.name : 'Anonymous';
    const contents = [
      { href: '/user', name: 'Profile', icon: userIcon },
      profile?.isAuthorized
        ? {
            href: '/',
            name: 'Log out',
            icon: logoutIcon,
            onclick: () => void session.signOut(),
          }
        : { href: '/authorization', name: 'Log in', icon: loginIcon },
    ];
    return html`<header class="border-b border-divider">
      <nav class="mx-auto flex h-16 max-w-7xl items-center gap-6 px-6">
        <a href="/" class="flex items-center gap-3">
          <span class="w-9 text-primary">${invader}</span>
          <span class="font-display text-2xl">Chesser</span>
        </a>
        <a href="/" class="hidden items-center gap-2 hover:text-primary sm:flex"
          >${gamepadIcon} Play</a
        >
        <div class="ml-auto">
          <app-pending-game .vm=${this.vm.lobby}></app-pending-game>
        </div>
        <chess-dropdown label=${name} .contents=${contents}>
          <chess-critter
            slot="start"
            class="size-7"
            seed=${profile ? avatarSeed(profile) : ''}
          ></chess-critter>
        </chess-dropdown>
      </nav>
    </header>`;
  }
}

customElements.define('app-navbar', AppNavbar);
