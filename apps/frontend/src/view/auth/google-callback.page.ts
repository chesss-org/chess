import type { AppVm } from '../../vm/app.vm.ts';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';
import { authVm } from './auth-vm.util.ts';

export class AppGoogleCallbackPage extends View {
  static properties = {
    vm: { attribute: false },
    code: { attribute: false },
  };
  declare vm: AppVm;
  declare code: string | null;

  connectedCallback() {
    super.connectedCallback();
    if (!this.code) {
      navigate('/authorization');
      return;
    }
    void authVm(this.vm).googleCallback(this.code).then(navigate);
  }

  render() {
    return null;
  }
}

customElements.define('app-google-callback-page', AppGoogleCallbackPage);
