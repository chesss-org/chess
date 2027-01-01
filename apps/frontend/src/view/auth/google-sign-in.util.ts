import type { AppVm } from '../../vm/app.vm.ts';
import { authVm } from './auth-vm.util.ts';

export const signInWithGoogle = async (vm: AppVm) => {
  const link = await authVm(vm).googleLink();
  if (link) window.location.href = link;
};
