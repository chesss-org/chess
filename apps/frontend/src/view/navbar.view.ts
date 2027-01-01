import { html } from 'lit';
import {
  boltIcon,
  bulbIcon,
  gamepadIcon,
  invader,
  loginIcon,
  logoutIcon,
  trophyIcon,
  userIcon,
} from '@chess/ui';
import type { AppVm } from '../vm/app.vm.ts';
import { avatarSeed } from '../vm/profile.model.ts';
import { View } from './base.view.ts';

const LINKS = [
  { href: '/', name: 'Play', icon: gamepadIcon },
  { href: '/tournaments', name: 'Tournaments', icon: boltIcon },
  { href: '/puzzle', name: 'Puzzle', icon: bulbIcon },
  { href: '/leaderboard', name: 'Leaderboard', icon: trophyIcon },
];

export class AppNavbar extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;

  render() {
    const { session, running } = this.vm;
    const isPlaying = running.games.value.length > 0;
    if (isPlaying) void import('./running-games.view.ts');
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
      <nav
        class="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:gap-6 sm:px-6"
      >
        <a href="/" class="flex items-center gap-3">
          <span class="w-9 text-primary">${invader}</span>
          <span class="hidden font-display text-2xl sm:inline">Chesser</span>
        </a>
        ${LINKS.map(
          ({ href, name: label, icon }) =>
            html`<a
              href=${href}
              aria-label=${label}
              class="flex items-center gap-2 hover:text-primary"
              >${icon}<span class="hidden md:inline">${label}</span></a
            >`,
        )}
        <div class="order-last ml-auto sm:order-none">
          ${
            isPlaying
              ? html`<app-running-games .vm=${this.vm}></app-running-games>`
              : null
          }
        </div>
        <chess-dropdown
          class="ml-auto sm:ml-0"
          label=${name}
          .contents=${contents}
        >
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
