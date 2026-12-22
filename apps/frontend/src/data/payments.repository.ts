import type { CheckoutSessionResponse } from '@chess/contract';
import type { Http } from './http.transport.ts';

export class PaymentsRepository {
  #http: Http;

  constructor(http: Http) {
    this.#http = http;
  }

  checkout(token: string | null) {
    return this.#http.request<CheckoutSessionResponse>(
      '/payments/checkout-session',
      { token },
    );
  }
}
