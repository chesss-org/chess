import type { UserRepository } from '../data/user.repository.ts';
import type { PaymentsRepository } from '../data/payments.repository.ts';
import type { NotificationsVm } from './notifications.vm.ts';
import type { SessionVm } from './session.vm.ts';

export type ProfileDeps = {
  users: Pick<UserRepository, 'rename'>;
  payments: Pick<PaymentsRepository, 'checkout'>;
  session: Pick<SessionVm, 'token' | 'rename'>;
  notifications: Pick<NotificationsVm, 'push'>;
};

export class ProfileVm {
  #deps: ProfileDeps;

  constructor(deps: ProfileDeps) {
    this.#deps = deps;
  }

  async rename(name: string): Promise<boolean> {
    const { users, session, notifications } = this.#deps;
    const res = await users.rename(session.token, name);
    if (res.error) {
      notifications.push('error', String(res.message ?? res.error));
      return false;
    }
    session.rename(name);
    return true;
  }

  async checkoutUrl(): Promise<string | null> {
    const { payments, session, notifications } = this.#deps;
    const { url, error } = await payments.checkout(session.token);
    if (!url) notifications.push('error', error ?? 'Checkout failed');
    return url ?? null;
  }
}
