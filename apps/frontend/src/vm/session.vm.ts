import { computed, signal, type ReadonlySignal } from '@preact/signals-core';
import { User, type AnonymousTokenPayload, type Tokens } from '@chess/contract';
import type { AuthRepository } from '../data/auth.repository.ts';
import type { UserRepository } from '../data/user.repository.ts';
import type { TokenStore } from '../data/token.store.ts';
import type { AnonGamesStore } from '../data/anon-games.store.ts';
import type {
  GameSocket,
  SocketStatus,
} from '../data/game-socket.transport.ts';
import { anonProfile, toProfile, type Profile } from './profile.model.ts';

export type SessionDeps = {
  auth: Pick<AuthRepository, 'refresh' | 'logout'>;
  users: Pick<UserRepository, 'profile' | 'games' | 'invoices'>;
  tokens: TokenStore;
  anonGames: AnonGamesStore;
  socket: Pick<GameSocket, 'connect' | 'retry' | 'on' | 'onStatus'>;
};

export class SessionVm {
  #deps: SessionDeps;
  #profile = signal<Profile | null>(null);
  #ready = signal(false);
  #connection = signal<SocketStatus>({ state: 'connecting' });
  readonly profile: ReadonlySignal<Profile | null> = this.#profile;
  readonly ready: ReadonlySignal<boolean> = this.#ready;
  readonly connection: ReadonlySignal<SocketStatus> = this.#connection;
  readonly isAuthorized = computed(() => !!this.#profile.value?.isAuthorized);

  constructor(deps: SessionDeps) {
    this.#deps = deps;
  }

  get token() {
    return this.#deps.tokens.access;
  }

  async start() {
    const { socket, tokens } = this.#deps;
    socket.onStatus((status) => (this.#connection.value = status));
    socket.on(User.anonymousToken, (payload) => this.#onAnonToken(payload));
    const access = tokens.access;
    if (access) {
      try {
        const profile = await this.#load(access);
        if (profile) this.#signedIn(profile);
        else tokens.clear();
      } catch (err) {
        console.error('Profile load failed:', err);
      }
    }
    this.#ready.value = true;
    this.#connect();
  }

  // The games and the rating change after every game.
  async refresh() {
    const access = this.#deps.tokens.access;
    const profile = access ? await this.#load(access).catch(() => null) : null;
    if (profile) this.#profile.value = profile;
  }

  async signIn(tokens: Tokens) {
    this.#deps.tokens.save(tokens);
    const profile = await this.#load(tokens.access);
    if (!profile) throw new Error('Profile load failed');
    this.#signedIn(profile);
    this.#connect();
  }

  async signOut() {
    const { auth, tokens } = this.#deps;
    await auth.logout(tokens.access).catch(() => undefined);
    tokens.clear();
    this.#profile.value = null;
    this.#connect();
  }

  rename(name: string) {
    const profile = this.#profile.value;
    if (profile) this.#profile.value = { ...profile, name };
  }

  retry() {
    this.#connection.value = { state: 'connecting' };
    this.#deps.socket.retry();
  }

  async #load(access: string): Promise<Profile | null> {
    const { auth, users, tokens } = this.#deps;
    let token = access;
    let user = await users.profile(token);
    if (user.error) {
      const refresh = tokens.refresh;
      const next = refresh ? await auth.refresh(refresh) : null;
      if (!next?.access) return null;
      tokens.save(next);
      token = next.access;
      user = await users.profile(token);
      if (user.error) return null;
    }
    const [games, invoices] = await Promise.all([
      users.games(token),
      users.invoices(token),
    ]);
    return toProfile(user, games, invoices);
  }

  #signedIn(profile: Profile) {
    this.#deps.anonGames.clear();
    this.#deps.tokens.clearAnon();
    this.#profile.value = profile;
  }

  #connect() {
    const { socket, tokens } = this.#deps;
    socket.connect(tokens.access ?? tokens.anon);
  }

  #onAnonToken({ tempToken, userId }: AnonymousTokenPayload) {
    const { tokens, anonGames } = this.#deps;
    if (tempToken !== tokens.anon) anonGames.clear();
    tokens.saveAnon(tempToken);
    this.#profile.value = anonProfile(userId, anonGames.list());
  }
}
