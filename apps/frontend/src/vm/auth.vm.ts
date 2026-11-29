import type { AuthRepository } from '../data/auth.repository.ts';
import type { UserRepository } from '../data/user.repository.ts';
import type { NotificationsVm } from './notifications.vm.ts';
import type { SessionVm } from './session.vm.ts';

export type AuthDeps = {
  auth: Pick<
    AuthRepository,
    | 'login'
    | 'googleLink'
    | 'googleLogin'
    | 'sendVerificationMail'
    | 'verifyEmail'
  >;
  users: Pick<UserRepository, 'signup'>;
  session: Pick<SessionVm, 'signIn'>;
  notifications: Pick<NotificationsVm, 'push'>;
};

const query = (path: string, params: Record<string, string>) =>
  `${path}?${new URLSearchParams(params)}`;

export class AuthVm {
  #deps: AuthDeps;

  constructor(deps: AuthDeps) {
    this.#deps = deps;
  }

  async login(emailOrName: string, password: string): Promise<boolean> {
    const tokens = await this.#deps.auth.login(emailOrName, password);
    if (!tokens.access) return this.#fail('Login failed');
    await this.#deps.session.signIn(tokens);
    return true;
  }

  async googleLink(): Promise<string | null> {
    const { link } = await this.#deps.auth.googleLink();
    return link ?? null;
  }

  async googleCallback(code: string): Promise<string> {
    const res = await this.#deps.auth.googleLogin(code);
    if (res.action === 'user:created') {
      return query('/authorization/signup/complete-signup', {
        email: res.email,
      });
    }
    if (res.action === 'user:authorized') {
      await this.#deps.session.signIn(res);
      return '/';
    }
    const { message } = res as { message?: unknown };
    this.#fail(String(message ?? 'Google sign-in failed'));
    return '/authorization';
  }

  async sendVerification(email: string): Promise<string | null> {
    const res = await this.#deps.auth.sendVerificationMail(email);
    if (res.message !== 'ok') return this.#failNull(res.message);
    return query('/authorization/signup/confirm-code', {
      code: String(res.code),
      email: res.email,
    });
  }

  async confirmCode(code: string, email: string): Promise<string | null> {
    const res = await this.#deps.auth.verifyEmail(code, email);
    if (res.message !== 'ok') return this.#failNull(res.message);
    return query('/authorization/signup/complete-signup', { email });
  }

  async completeSignup(
    email: string,
    name: string,
    password: string,
  ): Promise<boolean> {
    const res = await this.#deps.users.signup(email, name, password);
    if (res.error || !res.access) {
      return this.#fail(String(res.message ?? res.error ?? 'Signup failed'));
    }
    await this.#deps.session.signIn(res);
    return true;
  }

  #fail(message: string): false {
    this.#deps.notifications.push('error', message);
    return false;
  }

  #failNull(message: unknown): null {
    this.#deps.notifications.push('error', String(message));
    return null;
  }
}
