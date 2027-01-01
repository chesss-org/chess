import type { AppVm } from '../../vm/app.vm.ts';
import { AuthVm } from '../../vm/auth.vm.ts';

// Created here and not in AppVm, so it loads with the sign-in pages.
export const authVm = ({ deps, session, notifications }: AppVm) =>
  new AuthVm({ auth: deps.auth, users: deps.users, session, notifications });
