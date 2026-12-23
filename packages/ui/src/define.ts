// Runs on import, so package.json must keep sideEffects: true.
export const define = (tag: string, element: CustomElementConstructor) => {
  if (!customElements.get(tag)) customElements.define(tag, element);
};
