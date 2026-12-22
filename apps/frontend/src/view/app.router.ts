import { signal } from '@preact/signals-core';

const current = () => new URL(window.location.href);

export const route = signal(current());

export const navigate = (to: string) => {
  history.pushState(null, '', to);
  route.value = current();
};

window.addEventListener('popstate', () => (route.value = current()));

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const anchor = e
    .composedPath()
    .find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement);
  if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
  if (anchor.getAttribute('href')?.startsWith('#')) return;
  if (anchor.origin !== window.location.origin) return;
  e.preventDefault();
  navigate(anchor.pathname + anchor.search + anchor.hash);
});
