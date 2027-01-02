import { html } from 'lit';
import { invader } from '@chess/ui';
import type { GameInvite } from '@chess/contract';
import type { GameVm } from '../../vm/game/game.vm.ts';
import { navigate } from '../app.router.ts';
import { View } from '../base.view.ts';
import { message } from '../message.view.ts';

const linkOf = ({ gameId, key }: GameInvite) =>
  `${window.location.origin}/game?action=join&id=${gameId}&key=${key}`;

export class AppWaiting extends View {
  static properties = {
    vm: { attribute: false },
    joins: { attribute: false },
    copied: { state: true },
  };
  declare vm: GameVm;
  // Joins a game of someone else. Otherwise waits in an own one.
  declare joins: boolean;
  declare copied: boolean;

  constructor() {
    super();
    this.copied = false;
  }

  render() {
    const refusal = this.vm.refusal.value;
    const invite = this.vm.invite.value;
    if (this.joins && refusal) return this.refused(refusal);
    const icon = html`<div
      class="animate-bounce text-primary motion-reduce:animate-none"
    >
      ${invader}
    </div>`;
    if (this.joins) {
      return message({
        icon,
        title: 'Setting up the board',
        text: 'One moment.',
      });
    }
    return invite
      ? message({
          icon,
          title: 'Invite a friend',
          text: 'Send this link. The game starts when your friend opens it, so keep this page open.',
          action: this.link(linkOf(invite)),
        })
      : message({
          icon,
          title: 'Waiting for an opponent',
          text: 'Your game is in the lobby. Keep this page open: the board appears when someone joins.',
        });
  }

  private refused(text: string) {
    return message({
      icon: html`<div class="text-default-400">${invader}</div>`,
      title: 'This game did not start',
      text,
      action: html`<div class="flex gap-2">
        <chess-button color="primary" @click=${() => this.vm.retry()}
          >Try again</chess-button
        >
        <chess-button @click=${() => navigate('/')}>To the lobby</chess-button>
      </div>`,
    });
  }

  private link(url: string) {
    const copy = () =>
      navigator.clipboard.writeText(url).then(() => (this.copied = true));
    return html`<div class="flex w-full max-w-md gap-2">
      <input
        readonly
        aria-label="Invite link"
        class="min-w-0 flex-1 rounded-medium bg-default-100 px-3 text-sm"
        .value=${url}
        @focus=${(e: Event) => (e.target as HTMLInputElement).select()}
      />
      <chess-button color="primary" @click=${copy}
        >${this.copied ? 'Copied' : 'Copy link'}</chess-button
      >
    </div>`;
  }
}

customElements.define('app-waiting', AppWaiting);
