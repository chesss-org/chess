import { html } from 'lit';
import type { AppVm } from '../vm/app.vm.ts';
import { View } from './base.view.ts';
import './pending-game.view.ts';

export class AppNavbar extends View {
  static properties = { vm: { attribute: false } };
  declare vm: AppVm;

  render() {
    const { session } = this.vm;
    const profile = session.profile.value;
    const contents = profile?.isAuthorized
      ? [
          { href: '/user', name: 'Profile' },
          {
            href: '/',
            name: 'Logout',
            onclick: () => void session.signOut(),
          },
        ]
      : [
          { href: '/user', name: 'Profile' },
          { href: '/authorization', name: 'Login' },
        ];
    return html`<header class="flex h-16 w-full justify-center">
      <nav
        class="flex w-full max-w-[1024px] items-center justify-between gap-4 px-6"
      >
        <div class="flex items-center">
          <h1 class="text-4xl">👾</h1>
          <p class="font-bold text-inherit">Chesser</p>
        </div>
        <div class="flex items-center gap-4">
          <a href="#">Game List</a>
          <a href="/" class="text-primary">Home</a>
          <a href="#">About</a>
          <app-pending-game .vm=${this.vm.lobby}></app-pending-game>
        </div>
        <chess-dropdown
          label=${profile?.isAuthorized ? profile.name : 'Anonymous'}
          .contents=${contents}
        ></chess-dropdown>
      </nav>
    </header>`;
  }
}

customElements.define('app-navbar', AppNavbar);
