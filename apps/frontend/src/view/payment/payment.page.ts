import { html } from 'lit';
import { View } from '../base.view.ts';
import { navigate } from '../app.router.ts';

const success = html`<svg
    viewBox="0 0 24 24"
    class="mx-auto my-6 h-16 w-16 text-green-600"
  >
    <path
      fill="currentColor"
      d="M12,0A12,12,0,1,0,24,12,12.014,12.014,0,0,0,12,0Zm6.927,8.2-6.845,9.289a1.011,1.011,0,0,1-1.43.188L5.764,13.769a1,1,0,1,1,1.25-1.562l4.076,3.261,6.227-8.451A1,1,0,1,1,18.927,8.2Z"
    />
  </svg>
  <h3 class="text-center text-base font-semibold text-gray-900 md:text-3xl">
    Payment Done!
  </h3>
  <p class="my-2 text-gray-600 md:text-xl">
    Thank you for completing your secure online payment.
  </p>`;

const failed = html`<svg
    viewBox="0 0 77 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="mx-auto my-6 h-16 w-16"
  >
    <path
      d="M96 49.8701C96 77.4126 74.5097 99.7403 48 99.7403C21.4903 99.7403 0 77.4126 0 49.8701C0 22.3276 21.4903 0 48 0C74.5097 0 96 22.3276 96 49.8701Z"
      fill="#BB1111"
    />
    <line
      x1="23.7071"
      y1="24.2929"
      x2="73.7071"
      y2="74.2929"
      stroke="#FF0000"
      stroke-width="2"
    />
    <line
      x1="23.2929"
      y1="73.2929"
      x2="72.2929"
      y2="24.2929"
      stroke="#FF0000"
      stroke-width="2"
    />
  </svg>
  <h3 class="text-center text-base font-semibold text-gray-900 md:text-3xl">
    Something went wrong with the payment
  </h3>
  <p class="my-2 text-gray-600 md:text-xl">
    Try to contact with the moderators
  </p>`;

export class AppPaymentPage extends View {
  static properties = { success: { attribute: false } };
  declare success: boolean;

  render() {
    return html`<div
      class="flex h-[calc(100vh-64px)] flex-col justify-center bg-zinc-900"
    >
      <div class="mx-auto mb-20 bg-zinc-300 p-10">
        <div class="text-center">
          ${this.success ? success : failed}
          <chess-button
            class="mt-4"
            color="primary"
            size="lg"
            @click=${() => navigate('/user')}
            >To Profile page</chess-button
          >
        </div>
      </div>
    </div>`;
  }
}

customElements.define('app-payment-page', AppPaymentPage);
