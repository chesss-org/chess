import { html } from 'lit';
import { critters } from '../critters.view.ts';

export const authLayout = (title: string, subtitle: string, form: unknown) =>
  html`<main
    class="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center gap-20 px-6 py-10"
  >
    <div class="hidden lg:block">
      ${critters}
      <p class="mt-6 font-display text-2xl">Every player gets an invader.</p>
      <p class="text-default-500">Yours is drawn from your name.</p>
    </div>
    <div class="w-full max-w-sm">
      <h1 class="text-4xl">${title}</h1>
      <p class="mt-2 mb-6 text-default-500">${subtitle}</p>
      ${form}
    </div>
  </main>`;
