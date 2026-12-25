import { LitElement } from 'lit';
import { SignalWatcher } from '@lit-labs/preact-signals';

// Needs a single copy of @preact/signals-core, or views stop reacting.
export class View extends SignalWatcher(LitElement) {
  // Light DOM, so Tailwind utilities apply.
  protected createRenderRoot() {
    return this;
  }
}
