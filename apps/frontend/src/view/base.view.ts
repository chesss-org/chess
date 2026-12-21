import { LitElement } from 'lit';
import { SignalWatcher } from '@lit-labs/preact-signals';

export class View extends SignalWatcher(LitElement) {
  protected createRenderRoot() {
    return this;
  }
}
