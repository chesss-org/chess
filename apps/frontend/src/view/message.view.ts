import { html } from 'lit';

type Message = {
  icon: unknown;
  title: string;
  text: string;
  action?: unknown;
};

// A page that says one thing: an error, a result or a wait.
export const message = ({ icon, title, text, action }: Message) =>
  html`<main
    class="flex min-h-[70vh] flex-col items-center justify-center gap-3 p-6 text-center"
  >
    <div class="mb-3 flex w-28 justify-center [&_svg]:h-auto [&_svg]:w-full">
      ${icon}
    </div>
    <h1 class="text-4xl">${title}</h1>
    <p class="mb-3 max-w-md text-default-500">${text}</p>
    ${action}
  </main>`;
