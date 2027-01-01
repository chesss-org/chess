import type { AuthVm } from '../../vm/auth.vm.ts';

export const signInWithGoogle = async (vm: AuthVm) => {
  const link = await vm.googleLink();
  if (link) window.location.href = link;
};
