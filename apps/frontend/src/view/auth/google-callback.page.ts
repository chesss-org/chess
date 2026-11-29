import type { AuthVm } from '../../vm/auth.vm.ts';
import { View } from '../view.ts';
import { navigate } from '../router.ts';

export class AppGoogleCallbackPage extends View {
  static properties = {
    vm: { attribute: false },
    code: { attribute: false },
  };
  declare vm: AuthVm;
  declare code: string | null;

  connectedCallback() {
    super.connectedCallback();
    if (!this.code) {
      navigate('/authorization');
      return;
    }
    void this.vm.googleCallback(this.code).then(navigate);
  }

  render() {
    return null;
  }
}

customElements.define('app-google-callback-page', AppGoogleCallbackPage);
